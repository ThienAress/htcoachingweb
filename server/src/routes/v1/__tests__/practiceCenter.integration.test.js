import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { practiceCenterResponse, practiceEmailResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import Checkin from "../../../models/Checkin.js";
import Order from "../../../models/Order.js";
import PracticeEmailDelivery from "../../../models/PracticeEmailDelivery.js";
import { sendPracticeCenterMail } from "../../../utils/sendMail.js";
import { customerFixture, data } from "./customerFixture.js";

vi.mock("../../../utils/sendMail.js", async load => ({ ...await load(), sendPracticeCenterMail: vi.fn() }));

const f = customerFixture();
const url = "/practice-center";
const mail = vi.mocked(sendPracticeCenterMail);
const body = (scenario, requestId = randomUUID()) => ({ scenario, requestId });
let coach;
const send = input => coach("post", url + "/messages").send(input);
const read = async () => data(await coach("get", url), practiceCenterResponse);

beforeEach(async () => {
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "true");
  vi.stubEnv("APP_COACH_CLIENTS_TRAINER_IDS", "*");
  mail.mockReset();
  mail.mockResolvedValue({ providerMessageId: "practice-test" });
  coach = await f.signIn(f.trainer);
});

it("đòi Bearer và quyền HLV, từ chối trường thừa và người nhận tự nhập", async () => {
  for (const [method, path] of [["get", url], ["post", url + "/messages"]]) {
    expect((await f.cookie(method, path)).status, path).toBe(401);
    expect((await f.send(method, path)).status, path).toBe(403);
    expect((await coach(method, path + "?userId=x")).status, path).toBe(400);
  }
  for (const wrong of [{}, body("other"), body("order", "abc"), { ...body("order"), recipient: "attacker@example.com" }]) {
    expect((await send(wrong)).status).toBe(400);
  }
  vi.stubEnv("APP_COACH_CLIENTS_ENABLED", "false");
  expect((await coach("get", url)).body.code).toBe("APP_COACH_CLIENTS_DISABLED");
  expect(mail).not.toHaveBeenCalled();
});

it("chỉ gửi tới email đăng nhập, gửi lại cùng mã không trừ lượt, không tạo dữ liệu thật", async () => {
  expect(await read()).toEqual({
    recipient: f.trainer.email, quota: { limit: 2, remaining: 2, resetAt: null },
    scenarios: [{ key: "order", cost: 1 }, { key: "checkin", cost: 1 }, { key: "journey", cost: 2 }],
  });
  const input = body("order");
  const first = data(await send(input), practiceEmailResponse);
  expect(first).toMatchObject({ scenario: "order", quota: { limit: 2, remaining: 1, resetAt: expect.any(String) } });
  expect(data(await send(input), practiceEmailResponse).quota.remaining).toBe(1);
  expect(mail.mock.calls.map(([to, options]) => [to, options.scenario])).toEqual([[f.trainer.email, "order"]]);
  expect((await send(body("journey", input.requestId))).body.code).toBe("PRACTICE_REQUEST_ID_CONFLICT");
  expect(await Order.countDocuments()).toBe(1);
  expect(await Checkin.countDocuments()).toBe(0);
});

it("gửi dở thì báo đúng mã, gửi lại chỉ bù email còn thiếu, hết lượt thì dừng", async () => {
  const input = body("journey");
  mail.mockResolvedValueOnce({ providerMessageId: "1" }).mockRejectedValueOnce(new Error("smtp secret detail"));
  const partial = await send(input);
  expect(partial.status).toBe(503);
  expect(partial.body).toEqual({
    success: false, code: "PRACTICE_EMAIL_PARTIAL_DELIVERY", message: "Mới gửi được một email. Hãy bấm gửi lại để nhận email còn thiếu.",
  });
  expect((await read()).quota.remaining).toBe(1);
  expect(data(await send(input), practiceEmailResponse).quota.remaining).toBe(0);
  expect(mail.mock.calls.map(([, options]) => options.scenario)).toEqual(["order", "checkin", "checkin"]);
  const over = await send(body("order"));
  expect(over.status).toBe(429);
  expect(over.body).toEqual({ success: false, code: "PRACTICE_EMAIL_QUOTA_EXCEEDED", message: "Bạn đã dùng hết lượt gửi trong 24 giờ." });
  expect(mail).toHaveBeenCalledTimes(3);
});

it("lỗi dịch vụ email thì hoàn lượt, mỗi HLV có hạn mức và mã yêu cầu riêng", async () => {
  const input = body("order");
  mail.mockRejectedValueOnce(new Error("smtp down"));
  expect((await send(input)).body.code).toBe("PRACTICE_EMAIL_DELIVERY_FAILED");
  expect((await read()).quota.remaining).toBe(2);
  const { user } = await createTestUser({ email: "other-practice@example.com", role: "trainer" });
  const other = await f.signIn(user);
  data(await other("post", url + "/messages").send(input), practiceEmailResponse);
  expect(mail.mock.calls.at(-1)[0]).toBe("other-practice@example.com");
  expect((await read()).quota.remaining).toBe(2);
  expect(await PracticeEmailDelivery.countDocuments()).toBe(2);
});
