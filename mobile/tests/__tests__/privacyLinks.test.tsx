import "../mealDevice";
import { render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import Account from "../../app/account";
import { AssistantScreen } from "../../src/assistant/AssistantScreen";
import { AuthGate } from "../../src/auth/AuthGate";
import { LoginScreen } from "../../src/auth/LoginScreen";
import { administrator, coachMember, trainer } from "../coachFixtures";
import { member } from "../customerFixtures";
import { devices, ok, profile } from "../fixtures";
import { tap } from "../tap";
import { renderTracking } from "../tracking";

const mockExtra: Record<string, unknown> = {};
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { get extra() { return mockExtra; } } } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-apple-authentication", () => ({ isAvailableAsync: async () => false }));
jest.mock("../../src/auth/providers", () => ({}));
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => false }));
jest.mock("expo-file-system", () => ({
  Paths: { document: "file:///app/" }, File: class { exists = false; create() {} delete() {} },
}));

const page = "https://htcoachingweb.io.vn/quyen-rieng-tu/";
const open = jest.spyOn(Linking, "openURL");

async function account(role: "customer" | "trainer" | "admin") {
  if (role === "customer") {
    const { session, fetchImpl } = member();
    jest.spyOn(session.customer, "packages").mockResolvedValue({ training: [], fitness: [], coach: [] });
    jest.spyOn(session.customer, "notifications").mockResolvedValue({
      items: [], unreadCount: 0, pagination: { page: 1, limit: 20, total: 0 },
    });
    fetchImpl.mockResolvedValue(ok({ sessions: devices }));
    await render(<AuthGate session={session}><Account /></AuthGate>);
  } else {
    const { session, fetchImpl, send } = coachMember(role === "admin" ? administrator : trainer);
    const reply = send.getMockImplementation()!;
    send.mockImplementation(async (url, init) => url.endsWith("/api/v1/me") ? ok({ ...profile, role, email: "hlv.mau@example.com" }) : reply(url, init));
    fetchImpl.mockResolvedValue(ok({ training: [], fitness: [], coach: [] }));
    await render(<AuthGate session={session}><Account /></AuthGate>);
  }
  expect(await screen.findByText("2 thiết bị")).toBeVisible();
}

beforeEach(() => {
  open.mockReset().mockResolvedValue(undefined);
  for (const key of Object.keys(mockExtra)) delete mockExtra[key];
});

it("màn đăng nhập mở trang web thật, bản thử mở trang web thử", async () => {
  await render(<LoginScreen session={{ login: jest.fn() }} />);
  await tap("Quyền riêng tư");
  expect(open.mock.calls).toEqual([[page]]);
  mockExtra.apiUrl = "https://htcoachingweb-staging.onrender.com";
  await tap("Quyền riêng tư");
  expect(open).toHaveBeenLastCalledWith("https://staging--htcoachingweb.netlify.app/quyen-rieng-tu/");
});

it("không mở được trình duyệt thì chỉ rõ địa chỉ để tự mở, mở lại được thì ẩn lời báo", async () => {
  open.mockRejectedValueOnce(new Error("no handler"));
  await account("customer");
  await tap("Quyền riêng tư");
  expect(await screen.findByText(/Hãy mở htcoachingweb\.io\.vn\/quyen-rieng-tu bằng trình duyệt/)).toBeVisible();
  await tap("Quyền riêng tư");
  expect(open).toHaveBeenLastCalledWith(page);
  expect(screen.queryByText(/Chưa mở được trang/)).toBeNull();
});

it("trước khi đồng ý, trợ lý nêu tên các công ty nhận dữ liệu và dẫn tới Quyền riêng tư", async () => {
  await renderTracking(<AssistantScreen />, path => {
    if (path === "/ai-chat-capabilities") return ok({ enabled: true, cost: 1, searchExtra: 4 });
    if (path === "/ai-conversations") return ok([]);
  });
  const text = await screen.findByText(/HT Coaching gửi tin nhắn và dữ liệu tập luyện/);
  expect(text).toHaveTextContent(/cho DeepSeek và Google Gemini\. .*tới Brave Search\. Bạn chỉ cần đồng ý một lần/);
  await tap("Đọc Quyền riêng tư");
  expect(open.mock.calls).toEqual([[page]]);
});

it("HLV gửi yêu cầu xóa bằng email soạn sẵn hoặc gọi điện, không gửi gì lên máy chủ", async () => {
  await account("trainer");
  await tap("Xóa tài khoản");
  expect(await screen.findByText("Tài khoản HLV cần HT Coaching xóa giúp")).toBeVisible();
  expect(screen.queryByText("Xóa vĩnh viễn")).toBeNull();
  await tap("Gửi email yêu cầu");
  const mail = new URL(open.mock.calls[0]![0]);
  expect(mail.protocol + mail.pathname).toBe("mailto:hoangthiengym99@gmail.com");
  expect(mail.searchParams.get("subject")).toBe("Yêu cầu xóa tài khoản HLV");
  expect(mail.searchParams.get("body")).toMatch(/^Tôi là HLV An, email đăng nhập hlv\.mau@example\.com\.\nTôi muốn xóa tài khoản/);
  await tap("Gọi 0934 215 227");
  expect(open).toHaveBeenLastCalledWith("tel:0934215227");
  open.mockRejectedValueOnce(new Error("no mail app"));
  await tap("Gửi email yêu cầu");
  expect(await screen.findByText("Chưa mở được ứng dụng email. Hãy viết tới hoangthiengym99@gmail.com.")).toBeVisible();
  await tap("Quay lại");
  expect(await screen.findByText("Đăng xuất trên thiết bị này")).toBeVisible();
});

it("quản trị viên xem được Quyền riêng tư nhưng không có mục xóa tài khoản", async () => {
  await account("admin");
  expect(screen.getByLabelText("Quyền riêng tư")).toBeVisible();
  expect(screen.queryByLabelText("Xóa tài khoản")).toBeNull();
});
