import { expect, it, vi } from "vitest";
import { assistantConversationResponse, assistantFeedbackResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import ChatConversation from "../../../models/ChatConversation.js";
import ServiceUsageBucket from "../../../models/ServiceUsageBucket.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
async function talk() {
  vi.stubEnv("APP_AI_CHAT_ENABLED", "true");
  const conversation = await ChatConversation.create({
    userId: f.user.id, title: "Bữa tối",
    messages: [{ role: "user", content: "Ăn gì?" }, { role: "assistant", content: "Ăn cá" }, { role: "assistant", content: "Ăn gà" }],
  });
  const path = "/ai-conversations/" + conversation.id;
  const [question, fish, chicken] = conversation.messages.map(item => item.id);
  return {
    path, url: path + "/feedback", question, fish, chicken,
    rate: (feedback, messageId = fish) => f.send("post", path + "/feedback").send({ messageId, feedback }),
    saved: async () => (await ChatConversation.findById(conversation.id)).messages,
    resolve: () => ChatConversation.updateOne({ _id: conversation.id }, { $set: { "messages.1.feedbackReview.status": "resolved" } }),
  };
}

it("chỉ chủ hội thoại đánh giá được câu trả lời, từ chối tin của khách và dữ liệu lạ", async () => {
  const { url, rate, question, fish, saved } = await talk();
  await f.checkRoutes([["post", url]]);
  const other = await f.signIn((await createTestUser({ email: "another-rating@example.com" })).user);
  expect((await other("post", url).send({ messageId: fish, feedback: "down" })).status).toBe(404);
  expect((await rate("up", question)).status).toBe(404);
  expect((await rate("up", "c".repeat(24))).body.code).toBe("AI_MESSAGE_NOT_FOUND");
  for (const body of [{ messageId: fish }, { messageId: fish, feedback: "good" }, { messageId: fish, feedback: "up", role: "user" }, { messageId: "x", feedback: null }]) {
    expect((await f.send("post", url).send(body)).status).toBe(400);
  }
  vi.stubEnv("APP_AI_CHAT_ENABLED", undefined);
  expect((await rate("up")).status).toBe(403);
  expect((await saved()).map(item => item.feedback)).toEqual([null, null, null]);
});

it("đổi và bỏ đánh giá, câu chưa ổn vào hàng kiểm duyệt như web, không trừ lượt", async () => {
  const { rate, saved, resolve } = await talk();
  const review = async () => {
    const [, fish, chicken] = await saved();
    expect(chicken.feedback).toBeNull();
    return [fish.feedback, fish.feedbackReview.status];
  };
  expect(data(await rate("up"), assistantFeedbackResponse).feedback).toBe("up");
  expect(await review()).toEqual(["up", "none"]);
  expect((await Promise.all([rate("down"), rate("down")])).map(res => res.status)).toEqual([200, 200]);
  expect(await review()).toEqual(["down", "pending"]);
  await resolve();
  expect((await rate("down")).status).toBe(200);
  expect(await review()).toEqual(["down", "resolved"]);
  expect(data(await rate(null), assistantFeedbackResponse).feedback).toBeNull();
  expect(await review()).toEqual([null, "none"]);
  expect(await ServiceUsageBucket.countDocuments()).toBe(0);
});

it("mở lại hội thoại thấy đánh giá đã chọn, bản app cũ không nhận trường mới", async () => {
  const { path, rate } = await talk();
  await rate("up");
  const read = async header => {
    const request = f.send("get", path);
    return data(await (header ? request.set("X-App-Answer-Feedback", header) : request), assistantConversationResponse).messages;
  };
  expect((await read("1")).map(item => item.feedback)).toEqual([undefined, "up", null]);
  for (const header of [undefined, "0"]) {
    for (const item of await read(header)) expect(item).not.toHaveProperty("feedback");
  }
});
