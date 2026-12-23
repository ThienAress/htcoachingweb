import "../mealDevice";
import type { PracticeCenter as Center } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { AuthGate } from "../../src/auth/AuthGate";
import { PracticeCenter } from "../../src/coach/PracticeCenter";
import { LibraryShortcuts } from "../../src/ui/LibraryShortcuts";
import { coachMember, trainer } from "../coachFixtures";
import { fail, ok, pending } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("expo-router", () => ({ router: { navigate: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
const mockOffline = jest.fn(() => false);
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => mockOffline() }));

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const quota = (remaining: number): Center["quota"] =>
  ({ limit: 2, remaining, resetAt: remaining < 2 ? "2026-12-25T02:30:00.000Z" : null });
const center = (remaining = 2): Center => ({
  recipient: "hlv@example.com", quota: quota(remaining),
  scenarios: [{ key: "order", cost: 1 }, { key: "checkin", cost: 1 }, { key: "journey", cost: 2 }],
});
type Sent = { scenario: string; requestId: string };

async function open(read: () => Response, send: (body: Sent) => Response | Promise<Response> = () => ok({})) {
  const { session, fetchImpl } = coachMember({ ...trainer, clientsEnabled: true });
  const sent: Sent[] = [];
  fetchImpl.mockImplementation((path: string, method: string, body: Sent) => {
    if (path === "/practice-center") return read();
    if (path !== "/practice-center/messages" || method !== "POST") throw new Error("Yêu cầu ngoài kịch bản");
    sent.push(body);
    return send(body);
  });
  await render(<AuthGate session={session}><PracticeCenter /></AuthGate>);
  return sent;
}
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));

afterEach(() => {
  restoreViewport();
  mockOffline.mockReturnValue(false);
  jest.clearAllMocks();
});

it.each(screenWidths)("khung %i, chọn email, gửi một lần và cập nhật lượt còn lại", async width => {
  setViewport(width, width === 320 ? 1.3 : 1);
  const slow = pending<Response>();
  const sent = await open(() => ok(center()), () => slow.promise);
  expect(await screen.findByText("hlv@example.com")).toBeVisible();
  expect(screen.getByLabelText("Gói tập được duyệt")).toBeChecked();
  await press("Check-in buổi tập");
  expect(screen.getByLabelText("Check-in buổi tập")).toBeChecked();
  await press("Gửi email thử");
  await waitFor(() => expect(screen.getByLabelText("Cả hai email")).toBeDisabled());
  await press("Gửi email thử");
  await act(async () => slow.resolve(ok({ scenario: "checkin", quota: quota(1) })));
  expect(await screen.findByText("Đã gửi tới hlv@example.com. Email có nhãn [MÔ PHỎNG] ở tiêu đề.")).toBeVisible();
  expect(screen.getByText("Còn 1 trên 2 lượt")).toBeVisible();
  expect(sent).toEqual([{ scenario: "checkin", requestId: expect.stringMatching(uuid) }]);
  await press("Cả hai email");
  expect(screen.getByText("Bạn không còn đủ lượt cho lựa chọn này.")).toBeVisible();
  expect(screen.getByLabelText("Gửi email thử")).toBeDisabled();
});

it("mới gửi được một email thì gửi lại cùng mã, chỉ tính lượt còn thiếu", async () => {
  let state = center();
  const answers = [
    () => { state = center(1); return fail(503, "PRACTICE_EMAIL_PARTIAL_DELIVERY", "Mới gửi được một email."); },
    () => ok({ scenario: "journey", quota: quota(0) }),
  ];
  const sent = await open(() => ok(state), () => answers.shift()!());
  await press("Cả hai email");
  await press("Gửi email thử");
  expect(await screen.findByText("Mới gửi được một email.")).toBeVisible();
  expect(await screen.findByText("Còn 1 trên 2 lượt")).toBeVisible();
  expect(screen.queryByText("2 lượt")).toBeNull();
  await press("Gửi lại");
  expect(await screen.findByText("Còn 0 trên 2 lượt")).toBeVisible();
  expect(sent[1]).toEqual(sent[0]);
  await press("Check-in buổi tập");
  expect(screen.getByText("Bạn đã dùng hết lượt gửi trong 24 giờ.")).toBeVisible();
  expect(screen.getByLabelText("Gửi email thử")).toBeDisabled();
});

it("mất phản hồi thì gửi lại cùng mã dù lượt đã về 0, chưa rõ kết quả thì lần sau dùng mã mới", async () => {
  let state = center();
  const answers: (() => Response)[] = [
    () => { state = center(0); throw new TypeError("network"); },
    () => fail(503, "PRACTICE_REFUND_UNCONFIRMED", "Hãy kiểm tra hộp thư trước khi gửi lại."),
    () => ok({ scenario: "order", quota: quota(1) }),
  ];
  const sent = await open(() => ok(state), () => answers.shift()!());
  await press("Gửi email thử");
  expect(await screen.findByText("Còn 0 trên 2 lượt")).toBeVisible();
  state = center(2);
  await press("Gửi lại");
  expect(await screen.findByText("Hãy kiểm tra hộp thư trước khi gửi lại.")).toBeVisible();
  expect(await screen.findByText("Còn 2 trên 2 lượt")).toBeVisible();
  await press("Gửi email thử");
  expect(await screen.findByText(/^Đã gửi tới/)).toBeVisible();
  expect(sent[1]?.requestId).toBe(sent[0]?.requestId);
  expect(sent[2]?.requestId).not.toBe(sent[0]?.requestId);
});

it("bấm gửi hai lần liền nhau chỉ gửi một email", async () => {
  const sent = await open(() => ok(center()), () => ok({ scenario: "order", quota: quota(1) }));
  const button = await screen.findByLabelText("Gửi email thử");
  await act(async () => {
    const { onClick } = button.props;
    onClick({ stopPropagation() {}, persist() {} });
    onClick({ stopPropagation() {}, persist() {} });
  });
  expect(await screen.findByText(/^Đã gửi tới/)).toBeVisible();
  expect(sent).toHaveLength(1);
  await press("Gửi email thử");
  await waitFor(() => expect(sent).toHaveLength(2));
});

it("mất mạng thì khóa nút gửi, lỗi tải thì thử lại được", async () => {
  mockOffline.mockReturnValue(true);
  const reads = [() => fail(503, "SERVICE_UNAVAILABLE", "Hệ thống đang bận."), () => ok(center())];
  await open(() => reads.shift()!());
  expect(await screen.findByText("Hệ thống đang bận.")).toBeVisible();
  await press("Thử lại");
  expect(await screen.findByText("Đang mất mạng. Hãy kết nối lại để gửi email.")).toBeVisible();
  expect(screen.getByLabelText("Gửi email thử")).toBeDisabled();
});

it("lối tắt chỉ hiện khi tài khoản được bật", async () => {
  const { rerender } = await render(<LibraryShortcuts />);
  expect(screen.queryByLabelText("Trung tâm thực hành")).toBeNull();
  await rerender(<LibraryShortcuts practice />);
  await press("Trung tâm thực hành");
  expect(router.navigate).toHaveBeenCalledWith("/practice-center");
});
