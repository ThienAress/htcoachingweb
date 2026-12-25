import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import ChatPanel from "../ChatPanel";
import DeferredChatPanel from "../DeferredChatPanel";
import ChatConsentCard from "../ChatConsentCard";
import ChatPrivacyDialog from "../ChatPrivacyDialog";
import ChatFootnote from "../ChatFootnote";
import ChatComposer from "../ChatComposer";
import { saveChatConsent, getChatConsentKey } from "../chatConsent";

const mock = vi.hoisted(() => ({
  auth: { user: { id: "demo" }, loading: false },
  send: vi.fn(async () => new Promise(() => {})),
}));
vi.mock("../../../context/AuthContext", () => ({ useAuth: () => mock.auth }));
vi.mock("react-router-dom", () => ({ useLocation: () => ({ pathname: "/" }), Link: () => null }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({}) }));
vi.mock("../../../queries/aiCredits.queries", () => ({ aiCreditsQueryOptions: () => ({}) }));
vi.mock("../../../hooks/useScrollDockHidden", () => ({ default: () => false }));
vi.mock("../../../services/ai.service", () => ({
  getAiConversations: async () => ({ data: [] }),
  getAiHistory: async () => ({ data: null }),
  openAiChatStream: mock.send,
  submitAiFeedback: vi.fn(), deleteAiConversation: vi.fn(), forkAiConversation: vi.fn(), getAiConversationById: vi.fn(),
}));
vi.mock("../AiMemorySettings", () => ({ default: () => null }));
vi.mock("../ChatBubble", () => ({ default: () => null }));
vi.mock("../ChatComposer", () => ({ default: () => null }));
vi.mock("../ChatCreditBadge", () => ({ default: () => null }));
vi.mock("../ChatPanelSidebar", () => ({ default: () => null }));
vi.mock("../ConversationNavigator", () => ({ default: () => null }));
vi.mock("../cards/TdeeFormCard", () => ({ default: () => null }));

// Thử hook và callback thật của panel trong React. Chỉ lấy cây phần tử, không vẽ HTML.
let tree, dock, root;
function PanelProbe() {
  tree = ChatPanel({ initiallyOpen: true });
  return null;
}
function DockProbe() {
  dock = DeferredChatPanel();
  return null;
}
function find(node, predicate) {
  if (node && typeof node === "object" && node.props) {
    if (predicate(node)) return node;
    return find(node.props.children, predicate);
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = find(child, predicate);
      if (found) return found;
    }
  }
}
const button = label => find(tree, item => item.props["aria-label"] === label);
const panel = type => find(tree, item => item.type === type);
const consent = () => panel(ChatConsentCard);
const close = async () => act(() => button("Đóng").props.onClick());
const prompt = async text => {
  await act(() => button("Mở ô hỏi HT Assistant").props.onClick());
  const input = find(tree, item => item.type === "input");
  await act(() => input.props.onChange({ target: { value: text } }));
  await act(() => button("Gửi tin nhắn").props.onClick({ stopPropagation() {} }));
};
const advance = async () => act(() => vi.advanceTimersByTimeAsync(300));

beforeEach(async () => {
  vi.useFakeTimers();
  mock.send.mockClear();
  mock.auth = { user: { id: "demo" }, loading: false };
  const memory = new Map();
  const store = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) };
  const doc = Object.assign(new EventTarget(), { nodeType: 9, body: { style: {} }, documentElement: { style: {} }, title: "Test" });
  const win = Object.assign(new EventTarget(), {
    document: doc, localStorage: store, innerWidth: 1280, scrollY: 0, scrollTo() {},
    HTMLIFrameElement: class {}, requestAnimationFrame: cb => setTimeout(cb, 16), cancelAnimationFrame: clearTimeout,
  });
  doc.defaultView = win;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("localStorage", store);
  root = createRoot(Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc }));
  await act(async () => root.render(createElement(PanelProbe)));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("đợi đồng ý ngay tại thẻ đang có câu hỏi, gửi đúng một lần", async () => {
  expect(consent()).toBeDefined();
  await close();
  await prompt("Câu hỏi A");
  await advance();
  expect(mock.send).toHaveBeenCalledTimes(0);
  expect(consent().props.question).toBe("Câu hỏi A");
  await act(() => consent().props.onAgree());
  await advance();
  expect(mock.send).toHaveBeenCalledTimes(1);
  expect(mock.send.mock.calls[0][0].message).toBe("Câu hỏi A");
});

it("đổi tài khoản trong React tạo panel mới theo khóa của DeferredChatPanel", async () => {
  await act(() => consent().props.onAgree());
  expect(panel(ChatComposer)).toBeDefined();
  await act(async () => root.render(createElement(DockProbe)));
  await act(() => dock.props.onClick());
  const key = dock.props.children.key;
  expect(key).toBe("demo");
  mock.auth = { user: { id: "second" }, loading: false };
  await act(async () => root.render(createElement(DockProbe)));
  expect(dock.props.children.key).toBe("second");
  await act(async () => root.render(createElement(PanelProbe, { key: dock.props.children.key })));
  expect(consent()).toBeDefined();
  expect(mock.send).toHaveBeenCalledTimes(0);
});

it("đã đóng câu A, đồng ý ở thẻ khác, gửi B phải chỉ gửi B", async () => {
  await close();
  await prompt("Câu A đã đóng");
  await close();
  saveChatConsent("demo", true);
  await act(() => { window.dispatchEvent(Object.assign(new Event("storage"), { key: getChatConsentKey("demo") })); });
  await advance();
  expect(mock.send).toHaveBeenCalledTimes(0);
  await prompt("Câu B đang hỏi");
  await advance();
  const sent = mock.send.mock.calls.map(([request]) => request.message);
  expect(sent).toEqual(["Câu B đang hỏi"]);
});

it("đã đồng ý, rút lại, rồi hỏi ở ô thu nhỏ thì đợi xác nhận mới", async () => {
  await act(() => consent().props.onAgree());
  await act(() => panel(ChatFootnote).props.onOpenPrivacy());
  await act(() => panel(ChatPrivacyDialog).props.onWithdraw());
  expect(consent()).toBeDefined();
  await close();
  await prompt("Câu mới");
  await advance();
  expect(mock.send).not.toHaveBeenCalled();
  expect(consent().props.question).toBe("Câu mới");
});

it("đang xác định tài khoản thì chờ, khách đồng ý riêng", async () => {
  await act(() => consent().props.onAgree());
  mock.auth = { user: null, loading: true };
  await act(async () => root.render(createElement(PanelProbe, { key: "guest" })));
  expect(panel(ChatComposer)).toBeUndefined();
  expect(consent()).toBeUndefined();
  mock.auth.loading = false;
  await act(async () => root.render(createElement(PanelProbe, { key: "guest" })));
  expect(consent().props.guest).toBe(true);
  await act(() => consent().props.onAgree());
  expect(panel(ChatComposer)).toBeDefined();
  expect(mock.send).not.toHaveBeenCalled();
});

it("đồng ý ở thẻ khác khi câu hỏi đang chờ thì câu hỏi thành bản nháp, không tự gửi", async () => {
  await close();
  await prompt("Câu đang chờ");
  saveChatConsent("demo", true);
  await act(() => { window.dispatchEvent(Object.assign(new Event("storage"), { key: getChatConsentKey("demo") })); });
  await advance();
  expect(mock.send).not.toHaveBeenCalled();
  expect(panel(ChatComposer).props.value).toBe("Câu đang chờ");
});
