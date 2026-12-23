import "../mealDevice";
import type { AiMemory } from "@htcoaching/contracts";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AssistantScreen } from "../../src/assistant/AssistantScreen";
import { fail, ok, pending } from "../fixtures";
import { renderTracking } from "../tracking";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
const mockOffline = jest.fn(() => false);
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => mockOffline() }));

const url = "/ai-memories/me";
const allow = "Cho phép trợ lý ghi nhớ";
const expiresAt = "2027-06-20T00:00:00.000Z";
const goal = { kind: "fitness_goal", value: "fat_loss", expiresAt } as const;
const none: AiMemory = { enabled: false, entries: [] };
const saved: AiMemory = { enabled: true, entries: [goal] };
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));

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

it("hiện ngay lựa chọn đang lưu, khóa bấm chồng và tải lại khi trí nhớ vừa bị tắt trên web", async () => {
  const slow = pending<Response>();
  let state: AiMemory = saved;
  const calls = await open(method => method === "GET" ? ok(state) : slow.promise);
  await press("Mục tiêu: Tăng cơ");
  await waitFor(() => expect(screen.getByLabelText("Mục tiêu: Tăng cơ")).toBeChecked());
  expect(screen.getByLabelText("Mục tiêu: Giảm mỡ")).toBeDisabled();
  await press("Mục tiêu: Duy trì");
  state = { ...saved, enabled: false };
  await act(async () => slow.resolve(fail(409, "AI_MEMORY_DISABLED", "Trí nhớ AI đang tắt. Hãy bật lại rồi chọn.")));
  expect(await screen.findByText("Trí nhớ AI đang tắt. Hãy bật lại rồi chọn.")).toBeVisible();
  expect(await screen.findByText(/Đang tắt nên trợ lý không dùng/)).toBeVisible();
  expect(screen.getByLabelText("Mục tiêu: Giảm mỡ")).toBeChecked();
  expect(calls.map(([method]) => method)).toEqual(["GET", "PUT", "GET"]);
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
