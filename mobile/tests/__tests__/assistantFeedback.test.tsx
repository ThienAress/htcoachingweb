import "../mealDevice";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { AssistantScreen } from "../../src/assistant/AssistantScreen";
import { size } from "../../src/theme";
import { ok } from "../fixtures";
import { renderTracking } from "../tracking";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
jest.mock("../../src/assistant/choices", () => ({ readChoice: (choice: string) => choice === "agreed", saveChoice: jest.fn() }));
const mockOffline = jest.fn(() => false);
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => mockOffline() }));

const id = "a".repeat(24);
const [first, second] = ["b".repeat(24), "c".repeat(24)] as const;
const good = "Câu trả lời hữu ích";
const bad = "Câu trả lời chưa ổn";
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const reply = (messageId: string | undefined, text: string, feedback?: "up" | "down" | null) =>
  ({ role: "assistant", text, card: null, ...(messageId && { messageId, reported: feedback === "down" }), ...(feedback !== undefined && { feedback }) });

type Answer = Response | Promise<Response>;
async function openSaved(messages: object[], rate: (body: Record<string, unknown>) => Answer = body => ok(body)) {
  const sent: Record<string, unknown>[] = [];
  const tracking = await renderTracking(<AssistantScreen />, (path, method, body) => {
    if (path === "/ai-chat-capabilities") return ok({ enabled: true, cost: 1, searchExtra: 4 });
    if (path === "/ai-conversations") return ok([{ id, title: "Bữa tối", updatedAt: "2026-12-24T05:00:00.000Z" }]);
    if (path === "/ai-conversations/" + id) return ok({ id, title: "Bữa tối", messages });
    if (path === "/ai-conversations/" + id + "/feedback" && method === "POST") {
      sent.push(body);
      return rate(body);
    }
  });
  await press("Lịch sử");
  await press("Mở cuộc trò chuyện Bữa tối");
  await screen.findByText("Ăn cá");
  return { sent, ...tracking };
}

afterEach(() => { mockOffline.mockReturnValue(false); });

it("đổi ý thì gửi lựa chọn mới, bấm lại nút đang chọn thì bỏ đánh giá", async () => {
  const { sent } = await openSaved([reply(first, "Ăn cá", null)]);
  await press(good);
  expect(await screen.findByText("Cảm ơn bạn đã đánh giá.")).toBeVisible();
  expect(screen.getByLabelText(good)).toBeSelected();
  await press(bad);
  expect(await screen.findByText("Đã ghi nhận câu trả lời chưa ổn.")).toBeVisible();
  expect(screen.getByLabelText(good)).not.toBeSelected();
  await press(bad);
  await waitFor(() => expect(screen.getByLabelText(bad)).not.toBeSelected());
  expect(screen.queryByText(/Đã ghi nhận|Cảm ơn/)).toBeNull();
  expect(sent).toEqual(["up", "down", null].map(feedback => ({ messageId: first, feedback })));
  expect(StyleSheet.flatten(screen.getByLabelText(good).props.style)).toMatchObject({ width: size.touch, height: size.touch });
});

it("mở lại hội thoại thấy đánh giá cũ, chỉ đổi đúng câu trả lời được bấm", async () => {
  const { sent } = await openSaved([
    { role: "user", text: "Ăn gì?", card: null }, reply(first, "Ăn cá", "down"), reply(second, "Ăn gà", null), reply(undefined, "Tin chưa có mã"),
  ]);
  expect(screen.getAllByLabelText(good)).toHaveLength(2);
  expect(screen.getAllByLabelText(bad)[0]).toBeSelected();
  await fireEvent.press(screen.getAllByLabelText(good)[1]!);
  expect(await screen.findByText("Cảm ơn bạn đã đánh giá.")).toBeVisible();
  expect(screen.getByText("Đã ghi nhận câu trả lời chưa ổn.")).toBeVisible();
  expect(sent).toEqual([{ messageId: second, feedback: "up" }]);
});

it("bấm liền hai nút chỉ gửi một lần, chưa lưu xong thì chưa báo đã ghi nhận", async () => {
  let finish = (_: Response) => {};
  const { sent } = await openSaved([reply(first, "Ăn cá", null)], () => new Promise(resolve => { finish = resolve; }));
  await act(async () => {
    await Promise.all([fireEvent.press(screen.getByLabelText(good)), fireEvent.press(screen.getByLabelText(bad))]);
  });
  expect(sent).toHaveLength(1);
  expect(screen.getByLabelText(good)).toBeDisabled();
  expect(screen.queryByText("Cảm ơn bạn đã đánh giá.")).toBeNull();
  await act(async () => { finish(await ok({ messageId: first, feedback: "up" })); });
  expect(await screen.findByText("Cảm ơn bạn đã đánh giá.")).toBeVisible();
});

it("mất mạng thì không bấm được nút đánh giá", async () => {
  mockOffline.mockReturnValue(true);
  const { sent } = await openSaved([reply(first, "Ăn cá", null)]);
  expect(screen.getByLabelText(good)).toBeDisabled();
  await press(bad);
  expect(sent).toEqual([]);
});
