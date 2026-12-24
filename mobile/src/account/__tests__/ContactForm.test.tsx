import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { Contact, ContactRequest } from "@htcoaching/contracts";
import Account from "../../../app/account";
import { member } from "../../../tests/customerFixtures";
import { devices, fail, ok, pending } from "../../../tests/fixtures";
import { expectKeyboardScroll, restoreViewport, screenWidths, setViewport } from "../../../tests/viewports";
import { AuthGate } from "../../auth/AuthGate";

jest.mock("expo-apple-authentication", () => ({ isAvailableAsync: async () => false }));
jest.mock("../../auth/providers", () => ({}));
const mockOffline = jest.fn(() => false);
jest.mock("../../ui/useOffline", () => ({ useOffline: () => mockOffline() }));
beforeEach(() => { mockOffline.mockReturnValue(false); });
afterEach(restoreViewport);

const saved: Contact = { name: "Nguyễn An", phone: "chưa rõ", address: "" };
type Answer = (body: ContactRequest) => Response | Promise<Response>;
async function open(answer: Answer = body => ok({ ...saved, ...body }), read: () => Response = () => ok(saved)) {
  const { session, fetchImpl } = member();
  jest.spyOn(session.customer, "notifications").mockResolvedValue({ items: [], unreadCount: 0, pagination: { page: 1, limit: 20, total: 0 } });
  const sent: ContactRequest[] = [];
  fetchImpl.mockImplementation((url: string, options: RequestInit) => {
    if (!String(url).endsWith("/me/profile")) return ok({ sessions: devices });
    if (options.method !== "PATCH") return read();
    const body = JSON.parse(String(options.body)) as ContactRequest;
    sent.push(body);
    return answer(body);
  });
  await render(<AuthGate session={session}><Account /></AuthGate>);
  await fireEvent.press(await screen.findByLabelText(/^Thông tin cá nhân/));
  return { session, sent };
}
const field = (label: string) => screen.findByLabelText(label);
const type = async (label: string, text: string) => fireEvent.changeText(await field(label), text);
const save = async () => fireEvent.press(await screen.findByRole("button", { name: "Lưu thông tin" }));

it("chỉ gửi mục vừa sửa, gửi một lần và đổi tên ngay trên màn Tài khoản", async () => {
  const reply = pending<Response>();
  const { sent, session } = await open(() => reply.promise);
  expect(await field("Số điện thoại")).toHaveDisplayValue("chưa rõ");
  expect(screen.getByRole("button", { name: "Lưu thông tin" })).toBeDisabled();
  await type("Họ và tên", "  Trần   Bình ");
  await save();
  await save();
  await waitFor(() => expect(screen.getByRole("button", { name: "Lưu thông tin" })).toBeDisabled());
  reply.resolve(ok({ ...saved, name: "Trần Bình" }));
  expect(await screen.findByText("Đã lưu thông tin.")).toBeVisible();
  expect(sent).toEqual([{ name: "Trần Bình" }]);
  expect(session.snapshot()).toMatchObject({ profile: { name: "Trần Bình" } });
  await fireEvent.press(screen.getByLabelText("Quay lại"));
  expect(await screen.findByText("Trần Bình")).toBeVisible();
});

it.each(screenWidths)("báo đúng ô sai trước khi gửi và cuộn được khi mở bàn phím ở %i px", async width => {
  setViewport(width);
  const { sent } = await open();
  await type("Họ và tên", " ");
  await type("Số điện thoại", "123");
  await save();
  expect(await screen.findByText("Nhập tên từ 1 đến 80 ký tự.")).toBeVisible();
  expect(screen.getByText("Nhập số điện thoại từ 8 đến 15 chữ số, hoặc để trống.")).toBeVisible();
  expect(sent).toEqual([]);
  expectKeyboardScroll(screen.getByLabelText("Số điện thoại"));
  await type("Họ và tên", saved.name);
  await type("Số điện thoại", "0912 345 678");
  await type("Địa chỉ", "12 Lê Lợi");
  await save();
  await waitFor(() => expect(sent).toEqual([{ phone: "0912 345 678", address: "12 Lê Lợi" }]));
});

it("lưu lỗi thì giữ chữ đang gõ, mất mạng thì khóa nút, tải lỗi thì có nút thử lại", async () => {
  let down = true;
  const { sent } = await open(() => fail(503, "TEMPORARY", "Vui lòng thử lại."), () => down ? fail(503, "TEMPORARY", "Vui lòng thử lại.") : ok(saved));
  expect(await screen.findByText("Chưa tải được thông tin")).toBeVisible();
  down = false;
  await fireEvent.press(await screen.findByLabelText("Thử lại"));
  await type("Địa chỉ", "Huế");
  await save();
  expect(await screen.findByText(/^Chưa lưu được\. Những gì bạn nhập vẫn còn\./)).toBeVisible();
  expect(await field("Địa chỉ")).toHaveDisplayValue("Huế");
  mockOffline.mockReturnValue(true);
  await type("Địa chỉ", "Huế, Việt Nam");
  expect(await screen.findByText("Đang mất mạng. Hãy kết nối lại để lưu.")).toBeVisible();
  expect(screen.getByRole("button", { name: "Lưu thông tin" })).toBeDisabled();
  expect(sent).toEqual([{ address: "Huế" }]);
});
