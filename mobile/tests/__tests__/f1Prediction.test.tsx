import "../mealDevice";
import type { F1Customer, F1PredictionState } from "@htcoaching/contracts";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { F1Customers } from "../../src/f1/F1Customers";
import { coachMember, trainer } from "../coachFixtures";
import { f1Prediction, f1Report, readyCustomer } from "../f1Fixtures";
import { fail, ok } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(restoreViewport);

const root = "/f1-customers/" + readyCustomer.id;
type Body = { requestId: string; regenerate: boolean };
const none: F1PredictionState = { blocker: null, reportOutdated: false, prediction: null };
const having = (part: Partial<typeof f1Prediction> = {}): F1PredictionState => ({ ...none, prediction: { ...f1Prediction, ...part } });
type Options = { stage?: F1Customer["stage"]; state?: F1PredictionState; answer?: (times: number) => Response | undefined };

async function mount({ stage = "prediction", state = none, answer }: Options = {}) {
  const context = coachMember({ ...trainer, clientsEnabled: true, f1Enabled: true });
  let current: F1Customer = { ...readyCustomer, stage };
  let shown = state;
  const writes: Body[] = [];
  context.fetchImpl.mockImplementation(async (path: string, method: string, body: Body) => {
    if (path === "/f1-customers") return ok([{ id: current.id, code: current.code, name: current.name, stage: current.stage, readiness: current.readiness }]);
    if (path === root + "/report") return ok({ consented: true, report: f1Report });
    if (path !== root + "/prediction") return ok(current);
    if (method === "GET") return ok(shown);
    writes.push(body);
    const special = answer?.(writes.length);
    if (special) return special;
    current = { ...current, stage: "done" };
    shown = having();
    return ok(shown);
  });
  await render(<AuthGate session={context.session}><F1Customers leave={jest.fn()} /></AuthGate>);
  await fireEvent.press(await screen.findByLabelText(/^Mở /));
  await tap(stage === "done" ? "Xem dự đoán kết quả" : "Dự đoán kết quả");
  return { ...context, writes };
}
const tap = async (label: string | RegExp) => fireEvent.press(await screen.findByLabelText(label));

it.each(screenWidths)("tạo dự đoán rồi đọc từng giai đoạn, ở %i px", async width => {
  setViewport(width, 1.3);
  const { writes } = await mount();
  expect(await screen.findByText("Chưa có dự đoán")).toBeVisible();
  await tap("Tạo dự đoán");
  expect(await screen.findByText("14 tuần, 2 giai đoạn")).toBeVisible();
  expect(screen.getByLabelText("Cân nặng mong muốn: 62 kg")).toBeVisible();
  expect(screen.getByLabelText("Mức đạt cuối lộ trình")).toHaveAccessibilityValue({ min: 0, max: 100, now: 55 });
  expect(screen.getByText("Giai đoạn 1: Ổn định và sức bền nền (Stabilization Endurance)")).toBeVisible();
  expect(screen.getByLabelText("Cân nặng: từ 70 kg tới 68,2 kg. Giảm 1,8 kg, khoảng 67,8 đến 68,7 kg")).toBeVisible();
  expect(screen.getByLabelText("Nhịp tim nghỉ: 78 nhịp/phút. Giữ nguyên")).toBeVisible();
  expect(screen.getByLabelText("Mức thể chất: từ Dưới trung bình tới Trung bình")).toBeVisible();
  await tap("Giai đoạn 2");
  expect(await screen.findByText("Giai đoạn 2: Sức mạnh bền (Strength Endurance)")).toBeVisible();
  expect(screen.getByText("Giai đoạn này mở sau khi bạn đánh giá cuối giai đoạn trước.")).toBeVisible();
  expect(screen.queryByText("Trọng tâm chính")).toBeNull();
  expect(writes).toEqual([{ requestId: expect.any(String), regenerate: false }]);
  await tap("Hồ sơ khách F1");
  expect(await screen.findByLabelText("Xem dự đoán kết quả")).toBeVisible();
});

it("mất phản hồi thì gửi lại đúng mã cũ, dự đoán lại thì dùng mã mới", async () => {
  const { writes } = await mount({ answer: times => times === 1 ? fail(500, "INTERNAL_ERROR", "Chưa thể xử lý yêu cầu.") : undefined });
  await tap("Tạo dự đoán");
  expect(await screen.findByRole("alert")).toBeVisible();
  await tap("Tạo dự đoán");
  await tap("Dự đoán lại");
  await waitFor(() => expect(writes).toHaveLength(3));
  expect(writes[1]).toEqual(writes[0]);
  expect(writes[2]!.regenerate).toBe(true);
  expect(writes[2]!.requestId).not.toBe(writes[0]!.requestId);
});

it("phân tích cần xem xét thêm thì khóa nút và mở được phân tích", async () => {
  await mount({ state: { ...none, blocker: "review" } });
  expect(await screen.findByText(/^Phân tích cho thấy cần xem xét thêm/)).toBeVisible();
  expect(screen.getByLabelText("Tạo dự đoán")).toBeDisabled();
  await tap("Mở phân tích tự động");
  expect(await screen.findByText("Nên bắt đầu ở cấp độ 1")).toBeVisible();
});

it("dữ liệu đã đổi thì nhắc phân tích và dự đoán lại", async () => {
  await mount({ stage: "done", state: { ...having({ outdated: true }), reportOutdated: true } });
  expect(await screen.findByText(/^Hồ sơ hoặc phân tích của khách đã thay đổi/)).toBeVisible();
  expect(screen.getByLabelText("Mở phân tích tự động")).toBeEnabled();
  expect(screen.getByLabelText("Dự đoán lại")).toBeEnabled();
});

it("lộ trình HLV tự thiết kế trên web thì chỉ xem, có lịch tập và số giai đoạn đã mở", async () => {
  const [first] = f1Prediction.stages;
  await mount({ stage: "done", state: having({
    designed: true, locked: true, laterStages: 2, outdated: true, target: null,
    stages: [{ ...first!, schedule: { sessions: 3, minutes: 60, method: "Upper / Lower", days: [true, false, true, false, true, false, false], note: "" } }],
  }) });
  expect(await screen.findByText("3 buổi mỗi tuần, 60 phút mỗi buổi, Upper / Lower")).toBeVisible();
  expect(screen.getByLabelText("T2: buổi tập")).toBeVisible();
  expect(screen.getByLabelText("CN: nghỉ")).toBeVisible();
  expect(screen.getByText(/^Khách đã mở thêm 2 giai đoạn\./)).toBeVisible();
  expect(screen.getByText("Lộ trình này đã được chỉnh hoặc đánh giá nên không tạo lại được.")).toBeVisible();
  expect(screen.queryByLabelText("Dự đoán lại")).toBeNull();
  expect(screen.queryByLabelText("Chọn giai đoạn")).toBeNull();
});
