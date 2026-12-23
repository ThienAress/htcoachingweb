import "../mealDevice";
import type { CoachClientOverview } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { BackHandler, RefreshControl } from "react-native";
import { expectKeyboardScroll, restoreViewport, screenWidths, setViewport } from "../viewports";
import { AuthGate } from "../../src/auth/AuthGate";
import { CoachClients } from "../../src/coach/CoachClients";
import { shiftDateKey, vietnamDateKey } from "../../src/ui/dates";
import { ScreenFocus } from "../../src/ui/insets";
import { displayDay } from "../../src/workouts/labels";
import { coachMember, trainer } from "../coachFixtures";
import { fail, ok, pending } from "../fixtures";
import { assessments, progress, target, week } from "../journalFixtures";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(restoreViewport);

const client = { id: "a".repeat(24), name: "Đặng Bảo Anh" };
const listed = { ...client, sessions: 6 };
const id = "b".repeat(24);
const photoId = "c".repeat(24);
const today = vietnamDateKey();
const root = "/coach-clients";
const path = root + "/" + client.id;
const view = "Xem hồ sơ " + client.name + ", còn 6 buổi";
const detail: CoachClientOverview = {
  client, dateKey: today, target, progress,
  weekly: { status: "submitted", weekStartDateKey: week.weekStartDateKey, body: { ...week.body, weightKg: 63.5 } },
  habits: [{
    title: "Đi bộ sáng", description: "Sau khi thức dậy", status: "active", createdByRole: "user",
    currentStreak: 4, scheduledToday: true, completion: "completed", schedule: { daysOfWeek: [0], startDateKey: today },
  }],
  journal: {
    sharedNote: "Vừa chạy về",
    wellness: { sleepHours: 7.5, waterMl: 1500, steps: 5000, energy: 8, pain: 0, hunger: 3, soreness: 1, stress: null },
  },
  nutrition: {
    id, entries: [{ name: "Bún cá", foods: [], description: "Thêm rau", photoId, recordedAt: today + "T05:10:00.000Z", calories: 390 }],
    dailyTotals: { protein: 25, fat: 10, carb: 50, calories: 390 }, target: { protein: 100, fat: 50, carb: 200, calories: 1560 },
  },
  coachingDay: {
    title: "Buổi sức mạnh", completed: true, note: "Nghỉ giữa hiệp", feedback: "Đủ sức",
    exercises: [{ name: "Lunge", sets: 2, reps: "8", weight: "10 kg", completed: true, feedback: "Ổn" }],
  },
};
const habits = {
  dateKey: today, items: [{ ...detail.habits[0], id, version: 1, category: "movement", visibility: "shared" }],
};
const habitList = "/coach-habits?clientId=" + client.id + "&dateKey=";
const plan = { id, client, dateKey: today, status: "published", title: "Chân", exerciseCount: 1, overallAssessment: "" };
const planRow = "Mở Chân, " + client.name + ", " + displayDay(today) + ", đã giao";
const page = { total: 1, limit: 20, page: 1 };
const photo = path + "/photos/" + photoId + "/url?journalId=" + id;
const lesson = { client, id, dateKey: null, dayOfWeek: 0, startTime: "08:00", endTime: "09:00", exerciseType: "Strength", notes: "", revision: 0 };

async function mount(override?: (url: string) => Response | Promise<Response> | undefined) {
  const context = coachMember({ ...trainer, clientsEnabled: true });
  context.fetchImpl.mockImplementation((url: string) => {
    const response = override?.(url);
    if (response) return response;
    if (url === root) return ok([listed]);
    if (url.startsWith(path + "?")) return ok(detail);
    if (url.startsWith(habitList)) return ok(habits);
    if (url === photo) return ok({ url: "https://media.invalid/photo", expiresInSeconds: 300 });
    if (url.startsWith("/coach-schedules?")) return ok({ ...page, items: [lesson] });
    if (url.startsWith(path + "/body-assessments?")) return ok(assessments);
    if (url === "/coach-workout-plans?page=1&limit=20&clientId=" + client.id) return ok({ ...page, items: [plan] });
    if (url.startsWith("/coach-workout-plans/" + id + "/comments?")) return ok({
      pagination: { page: 1, limit: 20, total: 0 }, canComment: true, items: [],
    });
    if (url === "/coach-workout-plans/" + id) return ok({
      ...plan, trainerNote: "Khởi động kỹ", updatedAt: today + "T01:00:00.000Z",
      sections: [{ name: "WARM UP", icon: "", exercises: [{
        name: "Goblet Squat", sets: "3", reps: "8", duration: "", tempo: "", coachingTips: "Thở đều",
        maxWeight: "", failReason: "", exerciseId: id, assessment: "", setsAssessment: "", repsAssessment: "", tempoAssessment: "",
      }] }],
    });
    throw new Error("Yêu cầu ngoài kịch bản");
  });
  await render(<AuthGate session={context.session}><CoachClients /></AuthGate>);
  return context;
}

const tap = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
async function refresh() {
  const control = RefreshControl as typeof RefreshControl & { latestRef: RefreshControl };
  await act(async () => { await control.latestRef.props.onRefresh?.(); });
}

it.each(screenWidths)("tìm tên không dấu, chuyển ngày và xem riêng các mục ở %i px", async width => {
  setViewport(width);
  const { fetchImpl, send } = await mount();
  const input = await waitFor(() => screen.getByLabelText("Tìm khách theo tên"), { timeout: 10_000 });
  expectKeyboardScroll(input);
  await fireEvent.changeText(input, "khác");
  expect(await screen.findByText("Không tìm thấy khách phù hợp.")).toBeVisible();
  await fireEvent.changeText(input, "dang bao");
  expect(await screen.findByLabelText(view)).toHaveStyle({ minHeight: 64 });
  expect(screen.getByText("Còn 6 buổi")).toBeVisible();
  await tap(view);
  await tap("Nhật ký");
  expect(await screen.findByText("Vừa chạy về")).toBeVisible();
  expect(screen.getByText("1,5 lít")).toBeVisible();
  expect(screen.getByLabelText("Ngày tiếp theo")).toBeDisabled();
  await tap("Ngày trước");
  await tap("Về hôm nay");
  await tap("Thói quen");
  expect(await screen.findByText("Đi bộ sáng")).toBeVisible();
  expect(screen.getByText("Khách chia sẻ, Thứ hai")).toBeVisible();
  await tap("Dinh dưỡng");
  const picture = await waitFor(() => screen.getByLabelText("Xem ảnh Bún cá"), { timeout: 10_000 });
  expect(screen.getByLabelText("Đã ăn 25% mục tiêu")).toBeVisible();
  expect(screen.getByText("390 / 1.560 kcal")).toBeVisible();
  expect(screen.queryByLabelText("Gửi nhận xét")).toBeNull();
  await fireEvent.press(picture);
  await tap("Đóng ảnh");
  await tap("Sức khỏe");
  expect(screen.getByText("Giấc ngủ")).toBeVisible();
  await tap("90 ngày");
  await tap("Tiến trình");
  expect(screen.getByText("Báo cáo tuần")).toBeVisible();
  await tap("Kết quả đo thành phần cơ thể");
  expect(await screen.findByText("Đo buổi sáng")).toBeVisible();
  await tap("Quay lại hồ sơ");
  await tap("Giáo án");
  expect(screen.getByText("Lunge")).toBeVisible();
  await tap("Xem và soạn giáo án");
  await tap(planRow);
  expect(await screen.findByText("Goblet Squat")).toBeVisible();
  expect(screen.queryByText("Xem hướng dẫn")).toBeNull();
  const urls = fetchImpl.mock.calls.map(([url]) => url);
  expect(urls).toEqual(expect.arrayContaining([photo, path + "?dateKey=" + shiftDateKey(today, -1) + "&days=30",
    path + "?dateKey=" + today + "&days=90"]));
  expect(fetchImpl.mock.calls.every(([, method]) => method === "GET")).toBe(true);
  const caps = send.mock.calls.find(([url]) => url.endsWith("/coach-capabilities"));
  expect(caps?.[1].headers).toMatchObject({ "X-App-Coach-Clients": "1" });
}, 40_000);

it("đang tải, thử lại, danh sách trống, kéo làm mới, lịch cũ bắt đầu từ thứ hai", async () => {
  const first = pending<Response>();
  const list = jest.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(ok([])).mockReturnValue(ok([listed]));
  await mount(url => url === root ? list() : undefined);
  expect(await screen.findByText("Đang tải danh sách khách…")).toBeVisible();
  await act(async () => first.resolve(fail(503, "UNAVAILABLE", "Chưa tải được danh sách.")));
  await tap("Thử lại");
  expect(await screen.findByText("Chưa có khách đang phụ trách.")).toBeVisible();
  await refresh();
  expect(await screen.findByLabelText(view)).toBeVisible();
  await tap("Lịch dạy");
  expect(await screen.findByText("Thứ hai")).toBeVisible();
  expect(screen.getByText("08:00 đến 09:00, Tập sức mạnh")).toBeVisible();
  await tap("Xem hồ sơ " + client.name);
  await tap("Nhật ký");
  expect(await screen.findByText("Vừa chạy về")).toBeVisible();
  await tap("Lịch dạy");
  await tap("Danh sách khách");
  expect(await screen.findByLabelText(view)).toBeVisible();
});

it("nút Quay lại của Android về từng bước, và nhường cho tab khác khi màn bị ẩn", async () => {
  const listeners: (() => unknown)[] = [];
  const spy = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_, listener) => {
    const press = () => listener(null as never);
    listeners.push(press);
    return { remove: () => { listeners.splice(listeners.indexOf(press), 1); } };
  });
  const back = () => act(async () => { expect(listeners.at(-1)?.()).toBe(true); });
  const { session } = await mount();
  expect(await screen.findByLabelText(view)).toBeVisible();
  expect(listeners).toHaveLength(0);
  await tap(view);
  await tap("Giáo án");
  await tap("Xem và soạn giáo án");
  expect(await screen.findByText("Giáo án của " + client.name)).toBeVisible();
  await back();
  expect(await screen.findByText("Xem và soạn giáo án")).toBeVisible();
  const page = (focused: boolean) => (
    <ScreenFocus.Provider value={focused}><AuthGate session={session}><CoachClients /></AuthGate></ScreenFocus.Provider>
  );
  await screen.rerender(page(true));
  await tap(view);
  expect(listeners).toHaveLength(1);
  await screen.rerender(page(false));
  expect(listeners).toHaveLength(0);
  await screen.rerender(page(true));
  await back();
  expect(await screen.findByLabelText(view)).toBeVisible();
  expect(listeners).toHaveLength(0);
  spy.mockRestore();
});

it("ẩn dữ liệu cũ khi mất kết nối hoặc HLV mất phân công", async () => {
  const read = jest.fn().mockReturnValueOnce(ok(detail)).mockRejectedValueOnce(new TypeError())
    .mockReturnValueOnce(ok(detail)).mockReturnValue(fail(404, "COACH_CLIENT_UNAVAILABLE", "Không còn phụ trách khách này."));
  await mount(url => url.startsWith(path + "?") ? read() : undefined);
  await tap(view);
  await tap("Nhật ký");
  expect(await screen.findByText("Vừa chạy về")).toBeVisible();
  await refresh();
  expect(await screen.findByText(/Kiểm tra Wi-Fi/)).toBeVisible();
  expect(screen.queryByText("Vừa chạy về")).toBeNull();
  await tap("Thử lại");
  expect(await screen.findByText("Vừa chạy về")).toBeVisible();
  await refresh();
  expect(await screen.findByText("Không còn phụ trách khách này.")).toBeVisible();
  expect(screen.queryByText("Vừa chạy về")).toBeNull();
  expect(screen.queryByText(client.name)).toBeNull();
});

it("đóng tab sau khi quyền bị thu hồi và chặn mã đường dẫn sai trước khi gọi", async () => {
  const list = jest.fn().mockReturnValueOnce(ok([listed])).mockReturnValue(fail(403, "APP_COACH_CLIENTS_DISABLED", "Chưa bật."));
  const { session, capabilities, fetchImpl } = await mount(() => list());
  expect(await screen.findByLabelText(view)).toBeVisible();
  await expect(session.coachClients.link(client.id, id, "../")).rejects.toMatchObject({ status: 400 });
  await expect(session.coachClients.plan("../", id)).rejects.toMatchObject({ status: 400 });
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  capabilities.mockResolvedValueOnce(ok(trainer));
  await refresh();
  await waitFor(() => expect(capabilities).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByText("Khách của tôi")).toBeNull());
  expect(screen.queryByLabelText(view)).toBeNull();
});

it("hồ sơ trống, lịch trống và báo cáo không có số đo", async () => {
  const empty = { ...detail, journal: null, habits: [], nutrition: null, weekly: null, coachingDay: null };
  await mount(url => {
    if (url.startsWith(path + "?")) return ok(empty);
    if (url === root) return ok([listed]);
    if (url.startsWith(habitList)) return ok({ dateKey: today, items: [] });
    return ok({ ...page, total: 0, items: [] });
  });
  await tap(view);
  await tap("Nhật ký");
  expect(await screen.findByText("Khách chưa gửi nhật ký ngày này.")).toBeVisible();
  await tap("Thói quen");
  expect(await screen.findByText("Chưa có thói quen được giao hoặc chia sẻ.")).toBeVisible();
  await tap("Dinh dưỡng");
  expect(screen.getByText("Chưa có bữa ăn đã gửi trong ngày.")).toBeVisible();
  await tap("Tiến trình");
  await tap("Kết quả đo thành phần cơ thể");
  expect(await screen.findByText("Chưa có kết quả đo được gửi.")).toBeVisible();
  await tap("Quay lại hồ sơ");
  await tap("Giáo án");
  await tap("Xem và soạn giáo án");
  expect(await screen.findByText("Chưa có giáo án nào. Bấm Soạn mới để bắt đầu.")).toBeVisible();
  await tap("Quay lại hồ sơ");
  await tap("Danh sách khách");
  await tap("Lịch dạy");
  expect(await screen.findByText("Chưa có buổi dạy sắp tới.")).toBeVisible();
});
