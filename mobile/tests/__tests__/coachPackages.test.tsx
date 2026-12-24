import "../mealDevice";
import NetInfo from "@react-native-community/netinfo";
import type { CoachPackage } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { expectKeyboardScroll, restoreViewport, screenWidths, setViewport } from "../viewports";
import { AuthGate } from "../../src/auth/AuthGate";
import { CoachClients } from "../../src/coach/CoachClients";
import { packageHint, packageLabel, packageParts, packageValue, placeLabel } from "../../src/coach/packageLabels";
import { coachMember, trainer } from "../coachFixtures";
import { fail, ok, pending } from "../fixtures";
import { tap, tapLocked } from "../tap";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(restoreViewport);

const at = "2026-12-02T03:00:00.000Z";
const active: CoachPackage = {
  id: "a".repeat(24), name: "Bảo Anh", package: "Cơ Bản(1-1)", state: "active", sessions: 8, totalSessions: 12, createdAt: at, endAt: null,
  client: { id: "c".repeat(24), name: "Bảo Anh" }, email: "baoanh@example.com", phone: "0912345678", gym: "Waystation Dân chủ",
  schedule: "Thứ 3, 5, 7 lúc 07:00", note: "Thích tạ tay", updatedAt: at,
};
const waiting: CoachPackage = {
  ...active, id: "b".repeat(24), name: "Phạm Thu Trang", package: "Nâng Cao(1-1)", state: "pending", sessions: 12, client: null, email: "trang@example.com",
};
const done: CoachPackage = { ...active, id: "d".repeat(24), name: "Hải Yến", state: "finished", sessions: 0, endAt: at, client: null };
const cancelled: CoachPackage = { ...waiting, id: "e".repeat(24), name: "Quang Huy", package: "PT", state: "cancelled", endAt: at };
const all = [waiting, active, done, cancelled];
const listed = ({ id, name, package: title, state, sessions, totalSessions, createdAt, endAt }: CoachPackage) =>
  ({ id, name, package: title, state, sessions, totalSessions, createdAt, endAt });
type Write = { method: string; path: string; body: Record<string, unknown> };

async function mount({ items = all, write = () => ok(waiting) }: { items?: CoachPackage[]; write?: (call: Write) => Response | Promise<Response> } = {}) {
  const context = coachMember({ ...trainer, clientsEnabled: true });
  const calls: Write[] = [];
  context.fetchImpl.mockImplementation((path: string, method: string, body: Record<string, unknown>) => {
    if (method && method !== "GET") {
      calls.push({ method, path, body });
      return write({ method, path, body });
    }
    if (path === "/coach-clients") return ok([]);
    if (path === "/coach-packages") return ok(items.map(listed));
    const item = items.find(({ id }) => path === "/coach-packages/" + id);
    if (item) return ok(item);
    if (path.startsWith("/coach-clients/")) return fail(404, "COACH_CLIENT_UNAVAILABLE", "Khách không còn trong danh sách.");
    throw new Error("Yêu cầu ngoài kịch bản: " + path);
  });
  const view = (shown: boolean) => <AuthGate session={context.session}>{shown ? <CoachClients /> : null}</AuthGate>;
  const { rerender } = await render(view(true));
  const lock = async () => {
    await rerender(view(false));
    await rerender(view(true));
  };
  return { ...context, calls, lock };
}
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);
const choosePlace = async () => {
  await tap("Nơi tập, chưa chọn");
  await tap("Waystation Dân Chủ");
};
async function fillIn() {
  await type("Họ và tên", " Phạm Thu Trang ");
  await type("Email", " Trang@Example.com ");
  await tap("Nâng cao");
  await choosePlace();
  await type("Giờ tập", "Thứ 2, 4, 6 lúc 18:00");
}

it.each(screenWidths)("HLV thêm khách từ Khách của tôi rồi thấy gói nằm ở mục chờ ở %i px", async width => {
  setViewport(width);
  const { calls } = await mount();
  await tap("Thêm khách");
  expectKeyboardScroll(screen.getByLabelText("Họ và tên"));
  await fillIn();
  await type("Số điện thoại", "0912 345 678");
  await tap("Thêm một buổi");
  await tap("24 buổi");
  await tap("Bớt một buổi");
  await tap("Gửi để xác nhận");
  expect(await screen.findByText("Đã gửi gói của Phạm Thu Trang. HT Coaching sẽ kiểm tra và kích hoạt.")).toBeVisible();
  expect(calls).toEqual([{ method: "POST", path: "/coach-packages", body: {
    name: "Phạm Thu Trang", email: "trang@example.com", phone: "0912345678", package: "Nâng Cao(1-1)", sessions: 23,
    gym: "Waystation Dân chủ", schedule: "Thứ 2, 4, 6 lúc 18:00", note: "",
  } }]);
  expect(await screen.findByText("Đang chờ xác nhận")).toBeVisible();
  expect(screen.getByText("Nâng cao 1-1, 12 buổi")).toBeVisible();
  expect(screen.getByText("Cơ bản 1-1, còn 8 trên 12 buổi")).toBeVisible();
  expect(screen.getByText("Cơ bản 1-1, tập đủ ngày 02/12/2026")).toBeVisible();
  expect(screen.getByText("PT, đã hủy ngày 02/12/2026")).toBeVisible();
});

it("chữ lớn trên máy nhỏ thì nút thêm khách thu thành dấu cộng, vẫn đọc được tên", async () => {
  setViewport(320, 1.3);
  await mount();
  expect(screen.queryByText("Thêm khách")).toBeNull();
  await tap("Thêm khách");
  expect(screen.getByLabelText("Họ và tên")).toBeVisible();
});

it("báo đúng ô còn thiếu, buổi trải nghiệm không cần mức hỗ trợ", async () => {
  const { calls } = await mount();
  await tap("Thêm khách");
  await tap("Gửi để xác nhận");
  for (const message of ["Vui lòng nhập họ và tên của khách.", "Email chưa đúng, ví dụ ten@gmail.com.", "Vui lòng chọn mức hỗ trợ.",
    "Vui lòng chọn nơi tập.", "Vui lòng nhập giờ tập.", "Còn 5 mục cần xem lại, đang báo đỏ ở trên."]) {
    expect(screen.getByText(message)).toBeVisible();
  }
  await fillIn();
  await type("Số điện thoại", "12");
  await type("Số buổi", "0");
  expect(screen.getByText("Số buổi cần từ 1 đến 10000.")).toBeVisible();
  expect(screen.getByText(/^Số điện thoại cần 10 chữ số/)).toBeVisible();
  await type("Số điện thoại", "");
  await type("Số buổi", "1");
  await tap("Trải nghiệm");
  expect(screen.queryByText("Mức hỗ trợ")).toBeNull();
  await tap("Gửi để xác nhận");
  await waitFor(() => expect(calls).toHaveLength(1));
  expect(calls[0]!.body).toMatchObject({ package: "Trail(Trải nghiệm)", sessions: 1, phone: "" });
});

it("đủ khách thì báo rõ, giữ phần đã nhập và gửi lại được", async () => {
  const message = "Gói HLV của bạn quản lý tối đa 20 khách và hiện đã đủ.";
  let full = true;
  const { calls } = await mount({ write: () => full ? fail(409, "TRAINER_CAPACITY_EXCEEDED", message) : ok(waiting) });
  await tap("Thêm khách");
  await fillIn();
  await tap("Gửi để xác nhận");
  expect(await screen.findByText(message)).toBeVisible();
  expect(screen.getByLabelText("Họ và tên")).toHaveProp("value", " Phạm Thu Trang ");
  full = false;
  await tap("Gửi để xác nhận");
  expect(await screen.findByText(/^Đã gửi gói của/)).toBeVisible();
  expect(calls[1]).toEqual(calls[0]);
});

it("bấm hai lần liền chỉ gửi một lần", async () => {
  const reply = pending<Response>();
  const { calls } = await mount({ write: () => reply.promise });
  await tap("Thêm khách");
  await fillIn();
  await tap("Gửi để xác nhận");
  await tapLocked("Gửi để xác nhận");
  await act(async () => reply.resolve(ok(waiting)));
  expect(await screen.findByText(/^Đã gửi gói của/)).toBeVisible();
  expect(calls).toHaveLength(1);
});

it("khóa máy hoặc mất mạng giữa chừng vẫn còn phần đang nhập, thoát thì hỏi lại", async () => {
  type Listener = Parameters<typeof NetInfo.addEventListener>[0];
  const listeners = new Set<Listener>();
  const spy = jest.spyOn(NetInfo, "addEventListener").mockImplementation(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  });
  const online = (connected: boolean) => act(async () => {
    for (const listener of listeners) listener({ isConnected: connected, isInternetReachable: connected } as Parameters<Listener>[0]);
  });
  const { lock, calls } = await mount();
  await tap("Thêm khách");
  await fillIn();
  await lock();
  expect(await screen.findByLabelText("Họ và tên")).toHaveProp("value", " Phạm Thu Trang ");
  await online(false);
  expect(screen.getByText("Đang mất mạng. Bạn cứ nhập tiếp, có mạng lại thì gửi.")).toBeVisible();
  await tapLocked("Gửi để xác nhận");
  await online(true);
  await tap("Quay lại");
  expect(screen.getByText("Bỏ thông tin đang nhập?")).toBeVisible();
  await tap("Nhập tiếp");
  await tap("Quay lại");
  await tap("Xác nhận: Bỏ");
  expect(await screen.findByText("Khách của tôi")).toBeVisible();
  expect(calls).toHaveLength(0);
  spy.mockRestore();
});

it("gói đang tập chỉ sửa phần liên hệ, email, gói và số buổi bị khóa", async () => {
  const { calls } = await mount({ write: ({ body }) => ok({ ...active, schedule: body.schedule, updatedAt: "2026-12-24T03:00:00.000Z" }) });
  await tap("Gói tập");
  await tap("Bảo Anh");
  expect(await screen.findByText("Đã tập 4 trong 12 buổi, còn 8 buổi")).toBeVisible();
  for (const text of ["Đang tập", "Waystation Dân Chủ", "baoanh@example.com", "0912345678", "Thích tạ tay", "02/12/2026"]) {
    expect(screen.getByText(text)).toBeVisible();
  }
  expect(screen.queryByLabelText(/Hủy|Xóa/)).toBeNull();
  await tap("Sửa thông tin");
  expect(screen.getByText("Muốn đổi phần này, hãy liên hệ HT Coaching")).toBeVisible();
  expect(screen.getByText("Còn 8 trên 12 buổi")).toBeVisible();
  for (const label of ["Email", "Số buổi", "Nâng cao"]) expect(screen.queryByLabelText(label)).toBeNull();
  await tapLocked("Lưu thay đổi");
  await type("Giờ tập", "Thứ 7 lúc 08:00");
  await tap("Lưu thay đổi");
  expect(await screen.findByText("Đã lưu thay đổi.")).toBeVisible();
  const { name, phone, gym, note, updatedAt } = active;
  expect(calls).toEqual([{ method: "PUT", path: "/coach-packages/" + active.id, body: { name, phone, gym, note, updatedAt, schedule: "Thứ 7 lúc 08:00" } }]);
});

it("gói đang chờ sửa được mọi ô, bản cũ thì máy chủ từ chối và giữ phần đã nhập", async () => {
  const message = "Gói này vừa thay đổi ở nơi khác.";
  const { calls } = await mount({ write: () => fail(409, "ORDER_STATE_CONFLICT", message) });
  await tap("Gói tập");
  await tap("Phạm Thu Trang");
  expect(await screen.findByText("Chờ xác nhận")).toBeVisible();
  expect(screen.queryByLabelText("Mở hồ sơ khách")).toBeNull();
  await tap("Sửa thông tin");
  expect(screen.getByLabelText("Nâng cao")).toBeChecked();
  await tap("36 buổi");
  await tap("VIP");
  await tap("Lưu thay đổi");
  expect(await screen.findByText(message)).toBeVisible();
  expect(calls[0]!.body).toMatchObject({ email: "trang@example.com", package: "Vip(1-1)", sessions: 36, updatedAt: at });
  expect(screen.getByLabelText("36 buổi")).toBeChecked();
});

it("khách tập hết buổi thì tạo gói mới với phần liên hệ điền sẵn", async () => {
  const { calls } = await mount();
  await tap("Gói tập");
  await tap("Hải Yến");
  expect(await screen.findByText("Tập đủ 12 buổi ngày 02/12/2026")).toBeVisible();
  expect(screen.queryByLabelText("Sửa thông tin")).toBeNull();
  await tap("Tạo gói mới cho khách");
  expect(screen.getByLabelText("Họ và tên")).toHaveProp("value", "Hải Yến");
  expect(screen.getByLabelText("Nơi tập, Waystation Dân Chủ")).toBeVisible();
  expect(screen.getByLabelText("Cơ bản")).not.toBeChecked();
  await tap("Cơ bản");
  await tap("Gửi để xác nhận");
  await waitFor(() => expect(calls).toHaveLength(1));
  expect(calls[0]).toMatchObject({ method: "POST", body: { email: active.email, package: "Cơ Bản(1-1)", sessions: 12, note: "" } });
});

it("mở hồ sơ khách từ gói tập rồi quay lại đúng gói đó", async () => {
  await mount();
  await tap("Gói tập");
  await tap("Bảo Anh");
  await tap("Mở hồ sơ khách");
  await tap("Quay lại gói tập");
  expect(await screen.findByText("Đã tập 4 trong 12 buổi, còn 8 buổi")).toBeVisible();
  await tap("Gói tập của khách");
  expect(await screen.findByLabelText("Hải Yến")).toBeVisible();
  await tap("Danh sách khách");
  expect(await screen.findByText("Khách của tôi")).toBeVisible();
});

it("tìm không phân biệt dấu, danh sách trống thì chỉ cách thêm", async () => {
  await mount();
  await tap("Gói tập");
  await screen.findByLabelText("Hải Yến");
  await type("Tìm khách theo tên", "hai yen");
  expect(screen.queryByLabelText("Bảo Anh")).toBeNull();
  await type("Tìm khách theo tên", "zzz");
  expect(screen.getByText("Không tìm thấy khách phù hợp.")).toBeVisible();
});

it("chưa có gói nào thì chỉ cách thêm khách đầu tiên", async () => {
  await mount({ items: [] });
  await tap("Gói tập");
  expect(await screen.findByText(/^Chưa có gói tập nào/)).toBeVisible();
  await tap("Thêm khách");
  expect(screen.getByLabelText("Họ và tên")).toBeVisible();
});

it("đổi tên gói của web sang tên dễ đọc và ngược lại, tên lạ thì giữ nguyên", () => {
  expect(packageLabel("Vip(Online)")).toBe("VIP Online");
  expect(packageLabel("Nâng Cao (1-1)")).toBe("Nâng cao 1-1");
  expect(packageLabel("Trail(Trải nghiệm)")).toBe("Trải nghiệm");
  expect(packageLabel("PT")).toBe("PT");
  expect(packageParts("PT")).toBeUndefined();
  expect(packageValue("Online", "Cơ Bản")).toBe("Cơ Bản(Online)");
  expect([placeLabel("Home gym"), placeLabel("Phòng khác")]).toEqual(["Tập tại nhà", "Phòng khác"]);
  expect(packageHint({ ...listed(active), sessions: null, totalSessions: null } as CoachPackage)).toBe("Cơ bản 1-1");
});
