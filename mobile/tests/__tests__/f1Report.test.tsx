import "../mealDevice";
import type { F1Customer, F1ReportState } from "@htcoaching/contracts";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { F1Customers } from "../../src/f1/F1Customers";
import { coachMember, trainer } from "../coachFixtures";
import { f1Report, readyCustomer, savedAssessment } from "../f1Fixtures";
import { fail, ok } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(restoreViewport);

const root = "/f1-customers/" + readyCustomer.id;
type Body = { requestId: string; regenerate: boolean };
type Options = { stage?: F1Customer["stage"]; state?: F1ReportState; answer?: (body: Body, times: number) => Response | undefined };

async function mount({ stage = "report", state = { consented: true, report: null }, answer }: Options = {}) {
  const context = coachMember({ ...trainer, clientsEnabled: true, f1Enabled: true });
  let current: F1Customer = { ...readyCustomer, stage };
  let shown = state;
  const writes: Body[] = [];
  context.fetchImpl.mockImplementation(async (path: string, method: string, body: Body) => {
    if (path === "/f1-customers") return ok([{ id: current.id, code: current.code, name: current.name, stage: current.stage, readiness: current.readiness }]);
    if (path === root + "/assessment") return ok(savedAssessment);
    if (path !== root + "/report") return ok(current);
    if (method === "GET") return ok(shown);
    writes.push(body);
    const special = answer?.(body, writes.length);
    if (special) return special;
    current = { ...current, stage: "prediction" };
    shown = { consented: true, report: { ...f1Report, createdAt: new Date().toISOString() } };
    return ok(shown);
  });
  await render(<AuthGate session={context.session}><F1Customers leave={jest.fn()} /></AuthGate>);
  await fireEvent.press(await screen.findByLabelText(/^Mở /));
  return { ...context, writes };
}
const tap = async (label: string | RegExp) => fireEvent.press(await screen.findByLabelText(label));

it.each(screenWidths)("tạo phân tích rồi đọc kết quả, ở %i px", async width => {
  setViewport(width, 1.3);
  const { writes } = await mount();
  await tap("Phân tích tự động");
  expect(await screen.findByText("Chưa có phân tích")).toBeVisible();
  await tap("Tạo phân tích");
  expect(await screen.findByText("Giai đoạn 1: Ổn định và sức bền nền (Stabilization Endurance)")).toBeVisible();
  expect(screen.getByText("Nên bắt đầu ở cấp độ 1")).toBeVisible();
  expect(screen.getByLabelText("Mục tiêu chính: Giảm mỡ")).toBeVisible();
  expect(screen.getByLabelText("Mức thể chất chung: Trung bình")).toBeVisible();
  expect(screen.getByText("6,5/10")).toBeVisible();
  expect(screen.getByLabelText("Điểm tim mạch")).toHaveAccessibilityValue({ text: "Chưa có dữ liệu" });
  // Mục không có nhận xét thì không hiện, mục có thì gập sẵn.
  expect(screen.queryByLabelText("Lối sống")).toBeNull();
  expect(screen.queryByText("Uống nước tương đối đủ.")).toBeNull();
  await tap("Dinh dưỡng");
  expect(await screen.findByText("Uống nước tương đối đủ.")).toBeVisible();
  await tap("Cơ sở đánh giá");
  expect(await screen.findByText("Mức tiêu chuẩn, 6,5/10 điểm, trung bình")).toBeVisible();
  expect(writes).toEqual([{ requestId: expect.any(String), regenerate: false }]);
  await tap("Hồ sơ khách F1");
  expect(await screen.findByLabelText("Xem phân tích tự động")).toBeVisible();
  expect(screen.getByText("Dự đoán kết quả hiện làm trên web.")).toBeVisible();
});

it("mất phản hồi thì gửi lại đúng mã cũ, phân tích lại thì dùng mã mới", async () => {
  const { writes } = await mount({ answer: (_, times) => times === 1 ? fail(500, "INTERNAL_ERROR", "Chưa thể xử lý yêu cầu.") : undefined });
  await tap("Phân tích tự động");
  await tap("Tạo phân tích");
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(await screen.findByRole("alert")).toBeVisible();
  await tap("Tạo phân tích");
  await tap("Phân tích lại");
  await waitFor(() => expect(writes).toHaveLength(3));
  expect(writes[1]).toEqual(writes[0]);
  expect(writes[2]!.regenerate).toBe(true);
  expect(writes[2]!.requestId).not.toBe(writes[0]!.requestId);
});

it("dữ liệu đã đổi thì nhắc phân tích lại, khách chưa đồng ý thì khóa nút", async () => {
  await mount({ stage: "done", state: { consented: true, report: { ...f1Report, outdated: true } } });
  await tap("Xem phân tích tự động");
  expect(await screen.findByText(/^Khảo sát hoặc đánh giá đã thay đổi/)).toBeVisible();
  expect(screen.getAllByLabelText("Phân tích lại")).toHaveLength(1);
});

it("khách chưa đồng ý phân tích dữ liệu thì khóa nút và nói cách bật", async () => {
  const { writes } = await mount({ state: { consented: false, report: null } });
  await tap("Phân tích tự động");
  expect(await screen.findByText(/^Khách chưa đồng ý để hệ thống phân tích/)).toBeVisible();
  expect(screen.getByLabelText("Tạo phân tích")).toBeDisabled();
  expect(writes).toEqual([]);
});
