import "../mealDevice";
import type { F1Customer, F1PhaseReviews } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { F1Customers } from "../../src/f1/F1Customers";
import { coachMember, trainer } from "../coachFixtures";
import { readyCustomer } from "../f1Fixtures";
import { noStages, openedStages, reviewedStages } from "../f1StageFixtures";
import { fail, ok } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(restoreViewport);

const customer: F1Customer = { ...readyCustomer, stage: "done" };
const root = "/f1-customers/" + customer.id;
const [first] = openedStages.reviews;
/** Giai đoạn 3 đang mở, sau hai lần đánh giá. */
const third: F1PhaseReviews = {
  ...openedStages, edit: null, goals: null, next: { ...openedStages.next!, order: 3 },
  reviews: [first!, { ...first!, order: 2, next: { ...first!.next!, stage: { ...first!.next!.stage, order: 3 } } }],
};
const tap = async (label: string | RegExp) => fireEvent.press(await screen.findByLabelText(label));

async function mount(state: F1PhaseReviews, answer: (times: number) => Response | Promise<Response>) {
  const context = coachMember({ ...trainer, clientsEnabled: true, f1Enabled: true });
  const removals: string[] = [];
  context.fetchImpl.mockImplementation(async (path: string, method: string) => {
    if (path === "/f1-customers") return ok([{ id: customer.id, code: customer.code, name: customer.name, stage: customer.stage, readiness: customer.readiness }]);
    if (!path.startsWith(root + "/phase-reviews")) return ok(customer);
    if (method === "GET") return ok(state);
    removals.push(method + " " + path.slice(root.length));
    return answer(removals.length);
  });
  await render(<AuthGate session={context.session}><F1Customers leave={jest.fn()} /></AuthGate>);
  await tap(/^Mở Đặng/);
  await tap("Mở đánh giá cuối giai đoạn");
  return removals;
}

it.each(screenWidths)("hỏi lại rồi mới xóa giai đoạn mới nhất, ở %i px", async width => {
  setViewport(width, 1.3);
  const removals = await mount(third, () => ok(openedStages));
  await tap("Xóa giai đoạn 3");
  expect(await screen.findByText("Xóa giai đoạn 3?")).toBeVisible();
  expect(screen.getByText("Kế hoạch và lịch tập giai đoạn 3.")).toBeVisible();
  expect(screen.getByText("Kết quả cuối giai đoạn 2 và mục tiêu đã cập nhật.")).toBeVisible();
  expect(screen.getByText("Ảnh giai đoạn 3, kể cả ảnh dự đoán AI.")).toBeVisible();
  expect(screen.getByText("Kế hoạch giai đoạn 1 và 2 vẫn còn. Bạn sẽ đánh giá lại giai đoạn 2.")).toBeVisible();
  await tap("Giữ lại");
  await waitFor(() => expect(screen.queryByText("Xóa giai đoạn 3?")).toBeNull());
  expect(removals).toEqual([]);
  await tap("Xóa giai đoạn 3");
  await tap("Xác nhận: Xóa giai đoạn 3");
  expect(await screen.findByText("Đã xóa giai đoạn 3. Đánh giá lại giai đoạn 2 để mở giai đoạn mới.")).toBeVisible();
  expect(removals).toEqual(["DELETE /phase-reviews/2"]);
  expect(screen.queryByText("Xóa giai đoạn 3?")).toBeNull();
  expect(screen.getByLabelText("Đánh giá giai đoạn 2")).toBeEnabled();
  expect(screen.getByLabelText("Xóa giai đoạn 2")).toBeEnabled();
});

it("xóa giai đoạn 2 thì về lại lúc chưa đánh giá", async () => {
  await mount(openedStages, () => ok(noStages));
  await tap("Xóa giai đoạn 2");
  expect(await screen.findByText("Kế hoạch giai đoạn 1 vẫn còn. Bạn sẽ đánh giá lại giai đoạn 1.")).toBeVisible();
  await tap("Xác nhận: Xóa giai đoạn 2");
  expect(await screen.findByText("Chưa có lần đánh giá nào")).toBeVisible();
  expect(screen.getByText("Đã xóa giai đoạn 2. Đánh giá lại giai đoạn 1 để mở giai đoạn mới.")).toBeVisible();
  expect(screen.queryByLabelText(/^Xóa giai đoạn/)).toBeNull();
});

it("chỉ giai đoạn mới nhất có nút xóa, chưa mở giai đoạn sau thì chưa có gì để xóa", async () => {
  await mount(third, () => ok(third));
  expect(await screen.findByLabelText("Xóa giai đoạn 3")).toBeVisible();
  await tap("Giai đoạn 1");
  await waitFor(() => expect(screen.queryByLabelText(/^Xóa giai đoạn/)).toBeNull());
  await screen.unmount();
  await mount(reviewedStages, () => ok(reviewedStages));
  expect(await screen.findByText("Hoàn thành 76,5%")).toBeVisible();
  expect(screen.queryByLabelText(/^Xóa giai đoạn/)).toBeNull();
});

it("bấm hai lần chỉ gửi một, lỗi thì báo ngay trong hộp hỏi và xóa lại được", async () => {
  const removals = await mount(third, times => times === 1 ? fail(500, "INTERNAL_ERROR", "Chưa thể xử lý yêu cầu.") : ok(openedStages));
  await tap("Xóa giai đoạn 3");
  const confirm = await screen.findByLabelText("Xác nhận: Xóa giai đoạn 3");
  await act(async () => { await Promise.all([fireEvent.press(confirm), fireEvent.press(confirm)]); });
  expect(await screen.findByText("Chưa thể xử lý yêu cầu.")).toBeVisible();
  expect(removals).toHaveLength(1);
  await waitFor(() => expect(screen.getByLabelText("Xác nhận: Xóa giai đoạn 3")).toBeEnabled());
  await tap("Xác nhận: Xóa giai đoạn 3");
  expect(await screen.findByText(/^Đã xóa giai đoạn 3/)).toBeVisible();
  expect(removals).toHaveLength(2);
});
