import "../mealDevice";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Dimensions, RefreshControl } from "react-native";
import Journal from "../../app/journal";
import Progress from "../../app/progress";
import { chartModel } from "../../src/progress/chart";
import { size } from "../../src/theme";
import { fail, ok } from "../fixtures";
import { day, progress } from "../journalFixtures";
import { renderTracking } from "../tracking";

jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({ dateKey: "2026-12-18" }) }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

const original = Dimensions.get("window");
const originalScreen = Dimensions.get("screen");
afterEach(() => Dimensions.set({ window: original, screen: originalScreen }));

it.each([360, 390, 420])("nút cùng hàng, vùng chạm và tọa độ trong biểu đồ ở %i px", async width => {
  Dimensions.set({ window: { ...original, width }, screen: { ...originalScreen, width } });
  await renderTracking(<Progress />, () => ok(progress));
  const option = await screen.findByLabelText("Số đo cơ thể");
  expect(option).toHaveStyle({ minHeight: size.touch, flexBasis: "42%", alignSelf: "stretch" });
  expect(screen.getByLabelText("30 ngày")).toHaveStyle({ minHeight: size.touch, flexBasis: "28%" });
  const chart = screen.getByLabelText(/Biểu đồ cân nặng/);
  const measured = width - 156;
  await fireEvent.layout(chart, { width: measured });
  await fireEvent.press(chart, { nativeEvent: { locationX: 9 } });
  expect(screen.getByText(/01\/12\/2026 · 64 kg/)).toBeVisible();
  await fireEvent.press(chart, { nativeEvent: { locationX: measured - 8 } });
  expect(screen.getByText(/14\/12\/2026 · 63,5 kg/)).toBeVisible();
  const model = chartModel([
    { dateKey: "2026-12-15", value: 7 },
    { dateKey: "2026-12-01", value: 0 },
    { dateKey: "2026-12-08", value: 3 },
    { dateKey: "2026-12-10", value: null },
  ], measured);
  expect(model?.points.map(point => point.x)).toEqual([8, measured / 2, measured - 8]);
  expect(model?.path.match(/M/g)).toHaveLength(2);
});

it("làm mới lỗi mạng giữ bản nháp, thu hồi quyền thì ẩn dữ liệu đã tải", async () => {
  const read = jest.fn().mockReturnValueOnce(ok(day))
    .mockReturnValueOnce(fail(503, "UNAVAILABLE", "Chưa tải được nhật ký."))
    .mockReturnValueOnce(fail(403, "JOURNAL_ENTITLEMENT_REQUIRED", "Cần gói tập để xem nhật ký."));
  await renderTracking(<Journal />, path => path === "/daily-journals/" + day.dateKey ? read() : undefined);
  await fireEvent.changeText(await screen.findByLabelText("Giấc ngủ (giờ)"), "7,5");
  // Bộ giả lập React Native cung cấp điều khiển kéo để làm mới qua latestRef.
  const refresh = RefreshControl as typeof RefreshControl & { latestRef: RefreshControl };
  await act(async () => { await refresh.latestRef.props.onRefresh?.(); });
  expect(await screen.findByText("Chưa tải được nhật ký.")).toBeVisible();
  expect(screen.getByLabelText("Giấc ngủ (giờ)")).toHaveDisplayValue("7,5");
  await fireEvent.press(screen.getByLabelText("Thử lại"));
  await waitFor(() => expect(screen.getByText("Cần gói tập để xem nhật ký.")).toBeVisible());
  expect(screen.queryByText("Xem gói huấn luyện")).toBeNull();
  expect(screen.queryByLabelText("Giấc ngủ (giờ)")).toBeNull();
});
