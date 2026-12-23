import "../mealDevice";
import NetInfo from "@react-native-community/netinfo";
import type { CoachLesson } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { restoreViewport, screenWidths, setViewport } from "../viewports";
import { AuthGate } from "../../src/auth/AuthGate";
import { CoachClients } from "../../src/coach/CoachClients";
import { shiftDateKey, vietnamDateKey } from "../../src/ui/dates";
import { dayLabel, shortDay } from "../../src/workouts/bookingTime";
import { coachMember, trainer } from "../coachFixtures";
import { fail, ok, pending } from "../fixtures";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(restoreViewport);

const an = { id: "a".repeat(24), name: "Đặng Bảo Anh" };
const minh = { id: "b".repeat(24), name: "Lê Minh" };
const today = vietnamDateKey();
const tomorrow = shiftDateKey(today, 1);
const lesson: CoachLesson = {
  client: an, id: "c".repeat(24), dateKey: tomorrow, dayOfWeek: 0, startTime: "17:00", endTime: "18:30",
  exerciseType: "Gym", notes: "Tập chân", revision: 2,
};
const saved = { id: lesson.id, occurrenceDateKey: tomorrow, idempotentReplay: false };
type Write = { method: string; path: string; body: Record<string, unknown> };

const taken = [{ startTime: "10:00", endTime: "11:00" }, { startTime: "17:00", endTime: "18:30" }];

async function mount(write: (call: Write) => Response | Promise<Response> = () => ok(saved), items = [lesson], busy = taken) {
  const context = coachMember({ ...trainer, clientsEnabled: true });
  const calls: Write[] = [];
  context.fetchImpl.mockImplementation((path: string, method: string, body: Record<string, unknown>) => {
    if (method && method !== "GET") {
      calls.push({ method, path, body });
      return write({ method, path, body });
    }
    if (path === "/coach-clients") return ok([{ ...an, sessions: 6 }, { ...minh, sessions: 2 }]);
    if (path.startsWith("/coach-schedules/busy-times?")) {
      return ok(path.endsWith(tomorrow) ? busy : []);
    }
    if (path.startsWith("/coach-schedules?")) return ok({ page: 1, limit: 20, total: items.length, items });
    throw new Error("Yêu cầu ngoài kịch bản: " + path);
  });
  const view = (shown: boolean) => <AuthGate session={context.session}>{shown ? <CoachClients /> : null}</AuthGate>;
  const { rerender } = await render(view(true));
  await tap("Lịch dạy");
  /** Khóa máy hoặc sang app khác thì màn Khách đóng lại, mở app thì dựng lại từ đầu. */
  const lock = async () => {
    await rerender(view(false));
    await rerender(view(true));
  };
  return { ...context, calls, lock };
}
const tap = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);
const editLabel = "Đổi hoặc hủy buổi 17:00 của " + an.name;
const ready = () => screen.findByText(/^Bạn (bận|chưa có lịch bận)|^Giờ gạch ngang là bạn/);

it.each(screenWidths)("đặt buổi cho khách với giờ, thời lượng, loại bài và ghi chú ở %i px", async width => {
  setViewport(width);
  const { calls } = await mount();
  await tap("Đặt buổi");
  await ready();
  await fireEvent.press(screen.getByText("Chọn khách để đặt buổi"));
  await tap("Chọn " + minh.name);
  await tap("14:00");
  await tap("Thêm 15 phút");
  await tap("Thêm 15 phút");
  await tap("Tập thể hình");
  await type("Ghi chú", "  Mang găng tay ");
  expect(screen.getByText("Đặt 14:00 đến 15:30, " + shortDay(tomorrow))).toBeVisible();
  await tap("Lưu buổi dạy");
  expect(await screen.findByText("Đã đặt buổi cho Lê Minh, " + dayLabel(tomorrow) + ", 14:00 đến 15:30.")).toBeVisible();
  expect(calls).toEqual([{ method: "POST", path: "/coach-schedules", body: {
    clientRequestId: expect.any(String), clientId: minh.id, occurrenceDateKey: tomorrow, startTime: "14:00", endTime: "15:30",
    exerciseType: "Gym", notes: "Mang găng tay",
  } }]);
});

it("báo giờ đã có lịch theo phía HLV, khóa nút lưu và không tính buổi đang đổi là giờ bận", async () => {
  const { calls } = await mount();
  await tap(editLabel);
  await ready();
  expect(screen.queryByText(/Bạn đã có lịch từ/)).toBeNull();
  expect(screen.getByLabelText("Lưu buổi dạy")).toBeDisabled();
  await type("Giờ bắt đầu", "10:15");
  expect(screen.getByText("Bạn đã có lịch từ 10:00 đến 11:00. Hãy chọn giờ khác.")).toBeVisible();
  expect(screen.getByLabelText("Chưa lưu được buổi này")).toBeDisabled();
  await type("Giờ bắt đầu", "19:00");
  await tap("Khác");
  expect(screen.getByText("Hãy nhập loại bài tập.")).toBeVisible();
  await type("Tên loại bài tập", "Phục hồi vai");
  await tap("Bớt 15 phút");
  await tap("Lưu buổi dạy");
  expect(await screen.findByText("Đã đổi buổi của Đặng Bảo Anh, " + dayLabel(tomorrow) + ", 19:00 đến 20:15.")).toBeVisible();
  expect(calls).toMatchObject([{ method: "PUT", path: "/coach-schedules/" + lesson.id, body: {
    clientId: an.id, revision: 2, startTime: "19:00", endTime: "20:15", exerciseType: "Phục hồi vai", notes: "Tập chân",
  } }]);
});

it("buổi mới gợi ý giờ trống đầu tiên, rời đi mà chưa nhập gì thì không hỏi lại", async () => {
  await mount(undefined, [], [{ startTime: "07:30", endTime: "09:30" }, ...taken]);
  await tap("Đặt buổi");
  await ready();
  expect(screen.getByLabelText("Giờ bắt đầu").props.value).toBe("11:00");
  expect(screen.queryByText(/Bạn đã có lịch từ/)).toBeNull();
  await tap("Quay lại lịch dạy");
  expect(await screen.findByText("Chưa có buổi dạy sắp tới.")).toBeVisible();
});

it("hủy buổi phải xác nhận, chạm hai lần chỉ gửi một yêu cầu", async () => {
  const gate = pending<Response>();
  const { calls } = await mount(() => gate.promise);
  await tap(editLabel);
  await tap("Hủy buổi này");
  expect(calls).toEqual([]);
  await tap("Giữ buổi");
  expect(screen.queryByText("Hủy buổi của " + an.name + "?")).toBeNull();
  await tap("Hủy buổi này");
  await tap("Xác nhận hủy buổi");
  await tap("Xác nhận hủy buổi");
  await waitFor(() => expect(screen.getByLabelText("Xác nhận hủy buổi")).toBeDisabled());
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({ method: "DELETE", path: "/coach-schedules/" + lesson.id, body: { revision: 2 } });
  await act(async () => gate.resolve(ok(saved)));
  expect(await screen.findByText("Đã hủy buổi của " + an.name + ".")).toBeVisible();
});

it("gửi lại sau khi mất kết nối dùng đúng mã cũ, đổi nội dung thì dùng mã mới", async () => {
  let failures = 2;
  const { calls } = await mount(() => failures-- > 0 ? Promise.reject(new TypeError("mất mạng")) : fail(409, "COACH_SCHEDULE_CONFLICT",
    "Khách đã có buổi trong ngày này, hoặc giờ này bạn đã có lịch. Hãy chọn lại."));
  await tap("Đặt buổi");
  await ready();
  await fireEvent.press(screen.getByText("Chọn khách để đặt buổi"));
  await tap("Chọn " + an.name);
  await tap("Lưu buổi dạy");
  await waitFor(() => expect(screen.getByLabelText("Lưu buổi dạy")).toBeEnabled());
  await tap("Lưu buổi dạy");
  await waitFor(() => expect(calls).toHaveLength(2));
  await waitFor(() => expect(screen.getByLabelText("Lưu buổi dạy")).toBeEnabled());
  await tap("15:00");
  await tap("Lưu buổi dạy");
  expect(await screen.findByText(/Khách đã có buổi trong ngày này/)).toBeVisible();
  const ids = calls.map(call => call.body.clientRequestId);
  expect(ids[1]).toBe(ids[0]);
  expect(ids[2]).not.toBe(ids[0]);
});

it("hỏi lại trước khi bỏ thông tin đã nhập, mất mạng thì giữ form và khóa nút lưu", async () => {
  type Listener = Parameters<typeof NetInfo.addEventListener>[0];
  const listeners = new Set<Listener>();
  const spy = jest.spyOn(NetInfo, "addEventListener").mockImplementation(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  });
  await mount();
  await tap(editLabel);
  await ready();
  await tap("Quay lại lịch dạy");
  expect(await screen.findByLabelText(editLabel)).toBeVisible();
  await tap(editLabel);
  await ready();
  await type("Ghi chú", "Mới");
  await act(async () => listeners.forEach(listener => listener({ isConnected: false, isInternetReachable: false } as never)));
  expect(screen.getByText("Đang mất mạng. Hãy kết nối lại để lưu buổi dạy.")).toBeVisible();
  expect(screen.getByLabelText("Lưu buổi dạy")).toBeDisabled();
  await tap("Quay lại lịch dạy");
  expect(await screen.findByText("Bỏ thông tin đã nhập?")).toBeVisible();
  await tap("Tiếp tục chỉnh sửa");
  expect(screen.getByLabelText("Ghi chú").props.value).toBe("Mới");
  spy.mockRestore();
});

it("lịch cũ theo thứ trong tuần được gợi ý ngày gần nhất và vẫn mở được hồ sơ từ dòng lịch", async () => {
  const old = { ...lesson, dateKey: null, dayOfWeek: (new Date(tomorrow + "T00:00:00Z").getUTCDay() + 6) % 7, startTime: "08:00", endTime: "09:00" };
  await mount(undefined, [old]);
  expect(await screen.findByLabelText("Xem hồ sơ " + an.name)).toBeVisible();
  await tap("Đổi hoặc hủy buổi 08:00 của " + an.name);
  expect(await screen.findByText(dayLabel(tomorrow))).toBeVisible();
});

it("khóa máy giữa chừng vẫn còn buổi đang đặt, gửi lại dùng đúng mã cũ", async () => {
  let failures = 1;
  const { calls, lock } = await mount(() => failures-- > 0 ? Promise.reject(new TypeError("mất mạng")) : ok(saved));
  await tap("Đặt buổi");
  await ready();
  await fireEvent.press(screen.getByText("Chọn khách để đặt buổi"));
  await tap("Chọn " + an.name);
  await tap("15:00");
  await tap("Khác");
  await type("Tên loại bài tập", "Phục hồi vai");
  await type("Ghi chú", "Mang dây kháng lực");
  await tap("Lưu buổi dạy");
  await waitFor(() => expect(calls).toHaveLength(1));
  await lock();
  expect(await screen.findByLabelText("Ghi chú")).toHaveDisplayValue("Mang dây kháng lực");
  expect(screen.getByLabelText("Tên loại bài tập")).toHaveDisplayValue("Phục hồi vai");
  await waitFor(() => expect(screen.getByLabelText("Lưu buổi dạy")).toBeEnabled());
  await tap("Lưu buổi dạy");
  expect(await screen.findByText(/^Đã đặt buổi cho Đặng Bảo Anh.*15:00 đến 16:00\.$/)).toBeVisible();
  expect(calls).toHaveLength(2);
  expect(calls[1]).toEqual(calls[0]);
  await lock();
  expect(await screen.findByLabelText("Lịch dạy")).toBeVisible();
});

it("khóa máy khi đang đổi buổi thì vẫn biết đã sửa gì, bỏ thì phải xác nhận rồi về lịch dạy", async () => {
  const { calls, lock } = await mount();
  await tap(editLabel);
  await ready();
  await type("Ghi chú", "Đổi sang tập vai");
  await lock();
  expect(await screen.findByLabelText("Ghi chú")).toHaveDisplayValue("Đổi sang tập vai");
  await waitFor(() => expect(screen.getByLabelText("Lưu buổi dạy")).toBeEnabled());
  await tap("Quay lại lịch dạy");
  expect(await screen.findByText("Bỏ thông tin đã nhập?")).toBeVisible();
  await fireEvent.press(screen.getByText("Bỏ thay đổi"));
  expect(await screen.findByLabelText(editLabel)).toBeVisible();
  expect(calls).toHaveLength(0);
});
