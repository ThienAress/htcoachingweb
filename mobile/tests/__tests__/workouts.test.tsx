import "../mealDevice";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { Linking, RefreshControl } from "react-native";
import { expectKeyboardScroll, restoreViewport, screenWidths, setViewport } from "../viewports";
import Exercise from "../../app/exercise";
import Exercises from "../../app/exercises";
import Schedule from "../../app/training-schedule";
import Plan from "../../app/workout-plan";
import Plans from "../../app/workout-plans";
import { size } from "../../src/theme";
import { shiftDateKey, vietnamDateKey } from "../../src/ui/dates";
import { fail, ok, pending } from "../fixtures";
import { renderTracking } from "../tracking";

jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => ({ id: "a".repeat(24) }), router: { push: jest.fn() },
}));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(() => {
  restoreViewport();
  jest.restoreAllMocks();
});
const id = "a".repeat(24);
const summary = { id, dateKey: "2026-12-19", status: "published", trainerName: "An", title: "Buổi chân", exerciseCount: 1 };
const plan = {
  ...summary, trainerNote: "Giảm tạ khi mệt", overallAssessment: "",
  sections: [{ name: "WARM UP", exercises: [{
    name: "Goblet Squat", sets: "3", reps: "8", duration: "", tempo: "", coachingTips: "Thở đều",
    rpe: "7", rir: "3", maxWeight: "", failReason: "", exerciseId: id,
    assessment: "pass", setsAssessment: "", repsAssessment: "", tempoAssessment: "",
  }] }],
};
const exercise = { id, name: "Dumbbell Press", muscleGroup: "Chest", imageUrl: null, technicalDifficultyRating: 2 };
const list = { items: [], limit: 20, page: 1, total: 0 };
const today = vietnamDateKey();
const startDateKey = shiftDateKey(today, -((new Date(today).getUTCDay() + 6) % 7));
const week = { startDateKey, trainerName: "An", items: [] };
const click = async (label: string) => fireEvent.press(await screen.findByLabelText(label));

it.each([
  { Screen: Plans, loading: "Đang tải danh sách…", result: list, empty: "Chưa có giáo án được giao." },
  { Screen: Exercises, loading: "Đang tải danh sách…", result: { ...list, muscleGroups: [] }, empty: "Chưa tìm thấy bài tập phù hợp." },
  { Screen: Plan, loading: "Đang tải giáo án…", result: { ...plan, sections: [], exerciseCount: 0 }, empty: "Buổi này chưa có bài tập." },
  { Screen: Exercise, loading: "Đang tải hướng dẫn…", result: { ...exercise, videoUrl: null, description: "", instructions: [] },
    empty: "Chưa có hướng dẫn từng bước." },
  { Screen: Schedule, loading: "Đang tải lịch tập…", result: { ...week, trainerName: null }, empty: "Tuần này chưa có lịch tập." },
])("chờ, lỗi mạng rồi thử lại · $empty", async ({ Screen, loading, result, empty }) => {
  const first = pending<Response>();
  const read = jest.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce(ok(result));
  await renderTracking(<Screen />, path => path.startsWith("/coaching-comments") ? undefined : read());
  expect(await screen.findByText(loading)).toBeVisible();
  first.resolve(fail(503, "TEMPORARY", "Chưa tải được. Vui lòng thử lại."));
  await click("Thử lại");
  expect(await screen.findByText(empty)).toBeVisible();
  if (Screen === Schedule) expect(screen.getByLabelText("Đặt lịch tập")).toBeDisabled();
}, 30_000); // Lần đầu hiển thị danh sách khi bộ nhớ đệm Jest trống, như coachMeals.

it("mở giáo án từ danh sách theo đúng mã", async () => {
  await renderTracking(<Plans />, () => ok({ ...list, total: 1, items: [summary] }));
  await click("Xem Buổi chân ngày 19/12/2026");
  expect(router.push).toHaveBeenCalledWith({ pathname: "/workout-plan", params: { id } });
});

it("buổi có giáo án: chạm mở giáo án, nhấn giữ vẫn xem được chi tiết buổi", async () => {
  const item = {
    id: "b".repeat(24), occurrenceDateKey: today, startTime: "18:00", endTime: "19:15", exerciseType: "Gym", status: "scheduled",
    canEdit: false, canCancel: false, trainerName: "An", lastEditAt: null, revision: 0, notes: "",
  };
  await renderTracking(<Schedule />, path => path.startsWith("/workout-plans")
    ? ok({ ...list, total: 1, items: [{ ...summary, dateKey: today }] }) : ok({ ...week, items: [item] }));
  const card = await screen.findByLabelText(/^Buổi chân, .*18:00$/);
  await fireEvent.press(card);
  expect(router.push).toHaveBeenLastCalledWith({ pathname: "/workout-plan", params: { id } });
  expect(screen.queryByText(/19:15/)).toBeNull();
  await fireEvent(card, "longPress");
  expect(await screen.findByText(/19:15/)).toBeVisible();
});

it("giáo án hiển thị số lần, ghi chú, hướng dẫn, nhận xét và ẩn dữ liệu khi mất quyền", async () => {
  const read = jest.fn().mockResolvedValueOnce(ok(plan)).mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(fail(404, "WORKOUT_PLAN_NOT_FOUND", "Không còn giáo án."));
  const send = await renderTracking(<Plan />, path => path.startsWith("/workout-plans/") ? read() : undefined);
  expect(await screen.findByText("Goblet Squat")).toBeVisible();
  expect(screen.getByText(/3 sets 8 reps RPE 7 RIR 3/)).toBeVisible();
  expect(screen.getByText(/Giảm tạ/)).toBeVisible();
  expect(screen.getByText("Thở đều")).toBeVisible();
  await click("Xem hướng dẫn Goblet Squat");
  expect(router.push).toHaveBeenCalledWith({ pathname: "/exercise", params: { id } });
  await waitFor(() => expect(send).toHaveBeenCalledWith(expect.stringContaining("/coaching-comments/workout_plan/" + id), expect.anything()));
  const control = RefreshControl as typeof RefreshControl & { latestRef: RefreshControl };
  await act(async () => { await control.latestRef.props.onRefresh?.(); });
  expect(await screen.findByText(/Đang mất mạng/)).toBeVisible();
  expect(screen.getByText("Goblet Squat")).toBeVisible();
  await click("Thử lại");
  expect(await screen.findByText("Không còn giáo án.")).toBeVisible();
  expect(screen.queryByText("Goblet Squat")).toBeNull();
});

it.each(screenWidths)("thư viện %i px lọc được nhóm cơ và dụng cụ", async width => {
  setViewport(width);
  const send = await renderTracking(<Exercises />, () => ok({ ...list, muscleGroups: ["Chest"], items: [exercise], total: 1 }));
  expect(await screen.findByText("Dumbbell Press")).toBeVisible();
  expectKeyboardScroll(screen.getByLabelText("Tìm bài tập"));
  await fireEvent.changeText(screen.getByLabelText("Tìm bài tập"), "Press");
  await click("Bộ lọc");
  expect(screen.getByLabelText("Cơ ngực")).toHaveStyle({ minHeight: size.touch, flexBasis: "42%" });
  await click("Cơ ngực");
  await click("Tạ đơn");
  await click("Áp dụng bộ lọc");
  await waitFor(() => expect(send.mock.calls.some(([url]) => {
    const params = new URL(url).searchParams;
    return params.get("equipment") === "dumbbell" && params.get("muscleGroup") === "Chest" && params.get("search") === "Press";
  })).toBe(true));
  await click("Xem bài Dumbbell Press");
  expect(router.push).toHaveBeenCalledWith({ pathname: "/exercise", params: { id } });
});

it("hướng dẫn tiếng Việt, mở lại video khi lỗi", async () => {
  const play = jest.spyOn(Linking, "openURL").mockRejectedValueOnce(new Error()).mockResolvedValueOnce(undefined);
  const videoUrl = "https://res.cloudinary.com/sample/video/upload/test.mp4";
  await renderTracking(<Exercise />, () => ok({
    ...exercise, videoUrl, description: "Giữ lưng thẳng", instructions: [{ title: "Bắt đầu", description: "Cầm tạ" }],
  }));
  expect(await screen.findByText("Cơ ngực")).toBeVisible();
  expect(screen.getByText("Cầm tạ")).toBeVisible();
  await click("Xem video hướng dẫn");
  await click("Thử lại video");
  expect(play).toHaveBeenCalledWith(videoUrl);
});

it("đặt lịch không gửi hai lần, thử lại cùng mã sau khi mất phản hồi", async () => {
  const saves: Record<string, unknown>[] = [];
  const first = pending<Response>();
  await renderTracking(<Schedule />, (path, method, body) => {
    if (method === "POST") {
      saves.push(body);
      return saves.length === 1 ? first.promise : ok({ id, occurrenceDateKey: body.occurrenceDateKey, idempotentReplay: true });
    }
    if (path.includes("busy-times")) return ok([{ startTime: "10:00", endTime: "11:00" }]);
    return ok(week);
  });
  await click("Đặt lịch tập");
  expect(await screen.findByText(/10:00 đến 11:00/)).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText("Giờ bắt đầu"), "1734");
  expect(screen.getByLabelText("Kiểm tra lịch")).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText("Giờ bắt đầu"), "1730");
  await click("Kiểm tra lịch");
  await click("Xác nhận đặt lịch");
  expect(screen.getByLabelText("Xác nhận đặt lịch")).toBeDisabled();
  expect(saves).toHaveLength(1);
  first.resolve(fail(503, "UNAVAILABLE", "Chưa nhận được phản hồi."));
  expect(await screen.findByText("Chưa nhận được phản hồi.")).toBeVisible();
  await click("Xác nhận đặt lịch");
  expect(await screen.findByText("Đã đặt lịch")).toBeVisible();
  expect(saves[0]).toMatchObject({ clientRequestId: expect.any(String), startTime: "17:30" });
  expect(saves[1]).toEqual(saves[0]);
});

it("đổi lịch tự đặt theo phiên bản và không báo trống khi tải giờ bận thất bại", async () => {
  const date = shiftDateKey(today, 2);
  const monday = shiftDateKey(date, -((new Date(date).getUTCDay() + 6) % 7));
  const row = {
    id, occurrenceDateKey: date, startTime: "09:00", endTime: "10:30", exerciseType: "Tự do (Khách đăng ký)",
    status: "scheduled", canCancel: true, canEdit: true, trainerName: "An", lastEditAt: null, revision: 2, notes: "",
  };
  const slots = jest.fn().mockResolvedValueOnce(fail(503, "TEMPORARY")).mockResolvedValue(ok([]));
  const send = await renderTracking(<Schedule />, (path, method) => {
    if (method === "PUT") return ok({ id, occurrenceDateKey: date, idempotentReplay: false });
    if (path.includes("busy-times")) return slots();
    return ok({ ...week, startDateKey: monday, items: [row] });
  });
  if (monday !== startDateKey) await click("Tuần sau");
  await fireEvent.press(await screen.findByLabelText(/^Buổi bạn tự đặt, .*09:00$/));
  await click("Đổi giờ");
  expect(await screen.findByText("Chưa kiểm tra được lịch.")).toBeVisible();
  expect(screen.getByLabelText("Kiểm tra lịch")).toBeDisabled();
  await click("Thử lại");
  expect(await screen.findByText("HLV chưa có lịch bận trong ngày.")).toBeVisible();
  // HLV đã chỉnh buổi này thành 90 phút nên đổi giờ vẫn giữ 90 phút.
  expect(screen.getByText("90 phút")).toBeVisible();
  expect(screen.queryByLabelText("Chỉnh giờ kết thúc")).toBeNull();
  await click("Muộn hơn 15 phút");
  await click("Kiểm tra lịch");
  await click("Xác nhận đổi lịch");
  expect(await screen.findByText("Đã đổi lịch tập.")).toBeVisible();
  const change = send.mock.calls.find(([, init]) => init.method === "PUT");
  expect(JSON.parse(change?.[1].body)).toMatchObject({ revision: 2, startTime: "09:15", endTime: "10:45", clientRequestId: expect.any(String) });
});

it("đổi tuần và xác nhận hủy, gửi đúng phiên bản", async () => {
  const row = {
    id, occurrenceDateKey: today, startTime: "18:00", endTime: "19:00", exerciseType: "Gym",
    status: "scheduled", canCancel: true, canEdit: false, trainerName: "An", lastEditAt: null, revision: 3, notes: "Sân sau",
  };
  const send = await renderTracking(<Schedule />, (path, method) => {
    if (method === "DELETE") return ok({ id, occurrenceDateKey: today, idempotentReplay: false });
    return ok({ ...week, items: path.endsWith(startDateKey) ? [row] : [] });
  });
  await fireEvent.press(await screen.findByLabelText(/^Buổi bạn tự đặt, .*18:00$/));
  expect(await screen.findByText("Sân sau")).toBeVisible();
  expect(screen.getByLabelText("Đổi giờ")).toBeDisabled();
  await click("Đóng");
  await click("Tuần sau");
  expect(await screen.findByText("Tuần này chưa có lịch tập.")).toBeVisible();
  await click("Tuần này");
  await fireEvent.press(await screen.findByLabelText(/^Buổi bạn tự đặt, .*18:00$/));
  await waitFor(() => expect(screen.getByLabelText("Hủy buổi này")).toBeEnabled());
  await click("Hủy buổi này");
  await click("Xác nhận hủy lịch");
  expect(await screen.findByText("Đã hủy lịch tập.")).toBeVisible();
  expect(send).toHaveBeenCalledWith(expect.stringContaining("/training-bookings/" + id), expect.objectContaining({
    method: "DELETE", body: expect.stringContaining('"revision":3'),
  }));
});
