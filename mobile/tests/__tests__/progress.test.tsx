import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import Progress from "../../app/progress";
import { fail, ok, pending } from "../fixtures";
import { assessment, assessments, emptyProgress, progress } from "../journalFixtures";
import { renderTracking } from "../tracking";

const mockParams: { section?: string } = {};
jest.mock("expo-router", () => jest.requireActual("../trackingParams").trackingParams(() => mockParams));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(() => {
  jest.restoreAllMocks();
  delete mockParams.section;
});

const tap = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const self = {
  ...progress, accessMode: "self_managed",
  compliance: { mealCompliance: progress.compliance.mealCompliance, habitCompliance: progress.compliance.habitCompliance },
};
const older = {
  ...assessment, weekStartDateKey: "2026-12-07", measuredDateKey: "2026-12-10",
  segments: { ...assessment.segments, trunk: { ...assessment.segments.trunk, leanKg: 2, leanReferencePercent: 100 } },
};
const oldest = { ...older, weekStartDateKey: "2025-11-10", measuredDateKey: "2025-11-13", deviceLabel: "Máy B" };

it("tiến trình tải, lỗi, thử lại, trống chỉ số và trống kết quả đo", async () => {
  const first = pending<Response>();
  const get = jest.fn().mockReturnValueOnce(first.promise).mockReturnValue(ok(emptyProgress));
  await renderTracking(<Progress />, path => path.startsWith("/progress")
    ? get() : ok({ ...assessments, items: [], total: 0 }));
  expect(await screen.findByText("Đang tải tiến trình…")).toBeVisible();
  first.resolve(fail(503, "UNAVAILABLE", "Chưa tải được tiến trình."));
  expect(await screen.findByText("Chưa tải được tiến trình.")).toBeVisible();
  await tap("Thử lại");
  expect(await screen.findByText("Chưa có dữ liệu tiến trình trong khoảng này.")).toBeVisible();
  await tap("Số đo cơ thể");
  expect(await screen.findByText("Chưa có dữ liệu cân nặng trong khoảng đang chọn.")).toBeVisible();
  expect(await screen.findByText("HLV chưa gửi kết quả đo nào")).toBeVisible();
  await tap("Phân bố thành phần cơ thể");
  expect(await screen.findByText("Chưa có kết quả đo được gửi.")).toBeVisible();
});

it("thiếu quyền hiện thông báo, không mở trang giá hay tải đánh giá", async () => {
  mockParams.section = "composition";
  const link = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  const request = await renderTracking(<Progress />, () =>
    fail(403, "PROGRESS_ENTITLEMENT_REQUIRED", "Bạn cần có gói coaching hoặc HT Fitness+ còn hiệu lực để xem tiến trình."));
  expect(await screen.findByText("Chưa có gói huấn luyện")).toBeVisible();
  expect(screen.getByText(/Bạn cần có gói coaching/)).toBeVisible();
  expect(screen.queryByText("Xem gói huấn luyện")).toBeNull();
  expect(link).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(3);
});

it("mức độ thực hiện, đồ thị cân nặng, ngày bắt đầu kỳ gộp, lịch sử và khoảng hiển thị", async () => {
  const paths: string[] = [];
  await renderTracking(<Progress />, path => {
    paths.push(path);
    return ok(progress);
  });
  await tap("Mức độ thực hiện");
  expect(await screen.findByText("Lịch tập với HLV")).toBeVisible();
  expect(screen.getByText("75%")).toBeVisible();
  expect(screen.getByText("3 trên 4 lần")).toBeVisible();
  await tap("7 ngày");
  await waitFor(() => expect(paths).toContain("/progress?days=7"));
  await tap("Số đo cơ thể");
  const chart = await screen.findByLabelText(/Biểu đồ cân nặng.*giảm.*gần nhất 63,5 kg/i);
  expect(chart).toBeVisible();
  expect(screen.getByText("Giảm 0,5 kg")).toBeVisible();
  expect(screen.queryByLabelText("7 ngày")).toBeNull();
  await tap("Điểm trước");
  expect(screen.getByText(/01\/12\/2026: 64 kg/)).toBeVisible();
  await tap("Lịch sử số đo");
  expect(await screen.findByText("01/12/2026")).toBeVisible();
  await tap("6 tháng");
  await waitFor(() => expect(paths).toContain("/progress?days=180"));
  await tap("Sức khỏe trung bình");
  await waitFor(() => expect(paths).toContain("/progress?days=90"));
  expect(screen.queryByLabelText("6 tháng")).toBeNull();
});

it("tự theo dõi chỉ có mức độ cá nhân, nhận diện giá trị cũ và mức đau bằng 0", async () => {
  mockParams.section = "composition";
  const request = await renderTracking(<Progress />, () => ok(self));
  expect(await screen.findByLabelText("Mức độ thực hiện")).toBeVisible();
  expect(screen.queryByLabelText("Phân bố thành phần cơ thể")).toBeNull();
  await tap("Mức độ thực hiện");
  expect(await screen.findByText("Bữa ăn đã lưu")).toBeVisible();
  expect(screen.getByText("Thói quen cá nhân")).toBeVisible();
  expect(screen.queryByText("Lịch tập với HLV")).toBeNull();
  await tap("Sức khỏe trung bình");
  expect(await screen.findByText(/Trung bình 1 ngày ghi nhận/)).toBeVisible();
  await tap("Năng lượng");
  expect(await screen.findByLabelText(/Biểu đồ năng lượng.*gần nhất Rất sung sức/i)).toBeVisible();
  await tap("Mức đau");
  expect(await screen.findByLabelText(/Biểu đồ mức đau.*gần nhất Không đau/i)).toBeVisible();
  expect(request.mock.calls.some(([url]) => url.includes("body-assessments"))).toBe(false);
});

it("thông báo mở đánh giá, so sánh đúng đơn vị và chỉ nối dữ liệu tương thích, lọc theo năm", async () => {
  mockParams.section = "composition";
  const first = { ...assessments, items: [assessment, older], limit: 2, total: 3 };
  await renderTracking(<Progress />, path => {
    if (path.startsWith("/progress")) return ok(progress);
    return ok(path.includes("page=1") ? first : { ...assessments, page: 2, limit: 2, total: 3, items: [oldest] });
  });
  expect(await screen.findByText("Đo buổi sáng")).toBeVisible();
  expect(screen.getByText(/Máy A/)).toBeVisible();
  expect(screen.getAllByText("Tăng 0,5 kg")[0]).toBeVisible();
  expect(screen.getByLabelText("Lần đo đầu tiên")).toBeDisabled();
  await tap("So với mức tham chiếu (%)");
  expect((await screen.findAllByText("Tăng 10 điểm"))[0]).toBeVisible();
  await tap("Tải thêm lần đo");
  await waitFor(() => expect(screen.getByLabelText("Lần đo đầu tiên")).toBeEnabled());
  await tap("Lần đo đầu tiên");
  expect(await screen.findByText(/Khác thiết bị hoặc nguồn đo/)).toBeVisible();
  expect(screen.getByText(/Không tính chênh lệch phần trăm/)).toBeVisible();
  await tap("2025");
  expect(await screen.findByText(/Chưa có dữ liệu khối nạc/)).toBeVisible();
  await tap("Khối lượng (kg)");
  await tap("Tay trái");
  await tap("Khối mỡ");
  expect(await screen.findByLabelText(/Biểu đồ khối mỡ.*tay trái.*gần nhất 1 kg/i)).toBeVisible();
});

it("phân trang bị thu hồi quyền sẽ ẩn các đánh giá đã tải", async () => {
  mockParams.section = "composition";
  await renderTracking(<Progress />, path => {
    if (path.startsWith("/progress")) return ok(progress);
    return path.includes("page=1") ? ok({ ...assessments, total: 21 })
      : fail(403, "COACHING_REQUIRED", "Bạn không còn quyền xem kết quả đo này.");
  });
  expect(await screen.findByText("Đo buổi sáng")).toBeVisible();
  await tap("Tải thêm lần đo");
  expect(await screen.findByText("Bạn không còn quyền xem kết quả đo này.")).toBeVisible();
  expect(screen.queryByText("Đo buổi sáng")).toBeNull();
});
