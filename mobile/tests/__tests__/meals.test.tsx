import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { testQueue } from "../mealDevice";
import Meals from "../../app/meals";
import Notifications from "../../app/notifications";
import { preferences } from "../customerFixtures";
import Today from "../../app/index";
import { AuthGate } from "../../src/auth/AuthGate";
import { MobileDevice } from "../../src/device";
import { PushRegistration } from "../../src/push/registerPush";
import { DeviceEvents } from "../../src/push/DeviceEvents";
import { shiftDateKey } from "../../src/ui/dates";
import * as calendar from "../../src/ui/useVietnamToday";
import { member, today, inbox } from "../customerFixtures";
import { fail, ok, pending } from "../fixtures";
import { comment, emptyDay, logged, mealDay, thread } from "../mealFixtures";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), navigate: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({ dateKey: "2026-12-18" }),
}));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

function setup() {
  const device = new MobileDevice(testQueue(), new PushRegistration());
  const { session, fetchImpl } = member(device);
  const show = (element = <Meals />) => render(
    <AuthGate session={session}><DeviceEvents />{element}</AuthGate>,
  );
  return { device, session, fetchImpl, show };
}

it("Tổng quan mở Bữa ăn đúng ngày", async () => {
  const { show, fetchImpl } = setup();
  fetchImpl.mockImplementation(async (url: string) => url.includes("/today/") ? ok(today) : ok(inbox));
  await show(<Today />);
  await fireEvent.press(await screen.findByLabelText("Mở bữa ăn trong ngày"));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/meals", params: { dateKey: today.dateKey } });
});

it("chờ dữ liệu, tải lại sau lỗi, trạng thái trống rồi chụp ảnh và xếp hàng khi chưa có mạng", async () => {
  const { show, fetchImpl, device } = setup();
  const delayed = pending<Response>();
  fetchImpl.mockReturnValueOnce(delayed.promise).mockResolvedValueOnce(ok(emptyDay));
  await show();
  expect(await screen.findByRole("progressbar", { name: "Đang tải bữa ăn" })).toBeVisible();
  delayed.resolve(fail(503, "UNAVAILABLE", "Thử lại sau nhé."));
  expect(await screen.findByText("Thử lại sau nhé.")).toBeVisible();
  await fireEvent.press(screen.getByText("Thử lại"));
  expect(await screen.findByText("Chụp bữa đầu tiên")).toBeVisible();
  await fireEvent.press(screen.getByText("Thêm bữa ăn"));
  await fireEvent.changeText(screen.getByLabelText("Tên bữa ăn"), "Bữa trưa");
  await fireEvent.changeText(screen.getByLabelText("Món đã ăn"), "Cơm cá");
  await fireEvent.press(screen.getByText("Chụp ảnh"));
  expect(await screen.findByLabelText("Ảnh bữa ăn đã chọn")).toBeVisible();
  await fireEvent.press(screen.getByText("Lưu bữa ăn"));
  expect(await screen.findByText("Đang chờ gửi")).toBeVisible();
  expect(screen.getByText("Cơm cá")).toBeVisible();
  expect(device.queue.snapshot()).toHaveLength(1);
  expect(JSON.stringify(device.queue.snapshot())).not.toContain("file:");
  await fireEvent.press(screen.getByLabelText("Nộp dinh dưỡng"));
  await fireEvent.press(screen.getByText("Xác nhận nộp"));
  expect(device.queue.snapshot().map(row => row.kind)).toEqual(["meal", "submit"]);
});

it.each([
  ["2026-12-17", false],
  ["2026-12-18", true],
  ["2026-12-25", true],
  ["2026-12-26", false],
])("mất mạng khi mở 18/12 lần đầu, giới hạn ghi theo ngày Việt Nam %s", async (current, canAdd) => {
  const clock = jest.spyOn(calendar, "useVietnamToday").mockReturnValue(current);
  try {
    const { show, fetchImpl } = setup();
    fetchImpl.mockRejectedValue(new Error("offline"));
    await show();
    expect(await screen.findByLabelText("Thử lại")).toBeVisible();
    if (canAdd) {
      expect(screen.getByLabelText("Thêm bữa ăn")).toBeEnabled();
    } else {
      expect(screen.queryByLabelText("Thêm bữa ăn")).toBeNull();
      expect(screen.getByText(/hôm nay và 7 ngày trước/)).toBeVisible();
    }
  } finally {
    clock.mockRestore();
  }
});

it("nháp ngoại tuyến vẫn đọc được nhưng không thể đưa vào hàng đợi sau khi qua hạn lúc nửa đêm", async () => {
  const clock = jest.spyOn(calendar, "useVietnamToday").mockReturnValue("2026-12-25");
  try {
    const { show, session, fetchImpl, device } = setup();
    fetchImpl.mockRejectedValue(new Error("offline"));
    await show();
    await fireEvent.press(await screen.findByLabelText("Thêm bữa ăn"));
    await fireEvent.changeText(screen.getByLabelText("Tên bữa ăn"), "Bữa sáng");
    await fireEvent.changeText(screen.getByLabelText("Món đã ăn"), "Bánh mì");
    clock.mockReturnValue("2026-12-26");
    await screen.rerender(<AuthGate session={session}><DeviceEvents /><Meals /></AuthGate>);
    expect(screen.getByLabelText("Món đã ăn")).toHaveDisplayValue("Bánh mì");
    expect(screen.getByText(/hôm nay và 7 ngày trước/)).toBeVisible();
    expect(screen.getByLabelText("Lưu bữa ăn")).toBeDisabled();
    expect(device.queue.snapshot()).toHaveLength(0);
  } finally {
    clock.mockRestore();
  }
});

it("ngày tải thành công hết hạn lúc nửa đêm thì không thể xác nhận nộp bằng dữ liệu cũ", async () => {
  const clock = jest.spyOn(calendar, "useVietnamToday").mockReturnValue("2026-12-24");
  try {
    const { show, session, fetchImpl, device } = setup();
    fetchImpl.mockResolvedValue(ok({ ...emptyDay, entries: [{ ...logged, photoId: undefined }] }));
    await show();
    expect(await screen.findByLabelText("Thêm bữa ăn")).toBeEnabled();
    clock.mockReturnValue("2026-12-25");
    await screen.rerender(<AuthGate session={session}><DeviceEvents /><Meals /></AuthGate>);
    expect(screen.getByLabelText("Thêm bữa ăn")).toBeEnabled();
    await fireEvent.press(await screen.findByLabelText("Nộp dinh dưỡng"));
    expect(screen.getByLabelText("Xác nhận nộp")).toBeEnabled();
    clock.mockReturnValue("2026-12-26");
    await screen.rerender(<AuthGate session={session}><DeviceEvents /><Meals /></AuthGate>);
    expect(screen.queryByLabelText("Xác nhận nộp")).toBeNull();
    expect(screen.queryByLabelText("Thêm bữa ăn")).toBeNull();
    expect(screen.getByText(logged.description)).toBeVisible();
    expect(screen.getByText(/hôm nay và 7 ngày trước/)).toBeVisible();
    expect(device.queue.snapshot()).toHaveLength(0);
  } finally {
    clock.mockRestore();
  }
});

it("thực đơn, tổng, ảnh chỉ trong bộ nhớ, xem lớn và nhận xét dưới ngày", async () => {
  const { fetchImpl, show } = setup();
  let links = 0;
  fetchImpl.mockImplementation(async (url: string) => {
    if (url.endsWith("/url")) return ok({ url: "https://image.invalid/" + ++links, expiresInSeconds: 300 });
    if (url.includes("/coaching-comments")) return ok(thread);
    return ok(mealDay);
  });
  await show();
  expect(await screen.findByText("Thực đơn mùa đông")).toBeVisible();
  expect(await screen.findByText(comment.body)).toBeVisible();
  expect(screen.getByText("Đã gửi")).toBeVisible();
  expect(screen.getByText(/Yến mạch/)).toBeVisible();
  const image = await screen.findByLabelText("Ảnh Bữa trưa");
  expect(image.props.cachePolicy).toBe("memory");
  await fireEvent(image, "error");
  await waitFor(() => expect(links).toBe(2));
  await fireEvent.press(await screen.findByLabelText("Xem ảnh Bữa trưa"));
  await fireEvent.press(screen.getByLabelText("Đóng ảnh"));
  await fireEvent.press(screen.getByLabelText("Sửa Bữa trưa"));
  expect(screen.getByDisplayValue(logged.description)).toBeVisible();
  await fireEvent.press(screen.getByLabelText("Quay lại"));
  await fireEvent.press(screen.getByLabelText("Ghi Bữa sáng"));
  await fireEvent.changeText(screen.getByLabelText("Số gam Yến mạch"), "80");
  await fireEvent.press(screen.getByText("Lưu bữa ăn"));
  expect(await screen.findByText("Đang chờ gửi")).toBeVisible();
});

it("ngày đã nộp chỉ xem và ảnh đã xóa có thông báo", async () => {
  const { show, fetchImpl } = setup();
  fetchImpl.mockImplementation(async (url: string) => {
    if (url.endsWith("/url")) return fail(404, "MEAL_PHOTO_NOT_FOUND");
    if (url.includes("/coaching-comments")) return ok(thread);
    return ok({ ...mealDay, canEdit: false, submittedAt: "2026-12-18T09:00:00.000Z" });
  });
  await show();
  expect(await screen.findByText("Đã nộp dinh dưỡng")).toBeVisible();
  expect(await screen.findByText("Ảnh đã bị xóa")).toBeVisible();
  expect(screen.queryByText("Thêm bữa ăn")).toBeNull();
  expect(screen.queryByLabelText("Sửa Bữa trưa")).toBeNull();
});

it("có ảnh mà không gõ món thì vẫn lưu được, không ảnh thì vẫn phải ghi món", async () => {
  const { show, fetchImpl, device } = setup();
  fetchImpl.mockImplementation(async () => ok(emptyDay));
  await show();
  await fireEvent.press(await screen.findByText("Thêm bữa ăn"));
  await fireEvent.changeText(screen.getByLabelText("Tên bữa ăn"), "Bữa trưa");
  await fireEvent.press(screen.getByText("Lưu bữa ăn"));
  expect(screen.getByText("Hãy nhập tên bữa ăn và món đã ăn.")).toBeVisible();
  expect(device.queue.snapshot()).toHaveLength(0);
  await fireEvent.press(screen.getByText("Chụp ảnh"));
  await screen.findByLabelText("Ảnh bữa ăn đã chọn");
  await fireEvent.press(screen.getByText("Lưu bữa ăn"));
  expect(device.queue.snapshot()[0]).toMatchObject({ body: { mealName: "Bữa trưa", description: "Món trong ảnh" } });
});

it("chưa tải được ngày vì mất mạng thì không nói đây là bữa đầu tiên", async () => {
  const { show, fetchImpl } = setup();
  fetchImpl.mockRejectedValueOnce(new TypeError("Network request failed")).mockResolvedValue(ok(emptyDay));
  await show();
  expect(await screen.findByText("Chụp bữa vừa ăn")).toBeVisible();
  expect(screen.queryByText("Chụp bữa đầu tiên")).toBeNull();
  await fireEvent.press(screen.getByText("Thử lại"));
  expect(await screen.findByText("Chụp bữa đầu tiên")).toBeVisible();
  expect(screen.queryByText("Chụp bữa vừa ăn")).toBeNull();
});

it("chọn ngày trên lịch chỉ đổi ngày khi bấm Xem ngày này", async () => {
  const { show, fetchImpl } = setup();
  fetchImpl.mockImplementation(async () => ok(emptyDay));
  await show();
  await screen.findByText("Chụp bữa đầu tiên");
  await fireEvent.press(screen.getByLabelText("Chọn ngày"));
  await fireEvent.press(await screen.findByLabelText("Tuần trước"));
  expect(router.setParams).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText("Xem ngày này"));
  expect(router.setParams).toHaveBeenCalledWith({ dateKey: shiftDateKey(emptyDay.dateKey, -7) });
});

it("cho phép chọn công thức, lưu và xem bữa từ phản hồi sau khi mạng trở lại", async () => {
  const { show, fetchImpl, device } = setup();
  const recipeId = "a".repeat(24);
  const name = "Cháo bí đỏ";
  fetchImpl.mockImplementation(async (url: string) => {
    if (url.includes("/recipes")) return ok({ items: [{ id: recipeId, name }], total: 1, page: 1, limit: 20 });
    if (url.includes("/meals/")) return ok({
      ...emptyDay, entries: [{
        ...logged, mode: "recipe", label: name, mealName: "", description: "", photoId: undefined,
        recipeId, entryId: url.split("/").pop(),
      }],
    });
    return ok(emptyDay);
  });
  await show();
  await fireEvent.press(await screen.findByText("Thêm bữa ăn"));
  await fireEvent.press(screen.getByText("Công thức"));
  await fireEvent.press(await screen.findByText(name));
  await fireEvent.press(screen.getByText("Lưu bữa ăn"));
  expect(device.queue.snapshot()[0]).toMatchObject({ body: { mode: "recipe", recipeId } });
  await act(async () => { await device.queue.online(true); });
  expect(await screen.findByText("Đã gửi")).toBeVisible();
  expect(screen.getByText(name)).toBeVisible();
  expect(device.queue.snapshot()).toHaveLength(0);
});

it("gửi trả lời, sửa rồi xóa lời của mình trong nhật ký ngày", async () => {
  const { show, fetchImpl } = setup();
  let mine = { ...comment, actorRole: "user", isMine: true, editKey: "a".repeat(64), id: "b".repeat(24), body: "" };
  const methods: string[] = [];
  fetchImpl.mockImplementation(async (url: string, options: RequestInit) => {
    if (!url.includes("/coaching-comments")) return ok({ ...mealDay, entries: [] });
    if (options.method === "GET") return ok({ ...thread, items: mine.body ? [comment, mine] : [comment] });
    const body = JSON.parse(String(options.body));
    methods.push(options.method!);
    if (options.method === "DELETE") mine = { ...mine, status: "removed", body: "" };
    else mine = { ...mine, body: body.body };
    return ok(mine);
  });
  await show();
  await fireEvent.changeText(await screen.findByLabelText("Trả lời huấn luyện viên"), "Em đã đọc.");
  await fireEvent.press(screen.getByText("Gửi trả lời"));
  await fireEvent.press(await screen.findByText("Sửa trả lời"));
  await fireEvent.changeText(screen.getByLabelText("Sửa câu trả lời"), "Em cảm ơn.");
  await fireEvent.press(screen.getByText("Lưu thay đổi"));
  expect(await screen.findByText("Em cảm ơn.")).toBeVisible();
  await fireEvent.press(screen.getByText("Xóa trả lời"));
  await fireEvent.press(screen.getByText("Xác nhận xóa"));
  await waitFor(() => expect(screen.queryByText("Em cảm ơn.")).toBeNull());
  expect(methods).toEqual(["POST", "PATCH", "DELETE"]);
});

it("hiện quyền hệ điều hành và nút mở cài đặt thiết bị", async () => {
  const { show, fetchImpl } = setup();
  fetchImpl.mockImplementation(async (url: string) => url.includes("preferences") ? ok(preferences) : ok(inbox));
  await show(<Notifications />);
  await fireEvent.press(await screen.findByText("Cài đặt thông báo"));
  expect(await screen.findByText("Chưa cấp quyền")).toBeVisible();
  expect(screen.getByText("Cho phép thông báo")).toBeVisible();
  expect(screen.getByText("Mở cài đặt thiết bị")).toBeVisible();
});
