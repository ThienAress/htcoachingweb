import { beforeEach, expect, it, vi } from "vitest";
import { assistantListResponse, assistantRemovedResponse, errorEnvelope } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import ChatConversation from "../../../models/ChatConversation.js";
import { clearOwnedConversations, STREAM_STALE_MS } from "../../../services/ai/ownedConversations.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const url = "/ai-conversations";
const start = (title, extra) => ChatConversation.create({
  userId: f.user.id, title, messages: [{ role: "user", content: "Ăn gì trước buổi tập?" }], ...extra,
});
const answering = (age = 0) => ({ activeStreamId: "stream", activeStreamStartedAt: new Date(Date.now() - age) });
const remove = (id, send = f.send) => send("delete", url + "/" + id);
const clear = (send = f.send) => send("delete", url);
const titles = async (send = f.send) =>
  data(await send("get", url), assistantListResponse).map(item => item.title).sort();
const refused = (response, status, code) => {
  expect(response.status).toBe(status);
  expect(errorEnvelope.parse(response.body).code).toBe(code);
};

beforeEach(() => vi.stubEnv("APP_AI_CHAT_ENABLED", "true"));

it("chặn khách chưa đăng nhập, phiên cookie, trường thừa, mã sai và khi trợ lý tắt", async () => {
  const item = await start("Khởi động");
  await f.checkRoutes([["delete", url], ["delete", url + "/" + item.id]]);
  refused(await remove("abc"), 400, "VALIDATION_FAILED");
  expect((await clear().send({ all: true })).status).toBe(400);
  vi.stubEnv("APP_AI_CHAT_ENABLED", undefined);
  refused(await remove(item.id), 403, "APP_AI_CHAT_DISABLED");
  refused(await clear(), 403, "APP_AI_CHAT_DISABLED");
  vi.stubEnv("APP_AI_CHAT_ENABLED", "true");
  await f.user.constructor.updateOne({ _id: f.user.id }, { role: "trainer" });
  refused(await clear(), 403, "APP_AI_CHAT_DISABLED");
  expect(await ChatConversation.countDocuments()).toBe(1);
});

it("chỉ xóa cuộc trò chuyện của chính mình, từng cuộc hoặc tất cả", async () => {
  const first = await start("Khởi động");
  await start("Bữa sau tập");
  const { user } = await createTestUser({ email: "other-remove@example.com" });
  const theirs = await start("Của người khác", { userId: user.id });
  const send = await f.signIn(user);

  refused(await remove(theirs.id), 404, "AI_CONVERSATION_NOT_FOUND");
  refused(await remove(first.id, send), 404, "AI_CONVERSATION_NOT_FOUND");
  expect(data(await remove(first.id), assistantRemovedResponse)).toEqual({ removed: true });
  refused(await remove(first.id), 404, "AI_CONVERSATION_NOT_FOUND");
  expect(await titles()).toEqual(["Bữa sau tập"]);

  data(await clear(), assistantRemovedResponse);
  data(await clear(), assistantRemovedResponse);
  expect(await titles()).toEqual([]);
  expect(await titles(send)).toEqual(["Của người khác"]);
});

it("không xóa khi trợ lý đang trả lời, nhưng xóa được cuộc bị treo từ lần máy chủ dừng đột ngột", async () => {
  const busy = await start("Đang trả lời", answering());
  const stuck = await start("Bị treo", answering(STREAM_STALE_MS + 1000));
  await start("Đã xong", { activeStreamId: "" });
  const refusal = await remove(busy.id);
  refused(refusal, 409, "AI_CHAT_BUSY");
  expect(refusal.body.message).toBe("Trợ lý đang trả lời. Hãy đợi trả lời xong rồi xóa.");
  refused(await clear(), 409, "AI_CHAT_BUSY");
  expect(await titles()).toEqual(["Bị treo", "Đang trả lời", "Đã xong"]);

  data(await remove(stuck.id), assistantRemovedResponse);
  await ChatConversation.updateOne({ _id: busy.id }, answering(STREAM_STALE_MS + 1000));
  data(await clear(), assistantRemovedResponse);
  expect(await titles()).toEqual([]);

  // Dấu cũ không có giờ bắt đầu thì chưa biết đã dừng hay chưa.
  await start("Không rõ giờ", { activeStreamId: "stream" });
  expect(await clearOwnedConversations(f.user.id)).toBe("busy");
});
