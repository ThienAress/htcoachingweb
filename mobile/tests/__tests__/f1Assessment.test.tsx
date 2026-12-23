import "../mealDevice";
import NetInfo from "@react-native-community/netinfo";
import { f1AssessmentRequest, f1Metrics, type F1Assessment, type F1Customer } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { F1Customers } from "../../src/f1/F1Customers";
import { metricLabels } from "../../src/f1/assessmentLabels";
import { coachMember, trainer } from "../coachFixtures";
import { emptyAssessment, heldCustomer, readyCustomer, savedAssessment } from "../f1Fixtures";
import { fail, ok } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(() => { restoreViewport(); jest.restoreAllMocks(); });

const url = "/f1-customers/" + readyCustomer.id + "/assessment";
type Body = Record<string, unknown>;
type Options = { customer?: F1Customer; sheet?: F1Assessment; answer?: (body: Body) => Response | Promise<Response> | undefined };

async function mount({ customer = readyCustomer, sheet = emptyAssessment, answer }: Options = {}) {
  const context = coachMember({ ...trainer, clientsEnabled: true, f1Enabled: true });
  let current = customer;
  const writes: Body[] = [];
  context.fetchImpl.mockImplementation(async (path: string, method: string, body: Body) => {
    if (path === "/f1-customers") return ok([{ id: customer.id, code: customer.code, name: customer.name, stage: current.stage, readiness: customer.readiness }]);
    if (path !== url && path !== "/f1-customers/" + customer.id + "/assessment") return ok(current);
    if (method === "GET") return ok(sheet);
    expect(f1AssessmentRequest.safeParse(body).error).toBeUndefined();
    writes.push(body);
    const special = await answer?.(body);
    if (special) return special;
    current = { ...current, stage: "prediction" };
    return ok(savedAssessment);
  });
  const view = (shown: boolean) => <AuthGate session={context.session}>{shown ? <F1Customers leave={jest.fn()} /> : null}</AuthGate>;
  const { rerender } = await render(view(true));
  return { ...context, writes, show: (shown: boolean) => rerender(view(shown)) };
}
const tap = async (label: string | RegExp) => fireEvent.press(await screen.findByLabelText(label));
const type = async (label: string, value: string) => fireEvent.changeText(await screen.findByLabelText(label), value);
const step = (text: string) => screen.findByText(text);
const open = async (button = "Đánh giá thể chất") => {
  await tap(/^Mở /);
  await tap(button);
  await step("Bước 1 trên 6: Tư thế tĩnh");
};
const add = async (metric: keyof typeof metricLabels, name: string) => {
  await tap("Thêm bài test " + metricLabels[metric]);
  await tap("Chọn " + name);
};
const next = () => tap("Tiếp tục");

it.each(screenWidths)("chấm điểm tại chỗ, đủ sáu bước rồi lưu một lần, ở %i px", async width => {
  setViewport(width, 1.3);
  const { writes } = await mount();
  await open();
  for (const title of ["Bàn chân và cổ chân", "Đầu gối", "Hông, chậu và thắt lưng (LPHC)", "Vai và cột sống ngực", "Đầu và cổ"]) {
    await fireEvent.press(within(await screen.findByLabelText(title)).getByLabelText("Bình thường"));
  }
  await next();
  await step("Bước 2 trên 6: Overhead Squat");
  await tap("Võng thắt lưng");
  await fireEvent.press(screen.getAllByLabelText("Không có biểu hiện sai")[0]!);
  await next();

  await step("Bước 3 trên 6: Sức mạnh");
  expect(screen.getByText(emptyAssessment.warnings[0]!)).toBeVisible();
  for (const metric of f1Metrics.slice(0, 4)) await add(metric, "Wall Push-Up");
  const modes = screen.getAllByLabelText("Theo số lần");
  expect(modes).toHaveLength(4);
  for (const mode of modes) await fireEvent.press(mode);
  for (const box of screen.getAllByLabelText("Số hiệp (hiệp)")) await fireEvent.changeText(box, "3");
  for (const box of screen.getAllByLabelText("Mỗi hiệp (lần)")) await fireEvent.changeText(box, "10");
  // Bài mức dễ làm trọn vẹn được 10 điểm nhưng chỉ tính 70% vào điểm của mục.
  expect(screen.getAllByText("Trung bình, 7/10 điểm")).toHaveLength(4);
  await next();

  await step("Bước 4 trên 6: Sức bền");
  for (const metric of f1Metrics.slice(4, 6)) await add(metric, "Wall Push-Up");
  for (const mode of screen.getAllByLabelText("Theo thời gian")) await fireEvent.press(mode);
  for (const box of screen.getAllByLabelText("Số hiệp (hiệp)")) await fireEvent.changeText(box, "3");
  for (const box of screen.getAllByLabelText("Mỗi hiệp (giây)")) await fireEvent.changeText(box, "30");
  await next();

  await step("Bước 5 trên 6: Tim mạch");
  expect(screen.getByText("Nhịp tim nghỉ lấy từ khảo sát: 60 lần/phút.")).toBeVisible();
  await add("cardioCapacity", "Treadmill Walk");
  await type("Thời gian duy trì (phút)", "24,5");
  await next();

  await step("Bước 6 trên 6: Tổng kết");
  await tap("Lưu đánh giá");
  expect(await screen.findByText("Vui lòng nhập ghi chú tổng hợp.")).toBeVisible();
  expect(writes).toEqual([]);
  await tap("Hồi phục nhịp tim (Heart Rate Recovery) chưa có kết quả");
  await step("Bước 5 trên 6: Tim mạch");
  await tap("Thêm bài test " + metricLabels.recoveryHeartRate);
  await tap("Tiêu chuẩn");
  await tap("Chọn 3-Min Step Test");
  await type("Nhịp tim giảm sau 1 phút (nhịp)", "25");
  await next();
  await waitFor(() => expect(screen.queryByText("Còn thiếu")).toBeNull());
  await type("Ghi chú tổng hợp", " Vai trái yếu hơn ");
  await tap("Lưu đánh giá");
  expect(await screen.findByText("Đã lưu đánh giá thể chất của Đặng Bảo Anh. Mức chung: trung bình.")).toBeVisible();
  expect(await screen.findByLabelText("Xem lại đánh giá thể chất")).toBeVisible();

  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({
    revision: null, notes: "Vai trái yếu hơn", posture: { feetAnkles: "normal", headNeck: "normal" },
    overheadSquat: { anterior: { normal: true, signs: [] }, lateral: { normal: false, signs: ["low_back_arch"] }, posterior: { normal: false, signs: [] } },
    metrics: {
      lowerBody: [{ name: "Wall Push-Up", tier: "easy", notes: "", mode: "reps", sets: 3, value: 10, target: { setsMin: 2, setsMax: 3, valueMin: 8, valueMax: 10 } }],
      coreEndurance: [{ mode: "time", sets: 3, value: 30, target: { setsMin: 2, setsMax: 3, valueMin: 20, valueMax: 30 } }],
      cardioCapacity: [{ name: "Treadmill Walk", tier: "easy", notes: "", result: 24.5 }], recoveryHeartRate: [{ tier: "standard", result: 25 }],
    },
  });
  // Điểm do máy chủ tự tính, app không gửi lên.
  expect(JSON.stringify(writes[0])).not.toContain("score");
}, 60_000);

it("bài riêng, tối đa ba bài, số sai và đổi khối lượng chấm điểm", async () => {
  setViewport(320, 1.3);
  await mount();
  await open();
  await next();
  await next();
  const title = metricLabels.upperBodyPush;
  await add("upperBodyPush", "Wall Push-Up");
  await tap("Thêm bài test " + title);
  expect(screen.queryByLabelText("Chọn Wall Push-Up")).toBeNull();
  await tap("Thêm bài riêng");
  expect(await screen.findByText("Hãy nhập tên bài.")).toBeVisible();
  await type("Hoặc nhập bài riêng của bạn", "wall push-up");
  await tap("Thêm bài riêng");
  expect(await screen.findByText("Bài này đã có trong mục.")).toBeVisible();
  await type("Hoặc nhập bài riêng của bạn", "Đẩy tường một tay");
  await tap("Thêm bài riêng");
  expect(await screen.findByText("Bài riêng của bạn")).toBeVisible();
  await add("upperBodyPush", "Incline Push-Up");
  expect(await screen.findByText("Đã đủ 3 bài. Bỏ bớt một bài để thêm bài khác.")).toBeVisible();
  expect(screen.queryByLabelText("Thêm bài test " + title)).toBeNull();
  await tap("Bỏ bài Đẩy tường một tay");
  await tap("Bỏ bài Incline Push-Up");

  await tap("Theo số lần");
  await type("Số hiệp (hiệp)", "0");
  expect(await screen.findByText("Nhập số nguyên từ 1 đến 20.")).toBeVisible();
  expect(screen.getByLabelText("Tiếp tục")).toBeDisabled();
  await type("Số hiệp (hiệp)", "3");
  await type("Mỗi hiệp (lần)", "10");
  expect(await screen.findByText("Trung bình, 7/10 điểm")).toBeVisible();
  await tap("Sửa khối lượng " + title);
  const reps = within(await screen.findByLabelText("Khối lượng theo số lần"));
  await fireEvent.changeText(reps.getByLabelText("Đến (lần)"), "5");
  await tap("Dùng khối lượng này");
  expect(await screen.findByText("Số ở ô Từ không được lớn hơn ô Đến.")).toBeVisible();
  await fireEvent.changeText(reps.getByLabelText("Đến (lần)"), "20");
  await tap("Dùng khối lượng này");
  expect(await screen.findByText("Đạt mức Tốt khi hoàn thành 3 hiệp, mỗi hiệp 20 lần.")).toBeVisible();
  expect(screen.queryByText("Trung bình, 7/10 điểm")).toBeNull();
}, 20_000);

it("mở lại bản đã lưu: giữ mức cũ không có bài, thoát không sửa thì không hỏi, bản cũ thì tải lại", async () => {
  const { writes } = await mount({ customer: { ...readyCustomer, stage: "prediction" }, sheet: savedAssessment,
    answer: () => fail(409, "F1_ASSESSMENT_CHANGED", "Đánh giá này vừa được sửa ở nơi khác. Hãy tải lại rồi nhập tiếp.") });
  await open("Xem lại đánh giá thể chất");
  await tap("Thoát");
  await tap("Xem lại đánh giá thể chất");
  for (let index = 0; index < 5; index++) await next();
  await step("Bước 6 trên 6: Tổng kết");
  expect(screen.queryByText("Còn thiếu")).toBeNull();
  await type("Ghi chú tổng hợp", "Đã đo lại");
  await tap("Cập nhật đánh giá");
  expect(await screen.findByText(/^Đánh giá này vừa được sửa ở nơi khác/)).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ revision: savedAssessment.saved!.revision, notes: "Đã đo lại", metrics: {
    lowerBody: [], upperBodyPush: savedAssessment.saved!.metrics.upperBodyPush.tests, cardioCapacity: savedAssessment.saved!.metrics.cardioCapacity.tests,
  } });
  await tap("Tải bản mới");
  await tap("Xem lại đánh giá thể chất");
  await step("Bước 1 trên 6: Tư thế tĩnh");
}, 20_000);

it("khóa máy và mất mạng vẫn giữ phần đang nhập, bỏ thì phải xác nhận", async () => {
  const listeners = new Set<Parameters<typeof NetInfo.addEventListener>[0]>();
  jest.spyOn(NetInfo, "addEventListener").mockImplementation(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  });
  const { writes, show } = await mount({ sheet: savedAssessment });
  await open();
  await tap("Lưng gù");
  for (let index = 0; index < 5; index++) await next();
  await step("Bước 6 trên 6: Tổng kết");
  await show(false);
  await show(true);
  await step("Bước 6 trên 6: Tổng kết");
  await act(async () => { listeners.forEach(listener => listener({ isConnected: false } as never)); });
  expect(await screen.findByText(/Bạn cứ nhập tiếp/)).toBeVisible();
  expect(screen.getByLabelText("Cập nhật đánh giá")).toBeDisabled();
  await tap("Thoát");
  expect(await screen.findByText("Đánh giá đã lưu trước đó vẫn giữ nguyên.")).toBeVisible();
  await tap("Ở lại");
  await tap("Thoát");
  await tap("Xác nhận: Bỏ");
  expect(await screen.findByText("Đang mất mạng. Hãy kết nối lại để xem khách F1.")).toBeVisible();
  expect(writes).toEqual([]);
}, 20_000);

it("khách đang hoãn hoặc chưa khảo sát thì chưa có nút đánh giá", async () => {
  await mount({ customer: heldCustomer });
  await tap(/^Mở /);
  expect(await screen.findByLabelText("Xem xét và quyết định")).toBeVisible();
  expect(screen.queryByLabelText("Đánh giá thể chất")).toBeNull();
});
