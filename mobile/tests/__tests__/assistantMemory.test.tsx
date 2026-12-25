import "../mealDevice";
import type { AiMemory } from "@htcoaching/contracts";
import { notifyManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import { AssistantScreen } from "../../src/assistant/AssistantScreen";
import { fail, ok, pending } from "../fixtures";
import { renderTracking } from "../tracking";
import { restoreViewport, screenWidths, setViewport } from "../viewports";
import { tap as press, tapLocked } from "../tap";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
const mockFiles = { write: jest.fn(), remove: jest.fn() };
jest.mock("expo-file-system", () => ({
  Paths: { cache: { uri: "file:///cache/" } },
  File: class {
    exists = true;
    uri: string;
    constructor(folder: string | { uri: string }, name = "") { this.uri = typeof folder === "string" ? folder : folder.uri + name; }
    write = async (text: string) => mockFiles.write(this.uri, text);
    delete = () => mockFiles.remove(this.uri);
  },
}));
jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => {}) }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
const mockOffline = jest.fn(() => false);
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => mockOffline() }));

const url = "/ai-memories/me";
const allow = "Cho phép trợ lý ghi nhớ";
const expiresAt = "2027-06-20T00:00:00.000Z";
const goal = { kind: "fitness_goal", value: "fat_loss", expiresAt } as const;
const none: AiMemory = { enabled: false, entries: [] };
const saved: AiMemory = { enabled: true, entries: [goal] };

async function open(answer: (method: string, path: string, body: Record<string, unknown>) => Response | Promise<Response>) {
  const calls: [string, string, Record<string, unknown>][] = [];
  await renderTracking(<AssistantScreen />, (path, method, body) => {
    if (path === "/ai-chat-capabilities") return ok({ enabled: true, cost: 1, searchExtra: 4 });
    if (path === "/ai-conversations") return ok([]);
    calls.push([method, path, body]);
    return answer(method, path, body);
  });
  await press("Lịch sử");
  await press("Trí nhớ AI");
  expect(await screen.findByLabelText(allow)).toBeVisible();
  return calls;
}

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
  restoreViewport();
  mockOffline.mockReturnValue(false);
});

it.each(screenWidths)("khung %i, bật trí nhớ, chọn và bỏ chọn, quay lại lịch sử", async width => {
  setViewport(width);
  const calls = await open((method, path, body) => {
    if (method === "GET") return ok(none);
    if (path === url) return ok({ ...none, enabled: body.enabled });
    return ok(method === "DELETE" ? { enabled: true, entries: [] } : saved);
  });
  const chip = () => screen.getByLabelText("Mục tiêu: Giảm mỡ");
  expect(screen.getByLabelText(allow)).toHaveProp("value", false);
  expect(chip()).toBeDisabled();
  expect(screen.queryByLabelText("Xóa toàn bộ trí nhớ")).toBeNull();
  await fireEvent(screen.getByLabelText(allow), "valueChange", true);
  await waitFor(() => expect(chip()).toBeEnabled());
  await act(async () => setViewport(width, 1.3));
  await fireEvent.press(chip());
  await waitFor(() => expect(chip()).toBeChecked());
  await press("Bỏ chọn Mục tiêu");
  await waitFor(() => expect(chip()).not.toBeChecked());
  expect(calls).toEqual([
    ["GET", url, {}], ["PUT", url, { enabled: true }],
    ["PUT", url + "/fitness_goal", { value: "fat_loss" }], ["DELETE", url + "/fitness_goal", {}],
  ]);
  await press("Quay lại lịch sử");
  expect(await screen.findByLabelText("Cuộc trò chuyện mới")).toBeVisible();
}, 30_000);

it("tải bản sao về máy: tệp chữ tiếng Việt có hạn giữ, chia sẻ xong thì xóa tệp tạm", async () => {
  const [today, file] = ["24/12/2026", "file:///cache/Trí nhớ AI 24-12-2026.txt"];
  jest.useFakeTimers({ now: new Date("2026-12-24T03:00:00Z"), doNotFake: ["setTimeout", "setInterval", "setImmediate", "queueMicrotask", "nextTick"] });
  await open(() => ok({ enabled: false, entries: [goal, { kind: "training_environment", value: "gym", expiresAt: "2027-06-11T18:00:00.000Z" }] }));
  await press("Tải bản sao về máy");
  await waitFor(() => expect(mockFiles.remove).toHaveBeenCalledWith(file));
  expect(mockFiles.write).toHaveBeenCalledWith(file, "\uFEFF" + [
    "Trí nhớ AI của HT Assistant", "Tải ngày " + today, "", "Cho phép trợ lý ghi nhớ: Đang tắt", "",
    "Nơi tập: Phòng gym", "Giữ đến 12/06/2027", "", "Mục tiêu: Giảm mỡ", "Giữ đến 20/06/2027", "",
  ].join("\n"));
  expect(shareAsync).toHaveBeenCalledWith(file, expect.objectContaining({ mimeType: "text/plain", UTI: "public.plain-text" }));
});

it("không ghi được tệp hoặc máy không hỗ trợ thì báo rõ, mất mạng vẫn tải được", async () => {
  mockOffline.mockReturnValue(true);
  await open(() => ok({ enabled: true, entries: [] }));
  mockFiles.write.mockImplementationOnce(() => { throw new Error("ENOSPC: no space left"); });
  await press("Tải bản sao về máy");
  expect(await screen.findByText("Chưa tạo được bản sao. Hãy kiểm tra bộ nhớ máy rồi thử lại.")).toBeVisible();
  jest.mocked(isAvailableAsync).mockResolvedValueOnce(false);
  await press("Tải bản sao về máy");
  expect(await screen.findByText("Máy này chưa hỗ trợ lưu tệp.")).toBeVisible();
  await press("Tải bản sao về máy");
  await waitFor(() => expect(shareAsync).toHaveBeenCalledTimes(1));
  expect(mockFiles.write.mock.calls.at(-1)![1]).toContain("Đang bật\n\nChưa có lựa chọn nào được lưu.\n");
});

it("hiện ngay lựa chọn đang lưu, khóa bấm chồng và tải lại khi trí nhớ vừa bị tắt trên web", async () => {
  const slow = pending<Response>();
  let state: AiMemory = saved;
  const calls = await open(method => method === "GET" ? ok(state) : slow.promise);
  await press("Mục tiêu: Tăng cơ");
  await waitFor(() => expect(screen.getByLabelText("Mục tiêu: Tăng cơ")).toBeChecked());
  expect(screen.getByLabelText("Mục tiêu: Giảm mỡ")).toBeDisabled();
  await tapLocked("Mục tiêu: Duy trì");
  state = { ...saved, enabled: false };
  await act(async () => slow.resolve(fail(409, "AI_MEMORY_DISABLED", "Trí nhớ AI đang tắt. Hãy bật lại rồi chọn.")));
  expect(await screen.findByText("Trí nhớ AI đang tắt. Hãy bật lại rồi chọn.")).toBeVisible();
  expect(await screen.findByText(/Đang tắt nên trợ lý không dùng/)).toBeVisible();
  expect(screen.getByLabelText("Mục tiêu: Giảm mỡ")).toBeChecked();
  expect(calls.map(([method]) => method)).toEqual(["GET", "PUT", "GET"]);
});

it("bấm nhanh hai lần trước khi màn kịp khóa nút thì chỉ gửi một yêu cầu xóa hết", async () => {
  const slow = pending<Response>();
  const calls = await open(method => method === "GET" ? ok(saved) : slow.promise);
  await press("Xóa toàn bộ trí nhớ");
  const button = screen.getByLabelText("Xác nhận: Xóa hết");
  // Máy chậm: màn vẽ lại trễ nên nút còn sáng ở lần bấm thứ hai.
  notifyManager.setScheduler(done => setTimeout(done, 300));
  try {
    await fireEvent.press(button);
    await fireEvent.press(button);
    await act(async () => slow.resolve(ok(none)));
    expect(await screen.findByText("Đã xóa toàn bộ trí nhớ AI.")).toBeVisible();
  } finally {
    notifyManager.setScheduler(done => setTimeout(done, 0));
  }
  expect(calls.filter(([method]) => method === "DELETE")).toHaveLength(1);
});

it("hỏi lại trước khi xóa hết, lỗi thì giữ hộp thoại, xong thì tắt trí nhớ", async () => {
  const results = [fail(503, "TEMPORARY"), ok(none)];
  const calls = await open(method => method === "GET" ? ok(saved) : results.shift()!);
  await press("Xóa toàn bộ trí nhớ");
  await press("Giữ lại");
  expect(calls).toHaveLength(1);
  await press("Xóa toàn bộ trí nhớ");
  await press("Xác nhận: Xóa hết");
  await waitFor(() => expect(calls).toHaveLength(2));
  await waitFor(() => expect(screen.getByLabelText("Xác nhận: Xóa hết")).toBeEnabled());
  await press("Xác nhận: Xóa hết");
  expect(await screen.findByText("Đã xóa toàn bộ trí nhớ AI.")).toBeVisible();
  expect(screen.queryByLabelText("Xác nhận: Xóa hết")).toBeNull();
  expect(screen.getByLabelText(allow)).toHaveProp("value", false);
  expect(screen.queryByLabelText("Xóa toàn bộ trí nhớ")).toBeNull();
  expect(calls.slice(1)).toEqual([["DELETE", url, {}], ["DELETE", url, {}]]);
});

it("mất mạng thì chỉ xem, không đổi được", async () => {
  mockOffline.mockReturnValue(true);
  await open(() => ok(saved));
  expect(screen.getByText("Đang mất mạng. Hãy kết nối lại để thay đổi trí nhớ.")).toBeVisible();
  for (const label of [allow, "Mục tiêu: Tăng cơ", "Bỏ chọn Mục tiêu", "Xóa toàn bộ trí nhớ"]) {
    expect(screen.getByLabelText(label)).toBeDisabled();
  }
});
