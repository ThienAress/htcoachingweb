import "../mealDevice";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { randomUUID } from "node:crypto";
import { TextDecoder as Decoder } from "node:util";
import { restoreViewport, screenWidths, setViewport } from "../viewports";
import Today from "../../app/index";
import { AssistantScreen } from "../../src/assistant/AssistantScreen";
import { AuthGate } from "../../src/auth/AuthGate";
import { inbox, member, today } from "../customerFixtures";
import { fail, ok, pending, tokens } from "../fixtures";
import { renderTracking } from "../tracking";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
// Mỗi test bắt đầu như máy chưa lưu lựa chọn nào. Phần ghi nhớ nằm ở assistantChoices.test.tsx.
jest.mock("../../src/assistant/choices", () => ({ readChoice: () => false, saveChoice: jest.fn() }));
const mockOffline = jest.fn(() => false);
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => mockOffline() }));

const id = "a".repeat(24);
const enabled = { enabled: true, cost: 1, searchExtra: 4 };
const message = "Tin nhắn cho trợ lý";
const consent = "Đồng ý xử lý dữ liệu và trò chuyện";
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const fill = async (text: string) => fireEvent.changeText(await screen.findByLabelText(message), text);
const start = { type: "conversation", conversationId: id };
const done = { type: "done", conversationId: id, duplicate: false };
const answer = { type: "text", content: "Ăn đủ đạm 🥚" };
const guide = { type: "text", content: "## Khởi động\n- **Lớp 1:** đi bộ nhanh" };
const card = { kind: "exercise", title: "Bài tập", rows: [{ label: "Squat", detail: "Giữ lưng thẳng" }] };

function stream(...events: object[]) {
  const bytes = Buffer.from(events.map(event => "data: " + JSON.stringify(event) + "\r\n\r\n").join(""));
  let offset = 0;
  const reader = {
    read: async () => {
      if (offset >= bytes.length) return { done: true };
      const value = bytes.subarray(offset, offset + 3);
      offset += value.length;
      return { done: false, value };
    },
    releaseLock: jest.fn(),
    cancel: jest.fn(async () => undefined),
  };
  return {
    ok: true, status: 200, headers: { get: () => "text/event-stream; charset=utf-8" },
    body: { getReader: () => reader },
  } as unknown as Response;
}

beforeAll(() => {
  if (typeof TextDecoder === "undefined") Object.assign(globalThis, { TextDecoder: Decoder });
});
afterEach(() => {
  restoreViewport();
  mockOffline.mockReturnValue(false);
  jest.clearAllMocks();
});

it.each([true, false])("lối vào ở Hôm nay theo cờ phiên %s", async assistantEnabled => {
  const { session, fetchImpl } = member();
  jest.mocked(session.checkins.capabilities).mockResolvedValue({
    customerMode: true, coachMode: false, canDelete: false, checkinEnabled: false, assistantEnabled,
  });
  fetchImpl.mockImplementation((url: string) => ok(url.includes("/today/") ? today : inbox));
  await render(<AuthGate session={session}><Today /></AuthGate>);
  expect(await screen.findByText("Deadlift")).toBeVisible();
  const label = "Trò chuyện với HT Assistant";
  if (assistantEnabled) {
    await press(label);
    expect(router.push).toHaveBeenCalledWith("/assistant");
  } else expect(screen.queryByLabelText(label)).toBeNull();
}, 30_000);

it("mở màn có chờ, thử lại và cờ tắt chặn nhập", async () => {
  const initial = pending<Response>();
  const load = jest.fn().mockReturnValueOnce(initial.promise).mockResolvedValueOnce(ok({ enabled: false }));
  await renderTracking(<AssistantScreen />, () => load());
  expect(await screen.findByText("Đang kiểm tra quyền trò chuyện…")).toBeVisible();
  initial.resolve(fail(503, "TEMPORARY"));
  await press("Thử lại");
  expect(await screen.findByText(/chưa bật cho tài khoản/)).toBeVisible();
  expect(screen.queryByLabelText(message)).toBeNull();
});

it.each(screenWidths)("khung %i, hỏi và nhận thẻ kèm chữ khi dữ liệu UTF-8 bị chia nhỏ", async width => {
  setViewport(width);
  const send = jest.fn(() => stream(
    { type: "quota", remaining: 9 }, start, { type: "tool_start" }, { type: "tool_result" },
    { type: "ui_card", card }, answer, done,
  ));
  await renderTracking(<AssistantScreen />, path => path === "/ai-chat-capabilities" ? ok(enabled) : send());
  expect(await screen.findByText("Bạn muốn hỏi gì?")).toBeVisible();
  expect(screen.queryByLabelText(message)).toBeNull();
  await press(consent);
  expect(screen.queryByLabelText("Gửi")).toBeNull();
  const smartSearch = screen.getByLabelText("Tìm kiếm thông minh");
  expect(smartSearch.props.hitSlop).toBeGreaterThanOrEqual(10);
  expect(smartSearch.parent).toHaveStyle({ minHeight: 48 });
  await fireEvent(smartSearch, "valueChange", true);
  await fill("Gợi ý bài tập");
  await act(async () => setViewport(width, 1.3));
  expect(screen.getByLabelText(message)).toHaveDisplayValue("Gợi ý bài tập");
  expect(screen.getByLabelText("Gửi")).toHaveStyle({ width: 48, height: 48 });
  await press("Gửi");
  expect(await screen.findByText("Squat")).toBeVisible();
  expect(screen.getByText(answer.content)).toBeVisible();
  expect(screen.getByText(/5 lượt mỗi câu hỏi.*9 lượt/)).toBeVisible();
  expect(send).toHaveBeenCalledTimes(1);
}, 30_000);

it("mất mạng chặn gửi, lịch sử rỗng có lối tạo hội thoại", async () => {
  mockOffline.mockReturnValue(true);
  await renderTracking(<AssistantScreen />, path => ok(path === "/ai-conversations" ? [] : enabled));
  await press(consent);
  await fill("Tin thử");
  expect(screen.getByText(/Đang mất mạng/)).toBeVisible();
  expect(screen.getByLabelText("Gửi")).toBeDisabled();
  await press("Lịch sử");
  expect(await screen.findByText(/chưa có cuộc trò chuyện/)).toBeVisible();
  await press("Cuộc trò chuyện mới");
  expect(await screen.findByLabelText(consent)).toBeVisible();
});

it("đọc lịch sử, thử lại chi tiết và hiển thị thẻ dạng chữ", async () => {
  const title = "Gợi ý sức mạnh";
  const fallback = { kind: "text", title: "HT Assistant", rows: [{ label: "Bản chữ", detail: "Hãy hỏi lại." }] };
  const read = jest.fn().mockResolvedValueOnce(fail(503, "TEMPORARY")).mockResolvedValueOnce(ok({
    id, title, messages: [{ role: "assistant", text: "", card: fallback }],
  }));
  await renderTracking(<AssistantScreen />, path => {
    if (path === "/ai-chat-capabilities") return ok(enabled);
    if (path === "/ai-conversations") return ok([{ id, title, updatedAt: "2026-12-01T12:00:00.000Z" }]);
    if (path === "/ai-conversations/" + id) return read();
  });
  await press("Lịch sử");
  await press("Mở cuộc trò chuyện " + title);
  await press("Thử lại");
  expect(await screen.findByText("Bản chữ Hãy hỏi lại.")).toBeVisible();
});

it("hết lượt giữ lại câu hỏi cho khách sửa, không gợi ý giao dịch", async () => {
  const notice = "Bạn đã dùng hết lượt hỏi hiện tại.";
  await renderTracking(<AssistantScreen />, path =>
    path === "/ai-messages" ? fail(429, "AI_RATE_LIMITED", notice) : ok(enabled));
  await press(consent);
  await fill("Lịch tập ngày mai");
  await press("Gửi");
  expect(await screen.findByText(notice)).toBeVisible();
  expect(screen.getByLabelText(message).props.value).toBe("Lịch tập ngày mai");
  expect(screen.queryByText(/mua|nạp|credit|https?:/i)).toBeNull();
});

it("chỉ dẫn kiểm tra lịch sử khi máy chủ chưa thể xác nhận hoàn tác", async () => {
  const error = { type: "error", conversationId: id, retryable: false };
  await renderTracking(<AssistantScreen />, path =>
    path === "/ai-messages" ? stream(start, error) : ok(enabled));
  await press(consent);
  await fill("Lịch tập ngày mai");
  await press("Gửi");
  expect(await screen.findByText(/kiểm tra lịch sử/)).toBeVisible();
  expect(screen.queryByLabelText("Gửi lại")).toBeNull();
});

it("báo câu trả lời chưa ổn ngay trong app, thử lại bằng mã tin và không gửi kèm nội dung", async () => {
  const messageId = "b".repeat(24);
  const rate = jest.fn().mockReturnValueOnce(fail(503, "TEMPORARY"))
    .mockReturnValueOnce(ok({ messageId, feedback: "down" }));
  await renderTracking(<AssistantScreen />, (path, method, body) => {
    if (path === "/ai-chat-capabilities") return ok(enabled);
    if (path === "/ai-messages") return stream(start, answer, { ...done, messageId });
    if (path === "/ai-conversations/" + id + "/feedback") return rate(method, body);
  });
  const button = "Câu trả lời chưa ổn";
  await press(consent);
  await fill("Gợi ý bữa ăn");
  await press("Gửi");
  await press(button);
  expect(await screen.findByText(/Chưa lưu được đánh giá/)).toBeVisible();
  expect(screen.getByLabelText(button)).not.toBeSelected();
  await press(button);
  expect(await screen.findByText("Đã ghi nhận câu trả lời chưa ổn.")).toBeVisible();
  expect(screen.queryByText(/Chưa lưu được đánh giá/)).toBeNull();
  const sent = ["POST", { messageId, feedback: "down" }];
  expect(rate.mock.calls).toEqual([sent, sent]);
});

it("câu trả lời có đầu mục riêng và không lộ dấu định dạng", async () => {
  await renderTracking(<AssistantScreen />, path => path === "/ai-messages" ? stream(start, guide, done) : ok(enabled));
  await press(consent);
  await fill("Khởi động thế nào?");
  await press("Gửi");
  expect(await screen.findByRole("header", { name: "Khởi động" })).toBeVisible();
  expect(screen.getByText("Lớp 1: đi bộ nhanh")).toBeVisible();
  expect(screen.queryByText(/[*#]/)).toBeNull();
});

it("dòng nhắc dưới ô nhập dẫn khách tới bác sĩ, không bảo hỏi HLV về đau hay bệnh", async () => {
  await renderTracking(<AssistantScreen />, () => ok(enabled));
  await press(consent);
  expect(screen.getByText(/^Trợ lý có thể sai/)).toHaveTextContent("Trợ lý có thể sai. Đau hoặc có bệnh, hãy gặp bác sĩ.");
});

it("dừng phản hồi và bỏ qua tin đến muộn", async () => {
  const late = pending<Response>();
  const fetchImpl = await renderTracking(<AssistantScreen />, path =>
    path === "/ai-messages" ? late.promise : ok(enabled));
  await press(consent);
  await fill("Xin chào");
  await press("Gửi");
  expect(screen.getByLabelText("Đang trả lời…")).toBeVisible();
  const signal = fetchImpl.mock.calls.at(-1)?.[1].signal;
  expect(screen.getByLabelText("Lịch sử")).toBeDisabled();
  await press("Dừng");
  expect(signal.aborted).toBe(true);
  await act(async () => { late.resolve(stream(start, answer, done)); });
  expect(await screen.findByText("Đã dừng phản hồi.")).toBeVisible();
  expect(screen.queryByText(answer.content)).toBeNull();
});

it("thử lại cùng mã sau đứt luồng, đối chiếu bản lưu khi máy chủ đã nhận", async () => {
  const send = jest.fn().mockReturnValueOnce(stream(start)).mockReturnValueOnce(stream({ ...done, duplicate: true }));
  const fetchImpl = await renderTracking(<AssistantScreen />, path => {
    if (path === "/ai-chat-capabilities") return ok(enabled);
    if (path === "/ai-messages") return send();
    return ok({ id, title: "Khôi phục", messages: [{ role: "assistant", text: "Kết quả đã lưu", card: null }] });
  });
  await press(consent);
  await fill("Xin chào");
  await press("Gửi");
  await press("Gửi lại");
  expect(await screen.findByText("Kết quả đã lưu")).toBeVisible();
  const bodies = fetchImpl.mock.calls.filter(([url]) => url.endsWith("/ai-messages")).map(([, init]) => init.body);
  expect(bodies).toHaveLength(2);
  expect(bodies[1]).toBe(bodies[0]);
});

it("làm mới Bearer một lần trước SSE và giữ khóa yêu cầu, chặn khung lạ", async () => {
  const { session, fetchImpl } = member();
  await session.restore();
  const body = { message: "Chào", requestId: randomUUID(), webSearch: false, providerDataUseAccepted: true as const };
  fetchImpl.mockResolvedValueOnce(fail(401, "EXPIRED")).mockResolvedValueOnce(ok(tokens(2)))
    .mockResolvedValueOnce(stream(start, answer, done));
  const signal = new AbortController().signal;
  const receive = jest.fn();
  await expect(session.assistant.send(body, signal, receive)).resolves.toEqual(done);
  expect(receive).toHaveBeenCalledWith(answer);
  expect(fetchImpl.mock.calls.at(-1)?.[1]).toMatchObject({
    method: "POST", credentials: "omit", redirect: "error",
    headers: { Authorization: "Bearer a2", Accept: "text/event-stream" },
  });
  expect(fetchImpl.mock.calls.at(-1)?.[1].body).toBe(fetchImpl.mock.calls.at(-3)?.[1].body);
  fetchImpl.mockResolvedValueOnce(stream({ ...answer, private: true }));
  await expect(session.assistant.send(body, signal, receive)).rejects.toThrow("gián đoạn");
});
