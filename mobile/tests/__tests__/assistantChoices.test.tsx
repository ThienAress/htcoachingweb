import "../mealDevice";
import { fireEvent, screen } from "@testing-library/react-native";
import { AssistantScreen } from "../../src/assistant/AssistantScreen";
import { readChoice, saveChoice } from "../../src/assistant/choices";
import { fail, ok } from "../fixtures";
import { renderTracking } from "../tracking";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => false }));
const mockFiles = new Set<string>();
const mockFailure = { on: false };
jest.mock("expo-file-system", () => ({
  Paths: { document: "file:///app/" },
  File: class {
    path: string;
    constructor(folder: string, name: string) {
      if (mockFailure.on) throw new Error("Không mở được bộ nhớ");
      this.path = folder + name;
    }
    get exists() { return mockFiles.has(this.path); }
    create() { mockFiles.add(this.path); }
    delete() { mockFiles.delete(this.path); }
  },
}));

const consent = "Đồng ý xử lý dữ liệu và trò chuyện";
const search = "Tìm kiếm thông minh";
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
async function open() {
  const sent: Record<string, unknown>[] = [];
  await renderTracking(<AssistantScreen />, (path, method, body) => {
    if (path === "/ai-chat-capabilities") return ok({ enabled: true, cost: 1, searchExtra: 4 });
    if (path === "/ai-conversations") return ok([]);
    sent.push(body);
    return fail(429, "AI_RATE_LIMITED");
  });
  await screen.findByText("Bạn muốn hỏi gì?");
  return { sent };
}
async function ask(text: string) {
  await fireEvent.changeText(screen.getByLabelText("Tin nhắn cho trợ lý"), text);
  await press("Gửi");
  await screen.findByDisplayValue(text);
}

beforeEach(() => { mockFiles.clear(); mockFailure.on = false; });

it("chỉ hỏi đồng ý một lần, cuộc trò chuyện mới và lần mở sau vào thẳng ô nhập", async () => {
  await open();
  expect(screen.getByText(/chỉ cần đồng ý một lần/)).toBeVisible();
  await press(consent);
  await press("Lịch sử");
  await press("Cuộc trò chuyện mới");
  expect(await screen.findByLabelText("Tin nhắn cho trợ lý")).toBeVisible();
  expect(screen.queryByLabelText(consent)).toBeNull();
  await screen.unmount();
  await open();
  expect(screen.getByLabelText("Tin nhắn cho trợ lý")).toBeVisible();
  expect(screen.queryByLabelText(consent)).toBeNull();
});

it("tìm kiếm thông minh bật sẵn, nói rõ số lượt được hoàn và nhớ khi khách tắt", async () => {
  const { sent } = await open();
  await press(consent);
  expect(screen.getByLabelText(search).props.value).toBe(true);
  expect(screen.getByText("5 lượt mỗi câu hỏi, hoàn 4 nếu không cần tra cứu")).toBeVisible();
  await ask("Protein là gì?");
  await fireEvent(screen.getByLabelText(search), "valueChange", false);
  expect(screen.getByText("1 lượt mỗi câu hỏi")).toBeVisible();
  await ask("Protein là gì");
  expect(sent.map(body => body.webSearch)).toEqual([true, false]);
  await screen.unmount();
  await open();
  expect(screen.getByLabelText(search).props.value).toBe(false);
  await fireEvent(screen.getByLabelText(search), "valueChange", true);
  expect([...mockFiles].filter(name => name.includes("tat-tra-cuu"))).toEqual([]);
});

it("tài khoản khác trên cùng máy vẫn được hỏi riêng", () => {
  saveChoice("agreed", "a", true);
  expect(readChoice("agreed", "a")).toBe(true);
  expect(readChoice("agreed", "b")).toBe(false);
  expect(readChoice("searchOff", "a")).toBe(false);
});

it("không đọc được bộ nhớ thì hỏi lại chứ không tự coi là đã đồng ý", async () => {
  mockFailure.on = true;
  await open();
  expect(screen.getByLabelText(consent)).toBeVisible();
  await press(consent);
  expect(await screen.findByLabelText("Tin nhắn cho trợ lý")).toBeVisible();
});
