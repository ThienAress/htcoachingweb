import "../mealDevice";
import type { CoachClientOverview } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Dimensions, RefreshControl } from "react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { CoachClients } from "../../src/coach/CoachClients";
import { size } from "../../src/theme";
import { shiftDateKey, vietnamDateKey } from "../../src/ui/dates";
import { coachMember, trainer } from "../coachFixtures";
import { fail, ok, pending } from "../fixtures";
import { assessments, progress, target, week } from "../journalFixtures";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
const original = Dimensions.get("window");
const originalScreen = Dimensions.get("screen");
afterEach(() => Dimensions.set({ window: original, screen: originalScreen }));

const client = { id: "a".repeat(24), name: "Đặng Bảo Anh" };
const id = "b".repeat(24);
const photoId = "c".repeat(24);
const today = vietnamDateKey();
const root = "/coach-clients";
const path = root + "/" + client.id;
const view = "Xem hồ sơ " + client.name;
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
    id, entries: [{ name: "Bún cá", foods: [], description: "Thêm rau", photoId }],
    dailyTotals: { protein: 25, fat: 10, carb: 50, calories: 390 },
  },
  coachingDay: {
    title: "Buổi sức mạnh", completed: true, note: "Nghỉ giữa hiệp", feedback: "Đủ sức",
    exercises: [{ name: "Lunge", sets: 2, reps: "8", weight: "10 kg", completed: true, feedback: "Ổn" }],
  },
};
const plan = { id, dateKey: today, trainerName: "An", status: "published", title: "Chân", exerciseCount: 1 };
const page = { total: 1, limit: 20, page: 1 };
const photo = path + "/photos/" + photoId + "/url?journalId=" + id;
const lesson = { client, id, dateKey: null, dayOfWeek: 0, startTime: "08:00", endTime: "09:00", exerciseType: "Strength", notes: "" };

async function mount(override?: (url: string) => Response | Promise<Response> | undefined) {
  const context = coachMember({ ...trainer, clientsEnabled: true });
  context.fetchImpl.mockImplementation((url: string) => {
    const response = override?.(url);
    if (response) return response;
    if (url === root) return ok([client]);
    if (url.startsWith(path + "?")) return ok(detail);
    if (url === photo) return ok({ url: "https://media.invalid/photo", expiresInSeconds: 300 });
    if (url.startsWith("/coach-schedules?")) return ok({ ...page, items: [lesson] });
    if (url.startsWith(path + "/body-assessments?")) return ok(assessments);
    if (url.startsWith(path + "/workout-plans?")) return ok({ ...page, items: [plan] });
    if (url === path + "/workout-plans/" + id) return ok({
      ...plan, trainerNote: "Khởi động kỹ", overallAssessment: "",
      sections: [{ name: "WARM UP", exercises: [{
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

it.each([360, 390, 420])("tìm tên không dấu, chuyển ngày và xem riêng các mục ở %i px", async width => {
  Dimensions.set({ window: { ...original, width }, screen: { ...originalScreen, width } });
  const { fetchImpl, send } = await mount();
  const input = await waitFor(() => screen.getByLabelText("Tìm khách theo tên"), { timeout: 10_000 });
  await fireEvent.changeText(input, "khác");
  expect(await screen.findByText("Không tìm thấy khách phù hợp.")).toBeVisible();
  await fireEvent.changeText(input, "dang bao");
  expect(await screen.findByLabelText(view)).toHaveStyle({ minHeight: size.button });
  await tap(view);
  expect(await screen.findByText("Vừa chạy về")).toBeVisible();
  expect(screen.getByLabelText("Ngày sau")).toBeDisabled();
  await tap("Ngày trước");
  await tap("Hôm nay");
  await tap("Thói quen");
  expect(screen.getByText("Đi bộ sáng")).toBeVisible();
  expect(screen.getByText("Khách chia sẻ · Thứ hai")).toBeVisible();
  await tap("Dinh dưỡng");
  const picture = await waitFor(() => screen.getByLabelText("Xem ảnh Bún cá"), { timeout: 10_000 });
  expect(screen.queryByLabelText("Gửi nhận xét")).toBeNull();
  await fireEvent.press(picture);
  await tap("Đóng ảnh");
  await tap("Sức khỏe");
  expect(screen.getByText("Chỉ số sức khỏe")).toBeVisible();
  await tap("90 ngày");
  await tap("Tiến trình");
  expect(screen.getByText("Báo cáo tuần")).toBeVisible();
  await tap("Kết quả đo thành phần cơ thể");
  expect(await screen.findByText("Đo buổi sáng")).toBeVisible();
  await tap("Quay lại hồ sơ");
  await tap("Giáo án");
  expect(screen.getByText("Lunge")).toBeVisible();
  await tap("Xem giáo án đã giao");
  await tap("Xem giáo án Chân");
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
  const list = jest.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(ok([])).mockReturnValue(ok([client]));
  await mount(url => url === root ? list() : undefined);
  expect(await screen.findByText("Đang tải danh sách khách…")).toBeVisible();
  await act(async () => first.resolve(fail(503, "UNAVAILABLE", "Chưa tải được danh sách.")));
  await tap("Thử lại");
  expect(await screen.findByText("Chưa có khách đang phụ trách.")).toBeVisible();
  await refresh();
  expect(await screen.findByLabelText(view)).toBeVisible();
  await tap("Lịch dạy");
  expect(await screen.findByText("Thứ hai · 08:00 – 09:00")).toBeVisible();
  expect(screen.getByText("Tập sức mạnh")).toBeVisible();
  await tap(view);
  expect(await screen.findByText("Vừa chạy về")).toBeVisible();
  await tap("Lịch dạy");
  await tap("Danh sách khách");
  expect(await screen.findByLabelText(view)).toBeVisible();
});

it("ẩn dữ liệu cũ khi mất kết nối hoặc HLV mất phân công", async () => {
  const read = jest.fn().mockReturnValueOnce(ok(detail)).mockRejectedValueOnce(new TypeError())
    .mockReturnValueOnce(ok(detail)).mockReturnValue(fail(404, "COACH_CLIENT_UNAVAILABLE", "Không còn phụ trách khách này."));
  await mount(url => url.startsWith(path + "?") ? read() : undefined);
  await tap(view);
  expect(await screen.findByText("Vừa chạy về")).toBeVisible();
  await refresh();
  expect(await screen.findByText(/Kiểm tra Wi-Fi/)).toBeVisible();
  expect(screen.queryByText("Vừa chạy về")).toBeNull();
  await tap("Thử lại");
  expect(await screen.findByText("Vừa chạy về")).toBeVisible();
  await refresh();
  expect(await screen.findByText("Không còn phụ trách khách này.")).toBeVisible();
  expect(screen.queryByText("Vừa chạy về")).toBeNull();
});

it("đóng tab sau khi quyền bị thu hồi và chặn mã đường dẫn sai trước khi gọi", async () => {
  const list = jest.fn().mockReturnValueOnce(ok([client])).mockReturnValue(fail(403, "APP_COACH_CLIENTS_DISABLED", "Chưa bật."));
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
    if (url === root) return ok([client]);
    return ok({ ...page, total: 0, items: [] });
  });
  await tap(view);
  expect(await screen.findByText("Khách chưa gửi nhật ký ngày này.")).toBeVisible();
  await tap("Thói quen");
  expect(screen.getByText("Chưa có thói quen được giao hoặc chia sẻ.")).toBeVisible();
  await tap("Dinh dưỡng");
  expect(screen.getByText("Chưa có bữa ăn đã gửi trong ngày.")).toBeVisible();
  await tap("Tiến trình");
  await tap("Kết quả đo thành phần cơ thể");
  expect(await screen.findByText("Chưa có kết quả đo được gửi.")).toBeVisible();
  await tap("Quay lại hồ sơ");
  await tap("Giáo án");
  await tap("Xem giáo án đã giao");
  expect(await screen.findByText("Chưa có giáo án đã giao.")).toBeVisible();
  await tap("Quay lại hồ sơ");
  await tap("Danh sách khách");
  await tap("Lịch dạy");
  expect(await screen.findByText("Chưa có buổi dạy sắp tới.")).toBeVisible();
});
