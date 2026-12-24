import "../mealDevice";
import { fireEvent, screen } from "@testing-library/react-native";
import Journal from "../../app/journal";
import { fail, ok, pending, profile } from "../fixtures";
import { calendar, day, history, week } from "../journalFixtures";
import { comment } from "../mealFixtures";
import { renderTracking } from "../tracking";
import { tap } from "../tap";

const mockParams = { dateKey: "2026-12-14", section: "weekly" };
jest.mock("expo-router", () => jest.requireActual("../trackingParams").trackingParams(() => mockParams));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

const root = "/weekly-checkins/" + week.weekStartDateKey;
const draft = { ...week, checkinId: profile.id, revision: 1, body: { ...week.body, weightKg: 63.5 } };
const submitted = { ...draft, revision: 2, status: "submitted" };
const reviewed = { ...submitted, revision: 3, status: "reviewed", trainerReview: { rating: 9, message: "Tập đều nhé" } };
const fill = async (label: string, text: string) => fireEvent.changeText(await screen.findByLabelText(label), text);

it("mở thẳng tuần từ thông báo, tải, lỗi và thử lại, chưa có số đo", async () => {
  const first = pending<Response>();
  const get = jest.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(ok(week));
  await renderTracking(<Journal />, path => path === root ? get() : undefined);
  expect(await screen.findByText("Đang tải báo cáo tuần…")).toBeVisible();
  first.resolve(fail(503, "TEMPORARY", "Chưa tải được báo cáo tuần."));
  expect(await screen.findByText("Chưa tải được báo cáo tuần")).toBeVisible();
  await tap("Thử lại");
  expect(await screen.findByText("Chưa có số đo tuần này.")).toBeVisible();
  expect(screen.getByLabelText("Cân nặng (kg)")).toHaveDisplayValue("");
  expect(screen.queryByText("Trao đổi về báo cáo tuần")).toBeNull();
});

it("lưu nháp thất bại giữ số đo, chặn đổi kỳ khi đang sửa, nộp lỗi chỉ thử lại đúng lệnh nộp", async () => {
  const saved = { ...draft, body: { ...draft.body, hipCm: 100, waistCm: 79 } };
  const save = jest.fn().mockReturnValueOnce(fail(503, "TEMPORARY", "Chưa thể lưu."))
    .mockReturnValueOnce(ok(saved)).mockReturnValueOnce(ok(saved));
  const post = jest.fn().mockReturnValueOnce(fail(503, "TEMPORARY", "Chưa thể gửi."))
    .mockReturnValueOnce(ok({ ...submitted, body: saved.body }));
  await renderTracking(<Journal />, (path, method, input) => {
    if (method === "PUT") return save(input);
    if (path === root + "/submit") return post(input);
  });
  await fill("Cân nặng (kg)", "29");
  expect(screen.getByLabelText("Lưu bản nháp")).toBeDisabled();
  await fill("Cân nặng (kg)", "63,5");
  await fill("Vòng eo (cm)", "79");
  await fill("Vòng hông (cm)", "100");
  expect(screen.getByText(/Tỷ lệ eo\/hông: 0,79/)).toBeVisible();
  expect(screen.getByLabelText("Đổi tuần")).toBeDisabled();
  await tap("Lưu bản nháp");
  expect(await screen.findByText(/^Chưa lưu được\./)).toBeVisible();
  expect(screen.getByLabelText("Cân nặng (kg)")).toHaveDisplayValue("63,5");
  await tap("Thử lưu lại");
  expect(await screen.findByText("Đã lưu bản nháp.")).toBeVisible();
  expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);
  await tap("Gửi báo cáo cho HLV");
  expect(screen.getByText(/vòng bụng, tỷ lệ mỡ cơ thể, tỷ lệ cơ xương/)).toBeVisible();
  await tap("Vẫn gửi");
  expect(await screen.findByText(/^Chưa gửi được\./)).toBeVisible();
  expect(screen.queryByText("Thử lưu lại")).toBeNull();
  expect(post.mock.calls[0][0].expectedRevision).toBe(1);
  await tap("Thử gửi lại");
  expect(await screen.findByText("Đã gửi HLV")).toBeVisible();
  expect(save).toHaveBeenCalledTimes(3);
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
  expect(screen.getByLabelText("Cân nặng (kg)")).toBeDisabled();
});

it("kết quả HLV, trao đổi, lịch sử và một lượt cập nhật có lý do", async () => {
  const send = jest.fn().mockReturnValue(ok({ ...submitted, revision: 4, correctionCount: 1 }));
  const paths: string[] = [];
  await renderTracking(<Journal />, (path, method, input) => {
    paths.push(path);
    if (path === root) return ok(reviewed);
    if (path.startsWith(root + "/revisions")) return ok(history);
    if (method === "POST") return send(path, input);
  });
  expect(await screen.findByText("Tập đều nhé")).toBeVisible();
  expect(screen.getByText(/9\/10/)).toBeVisible();
  expect(await screen.findByText(comment.body)).toBeVisible();
  expect(paths.some(path => path.includes("/weekly_checkin/" + profile.id))).toBe(true);
  await tap("Lịch sử chỉnh sửa");
  expect(await screen.findByText(/Tạo bản nháp/)).toBeVisible();
  expect(screen.getByText(/63,5 kg/)).toBeVisible();
  await tap("Cập nhật số đo");
  await fill("Cân nặng (kg)", "64");
  await fill("Lý do chỉnh sửa", "ab");
  expect(screen.getByLabelText("Gửi cập nhật")).toBeDisabled();
  await fill("Lý do chỉnh sửa", "Đo lại");
  await tap("Gửi cập nhật");
  await tap("Vẫn gửi");
  expect(await screen.findByText(/đã sử dụng lượt cập nhật duy nhất/i)).toBeVisible();
  expect(send.mock.calls[0][0]).toBe(root + "/corrections");
  expect(send.mock.calls[0][1]).toMatchObject({ expectedRevision: 3, reason: "Đo lại", patch: { body: { weightKg: 64 } } });
  expect(screen.queryByText("Tập đều nhé")).toBeNull();
});

it("gửi cập nhật hỏng thì báo chưa gửi được và gửi lại đúng lệnh cũ", async () => {
  const send = jest.fn().mockReturnValueOnce(fail(503, "TEMPORARY", "Chưa thể gửi."))
    .mockReturnValueOnce(ok({ ...submitted, revision: 4, correctionCount: 1 }));
  await renderTracking(<Journal />, (path, method, input) => {
    if (method === "POST") return send(path, input);
    if (path === root) return ok(reviewed);
  });
  await tap("Cập nhật số đo");
  await fill("Cân nặng (kg)", "64");
  await fill("Lý do chỉnh sửa", "Đo lại");
  await tap("Gửi cập nhật");
  await tap("Vẫn gửi");
  expect(await screen.findByText(/^Chưa gửi được\./)).toBeVisible();
  await tap("Thử gửi lại");
  expect(await screen.findByText(/đã sử dụng lượt cập nhật duy nhất/i)).toBeVisible();
  expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
});

it("khách tự theo dõi lưu số đo hỏng thì vẫn báo chưa lưu được", async () => {
  await renderTracking(<Journal />, (path, method) => {
    if (path.endsWith("/me")) return ok({ ...calendar, accessMode: "self_managed" });
    if (method === "PUT") return fail(503, "TEMPORARY", "Chưa thể lưu.");
    if (path === root) return ok({ ...week, accessMode: "self_managed" });
  });
  await fill("Cân nặng (kg)", "63,5");
  await tap("Lưu số đo tuần");
  expect(await screen.findByText(/^Chưa lưu được\./)).toBeVisible();
  expect(screen.getByText("Thử lưu lại")).toBeVisible();
});

it("kỳ đã qua cần xác nhận, nộp rồi khóa ngay, kỳ tương lai chỉ xem", async () => {
  const past = { ...week, writeMode: "historical", weekStartDateKey: "2026-12-07" };
  await renderTracking(<Journal />, (path, method) => {
    if (path.endsWith("2026-12-21")) return ok({ ...week, weekStartDateKey: "2026-12-21", writeMode: "closed" });
    if (!path.includes("2026-12-07")) return;
    const saved = { ...past, body: { ...past.body, weightKg: 63 }, revision: 1 };
    if (method === "PUT") return ok(saved);
    if (method === "POST") return ok({ ...saved, revision: 2, status: "submitted" });
    return ok(past);
  });
  await tap("Đổi tuần");
  await tap("Tuần 1, 01/12 – 13/12");
  expect(await screen.findByText("Tôi hiểu, bắt đầu nhập")).toBeVisible();
  expect(screen.getByLabelText("Cân nặng (kg)")).toBeDisabled();
  await tap("Tôi hiểu, bắt đầu nhập");
  await fill("Cân nặng (kg)", "63");
  await tap("Gửi báo cáo cho HLV");
  await tap("Vẫn gửi");
  expect(await screen.findByText(/kỳ đã qua đã được gửi và khóa/)).toBeVisible();
  expect(screen.queryByLabelText("Cập nhật số đo")).toBeNull();
  await tap("Đổi tuần");
  await tap("Tuần 3, 21/12 – 31/12");
  expect(await screen.findByText("Kỳ này chưa thể nhập vì thời gian báo cáo chưa bắt đầu.")).toBeVisible();
  expect(screen.getByLabelText("Cân nặng (kg)")).toBeDisabled();
});

it("Số đo tuần của HT Fitness+ chỉ lưu cá nhân và cho cập nhật", async () => {
  const paths: string[] = [];
  await renderTracking(<Journal />, (path, method) => {
    paths.push(path);
    if (path.startsWith("/daily-journals")) return ok({ ...day, accessMode: "self_managed", sharedNote: null });
    if (path.endsWith("/me")) return ok({ ...calendar, accessMode: "self_managed" });
    if (path === root) return ok({ ...(method === "PUT" ? draft : week), accessMode: "self_managed" });
  });
  await fill("Cân nặng (kg)", "63,5");
  await tap("Lưu số đo tuần");
  expect(await screen.findByText("Đã lưu số đo tuần.")).toBeVisible();
  await tap("Cập nhật số đo");
  expect(screen.getByLabelText("Cân nặng (kg)")).toBeEnabled();
  expect(screen.queryByText("Gửi báo cáo cho HLV")).toBeNull();
  expect(paths.some(path => path.includes("coaching-comments"))).toBe(false);
});

it("khi hết gói, báo cáo tuần giải thích quyền và ẩn liên kết mua", async () => {
  await renderTracking(<Journal />, path => path === "/weekly-checkins/me"
    ? fail(403, "WEEKLY_CHECKIN_ENTITLEMENT_REQUIRED", "Bạn cần có gói còn hiệu lực.") : undefined);
  expect(await screen.findByText("Bạn cần có gói còn hiệu lực.")).toBeVisible();
  expect(screen.queryByText("Xem gói huấn luyện")).toBeNull();
  expect(screen.queryByLabelText("Cân nặng (kg)")).toBeNull();
});
