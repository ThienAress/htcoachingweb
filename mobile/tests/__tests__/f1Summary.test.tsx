import "../mealDevice";
import type { F1Summary } from "@htcoaching/contracts";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { BackHandler } from "react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { F1Customers } from "../../src/f1/F1Customers";
import { assessmentRows, healthRows } from "../../src/f1/summaryRows";
import { coachMember, trainer } from "../coachFixtures";
import { readyCustomer } from "../f1Fixtures";
import { f1Summary, firstStage, secondStage } from "../f1SummaryFixtures";
import { fail, ok, profile } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(restoreViewport);

const root = "/f1-customers/" + readyCustomer.id;
async function mount(summary: F1Summary | Response = f1Summary) {
  const context = coachMember({ ...trainer, clientsEnabled: true, f1Enabled: true });
  const answer = { summary };
  const calls: string[] = [];
  context.fetchImpl.mockImplementation(async (path: string, method: string) => {
    calls.push(method + " " + path);
    if (path === "/f1-customers") return ok([{ id: readyCustomer.id, code: readyCustomer.code, name: readyCustomer.name, stage: "done", readiness: "ready" }]);
    if (path === root) return ok({ ...readyCustomer, stage: "done" });
    return answer.summary instanceof Response ? answer.summary : ok(answer.summary);
  });
  await render(<AuthGate session={context.session}><F1Customers leave={jest.fn()} /></AuthGate>);
  await tap(/^Mở /);
  await tap("Mở báo cáo tổng quát");
  return { calls, answer };
}
const tap = async (label: string | RegExp) => fireEvent.press(await screen.findByLabelText(label));
const expanded = (title: string) => screen.getByLabelText(title).props.accessibilityState.expanded;

it.each(screenWidths)("đọc hồ sơ từng giai đoạn trên một màn, ở %i px", async width => {
  setViewport(width, 1.3);
  const { calls } = await mount();
  expect(await screen.findByText("Đang ở giai đoạn 2 trên 5")).toBeVisible();
  expect(screen.getByLabelText("Khách đang ở bậc 2 trên 5 bậc tập NASM")).toBeVisible();
  expect(screen.getByText("Sức mạnh bền (Strength Endurance), 8\u00a0tuần")).toBeVisible();
  expect(screen.getByText(readyCustomer.code + ", HLV " + profile.name)).toBeVisible();

  expect(expanded("Kết quả cuối giai đoạn 1")).toBe(true);
  expect(screen.getByText("68 kg, 26,2")).toBeVisible();
  expect(screen.getByText("84 cm, 98 cm")).toBeVisible();
  expect(expanded("Sức khỏe và lối sống")).toBe(false);
  await tap("Sức khỏe và lối sống");
  expect(screen.getByText("Dấu hiệu cảnh báo")).toBeVisible();
  await tap("Đánh giá thể chất");
  expect(screen.getByText("Các bài đã test")).toBeVisible();
  await tap("Kế hoạch giai đoạn 1");
  expect(screen.getByText("Hệ thống đề xuất")).toBeVisible();

  await tap("Giai đoạn 2");
  expect(expanded("Kế hoạch giai đoạn 2")).toBe(true);
  expect(screen.getByText("3 buổi mỗi tuần, 60 phút mỗi buổi, Upper / Lower")).toBeVisible();
  expect(screen.getByText("65 kg, 25,1")).toBeVisible();
  expect(screen.getByText("Chưa đánh giá cuối giai đoạn 2.")).toBeVisible();
  expect(screen.queryByLabelText("Đánh giá thể chất")).toBeNull();
  await tap("Mục tiêu và tập luyện");
  expect(screen.getByText("57 kg")).toBeVisible();

  await tap("Hồ sơ khách F1");
  expect(await screen.findByLabelText("Mở báo cáo tổng quát")).toBeVisible();
  expect(calls.filter(call => call.endsWith("/summary"))).toEqual(["GET " + root + "/summary"]);
});

it("khách chưa có lộ trình thì nói bước cần làm, không hiện phần còn trống", async () => {
  await mount({ customer: { ...f1Summary.customer, occupation: "" }, assessment: null, stages: [{ ...firstStage, plan: null, result: null }] });
  expect(await screen.findByText("Chưa có lộ trình")).toBeVisible();
  expect(screen.getByText("Tạo dự đoán kết quả để mở giai đoạn 1.")).toBeVisible();
  expect(screen.getByLabelText("Khách chưa vào bậc tập nào")).toBeVisible();
  for (const title of ["Giai đoạn 1", "Kế hoạch giai đoạn 1", "Kết quả cuối giai đoạn 1"]) expect(screen.queryByLabelText(title)).toBeNull();
  expect(screen.queryByText("Nghề nghiệp")).toBeNull();
  await tap("Đánh giá thể chất");
  expect(screen.getByText("Chưa đánh giá thể chất.")).toBeVisible();
});

it("lặp lại một bậc thì số giai đoạn và số bậc nói riêng", async () => {
  await mount({ ...f1Summary, stages: [firstStage, { ...secondStage, plan: { ...secondStage.plan!, phase: "phase_1" } }] });
  expect(await screen.findByText("Đang ở giai đoạn 2, bậc 1 trên 5")).toBeVisible();
});

it("lỗi mạng thì thử lại được, nút lùi của máy về hồ sơ khách", async () => {
  const back = jest.spyOn(BackHandler, "addEventListener");
  const { answer } = await mount(fail(503, "X", "Máy chủ đang bận."));
  const retry = await screen.findByLabelText("Thử lại");
  answer.summary = f1Summary;
  await fireEvent.press(retry);
  expect(await screen.findByText("Đang ở giai đoạn 2 trên 5")).toBeVisible();
  await act(async () => { back.mock.calls.at(-1)![1]({ type: "hardwareBackPress", timeStamp: Date.now() }); });
  expect(await screen.findByLabelText("Mở báo cáo tổng quát")).toBeVisible();
  back.mockRestore();
});

it("đổi mã sang chữ Việt, phần chưa ghi thì bỏ hoặc nói là không có", () => {
  const health = Object.fromEntries(healthRows({
    ...firstStage.profile!,
    healthScreening: { ...firstStage.profile!.healthScreening, hasPainNow: true, painLocation: ["Vai trái"], painLevel: 3, warningSigns: ["dizziness"], injuries: " " },
    lifestyleNutrition: { ...firstStage.profile!.lifestyleNutrition, sleepHours: null, stressLevel: "high" },
  }));
  expect(health).toMatchObject({ "Đau hoặc khó chịu": "Vai trái, mức 3/10", "Dấu hiệu cảnh báo": "Chóng mặt", "Chấn thương": "Không có", "Mức căng thẳng": "Cao" });
  expect(health).not.toHaveProperty("Giấc ngủ");

  const clear = { normal: true, signs: [] };
  const saved = f1Summary.assessment!;
  const squat = (overheadSquat: typeof saved.overheadSquat) => Object.fromEntries(assessmentRows({ ...saved, overheadSquat }))["Overhead Squat"];
  expect(squat({ anterior: clear, lateral: { normal: false, signs: ["low_back_arch"] }, posterior: clear })).toBe("Võng thắt lưng");
  expect(squat({ anterior: clear, lateral: clear, posterior: clear })).toBe("Không có biểu hiện sai");
  expect(squat({ anterior: clear, lateral: { normal: false, signs: [] }, posterior: clear })).toBe("Chưa đánh giá đủ góc");
});
