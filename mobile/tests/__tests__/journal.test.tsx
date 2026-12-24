import "../mealDevice";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import Journal from "../../app/journal";
import { fail, ok, pending, profile } from "../fixtures";
import { dailyHabit, day, habit, target, timeline } from "../journalFixtures";
import { comment } from "../mealFixtures";
import { renderTracking } from "../tracking";
import { tap } from "../tap";

jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({ dateKey: "2026-12-18" }) }));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

const root = "/daily-journals/" + day.dateKey;
const self = { ...day, accessMode: "self_managed", sharedNote: null };
const saved = { ...day, revision: 1, journalId: profile.id };
const submitted = { ...saved, status: "submitted" };
const list = { items: [dailyHabit], dateKey: day.dateKey };
const fill = async (name: string, value: string) => fireEvent.changeText(await screen.findByLabelText(name), value);

// Lần dựng màn đầu tiên có thể phải biên dịch React Native khi bộ nhớ đệm Jest trống.
it("lưu thói quen không báo đã lưu hay khóa phần sức khỏe đang nhập của khách tự theo dõi", async () => {
  const marked = { ...self, journalId: profile.id, revision: 1 };
  const write = jest.fn()
    .mockReturnValueOnce(ok(marked))
    .mockReturnValueOnce(ok({ ...marked, revision: 2, wellness: { ...day.wellness, sleepHours: 7.5 } }));
  await renderTracking(<Journal />, (path, method, input) => {
    if (method === "PUT") return write(input);
    if (path === root) return ok(self);
    if (path.startsWith("/coaching-habits")) return ok({
      ...list, items: [{ ...dailyHabit, completion: write.mock.calls.length ? "completed" : null }],
    });
  });
  await fill("Giấc ngủ (giờ)", "7,5");
  await tap("Đã làm, Đi bộ");
  await waitFor(() => expect(screen.getByLabelText("Đã làm, Đi bộ")).toBeChecked());
  expect(write.mock.calls[0][0].patch).not.toHaveProperty("wellness");
  expect(screen.queryByText("Đã lưu")).toBeNull();
  expect(screen.getByLabelText("Giấc ngủ (giờ)")).toHaveDisplayValue("7,5");
  await waitFor(() => expect(screen.getByLabelText("Lưu nhật ký")).toBeEnabled());
  await tap("Lưu nhật ký");
  expect(await screen.findByText("Đã lưu")).toBeVisible();
  expect(write.mock.calls[1][0]).toMatchObject({
    expectedRevision: 1, patch: { wellness: { sleepHours: 7.5 } },
  });
}, 30_000);

it("đang tải, lỗi và thử lại, mục tiêu trống, thói quen trống, nhật ký đã khóa", async () => {
  const first = pending<Response>();
  const read = jest.fn().mockReturnValueOnce(first.promise).mockReturnValue(ok({
    ...day, canEdit: false, canManageHabits: false,
  }));
  await renderTracking(<Journal />, path => path === root ? read() : undefined);
  expect(await screen.findByText("Đang tải nhật ký ngày…")).toBeVisible();
  first.resolve(fail(503, "UNAVAILABLE", "Chưa tải được nhật ký."));
  expect(await screen.findByText("Chưa tải được nhật ký ngày")).toBeVisible();
  await tap("Thử lại");
  expect(await screen.findByText("HLV chưa đặt mục tiêu cho ngày này.")).toBeVisible();
  expect(await screen.findByText("Chưa có thói quen trong ngày.")).toBeVisible();
  expect(screen.getByLabelText("Gửi nhật ký ngày")).toBeDisabled();
  expect(screen.getByLabelText("Tạo thói quen cá nhân")).toBeDisabled();
  expect(screen.getByLabelText("Giấc ngủ (giờ)")).toBeDisabled();
});

it("thiếu gói hiện thông báo, không dẫn ra trang giá hay tải dữ liệu riêng", async () => {
  const request = await renderTracking(<Journal />, () =>
    fail(403, "JOURNAL_ENTITLEMENT_REQUIRED", "Cần gói tập để xem nhật ký."));
  expect(await screen.findByText("Cần gói tập để xem nhật ký.")).toBeVisible();
  expect(screen.queryByText("Xem gói huấn luyện")).toBeNull();
  expect(request).toHaveBeenCalledTimes(3);
});

it("nhập theo mục tiêu, cảnh báo, xác nhận thiếu, lỗi giữ nháp, gửi lại đúng một lần và đọc nhận xét", async () => {
  const retry = pending<Response>();
  const write = jest.fn().mockReturnValueOnce(fail(503, "UNAVAILABLE", "Chưa lưu được."))
    .mockReturnValueOnce(retry.promise);
  await renderTracking(<Journal />, (path, method, input) => {
    if (path.startsWith("/wellness-targets")) return ok(target);
    if (path.endsWith("/timeline")) return ok(timeline);
    if (method === "POST") return write(path, input);
  });
  expect(await screen.findByText("HLV dặn: " + target.note)).toBeVisible();
  expect(await screen.findByText("Đã nhận xét")).toBeVisible();
  await fill("Giấc ngủ (giờ)", "7,5");
  await fill("Nước uống (lít)", "2,2");
  expect(screen.getByText("Mục tiêu 2 lít")).toBeVisible();
  expect(screen.getByLabelText("Mục tiêu nước uống").props.accessibilityValue.now).toBe(100);
  await tap("Đau nhiều");
  expect(screen.getByText(/Mức đau cao/)).toBeVisible();
  expect(screen.getByText(/Mức đau cao/)).toHaveTextContent(/gặp bác sĩ/);
  await fill("Vị trí đau", "Vai");
  await fill("Ghi chú cho HLV", "Xin góp ý");
  await tap("Gửi nhật ký ngày");
  expect(screen.getByText(/năng lượng, cảm giác đói, căng thẳng, đau mỏi/)).toBeVisible();
  expect(write).not.toHaveBeenCalled();
  await tap("Vẫn gửi");
  expect(await screen.findByText(/^Chưa gửi được\./)).toBeVisible();
  expect(screen.getByLabelText("Giấc ngủ (giờ)")).toHaveDisplayValue("7,5");
  await tap("Thử gửi lại");
  await waitFor(() => expect(screen.getByLabelText("Gửi nhật ký ngày")).toBeDisabled());
  expect(write).toHaveBeenCalledTimes(2);
  expect(write.mock.calls[1]).toEqual(write.mock.calls[0]);
  expect(write.mock.calls[0][0]).toBe(root + "/submit");
  expect(write.mock.calls[0][1].patch).toMatchObject({
    wellness: { sleepHours: 7.5, waterMl: 2200, pain: 9, painArea: "Vai" }, notes: { shared: "Xin góp ý" },
  });
  retry.resolve(ok(submitted));
  expect(await screen.findByText(comment.body)).toBeVisible();
  await waitFor(() => expect(screen.getByLabelText("Cập nhật sức khỏe")).toBeEnabled());
});

it("dùng một lượt cập nhật sau nộp, không ghi đè thói quen hay bữa ăn", async () => {
  const write = jest.fn().mockReturnValue(ok({ ...submitted, revision: 2, correctionCount: 1 }));
  await renderTracking(<Journal />, (path, method, input) => {
    if (path === root) return ok(submitted);
    if (method === "POST") return write(path, input);
  });
  await tap("Cập nhật sức khỏe");
  await fill("Số bước", "200001");
  expect(screen.getByLabelText("Gửi cập nhật")).toBeDisabled();
  await fill("Số bước", "1.800");
  await tap("Gửi cập nhật");
  await tap("Vẫn gửi");
  expect(await screen.findByText(/đã dùng lượt cập nhật duy nhất/i)).toBeVisible();
  expect(write.mock.calls[0][0]).toBe(root + "/corrections");
  expect(write.mock.calls[0][1].patch.wellness.steps).toBe(1800);
  expect(Object.keys(write.mock.calls[0][1].patch).sort()).toEqual(["notes", "wellness"]);
  expect(screen.queryByLabelText("Cập nhật sức khỏe")).toBeNull();
});

it("tự theo dõi chỉ lưu cá nhân, cập nhật nhiều lần, hủy khôi phục bản lưu", async () => {
  const write = jest.fn().mockReturnValue(ok({
    ...self, revision: 1, journalId: profile.id, wellness: { ...day.wellness, sleepHours: 8 },
  }));
  const reads: string[] = [];
  await renderTracking(<Journal />, (path, method, input) => {
    if (method === "PUT") return write(input);
    reads.push(path);
    if (path === root) return ok(self);
  });
  await fill("Giấc ngủ (giờ)", "8");
  await tap("Lưu nhật ký");
  await tap("Cập nhật sức khỏe");
  await fill("Giấc ngủ (giờ)", "7");
  await tap("Hủy cập nhật sức khỏe");
  expect(screen.getByLabelText("Giấc ngủ (giờ)")).toHaveDisplayValue("8");
  expect(write.mock.calls[0][0].patch).not.toHaveProperty("notes");
  expect(screen.getByLabelText("Số đo tuần")).toBeVisible();
  expect(screen.queryByLabelText("Ghi chú cho HLV")).toBeNull();
  expect(screen.queryByLabelText("Gửi nhật ký ngày")).toBeNull();
  expect(reads.some(path => /timeline|wellness-targets|comments/.test(path))).toBe(false);
});

it("tự theo dõi lưu nhật ký hỏng thì vẫn báo chưa lưu được", async () => {
  await renderTracking(<Journal />, (path, method) => {
    if (method === "PUT") return fail(503, "UNAVAILABLE", "Chưa thể lưu.");
    if (path === root) return ok(self);
  });
  await fill("Giấc ngủ (giờ)", "8");
  await tap("Lưu nhật ký");
  expect(await screen.findByText(/^Chưa lưu được\./)).toBeVisible();
  expect(screen.getByText("Thử lưu lại")).toBeVisible();
});

it("giá trị sức khỏe bằng 0 vẫn là dữ liệu đã lưu, bản đang sửa thì chưa", async () => {
  await renderTracking(<Journal />, path => path === root ? ok({
    ...self, journalId: profile.id, revision: 1, wellness: { ...day.wellness, steps: 0 },
  }) : undefined);
  expect(await screen.findByText("Đã lưu")).toBeVisible();
  await tap("Cập nhật sức khỏe");
  await fill("Số bước", "500");
  expect(screen.queryByText("Đã lưu")).toBeNull();
  await tap("Hủy cập nhật sức khỏe");
  expect(screen.getByLabelText("Số bước")).toHaveDisplayValue("0");
  expect(screen.getByText("Đã lưu")).toBeVisible();
});

it("đánh dấu nguyên tử, lý do sau nộp và quy tắc thói quen HLV", async () => {
  const write = jest.fn().mockReturnValue(ok({ ...submitted, revision: 2, correctionCount: 1 }));
  await renderTracking(<Journal />, (path, method, input) => {
    if (path.startsWith("/coaching-habits")) return ok({ ...list, items: [{ ...dailyHabit, createdByRole: "trainer" }] });
    if (path === root) return ok(submitted);
    if (method === "POST") return write(path, input);
  });
  const mark = await screen.findByLabelText("Đã làm, Đi bộ");
  expect(mark).toBeDisabled();
  await tap("Tùy chọn cho Đi bộ");
  expect(screen.getByLabelText("Bỏ qua, Đi bộ")).toBeDisabled();
  expect(screen.queryByLabelText("Sửa Đi bộ")).toBeNull();
  await tap("Đóng tùy chọn");
  await fill("Lý do chỉnh sửa thói quen sau khi gửi", "Vừa tập");
  await fireEvent.press(mark);
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  expect(write.mock.calls[0][0]).toBe(root + "/corrections");
  expect(write.mock.calls[0][1]).toMatchObject({
    expectedRevision: 1, reason: "Vừa tập", patch: { habitCompletions: [{ habitId: profile.id, status: "completed" }] },
  });
  await waitFor(() => expect(screen.getByLabelText("Đã làm, Đi bộ")).toBeDisabled());
});

it("tạo thói quen tự theo dõi, chọn ngày, sửa, tạm dừng, tiếp tục và xác nhận lưu trữ", async () => {
  const writes = jest.fn();
  let items: typeof dailyHabit[] = [];
  await renderTracking(<Journal />, (path, method, input) => {
    if (path === root) return ok(self);
    if (path.startsWith("/coaching-habits/me")) return ok({ ...list, items });
    if (path.startsWith("/coaching-habits")) {
      writes(path, method, input);
      const status = (input.status ?? "active") as typeof dailyHabit.status;
      items = status === "archived" ? [] : [{ ...dailyHabit, status, version: writes.mock.calls.length }];
      return ok({ ...habit, status, version: writes.mock.calls.length });
    }
  });
  await tap("Tạo thói quen cá nhân");
  expect(screen.queryByText("Chia sẻ thói quen này với HLV")).toBeNull();
  await fill("Tên thói quen", "Đi bộ");
  await tap("T2");
  await tap("Tạo thói quen");
  await tap("Tùy chọn cho Đi bộ");
  await tap("Sửa Đi bộ");
  expect(writes.mock.calls[0][2]).toMatchObject({
    visibility: "private", title: "Đi bộ", schedule: { startDateKey: day.dateKey, daysOfWeek: [1, 2, 3, 4, 5, 6] },
  });
  await fill("Mô tả", "Sau ăn");
  await tap("Cập nhật thói quen");
  for (const action of ["Tạm dừng", "Tiếp tục", "Lưu trữ"]) {
    await tap("Tùy chọn cho Đi bộ");
    await tap(action + " Đi bộ");
  }
  expect(writes).toHaveBeenCalledTimes(4);
  await tap("Xác nhận lưu trữ");
  expect(await screen.findByText("Chưa có thói quen trong ngày.")).toBeVisible();
  expect(writes.mock.calls.map(([, method, input]) => [method, input.status])).toEqual([
    ["POST", undefined], ["PUT", undefined], ["POST", "paused"], ["POST", "active"], ["POST", "archived"],
  ]);
});
