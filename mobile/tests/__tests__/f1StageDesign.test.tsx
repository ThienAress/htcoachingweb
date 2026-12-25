import "../mealDevice";
import type { F1Customer, F1PhaseReviews, F1PredictionState, F1StageDesignState, F1StageSuggestion } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { nudge } from "../../src/f1/designForm";
import { F1Customers } from "../../src/f1/F1Customers";
import { coachMember, trainer } from "../coachFixtures";
import { design, designedPrediction, designedState, designState, suggestionOf } from "../f1DesignFixtures";
import { f1Prediction, readyCustomer } from "../f1Fixtures";
import { openedStages } from "../f1StageFixtures";
import { fail, ok } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";
import { tap } from "../tap";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(restoreViewport);

const root = "/f1-customers/" + readyCustomer.id;
type Write = { path: string; body: { requestId?: string; revision?: string | null; design?: typeof design; mode?: string } };
type Options = {
  stage?: F1Customer["stage"]; state?: F1StageDesignState; prediction?: F1PredictionState["prediction"]; reviews?: F1PhaseReviews;
  answer?: (write: Write, times: number) => Response | undefined; suggest?: (times: number) => Response | undefined;
};

async function mount({ stage = "prediction", state = designState, prediction = null, reviews, answer, suggest }: Options = {}) {
  const context = coachMember({ ...trainer, clientsEnabled: true, f1Enabled: true });
  const customer: F1Customer = { ...readyCustomer, stage };
  let [shown, made] = [state, prediction];
  const writes: Write[] = [];
  const asked: string[] = [];
  context.fetchImpl.mockImplementation(async (path: string, method: string, body: Write["body"]) => {
    if (path === "/f1-customers") return ok([{ id: customer.id, code: customer.code, name: customer.name, stage, readiness: customer.readiness }]);
    if (path === root) return ok(customer);
    if (path.startsWith(root + "/stage-design/suggestion?")) {
      asked.push(path.split("?")[1]!);
      return suggest?.(asked.length) ?? ok(suggestionOf(new URLSearchParams(asked.at(-1)).get("phase") as F1StageSuggestion["phase"]));
    }
    if (method === "GET") {
      if (path === root + "/prediction") return ok({ blocker: null, reportOutdated: false, prediction: made });
      return ok(path === root + "/stage-design" ? shown : reviews);
    }
    const write = { path: path.slice(root.length), body };
    writes.push(write);
    const special = answer?.(write, writes.length);
    if (special) return special;
    if (path === root + "/plan-mode") shown = { ...shown, open: null, mode: { current: body.mode as "system", locked: true, switchFrom: null } };
    else if (path === root + "/prediction") {
      made = f1Prediction;
      return ok({ blocker: null, reportOutdated: false, prediction: made });
    } else [shown, made] = [designedState(body.design), designedPrediction];
    return ok(shown);
  });
  await render(<AuthGate session={context.session}><F1Customers leave={jest.fn()} /></AuthGate>);
  await tap(/^Mở /);
  await tap(reviews ? "Mở đánh giá cuối giai đoạn" : stage === "done" ? "Xem dự đoán kết quả" : "Dự đoán kết quả");
  return { ...context, writes, asked };
}
const type = async (label: string, text: string) => fireEvent.changeText(await screen.findByLabelText(label), text);
const value = (label: string) => screen.getByLabelText(label).props.value;
async function start() {
  await tap("HLV tự thiết kế");
  await tap("Bắt đầu thiết kế");
  await screen.findByText("Bước 1 trên 4: Giai đoạn");
}

it.each(screenWidths)("HLV tự thiết kế giai đoạn 1 qua bốn bước rồi xem lại, ở %i px", async width => {
  setViewport(width, 1.3);
  const { writes, asked } = await mount();
  expect(await screen.findByText("Dựng giai đoạn theo cách nào?")).toBeVisible();
  expect(screen.getByLabelText("Hệ thống đề xuất")).toBeChecked();
  expect(screen.getByLabelText("Tạo dự đoán")).toBeEnabled();
  await start();
  expect(screen.getByLabelText("1. Ổn định và sức bền nền (Stabilization Endurance), hệ thống đề xuất")).toBeChecked();
  await tap("Tăng số tuần");
  expect(screen.getByLabelText("Số tuần: 7 tuần")).toBeVisible();
  await tap("Tiếp tục");
  expect(await screen.findByText("3 buổi mỗi tuần")).toBeVisible();
  await tap("Thứ Hai");
  await tap("Chủ nhật");
  await tap("Thứ Bảy");
  expect(await screen.findByText("4 buổi mỗi tuần")).toBeVisible();
  await tap("Tăng mỗi buổi");
  await tap("Tự đặt");
  await tap("Tiếp tục");
  expect(await screen.findByText("Nhập tên phương pháp tập luyện.")).toBeVisible();
  expect(screen.getByText("Còn 1 mục cần xem lại, đang báo đỏ ở trên.")).toBeVisible();
  await type("Tên phương pháp tập luyện", " Upper / Lower / Cardio ");
  await tap("Tiếp tục");
  await tap("Thêm dòng cho trọng tâm chính");
  await type("Trọng tâm chính, dòng 2", "Giữ lưng thẳng khi squat");
  await tap("Thêm dòng cho thay đổi có thể thấy");
  await tap("Tiếp tục");
  expect(await screen.findByLabelText("Cân nặng: 66,4 kg")).toBeVisible();
  // Số dự kiến tính lại theo đúng số tuần và số buổi vừa chọn.
  expect(asked.at(-1)).toBe("stage=1&phase=phase_1&weeks=7&sessions=4");
  expect(screen.queryByText("Vòng hông")).toBeNull();
  await tap("Giảm cân nặng");
  await tap("Tăng nhịp tim nghỉ");
  expect(await screen.findByText("HLV chỉnh. Hệ thống đề xuất 66,4 kg")).toBeVisible();
  await tap("Khôi phục nhịp tim nghỉ");
  await tap("Lưu giai đoạn 1");
  expect(await screen.findByText("Đã lưu giai đoạn 1.")).toBeVisible();
  expect(writes).toEqual([{ path: "/stage-design", body: { requestId: expect.any(String), stage: 1, revision: null, design: {
    ...design, weeks: 7, minutes: 75, days: [false, false, true, false, true, true, true], split: "custom", method: "Upper / Lower / Cardio",
    focus: [...design.focus, "Giữ lưng thẳng khi squat"], overrides: { ...design.overrides, weightKg: 66 },
  } } }]);
  expect(await screen.findByText("Lộ trình do HLV thiết kế")).toBeVisible();
  expect(screen.getByText("HLV thiết kế")).toBeVisible();
  expect(screen.getByLabelText("Cân nặng: từ 68 kg tới 66 kg. HLV chỉnh, hệ thống đề xuất 66,4 kg")).toBeVisible();
  expect(screen.queryByText(/không tạo lại được/)).toBeNull();
  await tap("Sửa thiết kế");
  expect(await screen.findByLabelText("Số tuần: 7 tuần")).toBeVisible();
  await tap("Dự đoán kết quả");
  expect(await screen.findByLabelText("Sửa thiết kế")).toBeVisible();
  expect(screen.queryByText("Đã lưu giai đoạn 1.")).toBeNull();
});

it("chọn hệ thống đề xuất thì tạo dự đoán như trước, rồi đổi sang HLV tự thiết kế được", async () => {
  const { writes } = await mount({ state: { ...designState, mode: { current: "system", locked: false, switchFrom: 3 } } });
  await tap("Tạo dự đoán");
  await tap("Đổi cách dựng");
  expect(await screen.findByText("Đổi sang HLV tự thiết kế?")).toBeVisible();
  expect(screen.getByText("Từ giai đoạn 3 trở đi, bạn tự thiết kế giai đoạn cho Đặng Bảo Anh. Các giai đoạn trước giữ nguyên.")).toBeVisible();
  await tap("Giữ nguyên");
  await waitFor(() => expect(screen.queryByText("Đổi sang HLV tự thiết kế?")).toBeNull());
  expect(writes.map(({ path }) => path)).toEqual(["/prediction"]);
});

it("đổi giai đoạn thì thay gợi ý cũ, giữ lại phần HLV đã tự viết", async () => {
  await mount();
  await start();
  await type("Mục tiêu giai đoạn", "Theo ý HLV");
  await tap(/^2\. Sức mạnh bền/);
  expect(await screen.findByLabelText("Số tuần: 8 tuần")).toBeVisible();
  expect(value("Mục tiêu giai đoạn")).toBe("Theo ý HLV");
  await tap("Dùng gợi ý của hệ thống");
  expect(value("Mục tiêu giai đoạn")).toBe("Tăng dần sức mạnh bền.");
  await tap("Tiếp tục");
  await tap("Tiếp tục");
  expect(await screen.findByText("Đã điền sẵn gợi ý của hệ thống, sửa thoải mái.")).toBeVisible();
  expect(value("Trọng tâm chính, dòng 1")).toBe("Tăng sức mạnh theo từng giai đoạn");
  await type("Trọng tâm chính, dòng 1", "Của tôi");
  await tap("Bỏ dòng 1 của khi nào nên chuyển tiếp");
  await tap("Dùng gợi ý");
  // Có phần tự viết sắp bị thay thì hỏi lại.
  await tap("Xác nhận: Dùng gợi ý");
  await waitFor(() => expect(value("Trọng tâm chính, dòng 1")).toBe("Tăng sức mạnh theo từng giai đoạn"));
  expect(value("Khi nào nên chuyển tiếp, dòng 1")).toBe("Ít bù trừ hơn");
});

it("mất phản hồi thì gửi lại đúng mã cũ, sửa tiếp thì dùng mã mới, đã có bản khác thì tải bản mới", async () => {
  const { writes } = await mount({ answer: (_, times) =>
    times < 3 ? fail(500, "INTERNAL_ERROR", "Chưa thể xử lý yêu cầu.") : times === 3 ? fail(409, "F1_PHASE_REVIEW_CHANGED", "Đánh giá vừa được sửa ở nơi khác.") : undefined });
  await start();
  for (let step = 0; step < 3; step++) await tap("Tiếp tục");
  await screen.findByLabelText("Cân nặng: 66,4 kg");
  await tap("Lưu giai đoạn 1");
  await tap("Thử lưu lại");
  await waitFor(() => expect(writes).toHaveLength(2));
  expect(writes[1]).toEqual(writes[0]);
  await screen.findByLabelText("Thử lưu lại");
  await tap("Tăng cân nặng");
  await tap("Lưu giai đoạn 1");
  await tap("Tải bản mới");
  expect(await screen.findByText("Dựng giai đoạn theo cách nào?")).toBeVisible();
  expect(writes[2]!.body.requestId).not.toBe(writes[0]!.body.requestId);
});

it("chưa tải được số dự kiến vẫn lưu được, đang sửa mà thoát thì hỏi lại", async () => {
  const { writes } = await mount({ suggest: () => fail(500, "INTERNAL_ERROR", "Chưa thể xử lý yêu cầu.") });
  await start();
  await tap("Tăng số tuần");
  await tap("Thoát");
  expect(await screen.findByText("Bỏ phần chưa lưu?")).toBeVisible();
  await tap("Ở lại");
  for (let step = 0; step < 3; step++) await tap("Tiếp tục");
  expect(await screen.findByLabelText("Thử lại")).toBeVisible();
  await tap("Quay lại");
  expect(await screen.findByText("Bước 3 trên 4: Nội dung")).toBeVisible();
  await tap("Tiếp tục");
  await tap("Lưu giai đoạn 1");
  await waitFor(() => expect(writes[0]?.body.design?.weeks).toBe(7));
});

it("đổi cách dựng hỏi lại một lần, bấm hai lần chỉ gửi một, xong thì khóa", async () => {
  let release = (_: Response) => {};
  const { writes, fetchImpl } = await mount({ stage: "done", state: designedState(), prediction: designedPrediction });
  await tap("Đổi cách dựng");
  expect(await screen.findByText("Đổi sang hệ thống đề xuất?")).toBeVisible();
  expect(screen.getByText("Mỗi khách chỉ đổi được một lần.")).toBeVisible();
  const confirm = screen.getByLabelText("Xác nhận: Đổi cách dựng");
  const real = fetchImpl.getMockImplementation()!;
  fetchImpl.mockImplementation(async (...input: Parameters<typeof real>) => {
    const answer = await real(...input);
    return input[1] === "GET" ? answer : new Promise<Response>(resolve => { release = () => resolve(answer); });
  });
  await act(async () => { fireEvent.press(confirm); fireEvent.press(confirm); });
  await act(async () => { release(undefined as never); });
  expect(await screen.findByText("Đã đổi cách dựng, áp dụng từ giai đoạn 2.")).toBeVisible();
  expect(writes).toEqual([{ path: "/plan-mode", body: { mode: "system" } }]);
  expect(screen.getByText(/^Các giai đoạn sau do hệ thống dựng\./)).toBeVisible();
  expect(screen.queryByLabelText("Đổi cách dựng")).toBeNull();
  expect(screen.queryByLabelText("Sửa thiết kế")).toBeNull();
});

it("giai đoạn 2 trở đi thiết kế ngay từ màn đánh giá, lưu xong quay lại đúng màn đó", async () => {
  const review = openedStages.reviews[0]!;
  const { writes } = await mount({
    stage: "done", state: { ...designState, open: { ...designState.open!, order: 2, revision: "2026-12-24T03:00:00.000Z", systemWeeks: 2 } },
    reviews: { ...openedStages, edit: null, goals: null, next: null, designOnWeb: true, reviews: [{ ...review, next: null }] },
  });
  await tap("Thiết kế giai đoạn 2");
  expect(await screen.findByText("Hệ thống đề xuất 2 tuần, còn giai đoạn HLV thiết kế dài ít nhất 4 tuần.")).toBeVisible();
  for (let step = 0; step < 3; step++) await tap("Tiếp tục");
  await tap("Lưu giai đoạn 2");
  expect(await screen.findByText("Đã lưu giai đoạn 2.")).toBeVisible();
  expect(screen.getByText("Đánh giá cuối giai đoạn")).toBeVisible();
  expect(writes[0]!.body).toMatchObject({ stage: 2, revision: "2026-12-24T03:00:00.000Z" });
});

it("cộng trừ đi tới số tròn gần nhất và dừng ở giới hạn", () => {
  expect([nudge("weightKg", 66.4, -1), nudge("weightKg", 66, -1), nudge("weightKg", 66.4, 1)]).toEqual([66, 65.5, 66.5]);
  expect([nudge("bmi", 25.6, 1), nudge("bmi", 25.6, -1), nudge("restingHeartRate", 75, 1)]).toEqual([25.7, 25.5, 76]);
  expect([nudge("weightKg", 10, -1), nudge("restingHeartRate", 220, 1)]).toEqual([10, 220]);
});
