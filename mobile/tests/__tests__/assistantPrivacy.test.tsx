import "../mealDevice";
import { fireEvent, screen } from "@testing-library/react-native";
import { BackHandler } from "react-native";
import { act } from "react";
import { AssistantScreen } from "../../src/assistant/AssistantScreen";
import { ok } from "../fixtures";
import { renderTracking } from "../tracking";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => false }));
const mockFiles = new Set<string>();
const mockStuck = { on: false };
jest.mock("expo-file-system", () => ({
  Paths: { document: "file:///app/" },
  File: class {
    path: string;
    constructor(folder: string, name: string) { this.path = folder + name; }
    get exists() { return mockFiles.has(this.path); }
    create() { mockFiles.add(this.path); }
    delete() {
      if (mockStuck.on) throw new Error("Không xóa được");
      mockFiles.delete(this.path);
    }
  },
}));

const consent = "Đồng ý xử lý dữ liệu và trò chuyện";
const message = "Tin nhắn cho trợ lý";
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
async function open() {
  const paths: string[] = [];
  await renderTracking(<AssistantScreen />, (path, method) => {
    paths.push(method + " " + path);
    if (path === "/ai-chat-capabilities") return ok({ enabled: true, cost: 1, searchExtra: 4 });
    if (path === "/ai-conversations") return ok([]);
    if (path === "/ai-memories/me") return ok({ enabled: false, entries: [] });
  });
  await screen.findByText("Bạn muốn hỏi gì?");
  return paths;
}
async function openPrivacy() {
  await press("Lịch sử");
  await press("Quyền riêng tư");
  await screen.findByText("Quyền riêng tư của trợ lý");
}

beforeEach(() => { mockFiles.clear(); mockStuck.on = false; });

it("rút lại đồng ý phải xác nhận, xong thì trợ lý hỏi lại từ đầu và không gửi gì lên máy chủ", async () => {
  const paths = await open();
  await press(consent);
  await openPrivacy();
  expect(screen.getByText("Bạn đã đồng ý trên máy này.")).toBeVisible();
  await press("Rút lại đồng ý");
  expect(await screen.findByText(/sẽ ngừng nhận câu hỏi trên máy này/)).toBeVisible();
  await press("Giữ nguyên");
  expect(screen.queryByText("Rút lại đồng ý?")).toBeNull();
  expect(mockFiles.size).toBe(1);
  await press("Rút lại đồng ý");
  await press("Xác nhận: Rút lại");
  expect(await screen.findByLabelText(consent)).toBeVisible();
  expect(screen.queryByLabelText(message)).toBeNull();
  expect(mockFiles.size).toBe(0);
  expect(new Set(paths)).toEqual(new Set(["GET /ai-chat-capabilities", "GET /ai-conversations"]));
  await screen.unmount();
  await open();
  expect(screen.getByLabelText(consent)).toBeVisible();
});

it("chưa đồng ý thì nói rõ và không có nút rút lại", async () => {
  await open();
  await openPrivacy();
  expect(screen.getByText(/^Bạn chưa đồng ý trên máy này/)).toBeVisible();
  expect(screen.queryByLabelText("Rút lại đồng ý")).toBeNull();
});

it("không xóa được dấu đồng ý thì báo chưa rút, không giả vờ đã xong", async () => {
  await open();
  await press(consent);
  await openPrivacy();
  mockStuck.on = true;
  await press("Rút lại đồng ý");
  await press("Xác nhận: Rút lại");
  expect(await screen.findByText("Chưa rút lại được trên máy này. Hãy thử lại.")).toBeVisible();
  mockStuck.on = false;
  await press("Xác nhận: Rút lại");
  expect(await screen.findByLabelText(consent)).toBeVisible();
});

it("mở Trí nhớ AI từ màn riêng tư, quay lại đúng từng bước bằng nút và phím lùi của máy", async () => {
  const listeners: (() => boolean | null | undefined)[] = [];
  const spy = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_, handler) => {
    const run = handler as () => boolean;
    listeners.push(run);
    return { remove: () => { listeners.splice(listeners.indexOf(run), 1); } };
  });
  await open();
  await openPrivacy();
  await press("Trí nhớ AI");
  expect(await screen.findByLabelText("Cho phép trợ lý ghi nhớ")).toBeVisible();
  await press("Quay lại lịch sử");
  expect(await screen.findByText("Dữ liệu gửi cho AI")).toBeVisible();
  await act(async () => { listeners.at(-1)?.(); });
  expect(await screen.findByText("Lịch sử trò chuyện")).toBeVisible();
  spy.mockRestore();
});
