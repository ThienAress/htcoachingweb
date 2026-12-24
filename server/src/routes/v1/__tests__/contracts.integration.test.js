import { randomUUID } from "node:crypto";
import {
  coachContractOrdersResponse, coachContractResponse, coachContractsResponse, contractPdfResponse, myContractResponse, myContractsResponse,
} from "@htcoaching/contracts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createTestUser } from "../../../__tests__/setup.js";
import Contract from "../../../models/Contract.js";
import Order from "../../../models/Order.js";
import { downloadMyContract } from "../../../services/appContracts.service.js";
import { expireOldContracts } from "../../../services/contract.service.js";
import { setPushFetchForTests } from "../../../services/pushNotification.service.js";
import { sendContractMail } from "../../../utils/sendMail.js";
import { customerFixture } from "./customerFixture.js";

vi.mock("../../../utils/sendMail.js", async load => ({ ...await load(), sendContractMail: vi.fn(async () => true) }));

const f = customerFixture();
const url = "/coach-contracts", my = "/me/contracts";
const signature = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const parties = {
  coach: { name: "Hoàng Nam", birthYear: "1995", address: "12 đường Mẫu", phone: "0900000002", email: "coach@example.com" },
  client: { name: "Bảo Anh", phone: "0900000001", email: "bao-anh@example.com" },
};
const terms = { sessions: 12, pricePerSession: 500000, totalAmount: 6000000, startDate: "2027-01-01", endDate: "2027-03-31" };
let coach, other, client, stranger;

/** Đúng hợp đồng và chỉ có trường đã khai báo: không lộ mã tài khoản, địa chỉ mạng hay nhật ký. */
function data(response, schema = coachContractResponse, status = 200) {
  expect(response.status, response.body.code).toBe(status);
  expect(schema.safeParse(response.body).success).toBe(true);
  expect(/"(_id|__v|trainerId|clientId|auditTrail|ipAddress|userAgent|fileHash|signedPdfFileId|signingAttemptId)":/
    .test(JSON.stringify(response.body))).toBe(false);
  return response.body.data;
}
const create = async (status = 201) => data(await coach("post", url).send({ orderId: f.order.id }), coachContractResponse, status);
const edit = (id, expectedRevision, change) => coach("put", url + "/" + id).send({ expectedRevision, ...change });
const read = async id => data(await coach("get", url + "/" + id));
const send = (id, expectedRevision) => coach("post", url + "/" + id + "/send").send({ expectedRevision });
const mine = async (id, call = client) => data(await call("get", my + "/" + id), myContractResponse);
const sign = (id, call = client) => call("post", my + "/" + id + "/sign").send({ signature, acceptedTerms: true });
async function ready() {
  const draft = await create();
  return data(await edit(draft.id, draft.revision, { ...parties, terms, signature }));
}
async function sent() {
  const draft = await ready();
  return data(await send(draft.id, draft.revision));
}
async function signed() {
  const { id } = await sent();
  data(await client("post", my + "/" + id + "/view"), myContractResponse);
  return data(await sign(id), myContractResponse);
}

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  sendContractMail.mockClear();
  coach = await f.signIn(f.trainer);
  client = f.send;
  other = await f.signIn((await createTestUser({ email: "other-coach@example.com", role: "trainer" })).user);
  stranger = await f.signIn((await createTestUser({ email: "nguoi-la@example.com" })).user);
});
afterEach(() => setPushFetchForTests(null));

it("đòi Bearer, quyền HLV và cờ bật ở phía HLV", async () => {
  const { id } = await sent();
  const routes = [
    ["get", url], ["post", url, { orderId: f.order.id }], ["get", url + "/available-packages"], ["get", url + "/" + id],
    ["put", url + "/" + id, { expectedRevision: 0, terms }], ["post", url + "/" + id + "/send", { expectedRevision: 0 }],
    ["post", url + "/" + id + "/cancel"], ["get", url + "/" + id + "/pdf"],
  ];
  for (const [method, path, body] of routes) {
    expect((await f.call(method, path).send(body)).status, path).toBe(401);
    expect((await f.cookie(method, path).send(body)).status, path).toBe(401);
    expect((await client(method, path).send(body)).status, path).toBe(403);
  }
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "false");
  for (const [method, path, body] of routes) {
    expect((await coach(method, path).send(body)).body.code, path).toBe("APP_COACH_CLIENTS_DISABLED");
  }
  expect((await stored(id)).status).toBe("sent");
});
const stored = id => Contract.findById(id).lean();

it("HLV khác và khách khác không thấy, không sửa được hợp đồng", async () => {
  const { id } = await sent();
  expect(data(await other("get", url), coachContractsResponse)).toEqual([]);
  for (const [method, path, body] of [
    ["get", "", undefined], ["put", "", { expectedRevision: 2, terms }], ["post", "/send", { expectedRevision: 2 }], ["post", "/cancel"], ["get", "/pdf"],
  ]) {
    const response = await other(method, url + "/" + id + path).send(body);
    expect([response.status, response.body.code], method + path).toEqual([404, "CONTRACT_NOT_FOUND"]);
  }
  expect((await other("post", url).send({ orderId: f.order.id })).body.code).toBe("CONTRACT_ORDER_NOT_FOUND");
  expect(data(await stranger("get", my), myContractsResponse)).toEqual([]);
  for (const [method, path, body] of [
    ["get", ""], ["post", "/view"], ["post", "/sign", { signature, acceptedTerms: true }], ["post", "/download"],
  ]) {
    const response = await stranger(method, my + "/" + id + path).send(body);
    expect([response.status, response.body.code], method + path).toEqual([404, "CONTRACT_NOT_FOUND"]);
  }
  expect((await stored(id)).status).toBe("sent");
});

it("từ chối trường lạ và giá trị sai", async () => {
  const draft = await create();
  for (const change of [
    {}, { status: "signed" }, { coach: { ...parties.coach, birthYear: "95" } }, { client: { ...parties.client, phone: "+84900000001" } },
    { terms: { ...terms, sessions: 0 } }, { terms: { ...terms, totalAmount: 0 } }, { terms: { ...terms, endDate: "2026-12-31" } },
    { terms: { ...terms, packageName: "Gói khác" } }, { sections: [] }, { sections: [{ title: "Trống", content: "", items: [] }] },
    { signature: "https://example.com/a.png" }, { signature: "data:image/svg+xml;base64,PHN2Zz4=" }, { trainerId: f.user.id },
  ]) expect((await edit(draft.id, draft.revision, change)).body.code, JSON.stringify(change)).toBe("VALIDATION_FAILED");
  expect((await coach("post", url).send({ orderId: f.order.id, trainerId: f.user.id })).body.code).toBe("VALIDATION_FAILED");
  for (const body of [{ signature, acceptedTerms: false }, { signature }, { acceptedTerms: true }, { signature: "abc", acceptedTerms: true }]) {
    expect((await client("post", my + "/" + draft.id + "/sign").send(body)).body.code).toBe("VALIDATION_FAILED");
  }
  expect((await read(draft.id)).revision).toBe(draft.revision);
});

it("chọn gói đã kích hoạt chưa có hợp đồng, soạn lại hai lần vẫn một bản nháp", async () => {
  const waiting = await Order.create({
    userId: f.user.id, trainerId: f.trainer.id, name: "Đang chờ", package: "PT", sessions: 5, totalSessions: 5, status: "pending",
  });
  const available = async () => data(await coach("get", url + "/available-packages"), coachContractOrdersResponse);
  expect((await available()).map(({ id, hasAccount }) => [id, hasAccount])).toEqual([[f.order.id, true]]);
  expect((await coach("post", url).send({ orderId: waiting.id })).body.code).toBe("CONTRACT_ORDER_NOT_APPROVED");
  const both = await Promise.all([1, 2].map(() => coach("post", url).send({ orderId: f.order.id })));
  expect(new Set(both.map(({ body }) => body.data.id)).size).toBe(1);
  expect((await create(200)).id).toBe(both[0].body.data.id);
  expect(await Contract.countDocuments()).toBe(1);
  expect(await available()).toEqual([]);
  expect(both[0].body.data).toMatchObject({
    status: "draft", missing: ["parties", "terms", "signature"], client: { name: f.order.name }, terms: { sessions: 5, startDate: null },
    coachSignature: null, clientSignature: null, sentAt: null,
  });
  expect(both[0].body.data.sections).toHaveLength(5);
  await Order.updateOne({ _id: waiting.id }, { status: "approved", $unset: { userId: 1 } });
  expect((await coach("post", url).send({ orderId: waiting.id })).body.code).toBe("CONTRACT_ACCOUNT_REQUIRED");
});

it("bản nháp sau điền sẵn năm sinh, địa chỉ HLV và đổi số +84 của khách", async () => {
  const { id } = await sent();
  data(await coach("post", url + "/" + id + "/cancel"));
  await Order.updateOne({ _id: f.order.id }, { phone: "+84900000001" });
  const next = await create();
  expect(next.coach).toMatchObject({ birthYear: "1995", address: "12 đường Mẫu" });
  expect(next.client.phone).toBe("0900000001");
  expect(next.coachSignature).toBeNull();
});

it("lưu từng phần, lưu lại đúng nội dung thì nhận bản đang có, nội dung khác thì báo bản mới", async () => {
  const draft = await create();
  const one = data(await edit(draft.id, draft.revision, { terms }));
  expect(one).toMatchObject({ terms: { ...terms, packageName: "PT" }, missing: ["parties", "signature"], revision: draft.revision + 1 });
  expect(data(await edit(draft.id, draft.revision, { terms })).revision).toBe(one.revision);
  const stale = await edit(draft.id, draft.revision, { terms: { ...terms, sessions: 24 } });
  expect([stale.status, stale.body.code]).toEqual([409, "CONTRACT_REVISION_CONFLICT"]);
  const sections = [{ title: "1. Giờ tập", content: "Mỗi buổi 60 phút.", items: [] }, { title: "2. Cam kết", content: "", items: ["Đúng giờ"] }];
  expect(data(await edit(draft.id, one.revision, { sections })).sections).toEqual(sections);
  expect(data(await coach("get", url), coachContractsResponse)[0]).toMatchObject({ clientName: f.order.name, missing: ["parties", "signature"] });
});

it("chỉ gửi khi đủ bốn phần, gửi lại sau khi mất mạng không gửi thư hai lần", async () => {
  const draft = await create();
  expect((await send(draft.id, draft.revision)).body.code).toBe("CONTRACT_INCOMPLETE");
  const full = data(await edit(draft.id, draft.revision, { ...parties, terms, signature }));
  expect(full.missing).toEqual([]);
  expect((await send(draft.id, draft.revision)).body.code).toBe("CONTRACT_REVISION_CONFLICT");
  const done = data(await send(full.id, full.revision));
  expect(done).toMatchObject({ status: "sent", viewedAt: null });
  expect(done.sentAt).not.toBeNull();
  expect(data(await send(full.id, full.revision)).status).toBe("sent");
  expect(sendContractMail).toHaveBeenCalledTimes(1);
  expect(sendContractMail.mock.calls[0]).toEqual(["bao-anh@example.com", expect.objectContaining({ clientName: "Bảo Anh", sessions: 12 })]);
  expect((await edit(full.id, done.revision, { terms })).body.code).toBe("CONTRACT_REVISION_CONFLICT");
});

it("đẩy thông báo tới máy của khách, chỉ mang đường mở hợp đồng", async () => {
  const phone = "ExpoPushToken[" + randomUUID() + "]";
  await client("put", "/push-devices/current").send({ platform: "ios", expoPushToken: phone });
  const push = vi.fn(async () => ({ ok: true, json: async () => ({ data: [{ status: "ok" }] }) }));
  setPushFetchForTests(push);
  const { id } = await sent();
  await vi.waitFor(() => expect(push).toHaveBeenCalledTimes(1), { timeout: 5000 });
  expect(JSON.parse(push.mock.calls[0][1].body)).toEqual([
    { to: phone, title: "HT Coaching", body: "Bạn có thông báo mới", data: { notificationId: id, route: "/contracts?id=" + id } },
  ]);
});

it("khách không thấy bản nháp, kể cả bản nháp đã hủy", async () => {
  const draft = await create();
  const hidden = async () => {
    expect(data(await client("get", my), myContractsResponse)).toEqual([]);
    expect((await client("get", my + "/" + draft.id)).status).toBe(404);
    expect((await client("post", my + "/" + draft.id + "/view")).status).toBe(404);
  };
  await hidden();
  expect(data(await coach("post", url + "/" + draft.id + "/cancel")).status).toBe("cancelled");
  await hidden();
});

it("khách đọc, ký rồi tải một lần; HLV tải lại được", async () => {
  const { id } = await sent();
  expect(data(await client("get", my), myContractsResponse)).toMatchObject([{ id, status: "sent", coachName: "Hoàng Nam", packageName: "PT" }]);
  expect((await sign(id)).body.code).toBe("CONTRACT_NOT_VIEWED");
  expect((await client("post", my + "/" + id + "/download")).body.code).toBe("CONTRACT_NOT_SIGNED");
  expect((await coach("get", url + "/" + id + "/pdf")).body.code).toBe("CONTRACT_NOT_SIGNED");
  const viewed = data(await client("post", my + "/" + id + "/view"), myContractResponse);
  expect(viewed).toMatchObject({ status: "viewed", coachSignature: signature, clientSignature: null });
  expect(data(await client("post", my + "/" + id + "/view"), myContractResponse)).toEqual(viewed);
  const done = data(await sign(id), myContractResponse);
  expect(done).toMatchObject({ status: "signed", clientSignature: signature, downloadedAt: null });
  expect((await sign(id)).body.code).toBe("CONTRACT_ALREADY_SIGNED");
  expect((await coach("post", url + "/" + id + "/cancel")).body.code).toBe("CONTRACT_ALREADY_SIGNED");
  const file = data(await client("post", my + "/" + id + "/download"), contractPdfResponse);
  expect(file.fileName).toBe("hop-dong-" + id.slice(-6).toUpperCase() + ".pdf");
  expect(Buffer.from(file.base64, "base64").subarray(0, 5).toString()).toBe("%PDF-");
  expect((await client("post", my + "/" + id + "/download")).body.code).toBe("CONTRACT_ALREADY_DOWNLOADED");
  expect((await mine(id)).downloadedAt).not.toBeNull();
  for (const _ of [1, 2]) expect(data(await coach("get", url + "/" + id + "/pdf"), contractPdfResponse).base64).toBe(file.base64);
  const audit = (await stored(id)).auditTrail.map(({ action, ipAddress }) => [action, !!ipAddress]);
  expect(audit.filter(([action]) => ["sent", "viewed", "signed"].includes(action))).toEqual([["sent", true], ["viewed", true], ["signed", true]]);
});

it("bấm tải hai lần cùng lúc chỉ được một bản, mạng đứt thì trả lại lượt", async () => {
  const { id } = await signed();
  const both = await Promise.all([1, 2].map(() => client("post", my + "/" + id + "/download")));
  expect(both.map(({ status }) => status).sort()).toEqual([200, 409]);
  await Contract.updateOne({ _id: id }, { $unset: { clientDownloadedAt: 1 } });
  const { release } = await downloadMyContract(f.user.id, { id });
  expect((await mine(id)).downloadedAt).not.toBeNull();
  await release();
  expect((await mine(id)).downloadedAt).toBeNull();
});

it("hủy và hết hạn thì khách không ký được nữa", async () => {
  const { id } = await sent();
  expect(data(await coach("post", url + "/" + id + "/cancel")).status).toBe("cancelled");
  expect((await sign(id)).body.code).toBe("CONTRACT_CANCELLED");
  expect((await mine(id)).status).toBe("cancelled");
  const next = await sent();
  await Contract.collection.updateOne({ _id: (await stored(next.id))._id }, { $set: { createdAt: new Date(Date.now() - 8 * 86_400_000) } });
  await expireOldContracts();
  expect((await sign(next.id)).body.code).toBe("CONTRACT_EXPIRED");
  expect((await coach("post", url + "/" + next.id + "/cancel")).body.code).toBe("CONTRACT_EXPIRED");
  const list = data(await coach("get", url), coachContractsResponse);
  expect(list.map(({ status }) => status).sort()).toEqual(["cancelled", "expired"]);
  expect((await create()).status).toBe("draft");
});
