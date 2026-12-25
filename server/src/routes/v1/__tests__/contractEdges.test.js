import { coachContractResponse, contractPdfResponse, myContractResponse } from "@htcoaching/contracts";
import { EventEmitter } from "node:events";
import { PDFDocument, PDFPage } from "pdf-lib";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createTestUser } from "../../../__tests__/setup.js";
import { download } from "../../../controllers/v1/contracts.v1.controller.js";
import Contract from "../../../models/Contract.js";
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

const stored = id => Contract.findById(id).lean();

it("quá 7 ngày thì không ký được giữa hai lần chạy việc định kỳ", async () => {
  const {id} = await sent();
  await Contract.collection.updateOne({_id:(await stored(id))._id}, {
    $set: {createdAt:new Date(Date.now() - 7 * 86400000 - 3600000)}
  });
  const before = await mine(id);
  expect(Date.parse(before.expiresAt)).toBeLessThan(Date.now());
  const viewed = await client("post", my + "/" + id + "/view");
  const result = await sign(id);
  const after = await stored(id);
  expect(result.status).toBe(409);
});

it("điều khoản dài sang trang mới, không dòng nào bị cắt khỏi PDF", async () => {
  const draft = await ready();
  const content = "Điều khoản về lịch tập và thời gian thông báo khi đổi lịch. ".repeat(120) + "KETTHUCMUC";
  const sections = [{ title: "Điều khoản tập luyện", content, items: [] }];
  const saved = data(await edit(draft.id,draft.revision,{sections}));
  expect(saved.sections[0].content).toBe(content);
  const {id} = data(await send(saved.id,saved.revision));
  data(await client("post", my + "/" + id + "/view"), myContractResponse);
  const drew = vi.spyOn(PDFPage.prototype,"drawText");
  try {
    const result = await sign(id);
    expect(result.status).toBe(200);
    const file = data(await client("post", my + "/" + id + "/download"), contractPdfResponse);
    const pdf = await PDFDocument.load(Buffer.from(file.base64,"base64"));
    const lines = drew.mock.calls.filter(([,point])=>point.x === 80 && point.size === 10);
    const marker = lines.find(([text])=>text.includes("KETTHUCMUC"));
    const cut = lines.filter(([,point])=> point.y < -10).length;
    expect(marker).toBeTruthy();
    expect(cut).toBe(0);
  } finally {
    drew.mockRestore();
  }
});

it("đứt mạng lúc máy chủ đang đọc tệp thì khách không mất lượt tải", async () => {
  const {id} = await signed();
  const res = Object.assign(new EventEmitter(), {
    headersSent:false, writableFinished:false, destroyed:false, closed:false,
    setHeader:vi.fn(), json:vi.fn(), status:vi.fn().mockReturnThis(),
  });
  const pending = download({user:{id:f.user.id}, params:{id},v1Operation:"contract.me_download"},res);
  res.destroyed = true;
  res.closed = true;
  res.emit("close");
  await pending;
  const retry = await client("post", my + "/" + id + "/download");
  expect(retry.status).toBe(200);
});
