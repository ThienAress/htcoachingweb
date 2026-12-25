import "../mealDevice";
import { notifyManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AssistantScreen } from "../../src/assistant/AssistantScreen";
import { fail, ok, pending } from "../fixtures";
import { tap as press, tapLocked } from "../tap";
import { renderTracking } from "../tracking";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
const mockOffline = jest.fn(() => false);
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => mockOffline() }));

const url = "/ai-conversations";
const removed = () => ok({ removed: true });
const talk = (letter: string, title: string) => ({ id: letter.repeat(24), title, updatedAt: "2026-12-24T05:00:00.000Z" });
const warmUp = talk("a", "Khởi động trước buổi tập");
const dinner = talk("b", "Ăn gì sau khi tập tối");
const pho = talk("c", "Calo của một tô phở bò");
const eraseAll = "Xóa tất cả cuộc trò chuyện";
const label = (item: typeof pho) => "Xóa cuộc trò chuyện " + item.title;
const openLabel = (item: typeof pho) => "Mở cuộc trò chuyện " + item.title;

async function open(list: () => Response, erase: (path: string) => Response | Promise<Response> = removed) {
  const calls: string[] = [];
  await renderTracking(<AssistantScreen />, (path, method) => {
    if (path === "/ai-chat-capabilities") return ok({ enabled: true, cost: 1, searchExtra: 4 });
    calls.push(method + " " + path);
    if (method === "DELETE") return erase(path);
    if (path === url) return list();
    return ok({ id: path.split("/").at(-1), title: "x", messages: [{ role: "assistant", text: "Nội dung cũ", card: null }] });
  });
  await press("Lịch sử");
  return calls;
}

afterEach(() => {
  notifyManager.setScheduler(done => setTimeout(done, 0));
  restoreViewport();
  mockOffline.mockReturnValue(false);
});

it.each(screenWidths)("khung %i, hỏi lại rồi xóa từng cuộc và xóa tất cả", async width => {
  setViewport(width, 1.3);
  const calls = await open(() => ok([warmUp, dinner, pho]));
  await press(label(warmUp));
  expect(screen.getByText(/^Nội dung sẽ mất trên app và web/)).toBeVisible();
  await press("Giữ lại");
  expect(calls).toEqual(["GET " + url]);

  await press(label(warmUp));
  await press("Xác nhận: Xóa");
  await waitFor(() => expect(screen.queryByLabelText(openLabel(warmUp))).toBeNull());
  expect(screen.queryByText("Xóa cuộc trò chuyện này?")).toBeNull();
  expect(screen.getByLabelText(openLabel(dinner))).toBeVisible();

  await press(eraseAll);
  expect(screen.getByText(/^Cả 2 cuộc trò chuyện sẽ mất trên app và web/)).toBeVisible();
  await press("Xác nhận: Xóa tất cả");
  expect(await screen.findByText("Đã xóa tất cả cuộc trò chuyện.")).toBeVisible();
  expect(screen.getByText("Bạn chưa có cuộc trò chuyện nào.")).toBeVisible();
  expect(screen.queryByLabelText(eraseAll)).toBeNull();
  expect(calls).toEqual(["GET " + url, "DELETE " + url + "/" + warmUp.id, "DELETE " + url]);
}, 30_000);

it("khóa hộp hỏi lại khi đang xóa, báo khi trợ lý còn trả lời và coi cuộc đã mất là xóa xong", async () => {
  const slow = pending<Response>();
  let answer: Response | Promise<Response> = slow.promise;
  const calls = await open(() => ok([warmUp, dinner]), () => answer);
  await press(label(dinner));
  await press("Xác nhận: Xóa");
  await tapLocked("Xác nhận: Xóa");
  await tapLocked("Giữ lại");
  expect(calls.filter(call => call.startsWith("DELETE"))).toHaveLength(1);
  await act(async () => slow.resolve(fail(409, "AI_CHAT_BUSY", "Trợ lý đang trả lời. Hãy đợi trả lời xong rồi xóa.")));
  expect(await screen.findByText("Trợ lý đang trả lời. Hãy đợi trả lời xong rồi xóa.")).toBeVisible();

  answer = fail(404, "AI_CONVERSATION_NOT_FOUND");
  await press("Xác nhận: Xóa");
  await waitFor(() => expect(screen.queryByLabelText(openLabel(dinner))).toBeNull());
  expect(screen.getByLabelText(openLabel(warmUp))).toBeVisible();
  // Một cuộc thì nút thùng rác là đủ.
  expect(screen.queryByLabelText(eraseAll)).toBeNull();
});

it("bấm nhanh hai lần trước khi màn kịp khóa nút thì chỉ gửi một yêu cầu xóa", async () => {
  const slow = pending<Response>();
  const calls = await open(() => ok([warmUp, dinner]), () => slow.promise);
  await press(label(dinner));
  const button = screen.getByLabelText("Xác nhận: Xóa");
  // Máy chậm: màn vẽ lại trễ nên nút còn sáng ở lần bấm thứ hai.
  notifyManager.setScheduler(done => setTimeout(done, 300));
  await fireEvent.press(button);
  await fireEvent.press(button);
  await tapLocked("Giữ lại");
  await act(async () => slow.resolve(removed()));
  await waitFor(() => expect(screen.queryByLabelText(openLabel(dinner))).toBeNull());
  expect(calls.filter(call => call.startsWith("DELETE"))).toEqual(["DELETE " + url + "/" + dinner.id]);
});

it("xóa cuộc đang mở thì quay lại là cuộc mới, xóa cuộc khác thì giữ nguyên", async () => {
  const calls = await open(() => ok([warmUp, dinner]));
  await press(openLabel(warmUp));
  expect(await screen.findByText("Nội dung cũ")).toBeVisible();
  await press("Lịch sử");
  await press(label(dinner));
  await press("Xác nhận: Xóa");
  await waitFor(() => expect(screen.queryByLabelText(openLabel(dinner))).toBeNull());
  await press("Quay lại");
  expect(await screen.findByText("Nội dung cũ")).toBeVisible();

  await press("Lịch sử");
  await press(label(warmUp));
  await press("Xác nhận: Xóa");
  await waitFor(() => expect(screen.queryByLabelText(openLabel(warmUp))).toBeNull());
  await press("Quay lại");
  expect(await screen.findByText("Bạn muốn hỏi gì?")).toBeVisible();
  expect(calls.filter(call => call === "GET " + url + "/" + warmUp.id)).toHaveLength(2);
});

it("danh sách đầy thì tải lại để hiện cuộc cũ hơn và nói rõ sẽ xóa cả cuộc không hiện ở đây", async () => {
  const many = Array.from({ length: 30 }, (_, index) => ({ ...pho, id: String(index).padStart(24, "0"), title: "Cuộc " + index }));
  const older = talk("d", "Cuộc cũ hơn");
  let list = many;
  await open(() => ok(list));
  await press(eraseAll);
  expect(screen.getByText(/^Mọi cuộc trò chuyện, kể cả cuộc cũ không hiện ở đây, sẽ mất/)).toBeVisible();
  await press("Giữ lại");
  list = [...many.slice(1), older];
  await press("Xóa cuộc trò chuyện Cuộc 0");
  await press("Xác nhận: Xóa");
  expect(await screen.findByLabelText(openLabel(older))).toBeVisible();
});

it("mất mạng thì vẫn xem được danh sách nhưng khóa mọi nút xóa và nói rõ lý do", async () => {
  mockOffline.mockReturnValue(true);
  await open(() => ok([warmUp, dinner]));
  expect(await screen.findByText("Đang mất mạng. Hãy kết nối lại để xóa cuộc trò chuyện.")).toBeVisible();
  expect(screen.getByLabelText(label(warmUp))).toBeDisabled();
  expect(screen.getByLabelText(eraseAll)).toBeDisabled();
  expect(screen.getByLabelText(openLabel(warmUp))).toBeEnabled();
});
