import "../mealDevice";
import type { F1Customer, F1PhaseReviews } from "@htcoaching/contracts";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { F1Customers } from "../../src/f1/F1Customers";
import { vietnamDateKey } from "../../src/ui/dates";
import { coachMember, trainer } from "../coachFixtures";
import { readyCustomer } from "../f1Fixtures";
import { noStages, openedStages, reviewedStages } from "../f1StageFixtures";
import { fail, ok } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(restoreViewport);

const customer: F1Customer = { ...readyCustomer, stage: "done" };
const root = "/f1-customers/" + customer.id;
type Write = { path: string; body: Record<string, unknown> };

async function mount(state: F1PhaseReviews, answer?: (write: Write, times: number) => Response | undefined) {
  const context = coachMember({ ...trainer, clientsEnabled: true, f1Enabled: true });
  let shown = state;
  const writes: Write[] = [];
  context.fetchImpl.mockImplementation(async (path: string, method: string, body: Write["body"]) => {
    if (path === "/f1-customers") return ok([{ id: customer.id, code: customer.code, name: customer.name, stage: customer.stage, readiness: customer.readiness }]);
    if (!path.startsWith(root + "/phase-reviews")) return ok(customer);
    if (method === "GET") return ok(shown);
    const write = { path: path.slice(root.length), body };
    writes.push(write);
    const special = answer?.(write, writes.length);
    if (special) return special;
    shown = path.endsWith("/goals") ? openedStages : reviewedStages;
    return ok(shown);
  });
  await render(<AuthGate session={context.session}><F1Customers leave={jest.fn()} /></AuthGate>);
  await fireEvent.press(await screen.findByLabelText(/^Mở Đặng/));
  await tap("Mở đánh giá cuối giai đoạn");
  return { ...context, writes };
}
const tap = async (label: string | RegExp) => fireEvent.press(await screen.findByLabelText(label));
const type = async (label: string, text: string) => fireEvent.changeText(await screen.findByLabelText(label), text);
const pick = async (group: string, option: string) =>
  fireEvent.press(within(await screen.findByLabelText(group)).getByLabelText(option));

async function fill() {
  await tap("Đánh giá giai đoạn 1");
  await type("Cân nặng (kg)", "68");
  await tap("Tiếp tục");
  await type("Đã tập (buổi)", "16");
  await pick("Ăn uống theo hướng dẫn", "Tốt");
  await pick("Giấc ngủ", "Khá");
  await pick("Khởi động hiệu chỉnh trước mỗi buổi", "Một phần");
  await tap("Tiếp tục");
  await type("Số hiệp (hiệp)", "3");
  await type("Mỗi hiệp (lần)", "10");
  await tap("Tiếp tục");
  await pick("Kiểm lại: Gối chụm vào trong", "Đã hết");
}

it.each(screenWidths)("ghi đủ phiếu, xem điểm, cập nhật mục tiêu rồi mở giai đoạn 2, ở %i px", async width => {
  setViewport(width, 1.3);
  const { writes } = await mount(noStages);
  expect(await screen.findByText("Chưa có lần đánh giá nào")).toBeVisible();
  expect(screen.getByText("Kéo dài 6 tuần, khoảng 18 buổi tập.")).toBeVisible();
  await fill();
  await tap("Tay rớt về phía trước");
  await tap("Lưu và chấm điểm");
  expect(await screen.findByText("Đã lưu kết quả giai đoạn 1.")).toBeVisible();
  expect(writes).toEqual([{ path: "/phase-reviews/1", body: {
    revision: null, measuredOn: vietnamDateKey(), actual: { weightKg: 68, waistCm: null, hipCm: null, bodyFatPercent: null, restingHeartRate: null },
    adherence: { planned: 18, completed: 16, nutrition: "good", sleep: "fair" }, checks: [{ text: "Khởi động hiệu chỉnh trước mỗi buổi", status: "partial" }],
    // Bài chưa test lại thì không gửi, mức của bài tự chấm được cũng không gửi.
    retests: [{ metric: "upperBodyPush", name: "Wall Push-Up", sets: 3, value: 10, level: null }],
    squat: [
      { view: "anterior", key: "knees_move_inward", label: "Gối chụm vào trong", status: "resolved" },
      { view: "lateral", key: "", label: "Tay rớt về phía trước", status: "new" },
    ],
    safety: { newPain: false, newInjury: false, warningSigns: false, note: "" },
  } }]);
  expect(await screen.findByText("Hoàn thành 76,5%")).toBeVisible();
  expect(screen.getByText("Kéo dài giai đoạn hiện tại")).toBeVisible();
  expect(screen.getByText("Còn thiếu 3,5% để chuyển giai đoạn")).toBeVisible();
  expect(screen.getByLabelText("Cân nặng: từ 70 kg tới 68 kg. Dự kiến 68,2 kg")).toBeVisible();
  expect(screen.getByText("Không tính")).toBeVisible();
  expect(screen.queryByLabelText("Đánh giá giai đoạn 2")).toBeNull();

  await tap("Cập nhật mục tiêu giai đoạn 2");
  await type("Cân nặng mong muốn (kg)", "60");
  await tap("Tiếp tục");
  await tap("Tiếp tục");
  await tap("Lưu và mở giai đoạn 2");
  expect(await screen.findByText("Đã mở giai đoạn 2.")).toBeVisible();
  expect(writes[1]).toMatchObject({ path: "/phase-reviews/1/goals", body: {
    revision: "2026-12-24T03:00:00.000Z", trainingProfileGoal: { primaryGoal: "fat_loss", targetWeightKg: 60, trainingDaysPerWeek: 3, sessionDurationMinutes: 60 },
  } });
  expect(writes[1]!.body.trainingProfileGoal).not.toHaveProperty("sportsHistory");
  expect(await screen.findByText("Giai đoạn 2: Sức mạnh bền (Strength Endurance)")).toBeVisible();
  expect(screen.getByLabelText("Đánh giá giai đoạn 2")).toBeEnabled();
  expect(screen.getByText("Việc cần làm tiếp từ giai đoạn trước")).toBeVisible();
});

it("thiếu mục bắt buộc thì ở lại bước đó, điền xong lỗi tự mất", async () => {
  const { writes } = await mount(noStages);
  await tap("Đánh giá giai đoạn 1");
  await tap("Tiếp tục");
  expect(await screen.findAllByText("Vui lòng nhập cân nặng.")).toHaveLength(2);
  await type("Cân nặng (kg)", "5");
  expect(await screen.findAllByText("Cân nặng cần từ 10 đến 300.")).toHaveLength(2);
  await type("Cân nặng (kg)", "68");
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  await tap("Tiếp tục");
  await type("Đã tập (buổi)", "40");
  await tap("Tiếp tục");
  expect(await screen.findByText("Còn 4 mục cần xem lại, đang báo đỏ ở trên.")).toBeVisible();
  expect(screen.getByText("Số buổi đã tập đang quá nhiều so với kế hoạch.")).toBeVisible();
  expect(writes).toEqual([]);
});

it("bài test lại thiếu số thì nhắc, để trống hết thì bỏ qua được", async () => {
  await mount({ ...noStages, next: { ...noStages.next!, checks: [] } });
  await tap("Đánh giá giai đoạn 1");
  await type("Cân nặng (kg)", "68");
  await tap("Tiếp tục");
  await type("Đã tập (buổi)", "16");
  await pick("Ăn uống theo hướng dẫn", "Tốt");
  await pick("Giấc ngủ", "Tốt");
  await tap("Tiếp tục");
  expect(await screen.findByText("Lần trước: 18 phút, mức trung bình")).toBeVisible();
  await type("Số hiệp (hiệp)", "3");
  await tap("Tiếp tục");
  expect(await screen.findAllByText("Nhập đủ kết quả, hoặc để trống nếu chưa test lại.")).toHaveLength(2);
  await type("Số hiệp (hiệp)", "");
  await tap("Tiếp tục");
  expect(await screen.findByText("Overhead Squat")).toBeVisible();
});

it("lưu lỗi thì giữ phiếu và gửi lại được, phiếu cũ thì tải bản mới", async () => {
  const { writes } = await mount(noStages, (_, times) => times === 1 ? fail(500, "INTERNAL_ERROR", "Chưa thể xử lý yêu cầu.")
    : fail(409, "F1_PHASE_REVIEW_CHANGED", "Lộ trình hoặc đánh giá này vừa thay đổi ở nơi khác. Hãy tải lại rồi nhập tiếp."));
  await fill();
  await tap("Lưu và chấm điểm");
  await tap("Thử lưu lại");
  await tap("Tải bản mới");
  expect(await screen.findByText("Chưa có lần đánh giá nào")).toBeVisible();
  expect(writes[1]).toEqual(writes[0]);
});

it("sửa lần gần nhất mở lại đúng số đã ghi, thoát khi chưa sửa thì không hỏi", async () => {
  await mount(openedStages);
  await tap("Sửa kết quả giai đoạn 1");
  expect((await screen.findByLabelText("Cân nặng (kg)")).props.value).toBe("68");
  await tap("Thoát");
  expect(await screen.findByText("Hoàn thành 76,5%")).toBeVisible();
  await tap("Sửa kết quả giai đoạn 1");
  await type("Cân nặng (kg)", "67");
  await tap("Thoát");
  expect(await screen.findByText("Bỏ phần chưa lưu?")).toBeVisible();
});

it("chưa có dự đoán, hoặc lộ trình HLV tự thiết kế trên web thì nói rõ", async () => {
  await mount({ blocker: "prediction", designOnWeb: false, reviews: [], edit: null, next: null, goals: null });
  expect(await screen.findByText(/^Cần tạo dự đoán kết quả của khách trước/)).toBeVisible();
  await screen.unmount();
  const review = openedStages.reviews[0]!;
  await mount({ ...openedStages, edit: null, goals: null, designOnWeb: true, reviews: [{ ...review, next: { ...review.next!, designed: true } }] });
  expect(await screen.findByText("Khách này theo lộ trình bạn tự thiết kế. Hãy thiết kế giai đoạn 2 trên web.")).toBeVisible();
  expect(screen.getByText("Giai đoạn này do bạn tự thiết kế trên web.")).toBeVisible();
  expect(screen.queryByLabelText(/^Sửa/)).toBeNull();
});
