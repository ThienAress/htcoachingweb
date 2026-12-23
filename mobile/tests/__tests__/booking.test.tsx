import "../mealDevice";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { BackHandler } from "react-native";
import Schedule from "../../app/training-schedule";
import { shiftDateKey, vietnamDateKey } from "../../src/ui/dates";
import { clockTime, dayLabel, otherTimes, timeError } from "../../src/workouts/bookingTime";
import { fail, ok, pending } from "../fixtures";
import { renderTracking } from "../tracking";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => ({ dateKey: mockDay, book: "1" }),
}));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

jest.setTimeout(30_000);
afterEach(() => {
  restoreViewport();
  jest.restoreAllMocks();
});

const day = "2026-12-23";
const now = Date.parse(day + "T08:00:00+07:00");
const mockDay = shiftDateKey(vietnamDateKey(), 2);
const busy = { startTime: "10:00", endTime: "11:00" };
const check = (startTime: string, endTime: string, occurrenceDateKey = day) =>
  timeError({ startTime, endTime, occurrenceDateKey, notes: "" }, [busy], now);

it("hai khoảng chỉ chạm mép thì đặt được, lấn vào giờ bận thì nêu đúng khoảng", () => {
  expect(check("09:00", "10:00")).toBeUndefined();
  expect(check("11:00", "12:00")).toBeUndefined();
  expect(check("09:00", "10:15")).toContain("HLV bận từ 10:00 đến 11:00");
  expect(check("10:45", "11:30")).toContain("HLV bận");
});

it("khóa giờ đã qua và giới hạn đúng 56 ngày theo giờ Việt Nam", () => {
  expect(check("07:45", "08:45")).toContain("đã qua");
  expect(check("08:00", "09:00")).toContain("đã qua");
  expect(check("08:15", "09:15")).toBeUndefined();
  const last = shiftDateKey(day, 56);
  expect(check("08:00", "09:00", last)).toBeUndefined();
  expect(check("08:15", "09:15", last)).toContain("56 ngày");
  expect(check("00:00", "01:00", shiftDateKey(day, 57))).toContain("56 ngày");
});

it("thời lượng 15 đến 240 phút, kết thúc lúc nửa đêm gửi 00:00", () => {
  expect(clockTime(1440)).toBe("00:00");
  expect(check("23:45", "00:00")).toBeUndefined();
  expect(check("20:00", "00:00")).toBeUndefined();
  expect(check("19:45", "00:00")).toContain("4 giờ");
  expect(check("20:15", "20:15")).toContain("15 phút");
  expect(check("23:45", "00:15")).toContain("24:00");
  expect(check("00:00", "00:15", shiftDateKey(day, 1))).toBeUndefined();
});

it("chỉ loại chính buổi đang đổi trong ngày đó, giữ các buổi khác", () => {
  const booking = {
    ...busy, id: "a".repeat(24), occurrenceDateKey: day, exerciseType: "Gym", status: "scheduled" as const,
    canEdit: true, canCancel: true, trainerName: "An", lastEditAt: null, revision: 0, notes: "",
  };
  const slot = { ...booking, startTime: "10:15" };
  expect(timeError(slot, otherTimes([busy], day, booking), now)).toBeUndefined();
  expect(timeError(slot, otherTimes([busy, busy], day, booking), now)).toContain("HLV bận");
  expect(otherTimes([busy], shiftDateKey(day, 1), booking)).toEqual([busy]);
});

const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const review = () => screen.getByLabelText("Kiểm tra lịch");
const submit = () => screen.getByLabelText("Xác nhận đặt lịch");

async function openForm(handle?: Parameters<typeof renderTracking>[1]) {
  const send = await renderTracking(<Schedule />, (path, method, body) => {
    const custom = handle?.(path, method, body);
    if (custom) return custom;
    if (path.includes("busy-times")) return ok([]);
    if (path.includes("training-bookings/me")) {
      return ok({ startDateKey: path.split("=")[1], trainerName: "An", items: [] });
    }
  });
  await waitFor(() => expect(review()).toBeEnabled());
  return send;
}

it.each(screenWidths)("lịch %i px chỉ tải các tuần đang xem, kiểm tra lại khi chọn ngày", async width => {
  setViewport(width, 1.3);
  const other = shiftDateKey(mockDay, 1);
  const send = await openForm(path => {
    if (path.includes("busy-times") && path.endsWith(other)) return ok([busy]);
  });
  const weeks = send.mock.calls.filter(([url]) => url.includes("/training-bookings/me"));
  expect(weeks.length).toBeLessThanOrEqual(3);
  expect(screen.getByText("60 phút")).toBeVisible();
  for (const label of ["Dài hơn 15 phút", "Ngắn hơn 15 phút", "Chỉnh giờ kết thúc"]) {
    expect(screen.queryByLabelText(label)).toBeNull();
  }
  await press("09:00");
  await press("Muộn hơn 15 phút");
  expect(review()).toBeEnabled();
  await press(dayLabel(other));
  expect(await screen.findByText(/HLV bận từ 10:00 đến 11:00/)).toBeVisible();
  expect(screen.getByLabelText("09:00")).toBeEnabled();
  expect(screen.getByLabelText("10:00")).toBeDisabled();
  expect(review()).toBeDisabled();
  await press("11:00");
  expect(review()).toBeEnabled();
});

it("quay lại trên Android đóng bảng xác nhận, giữ ghi chú đến khi chọn bỏ", async () => {
  const hardware = jest.spyOn(BackHandler, "addEventListener");
  await openForm();
  await fireEvent.changeText(screen.getByLabelText("Ghi chú cho HLV"), "Nghỉ vai");
  await press("Kiểm tra lịch");
  let modal = submit();
  while (!modal.props.onRequestClose && modal.parent) modal = modal.parent;
  expect(modal.props.onRequestClose).toEqual(expect.any(Function));
  await fireEvent(modal, "requestClose");
  expect(screen.queryByLabelText("Xác nhận đặt lịch")).toBeNull();
  expect(screen.getByDisplayValue("Nghỉ vai")).toBeVisible();
  const back = async () => {
    const listener = hardware.mock.calls.filter(([event]) => event === "hardwareBackPress").at(-1)?.[1];
    await act(async () => { expect(listener?.({ type: "hardwareBackPress", timeStamp: Date.now() })).toBe(true); });
  };
  await back();
  await press("Tiếp tục chỉnh sửa");
  expect(screen.getByDisplayValue("Nghỉ vai")).toBeVisible();
  await back();
  await press("Bỏ thay đổi");
  expect(await screen.findByText("Lịch tập")).toBeVisible();
});

it.each([403, 404, 409, 429])("lỗi %i hiển thị đúng câu của máy chủ và tải lại giờ bận", async status => {
  let reads = 0;
  await openForm((path, method) => {
    if (method === "POST") return fail(status, "BOOKING_ERROR", "Cần kiểm tra lịch một lần nữa.");
    if (path.includes("busy-times")) {
      reads += 1;
      return ok(reads === 1 ? [] : [{ startTime: "18:00", endTime: "19:00" }]);
    }
  });
  await press("Kiểm tra lịch");
  await press("Xác nhận đặt lịch");
  expect(await screen.findByText("Cần kiểm tra lịch một lần nữa.")).toBeVisible();
  await waitFor(() => expect(reads).toBe(2));
  expect(submit()).toBeDisabled();
  await press("Xem lại");
  expect(await screen.findByText(/HLV bận từ 18:00 đến 19:00/)).toBeVisible();
  expect(review()).toBeDisabled();
});

it("bấm xác nhận liên tiếp chỉ gửi một lần, thử lại cùng mã sau khi mất phản hồi", async () => {
  const first = pending<Response>();
  const writes: Record<string, unknown>[] = [];
  await openForm((_, method, body) => {
    if (method === "POST") {
      writes.push(body);
      if (writes.length === 1) return first.promise;
      return ok({ id: "b".repeat(24), occurrenceDateKey: mockDay, idempotentReplay: true });
    }
  });
  await press("Kiểm tra lịch");
  const confirm = submit();
  await fireEvent.press(confirm);
  await fireEvent.press(confirm);
  expect(writes).toHaveLength(1);
  await waitFor(() => expect(submit()).toBeDisabled());
  first.resolve(fail(503, "UNAVAILABLE", "Chưa nhận được phản hồi."));
  expect(await screen.findByText("Chưa nhận được phản hồi.")).toBeVisible();
  await press("Xem lại");
  await press("Kiểm tra lịch");
  await press("Xác nhận đặt lịch");
  expect(await screen.findByText("Đã đặt lịch")).toBeVisible();
  expect(writes).toHaveLength(2);
  expect(writes[0]).toMatchObject({ clientRequestId: expect.any(String), occurrenceDateKey: mockDay });
  expect(writes[1]).toEqual(writes[0]);
  expect(writes[0]).toMatchObject({ startTime: "18:00", endTime: "19:00" });
  await press("Đặt thêm buổi");
  expect(await screen.findByText(dayLabel(shiftDateKey(mockDay, 1)))).toBeVisible();
});
