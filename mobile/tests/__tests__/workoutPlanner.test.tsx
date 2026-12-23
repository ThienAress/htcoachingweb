import "../mealDevice";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { printToFileAsync } from "expo-print";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import { Platform } from "react-native";
import { restoreViewport, screenWidths, setViewport, tablet } from "../viewports";
import Planner from "../../app/workout-planner";
import { groupEntries, newEntry, workoutSections } from "../../src/workouts/planner";
import { shareWorkout } from "../../src/workouts/shareWorkout";
import { workoutHtml } from "../../src/workouts/workoutPdf";
import { fail, ok, pending } from "../fixtures";
import { renderTracking } from "../tracking";

let mockOffline = false;
const mockDelete = jest.fn();
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => mockOffline }));
jest.mock("expo-router", () => ({ useIsFocused: () => true, useLocalSearchParams: () => ({}) }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
jest.mock("expo-file-system", () => ({
  Paths: { cache: { uri: "file:///cache/" } },
  File: class {
    exists = true;
    constructor(readonly uri: string) {}
    delete() { mockDelete(this.uri); }
  },
}));
jest.mock("expo-print", () => ({ printToFileAsync: jest.fn() }));
jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));

const uri = "file:///cache/Print/ht.pdf";
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const fill = async (label: string, value: string) => fireEvent.changeText(await screen.findByLabelText(label), value);
const sample = { ...newEntry("Cơ ngực", "Bench Press"), id: "bench" };

beforeEach(() => {
  jest.mocked(isAvailableAsync).mockResolvedValue(true);
  jest.mocked(printToFileAsync).mockResolvedValue({ uri, numberOfPages: 1 });
  jest.mocked(shareAsync).mockResolvedValue(undefined);
});
afterEach(() => {
  restoreViewport();
  mockOffline = false;
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it("giữ bài và ghi chú khi xoay máy tính bảng rồi thu cửa sổ với chữ lớn", async () => {
  setViewport(tablet.portrait);
  await renderTracking(<Planner />, () => undefined);
  await press("Thêm bài tập");
  await fill("Tên bài tập", "Squat");
  await press("Chân");
  await fill("Lưu ý", "Giữ lưng thẳng");
  await act(async () => setViewport(tablet.landscape, 1.3));
  expect(screen.getByLabelText("Tên bài tập")).toHaveDisplayValue("Squat");
  await act(async () => setViewport(tablet.split, 1.3, tablet.landscape));
  expect(screen.getByLabelText("Lưu ý")).toHaveDisplayValue("Giữ lưng thẳng");
  await press("Thêm vào lịch");
  expect(await screen.findByText("Squat")).toBeVisible();
  expect(screen.getByText("Giữ lưng thẳng")).toBeVisible();
});

it.each(screenWidths)("thêm, sửa, đổi phần và xóa bài trong nhóm kết hợp ở %i px", async width => {
  setViewport(width);
  await renderTracking(<Planner />, () => undefined);
  expect(await screen.findByLabelText("Xuất lịch tập PDF")).toBeDisabled();
  await press("Thêm bài tập");
  expect(screen.getByLabelText("Thêm vào lịch")).toBeDisabled();
  await fill("Tên bài tập", "  Bench Press  ");
  await press("Cơ vai");
  await press("Cơ ngực");
  expect(screen.getByLabelText("Tên buổi tập")).toHaveDisplayValue("Cơ ngực + Cơ vai");
  await fill("Số hiệp (Sets)", "3");
  await fill("Số lần lặp (Reps)", "10");
  await fill("Nhịp độ (Tempo)", "2-1-1");
  await fill("Thời lượng", "1 phút");
  await fill("Lưu ý", "Giữ lưng ổn định");
  await press("Thêm vào lịch");
  expect(await screen.findByText("1 buổi, 1 bài tập")).toBeVisible();
  expect(screen.getByText("3 sets, 10 reps, Nhịp 2-1-1, Thời lượng 1 phút")).toBeVisible();
  await press("Sửa Bench Press");
  await press("Khởi động");
  expect(screen.queryByLabelText("Số lần lặp (Reps)")).toBeNull();
  expect(screen.queryByLabelText("Nhịp độ (Tempo)")).toBeNull();
  await press("Lưu thay đổi");
  expect(await screen.findByText("3 sets, Thời lượng 1 phút")).toBeVisible();
  expect(screen.getByText("Giữ lưng ổn định")).toBeVisible();
  await press("Xóa Bench Press");
  await press("Giữ lại");
  await press("Xóa Bench Press");
  await press("Xác nhận xóa");
  expect(await screen.findByText("Chưa có bài tập trong lịch.")).toBeVisible();
});

it("tìm bài từ thư viện, thử lại, mở trang 2, giữ bản nháp khi hủy sửa", async () => {
  const calls: string[] = [];
  await renderTracking(<Planner />, path => {
    calls.push(path);
    if (calls.length === 1) return fail(503, "UNAVAILABLE", "Thư viện đang bận.");
    const params = new URLSearchParams(path.split("?")[1]);
    const page = Number(params.get("page"));
    const items = params.get("search") === "Row" ? [{
      id: "a".repeat(24), name: page === 1 ? "Seated Row" : "Cable Row",
      muscleGroup: "Back", imageUrl: null, technicalDifficultyRating: 3,
    }] : [];
    return ok({ muscleGroups: ["Back"], items, total: items.length ? 21 : 0, page, limit: 20 });
  });
  await press("Thêm bài tập");
  await press("Chọn từ thư viện");
  expect(await screen.findByText("Thư viện đang bận.")).toBeVisible();
  await press("Thử lại");
  expect(await screen.findByText(/Bạn có thể tự nhập tên bài/)).toBeVisible();
  await fill("Tìm trong thư viện", " Row ");
  await press("Tìm bài");
  await press("Trang sau");
  await press("Chọn Cable Row");
  expect(calls.at(-1)).toContain("view=library");
  expect(screen.getByLabelText("Tên buổi tập")).toHaveDisplayValue("Cơ lưng");
  await press("Thêm vào lịch");
  await press("Sửa Cable Row");
  await fill("Tên bài tập", "Chưa lưu");
  await press("Hủy");
  await press("Tiếp tục sửa");
  expect(screen.getByLabelText("Tên bài tập")).toHaveDisplayValue("Chưa lưu");
  await press("Hủy");
  await press("Bỏ thay đổi");
  expect(screen.getByText("Cable Row")).toBeVisible();
  await press("Thêm bài vào Cơ lưng");
  await fill("Tên bài tập", "Lat Pulldown");
  await fill("Tên buổi tập", "Tập với máy");
  await press("Thêm vào lịch");
  expect(await screen.findByText("2 buổi, 2 bài tập")).toBeVisible();
  await press("Xóa toàn bộ lịch");
  await press("Xác nhận xóa");
  expect(await screen.findByLabelText("Xuất lịch tập PDF")).toBeDisabled();
});

it("mất mạng vẫn soạn lịch, xuất được sau lỗi và bỏ qua lần bấm lặp", async () => {
  mockOffline = true;
  const waiting = pending<void>();
  jest.mocked(shareAsync).mockRejectedValueOnce(new Error()).mockReturnValueOnce(waiting.promise);
  await renderTracking(<Planner />, () => undefined);
  await press("Góp ý bài tập");
  await fill("Tên bài muốn bổ sung", "Box Squat");
  expect(screen.getByLabelText("Gửi góp ý")).toBeDisabled();
  await press("Thêm bài tập");
  expect(screen.getByLabelText("Chọn từ thư viện")).toBeDisabled();
  await fill("Tên bài tập", "Squat");
  await press("Chân");
  await press("Thêm vào lịch");
  await press("Xuất lịch tập PDF");
  expect(await screen.findByText(/Chưa xuất được lịch tập/)).toBeVisible();
  expect(isAvailableAsync).toHaveBeenCalledTimes(1);
  expect(printToFileAsync).toHaveBeenCalledWith(expect.objectContaining({ html: expect.stringContaining("Squat") }));
  expect(shareAsync).toHaveBeenCalledTimes(1);
  expect(mockDelete).toHaveBeenCalledWith(uri);
  await press("Thử xuất lại PDF");
  await waitFor(() => expect(shareAsync).toHaveBeenCalledTimes(2));
  await press("Xuất lịch tập PDF");
  expect(printToFileAsync).toHaveBeenCalledTimes(2);
  expect(shareAsync).toHaveBeenCalledWith(uri, expect.objectContaining({ mimeType: "application/pdf", UTI: "com.adobe.pdf" }));
  expect(mockDelete).toHaveBeenCalledTimes(1);
  waiting.resolve();
  await waitFor(() => expect(screen.getByLabelText("Xuất lịch tập PDF")).toBeEnabled());
  if (Platform.OS === "ios") expect(mockDelete).toHaveBeenCalledTimes(2);
  expect(screen.getByText("Squat")).toBeVisible();
});

it("giữ góp ý khi lỗi, gửi lại đúng tên một lần và thu gọn được", async () => {
  const delayed = pending<Response>();
  const writes: unknown[] = [];
  await renderTracking(<Planner />, (path, method, body) => {
    writes.push([path, method, body]);
    return writes.length === 1 ? fail(429, "RATE_LIMIT", "Vui lòng gửi sau.") : delayed.promise;
  });
  await press("Góp ý bài tập");
  await fill("Tên bài muốn bổ sung", " x ");
  expect(screen.getByLabelText("Gửi góp ý")).toBeDisabled();
  await fill("Tên bài muốn bổ sung", "  Box Squat  ");
  await press("Gửi góp ý");
  expect(await screen.findByText("Vui lòng gửi sau.")).toBeVisible();
  await press("Gửi góp ý");
  await press("Gửi góp ý");
  const request = ["/exercise-suggestions", "POST", { name: "Box Squat" }];
  expect(writes).toEqual([request, request]);
  delayed.resolve(ok({ received: true }));
  expect(await screen.findByText("Đã gửi góp ý. Cảm ơn bạn!")).toBeVisible();
  expect(screen.getByLabelText("Tên bài muốn bổ sung")).toHaveDisplayValue("");
  await press("Thu gọn");
  expect(screen.queryByLabelText("Tên bài muốn bổ sung")).toBeNull();
});

it("xếp đúng năm phần và in tiếng Việt, ký tự đặc biệt, ngày Việt Nam, không lẫn buổi", () => {
  const entries = workoutSections.map(({ name }, i) => ({
    ...sample, section: name, id: String(i), name: "Bài " + i, tips: "Đều & chậm <chú ý>",
  })).reverse();
  entries.push({ ...sample, group: 'Vai "A"', name: "Dumbbell Press" });
  const groups = groupEntries(entries);
  expect(groups[0]?.sections.map(part => part.name)).toEqual(workoutSections.map(part => part.name));
  expect(groups[1]?.sections).toHaveLength(1);
  const html = workoutHtml(entries, new Date("2026-12-19T20:00:00Z"));
  expect(html).toContain("20/12/2026");
  expect(html).toContain("Đều &amp; chậm &lt;chú ý&gt;");
  expect(html).toContain("Vai &quot;A&quot;");
  expect(html.indexOf("Bài 0")).toBeLessThan(html.indexOf("Bài 4"));
  expect(html.match(/<article>/g)).toHaveLength(2);
  expect(html).not.toMatch(/https?:|<chú ý>/);
});

it("không tạo file rỗng hoặc tạo file khi không thể chia sẻ", async () => {
  await expect(shareWorkout([])).resolves.toBe(false);
  jest.mocked(isAvailableAsync).mockResolvedValueOnce(false);
  await expect(shareWorkout([sample])).resolves.toBe(false);
  expect(printToFileAsync).not.toHaveBeenCalled();
  expect(shareAsync).not.toHaveBeenCalled();
});

it("Android giữ tệp cho ứng dụng nhận rồi xóa bản tạm sau khi chia sẻ", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  jest.useFakeTimers();
  try {
    await expect(shareWorkout([sample])).resolves.toBe(true);
    expect(mockDelete).not.toHaveBeenCalled();
    jest.advanceTimersByTime(60_000);
    expect(mockDelete).toHaveBeenCalledWith(uri);
    expect(mockDelete).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it("cộng trừ số hiệp, giữ nguyên khoảng số lần tự nhập trong lịch và PDF", async () => {
  await renderTracking(<Planner />, () => undefined);
  await press("Thêm bài tập");
  await fill("Tên bài tập", "Squat");
  await press("Chân");
  await press("Cơ mông");
  await press("Thêm một hiệp");
  await press("Bớt một lần");
  expect(screen.getByLabelText("Số hiệp (Sets)")).toHaveDisplayValue("4");
  expect(screen.getByLabelText("Số lần lặp (Reps)")).toHaveDisplayValue("9");
  await fill("Số lần lặp (Reps)", "8–12");
  expect(screen.getByLabelText("Bớt một lần")).toBeDisabled();
  expect(screen.getByLabelText("Thêm một lần")).toBeDisabled();
  await press("Thêm vào lịch");
  expect(await screen.findByText("4 sets, 8–12 reps")).toBeVisible();
  await press("Xuất lịch tập PDF");
  await waitFor(() => expect(printToFileAsync).toHaveBeenCalledTimes(1));
  const html = jest.mocked(printToFileAsync).mock.calls[0]?.[0]?.html;
  expect(html).toContain("Lịch tập: Chân, mông");
  expect(html).toContain("Bài tập đa khớp");
  expect(html).toContain("4 sets, 8–12 reps");
  expect(html).not.toContain("COMPOUND TRAINING");
});

it("quay lại trên Android đóng danh sách chọn bài trước khi hỏi bỏ bản nháp", async () => {
  await renderTracking(<Planner />, () => ok({ items: [], page: 1, total: 0, limit: 20, muscleGroups: [] }));
  async function back(label: string) {
    let modal = await screen.findByLabelText(label);
    while (!modal.props.onRequestClose && modal.parent) modal = modal.parent;
    expect(modal.props.onRequestClose).toEqual(expect.any(Function));
    await fireEvent(modal, "requestClose");
  }
  await press("Thêm bài tập");
  await fill("Tên bài tập", "Dumbbell Row");
  await press("Chọn từ thư viện");
  await back("Nhập tên bài");
  expect(screen.getByLabelText("Tên bài tập")).toHaveDisplayValue("Dumbbell Row");
  await back("Hủy");
  await back("Tiếp tục sửa");
  expect(screen.getByLabelText("Tên bài tập")).toHaveDisplayValue("Dumbbell Row");
  await back("Hủy");
  await press("Bỏ thay đổi");
  expect(screen.getByLabelText("Xuất lịch tập PDF")).toBeDisabled();
});
