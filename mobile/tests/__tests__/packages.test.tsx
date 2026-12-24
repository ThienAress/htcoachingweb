import "../mealDevice";
import type { Packages } from "@htcoaching/contracts";
import { act, render, screen } from "@testing-library/react-native";
import Account from "../../app/account";
import { packageCards, packageHint } from "../../src/account/packageCards";
import { AuthGate } from "../../src/auth/AuthGate";
import { both, coachMember, customer, trainer } from "../coachFixtures";
import { packages } from "../customerFixtures";
import { fail, ok } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";
import { tap } from "../tap";

jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useIsFocused: () => true }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
jest.mock("../../src/auth/providers", () => ({}));
jest.mock("../../src/auth/useAppleAvailable", () => ({ useAppleAvailable: () => false }));
jest.mock("../../src/ui/useVietnamToday", () => ({ useVietnamToday: () => "2026-12-24" }));
afterEach(restoreViewport);

const none: Packages = { training: [], fitness: [], coach: [] };
const texts = () => screen.getAllByText(/./).map(({ props }) => String(props.children));

async function open(answer: () => Response, rights = customer) {
  const { session, fetchImpl } = coachMember(rights);
  fetchImpl.mockImplementation((path: string) => path === "/me/packages" ? answer() : ok([]));
  await render(<AuthGate session={session}><Account /></AuthGate>);
  return fetchImpl;
}

it.each(screenWidths)("khách xem gói đang chờ, đang dùng, đã kết thúc, ở %i px", async width => {
  setViewport(width, 1.3);
  await open(() => ok(packages));
  expect(await screen.findByText("Cá nhân 12 buổi, còn 8 buổi")).toBeVisible();
  await tap("Gói của tôi");
  expect(await screen.findByText("Đang chờ xác nhận")).toBeVisible();
  for (const text of [
    "Đăng ký ngày 24/12/2026", "Chờ xác nhận", "HT Coaching đang kiểm tra. Khi xong, gói sẽ chuyển xuống mục Đang dùng.",
    "HLV Hoàng Nam", "Còn 8 buổi", "Đã tập 4 trong 12 buổi", "HT Fitness+ Tăng tốc", "Tính theo tháng", "Còn 25 ngày", "Dùng đến", "18/01/2027",
    "HLV Hoàng Nam, tập đủ ngày 02/10/2026", "HT Fitness+ Nền tảng", "Hết hạn ngày 18/12/2026",
  ]) expect(screen.getByText(text)).toBeVisible();
  expect(screen.getByLabelText("Đã tập 4 trong 12 buổi")).toHaveProp("accessibilityValue", { min: 0, max: 100, now: 33 });
  // Gói HLV nằm ở khu HLV. App không có giá, cách mua hay gia hạn.
  expect(texts().join(" ")).not.toMatch(/Gói HLV|mua|gia hạn|thanh toán|₫|\bVND\b/i);
  await tap("Quay lại");
  expect(await screen.findByLabelText("Thông tin cá nhân")).toBeVisible();
});

it("chưa có gói thì chỉ dẫn, lỗi thì thử lại được", async () => {
  let failing = true;
  await open(() => failing ? fail(503, "SERVICE_UNAVAILABLE", "Dịch vụ tạm thời gián đoạn.") : ok(none));
  expect(await screen.findByText("Tình trạng và hạn dùng")).toBeVisible();
  await tap("Gói của tôi");
  expect(await screen.findByText("Chưa tải được gói")).toBeVisible();
  failing = false;
  await tap("Thử lại");
  expect(await screen.findByText("Bạn chưa có gói nào")).toBeVisible();
  expect(screen.queryByText("Đang dùng")).toBeNull();
  await tap("Quay lại");
  expect(await screen.findByText("Chưa có gói đang dùng")).toBeVisible();
});

it("khu HLV chỉ thấy gói HLV, HLV theo vai trò thì không cần gói", async () => {
  await open(() => ok(packages), both);
  expect(await screen.findByText("Gói HLV Chuyên nghiệp, còn 239 ngày")).toBeVisible();
  await tap("Gói của tôi");
  for (const text of ["Tính theo năm", "20/08/2027", "Số khách tối đa", "20", "Khu Khách F1", "Có", "Gói HLV Tiêu chuẩn", "Đổi sang gói khác ngày 20/08/2026"]) {
    expect(await screen.findByText(text)).toBeVisible();
  }
  expect(screen.queryByText(/Cá nhân|Fitness/)).toBeNull();
  await act(async () => screen.unmount());

  await open(() => ok(none), trainer);
  expect(await screen.findByText("Dùng khu HLV không cần gói")).toBeVisible();
  await tap("Gói của tôi");
  expect(await screen.findByText("Bạn không cần gói HLV")).toBeVisible();
});

it("chữ của từng trạng thái: sắp hết, hết hôm nay, hủy, thiếu số buổi hoặc thiếu ngày", () => {
  const [, active, done] = packages.training, [plan] = packages.fitness;
  const cards = (part: Partial<Packages>) => packageCards({ ...none, ...part }, false, "2026-12-24");
  const tag = (endAt: string) => cards({ fitness: [{ ...plan!, endAt }] })[0]!.tag;
  expect(tag("2026-12-31T16:59:00.000Z")).toEqual({ label: "Còn 7 ngày", tone: "pass" });
  expect(tag("2026-12-30T03:00:00.000Z")).toEqual({ label: "Còn 6 ngày", tone: "fail" });
  expect(tag("2026-12-24T16:00:00.000Z")).toEqual({ label: "Hết hạn hôm nay", tone: "fail" });
  expect(cards({ training: [{ ...active!, sessions: null, coachName: null }] })[0]).toMatchObject({ hint: "", brief: "đang dùng", used: undefined });
  expect(cards({ training: [{ ...active!, sessions: 14 }] })[0]).toMatchObject({ used: undefined, tag: { label: "Còn 14 buổi" } });
  expect(cards({ training: [
    { ...done!, state: "cancelled", endAt: null }, { ...done!, sessions: 2, coachName: null }, { ...done!, endAt: null },
  ] }).map(card => card.hint)).toEqual(["HLV Hoàng Nam, đã hủy", "Kết thúc ngày 02/10/2026", "HLV Hoàng Nam, tập đủ"]);
  expect(packageHint(cards({ training: [packages.training[0]!] }))).toBe("Online 3 tháng, chờ xác nhận");
  expect(packageHint(cards({ training: [done!] }))).toBeUndefined();
});
