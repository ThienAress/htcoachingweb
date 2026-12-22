import { expect, it, vi } from "vitest";
import { assistantConversationResponse, assistantReportResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import ChatConversation from "../../../models/ChatConversation.js";
import ServiceUsageBucket from "../../../models/ServiceUsageBucket.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();

it("chỉ chủ hội thoại báo cáo được câu trả lời và không mở lại báo cáo đã xử lý", async () => {
  const conversation = await ChatConversation.create({
    userId: f.user.id, title: "Lịch tập",
    messages: [{ role: "user", content: "Chào" }, { role: "assistant", content: "Xin chào" }],
  });
  const path = "/ai-conversations/" + conversation.id;
  const url = path + "/reports";
  const messageId = conversation.messages[1].id;
  const report = () => f.send("post", url).send({ messageId });
  const read = async () => data(await f.send("get", path), assistantConversationResponse);
  const status = async () => (await ChatConversation.findById(conversation.id)).messages[1].feedbackReview.status;
  await f.checkRoutes([["post", url]]);
  vi.stubEnv("APP_AI_CHAT_ENABLED", undefined);
  expect((await report()).status).toBe(403);
  vi.stubEnv("APP_AI_CHAT_ENABLED", "true");
  const other = await f.signIn((await createTestUser({ email: "another-report@example.com" })).user);
  expect((await other("post", url).send({ messageId })).status).toBe(404);
  expect((await f.send("post", url).send({ messageId: conversation.messages[0].id })).status).toBe(404);
  expect((await f.send("post", url).send({ messageId, feedback: "up" })).status).toBe(400);
  expect((await read()).messages[1]).toMatchObject({ messageId, reported: false });
  for (const result of await Promise.all([report(), report()])) {
    expect(data(result, assistantReportResponse)).toEqual({ reported: true });
  }
  expect(await status()).toBe("pending");
  expect((await read()).messages[1]).toMatchObject({ messageId, reported: true });
  await ChatConversation.updateOne({ _id: conversation.id }, { $set: { "messages.1.feedbackReview.status": "resolved" } });
  expect((await report()).status).toBe(200);
  expect(await status()).toBe("resolved");
  expect(await ServiceUsageBucket.countDocuments()).toBe(0);
});
