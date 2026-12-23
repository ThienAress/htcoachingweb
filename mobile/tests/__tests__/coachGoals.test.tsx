import "../mealDevice";
import NetInfo from "@react-native-community/netinfo";
import type { CoachTarget, DailyHabit } from "@htcoaching/contracts";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { CoachClients } from "../../src/coach/CoachClients";
import { shiftDateKey, vietnamDateKey } from "../../src/ui/dates";
import { monday } from "../../src/workouts/labels";
import { coachMember, trainer } from "../coachFixtures";
import { fail, ok } from "../fixtures";
import { emptyProgress } from "../journalFixtures";
import { expectKeyboardScroll, restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(() => { restoreViewport(); jest.restoreAllMocks(); });

const client = { id: "a".repeat(24), name: "Đặng Bảo Anh" };
const habitId = "b".repeat(24);
const today = vietnamDateKey();
const thisWeek = monday(today);
const nextWeek = shiftDateKey(thisWeek, 7);
const everyDay = [0, 1, 2, 3, 4, 5, 6];
const view = "Xem hồ sơ " + client.name + ", còn 6 buổi";
/** Lưu ở bước 0,25 lít nên số hiện lại phải còn đủ hai số lẻ. */
const quarter: NonNullable<CoachTarget> = { version: 1, targets: { sleepHours: 8, waterMl: 2750, steps: 10_000 }, note: "" };
const saved: NonNullable<CoachTarget> = { version: 3, targets: { sleepHours: 7.5, waterMl: 2500, steps: 8000 }, note: "Uống đều" };
const walk: DailyHabit = {
  id: habitId, version: 2, title: "Đi bộ 20 phút", description: "Sau bữa tối", category: "movement", visibility: "shared",
  status: "active", createdByRole: "trainer", currentStreak: 3, scheduledToday: true, completion: "completed",
  schedule: { daysOfWeek: everyDay, startDateKey: thisWeek, endDateKey: shiftDateKey(thisWeek, 6) },
};
const own: DailyHabit = {
  ...walk, id: "c".repeat(24), title: "Đọc sách", description: "", createdByRole: "user", completion: null, currentStreak: 0,
  schedule: { daysOfWeek: [0, 2], startDateKey: thisWeek },
};

type Write = { method: string; path: string; body: Record<string, unknown> };
async function mount({ target = null, habits = [], write, lost = () => false }: {
  target?: CoachTarget; lost?: () => boolean; habits?: DailyHabit[]; write?: (call: Write) => Response | Promise<Response> | undefined;
} = {}) {
  const context = coachMember({ ...trainer, clientsEnabled: true });
  const calls: Write[] = [];
  const reads: string[] = [];
  let current = target;
  context.fetchImpl.mockImplementation((path: string, method: string, body: Record<string, unknown>) => {
    if (method && method !== "GET") {
      const call = { method, path, body };
      calls.push(call);
      const answer = write?.(call);
      if (answer) return answer;
      if (path.startsWith("/coach-wellness-targets/")) {
        current = { version: Number(body.expectedVersion) + 1, targets: body.targets, note: body.note } as CoachTarget;
        return ok(current);
      }
      const { completion: _mark, scheduledToday: _today, currentStreak: _streak, ...habit } = walk;
      return ok(habit);
    }
    reads.push(path);
    if (path === "/coach-clients") return ok(lost() ? [] : [{ ...client, sessions: 6 }]);
    if (lost()) return fail(404, "COACH_CLIENT_UNAVAILABLE", "Khách hàng không còn trong danh sách.");
    if (path.startsWith("/coach-habits?")) return ok({ dateKey: today, items: habits });
    if (path === "/coach-wellness-targets/" + client.id) return ok(current);
    if (path.startsWith("/coach-clients/" + client.id + "?")) return ok({
      client, dateKey: today, target: current && { targets: current.targets, note: current.note }, progress: emptyProgress,
      weekly: null, habits: [], journal: null, nutrition: null, coachingDay: null,
    });
    throw new Error("Yêu cầu ngoài kịch bản: " + path);
  });
  const page = (shown: boolean) => <AuthGate session={context.session}>{shown ? <CoachClients /> : null}</AuthGate>;
  const { rerender } = await render(page(true));
  await tap(view);
  return { calls, reads, show: (shown: boolean) => rerender(page(shown)) };
}

const tap = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const type = async (label: string, value: string) => fireEvent.changeText(await screen.findByLabelText(label), value);
function network() {
  const listeners = new Set<Parameters<typeof NetInfo.addEventListener>[0]>();
  jest.spyOn(NetInfo, "addEventListener").mockImplementation(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  });
  return (isConnected: boolean) => act(async () => { listeners.forEach(listener => listener({ isConnected } as never)); });
}

it.each(screenWidths)("đặt mục tiêu lần đầu: cần đủ ba mục, nhận dấu phẩy và chặn số ngoài giới hạn ở %i px", async width => {
  setViewport(width);
  const { calls, reads } = await mount();
  await tap("Nhật ký");
  expect(await screen.findByText("Khách chưa có mục tiêu giấc ngủ, nước uống và số bước.")).toBeVisible();
  await tap("Đặt mục tiêu");
  const sleep = await screen.findByLabelText("Giấc ngủ (giờ)");
  expectKeyboardScroll(sleep);
  expect(screen.getByLabelText("Lưu mục tiêu")).toBeDisabled();
  await type("Giấc ngủ (giờ)", "7,5");
  await tap("Thêm nước uống");
  await type("Số bước", "50");
  expect(screen.getByText("Nhập số nguyên từ 100 đến 200.000.")).toBeVisible();
  expect(screen.getByLabelText("Lưu mục tiêu")).toBeDisabled();
  await type("Số bước", "9000");
  await type("Ghi chú cho khách", " Ngủ trước 23 giờ ");
  await tap("Lưu mục tiêu");
  expect(await screen.findByText("Đã đặt mục tiêu cho khách.")).toBeVisible();
  expect(calls).toEqual([{
    method: "PUT", path: "/coach-wellness-targets/" + client.id, body: {
      requestId: expect.any(String), expectedVersion: 0, note: "Ngủ trước 23 giờ",
      targets: { sleepHours: 7.5, waterMl: 2500, steps: 9000 },
    },
  }]);
  expect(await screen.findByText("Lời dặn: Ngủ trước 23 giờ")).toBeVisible();
  expect(screen.getByText("7,5 giờ")).toBeVisible();
  expect(screen.getByLabelText("Sửa mục tiêu")).toBeVisible();
  expect(reads.filter(path => path.startsWith("/coach-clients/"))).toHaveLength(2);
}, 40_000);

it("sửa mục tiêu dùng phiên bản đang xem, bản cũ thì mời tải lại", async () => {
  const answers = [fail(503, "UNAVAILABLE", "Máy chủ đang bận."), fail(409, "WELLNESS_TARGET_VERSION_CONFLICT", "Mục tiêu vừa được cập nhật ở nơi khác.")];
  const { calls } = await mount({ target: saved, write: () => answers.shift() });
  await tap("Nhật ký");
  await tap("Sửa mục tiêu");
  expect((await screen.findByLabelText("Nước uống (lít)")).props.value).toBe("2,5");
  expect(screen.getByLabelText("Cập nhật mục tiêu")).toBeDisabled();
  await type("Nước uống (lít)", "2,75");
  await tap("Đóng");
  expect(screen.getByLabelText("Nước uống (lít)").props.value).toBe("2,75");
  await tap("Cập nhật mục tiêu");
  expect(await screen.findByText("Máy chủ đang bận.")).toBeVisible();
  await tap("Thử lưu lại");
  expect(await screen.findByText("Mục tiêu vừa được cập nhật ở nơi khác.")).toBeVisible();
  expect(calls[1]!.body).toEqual(calls[0]!.body);
  expect(calls[0]!.body).toMatchObject({ expectedVersion: 3, targets: { sleepHours: 7.5, waterMl: 2750, steps: 8000 } });
  await tap("Tải bản mới");
  await tap("Đóng mục tiêu");
  expect(screen.queryByLabelText("Nước uống (lít)")).toBeNull();
});

it("mục tiêu lẻ hiện đúng số đã đặt, không làm tròn", async () => {
  await mount({ target: quarter });
  await tap("Nhật ký");
  expect(await screen.findByText("2,75 lít")).toBeVisible();
  expect(screen.getByText("10.000 bước")).toBeVisible();
  expect(screen.queryByText(/^Lời dặn/)).toBeNull();
});

it.each(screenWidths)("giao thói quen cho tuần sau, chọn ngày và nhóm ở %i px", async width => {
  setViewport(width);
  const { calls, reads } = await mount({ habits: [own] });
  await tap("Thói quen");
  expect(await screen.findByText("Khách chia sẻ, Thứ hai, Thứ tư")).toBeVisible();
  expect(screen.queryByLabelText("Sửa thói quen Đọc sách")).toBeNull();
  await tap("Giao thói quen");
  expectKeyboardScroll(await screen.findByLabelText("Tên thói quen"));
  expect(screen.getByLabelText("Giao cho khách")).toBeDisabled();
  expect(screen.queryByLabelText("Chia sẻ thói quen này với HLV")).toBeNull();
  await type("Tên thói quen", " Đi bộ 20 phút ");
  await tap("Vận động");
  await tap("CN");
  await tap("Tuần sau");
  await tap("Giao cho khách");
  expect(await screen.findByText("Đã giao thói quen cho khách.")).toBeVisible();
  expect(calls).toEqual([{
    method: "POST", path: "/coach-habits", body: {
      requestId: expect.any(String), clientId: client.id, dateKey: nextWeek, title: "Đi bộ 20 phút", description: "",
      category: "movement", daysOfWeek: [0, 1, 2, 3, 4, 5],
    },
  }]);
  expect(reads.filter(path => path.startsWith("/coach-habits?"))).toHaveLength(2);
}, 40_000);

it("sửa rồi xóa thói quen đã giao, xóa phải xác nhận", async () => {
  const { calls } = await mount({ habits: [walk, own] });
  await tap("Thói quen");
  expect(await screen.findByText("Đã hoàn thành, chuỗi 3 ngày")).toBeVisible();
  await tap("Sửa thói quen Đi bộ 20 phút");
  expect((await screen.findByLabelText("Mô tả")).props.value).toBe("Sau bữa tối");
  await type("Tên thói quen", "Đi bộ 30 phút");
  await tap("Lưu thay đổi");
  expect(await screen.findByText("Đã cập nhật thói quen cho khách.")).toBeVisible();
  await tap("Sửa thói quen Đi bộ 20 phút");
  await tap("Xóa thói quen");
  expect(await screen.findByText("Xóa “Đi bộ 20 phút”?")).toBeVisible();
  await tap("Giữ lại");
  expect(calls).toHaveLength(1);
  await tap("Sửa thói quen Đi bộ 20 phút");
  await tap("Xóa thói quen");
  await tap("Xác nhận: Xóa");
  expect(await screen.findByText("Đã xóa thói quen của khách.")).toBeVisible();
  const requestId = expect.any(String);
  expect(calls).toEqual([
    { method: "PUT", path: "/coach-habits/" + habitId, body: {
      requestId, expectedVersion: 2, dateKey: thisWeek, title: "Đi bộ 30 phút", description: "Sau bữa tối", category: "movement", daysOfWeek: everyDay,
    } },
    { method: "POST", path: "/coach-habits/" + habitId + "/archive", body: { requestId, expectedVersion: 2 } },
  ]);
});

it("mất mạng giữa chừng vẫn giữ phần đang nhập, chỉ khóa nút lưu", async () => {
  const connect = network();
  const { calls } = await mount();
  await tap("Thói quen");
  await tap("Giao thói quen");
  await type("Tên thói quen", "Uống nước khi thức dậy");
  await connect(false);
  expect(screen.getByLabelText("Tên thói quen").props.value).toBe("Uống nước khi thức dậy");
  expect(screen.getByText("Đang mất mạng. Hãy kết nối lại để lưu thói quen.")).toBeVisible();
  expect(screen.getByLabelText("Giao cho khách")).toBeDisabled();
  await connect(true);
  await tap("Giao cho khách");
  expect(await screen.findByText("Đã giao thói quen cho khách.")).toBeVisible();
  expect(calls).toHaveLength(1);
  await tap("Nhật ký");
  await tap("Đặt mục tiêu");
  await type("Số bước", "7000");
  await connect(false);
  expect(screen.getByLabelText("Số bước").props.value).toBe("7.000");
  await tap("Đóng mục tiêu");
  expect(await screen.findByText("Đang mất mạng. Hãy kết nối lại để xem thông tin khách.")).toBeVisible();
});

it("khách vừa đổi HLV thì đóng hồ sơ thay vì cho sửa tiếp", async () => {
  const { calls, reads } = await mount({ write: () => fail(404, "COACH_CLIENT_UNAVAILABLE", "Khách hàng không còn trong danh sách.") });
  await tap("Thói quen");
  await tap("Giao thói quen");
  await type("Tên thói quen", "Đi bộ");
  await tap("Giao cho khách");
  expect(await screen.findByText("Khách hàng không còn trong danh sách.")).toBeVisible();
  expect(calls).toHaveLength(1);
  expect(reads.filter(path => path.startsWith("/coach-clients/" + client.id))).toHaveLength(2);
});

it("khóa máy giữa chừng vẫn còn mục tiêu và thói quen đang nhập, gửi lại dùng đúng mã cũ", async () => {
  let failures = 1;
  const { calls, show } = await mount({ target: saved, habits: [walk], write: () => failures-- > 0 ? fail(503, "UNAVAILABLE", "Chưa lưu được.") : undefined });
  await tap("Nhật ký");
  await tap("Sửa mục tiêu");
  await type("Số bước", "9000");
  await show(false);
  expect(screen.queryByLabelText("Số bước")).toBeNull();
  await show(true);
  expect((await screen.findByLabelText("Số bước")).props.value).toBe("9.000");
  expect(screen.getByLabelText("Cập nhật mục tiêu")).toBeEnabled();
  await tap("Đóng mục tiêu");
  await tap("Thói quen");
  await tap("Sửa thói quen " + walk.title);
  await type("Tên thói quen", "Đi bộ 30 phút");
  await tap("CN");
  await tap("Tuần sau");
  await tap("Lưu thay đổi");
  expect(await screen.findByText("Chưa lưu được.")).toBeVisible();
  await show(false);
  await show(true);
  expect((await screen.findByLabelText("Tên thói quen")).props.value).toBe("Đi bộ 30 phút");
  expect(screen.getByLabelText("CN")).not.toBeChecked();
  await tap("Lưu thay đổi");
  expect(await screen.findByText("Đã cập nhật thói quen cho khách.")).toBeVisible();
  expect(calls).toHaveLength(2);
  expect(calls[1]).toEqual(calls[0]);
  expect(calls[0]!.body).toMatchObject({ dateKey: nextWeek, title: "Đi bộ 30 phút", daysOfWeek: [0, 1, 2, 3, 4, 5] });
});

it("mở lại app mà khách đã đổi HLV thì không hiện tên và bỏ bảng đang nhập", async () => {
  let gone = false;
  const { show } = await mount({ target: saved, lost: () => gone });
  await tap("Nhật ký");
  await tap("Sửa mục tiêu");
  await type("Số bước", "9000");
  await show(false);
  gone = true;
  await show(true);
  expect(await screen.findByText("Khách hàng không còn trong danh sách.")).toBeVisible();
  expect(screen.queryByText(client.name)).toBeNull();
  expect(screen.queryByLabelText("Đóng mục tiêu")).toBeNull();
  await show(false);
  await show(true);
  expect(await screen.findByText("Chưa có khách đang phụ trách.")).toBeVisible();
});
