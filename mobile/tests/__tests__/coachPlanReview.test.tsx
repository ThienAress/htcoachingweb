import "../mealDevice";
import { screen, waitFor } from "@testing-library/react-native";
import { mountPlans, planId, planOf, root, rowLabel, tap, today, type } from "../coachPlanFixtures";
import { fail, ok } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(restoreViewport);

const sent = planOf({ status: "published" });
const blank = { setsAssessment: "", repsAssessment: "", tempoAssessment: "", maxWeight: "", failReason: "" };
const openSent = () => tap(rowLabel(sent, "đã giao"));

it.each(screenWidths)("chấm từng bài, bắt buộc lý do không đạt rồi hoàn thành ở %i px", async width => {
  setViewport(width);
  const { calls } = await mountPlans({ plans: [sent] });
  await openSent();
  expect(await screen.findByText("Đánh giá sau tập")).toBeVisible();
  expect(screen.getByLabelText("Lưu đánh giá")).toBeDisabled();
  await tap("4 sets của Goblet Squat, chưa chấm");
  await tap("4 sets của Goblet Squat, đạt");
  await tap("Đạt hết các bài");
  expect(screen.getByLabelText("4 sets của Goblet Squat, không đạt")).toBeVisible();
  expect(screen.getByLabelText("Nhịp 3-1-1 của Goblet Squat, đạt")).toBeVisible();
  expect(screen.getByLabelText("10 reps của Leg Press, đạt")).toBeVisible();
  await type("Tạ lớn nhất của Leg Press, kg", "82,5kg");
  expect(screen.getByLabelText("Tạ lớn nhất của Leg Press, kg")).toHaveDisplayValue("82,5");
  expect(screen.queryByLabelText("Tạ lớn nhất của Jumping Jack, kg")).toBeNull();
  await tap("Thêm ghi chú cho Leg Press");
  await type("Ghi chú thêm cho Leg Press", "Chân đặt cao");
  await tap("Cần cải thiện");
  await tap("Xuất sắc");
  await tap("Xuất sắc");
  await tap("Đạt yêu cầu");
  await tap("Lưu đánh giá");
  expect(await screen.findByText("Đã lưu đánh giá.")).toBeVisible();
  await tap("Hoàn thành giáo án");
  expect(await screen.findByText("Hãy ghi lý do không đạt cho Goblet Squat.")).toBeVisible();
  await type("Lý do không đạt của Goblet Squat", " Mỏi lưng ");
  await tap("Hoàn thành giáo án");
  expect(await screen.findByText("Hoàn thành giáo án?")).toBeVisible();
  await tap("Xác nhận: Hoàn thành");
  expect(await screen.findByText("Đã hoàn thành giáo án. Khách xem được kết quả rồi.")).toBeVisible();
  expect(screen.getByText("Đánh giá cả buổi: Đạt yêu cầu")).toBeVisible();
  expect(screen.getByText("Tạ lớn nhất: 82,5 kg")).toBeVisible();
  expect(screen.getByText("Mỏi lưng")).toBeVisible();
  for (const label of ["Lưu đánh giá", "Hoàn thành giáo án", "Đạt hết các bài", "Tạ lớn nhất của Leg Press, kg"]) {
    expect(screen.queryByLabelText(label)).toBeNull();
  }
  const pass = { ...blank, setsAssessment: "pass", repsAssessment: "pass" };
  const results = (failReason: string) => [blank, { ...pass, setsAssessment: "fail", tempoAssessment: "pass", failReason },
    { ...pass, maxWeight: "82.5", failReason: "Chân đặt cao" }];
  const path = root + "/" + planId + "/assessment";
  expect(calls).toEqual([
    { method: "PUT", path, body: { updatedAt: sent.updatedAt, status: "published", overallAssessment: "ĐẠT YÊU CẦU", results: results("") } },
    { method: "PUT", path, body: { updatedAt: "2026-12-23T04:00:00.000Z", status: "completed", overallAssessment: "ĐẠT YÊU CẦU", results: results("Mỏi lưng") } },
  ]);
}, 40_000);

it("bỏ phần đang chấm phải xác nhận, nhân bản chỉ khi đã lưu và mở ngay bản nháp mới", async () => {
  const { calls } = await mountPlans({ plans: [sent] });
  await openSent();
  await tap("4 sets của Leg Press, chưa chấm");
  await tap("Nhân bản");
  expect(await screen.findByText("Hãy lưu thay đổi trước khi nhân bản.")).toBeVisible();
  await tap("Danh sách giáo án");
  await tap("Xác nhận: Bỏ thay đổi");
  await openSent();
  await tap("Nhân bản");
  expect(await screen.findByLabelText("Tên giáo án")).toHaveDisplayValue("Thân dưới (Bản sao)");
  expect(screen.getByText("Đã nhân bản thành bản nháp mới. Hãy chọn ngày tập rồi gửi cho khách.")).toBeVisible();
  expect(calls).toEqual([{ method: "POST", path: root + "/" + planId + "/duplicate", body: { clientRequestId: expect.any(String), dateKey: today } }]);
});

it("xóa giáo án phải xác nhận, lần xóa trước mất phản hồi vẫn báo đã xóa", async () => {
  const answers = [() => fail(503, "UNAVAILABLE", "Chưa xóa được."), () => fail(404, "WORKOUT_PLAN_NOT_FOUND", "Không tìm thấy.")];
  const { calls } = await mountPlans({ plans: [sent], write: () => answers.shift()!() });
  await openSent();
  await tap("Xóa giáo án");
  expect(await screen.findByText(/Khách cũng không xem được nữa/)).toBeVisible();
  expect(calls).toHaveLength(0);
  await tap("Xác nhận: Xóa giáo án");
  expect(await screen.findByText("Chưa xóa được.")).toBeVisible();
  await tap("Xác nhận: Xóa giáo án");
  expect(await screen.findByText("Đã xóa giáo án Thân dưới.")).toBeVisible();
  expect(calls.map(({ method, path }) => [method, path])).toEqual(Array(2).fill(["DELETE", root + "/" + planId]));
});

it("trao đổi với khách ngay trong giáo án", async () => {
  const path = root + "/" + planId + "/comments";
  const items: object[] = [];
  const { calls } = await mountPlans({
    plans: [sent],
    read: url => url.startsWith(path) ? ok({ pagination: { page: 1, limit: 20, total: items.length }, canComment: true, items }) : undefined,
    write: ({ body }) => {
      const comment = {
        id: "e".repeat(24), actorRole: "trainer", isMine: true, status: "visible", body: body.body,
        createdAt: "2026-12-23T05:00:00.000Z", editedAt: null,
      };
      items.push(comment);
      return ok(comment);
    },
  });
  await openSent();
  expect(await screen.findByText("Trao đổi với khách")).toBeVisible();
  await tap("Buổi sau tăng tạ");
  await tap("Gửi nhận xét");
  await waitFor(() => expect(screen.getAllByText("Buổi sau tăng tạ")).toHaveLength(2));
  expect(screen.getByLabelText("Viết nhận xét")).toHaveDisplayValue("");
  expect(calls).toEqual([{ method: "POST", path, body: { requestId: expect.any(String), body: "Buổi sau tăng tạ" } }]);
});

it("lời nhắn đang gõ còn nguyên sau khi khóa máy, gửi lại sau khi mất kết nối dùng đúng mã cũ", async () => {
  const comments = root + "/" + planId + "/comments";
  let failures = 1;
  const { calls, leave, enter } = await mountPlans({ plans: [sent], write: call => {
    if (call.path !== comments) return undefined;
    return failures-- > 0 ? Promise.reject(new TypeError("mất mạng")) : ok({
      id: "9".repeat(24), body: String(call.body.body), actorRole: "trainer", isMine: true, status: "visible",
      createdAt: "2026-12-01T03:00:00.000Z", editedAt: null,
    });
  } });
  await openSent();
  await type("Viết nhận xét", "Nhớ giữ lưng thẳng");
  await tap("Gửi nhận xét");
  expect(await screen.findByText(/Kiểm tra Wi-Fi/)).toBeVisible();
  await leave();
  await enter();
  expect(await screen.findByLabelText("Viết nhận xét")).toHaveDisplayValue("Nhớ giữ lưng thẳng");
  // Mở lại màn thì hiện dữ liệu cũ ngay, nút Gửi khóa tới khi tải lại xong.
  await waitFor(() => expect(screen.getByLabelText("Gửi nhận xét")).toBeEnabled());
  await tap("Gửi nhận xét");
  await waitFor(() => expect(screen.getByLabelText("Viết nhận xét")).toHaveDisplayValue(""));
  expect(calls).toHaveLength(2);
  expect(calls[1]).toEqual(calls[0]);
  await leave();
  await enter();
  expect(await screen.findByLabelText("Viết nhận xét")).toHaveDisplayValue("");
});
