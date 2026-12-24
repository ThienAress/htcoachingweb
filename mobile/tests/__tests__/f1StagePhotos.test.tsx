import "../mealDevice";
import type { F1StagePhotos } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { F1Customers } from "../../src/f1/F1Customers";
import { pickPhoto, removeTemporary } from "../../src/meals/pickPhoto";
import { coachMember, trainer } from "../coachFixtures";
import { readyCustomer } from "../f1Fixtures";
import { openedStages } from "../f1StageFixtures";
import { fail, ok } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(() => {
  jest.useRealTimers();
  restoreViewport();
  jest.mocked(pickPhoto).mockReset().mockResolvedValue("file:///picked.jpg");
  jest.mocked(removeTemporary).mockClear();
});

const root = "/f1-customers/" + readyCustomer.id;
const url = root + "/stage-photos/2";
const photo = (mark: string) => ({ id: mark.repeat(24), createdAt: "2026-12-24T03:00:00.000Z" });
const none: F1StagePhotos["projection"] = { state: "none", front: null, side: null, used: 0, limit: 3, problem: null };
const drawn: F1StagePhotos["projection"] = { state: "ready", front: "e".repeat(24), side: "f".repeat(24), used: 1, limit: 3, problem: null };
const base: F1StagePhotos = {
  stage: 2, phase: "phase_2", weeks: 8, consented: true, photos: { front: photo("a"), side: photo("b") }, projection: none,
  now: { weightKg: 65, waistCm: 81 }, expected: { weightKg: 63.5, waistCm: 79 },
};
type Write = { path: string; body?: { requestId: string; again: boolean } };

async function mount(first: Partial<F1StagePhotos> = {}, answer?: (write: Write) => Response | undefined) {
  const context = coachMember({ ...trainer, clientsEnabled: true, f1Enabled: true });
  const store = { state: { ...base, ...first }, reads: 0 };
  const writes: Write[] = [];
  context.fetchImpl.mockImplementation(async (path: string, method: string, body?: unknown) => {
    if (path === "/f1-customers") return ok([{ id: readyCustomer.id, code: readyCustomer.code, name: readyCustomer.name, stage: "done", readiness: "ready" }]);
    if (path === root) return ok({ ...readyCustomer, stage: "done" });
    if (path.endsWith("/url")) return ok({ url: "https://media.example.com/a.jpg", expiresInSeconds: 300 });
    if (path === root + "/phase-reviews") return ok(openedStages);
    if (method === "GET") {
      store.reads += 1;
      return ok(store.state);
    }
    const write = { path: method + " " + path, ...(method === "POST" && { body: body as Write["body"] }) };
    writes.push(write);
    const special = answer?.(write);
    if (special) return special;
    store.state = method === "POST" ? { ...store.state, projection: { ...store.state.projection, state: "working", used: store.state.projection.used + 1, problem: null } }
      : { ...store.state, photos: { ...store.state.photos, [path.split("/").at(-1)!]: photo("c") } };
    return ok(store.state);
  });
  await render(<AuthGate session={context.session}><F1Customers leave={jest.fn()} /></AuthGate>);
  await tap(/^Mở /);
  await tap("Mở đánh giá cuối giai đoạn");
  await tap("Ảnh giai đoạn 2");
  return { ...context, store, writes };
}
const tap = async (label: string | RegExp) => fireEvent.press(await screen.findByLabelText(label));

it.each(screenWidths)("thêm đủ ảnh, hỏi lại rồi tạo ảnh dự đoán, ở %i px", async width => {
  setViewport(width, 1.3);
  const { store, writes } = await mount({ photos: { front: photo("a"), side: null } });
  expect(await screen.findByText("Chụp 24/12/2026")).toBeVisible();
  expect(screen.getByLabelText("Tạo ảnh dự đoán")).toBeDisabled();
  await tap("Thêm ảnh mặt bên");
  await tap("Chụp ảnh");
  expect(await screen.findByText("Đã lưu ảnh mặt bên.")).toBeVisible();
  expect(pickPhoto).toHaveBeenCalledWith("camera");
  expect(removeTemporary).toHaveBeenCalledWith("file:///picked.jpg");
  expect(screen.getByText("Cần đủ ảnh mặt trước và mặt bên. Còn 3 trên 3 lượt.")).toBeVisible();

  await tap("Tạo ảnh dự đoán");
  expect(await screen.findByText(/sẽ được gửi tới dịch vụ tạo ảnh AI để vẽ ảnh cuối giai đoạn 2/)).toBeVisible();
  expect(screen.getByText("Mỗi lần tạo có phát sinh chi phí")).toBeVisible();
  expect(writes).toHaveLength(1);
  jest.useFakeTimers();
  await tap("Xác nhận: Tạo ảnh");
  expect(await screen.findByText(/^Đang tạo ảnh, có thể mất vài phút/)).toBeVisible();
  expect(screen.getByLabelText("Đổi ảnh mặt trước")).toBeDisabled();
  expect(writes.at(-1)).toEqual({ path: "POST " + url + "/projections", body: { requestId: expect.any(String), again: false } });

  store.state = { ...store.state, projection: drawn };
  await act(async () => { await jest.advanceTimersByTimeAsync(8_100); });
  expect(await screen.findByText("Dự đoán sau 8 tuần")).toBeVisible();
  expect(screen.getByText("65 kg, eo 81 cm")).toBeVisible();
  expect(screen.getByText("63,5 kg, eo 79 cm")).toBeVisible();
  expect(screen.getByText("Ảnh do AI vẽ, chỉ để tham khảo, không phải cam kết kết quả.")).toBeVisible();
  expect(screen.getByText("Đã dùng 1 trên 3 lượt")).toBeVisible();
  const { reads } = store;
  await act(async () => { await jest.advanceTimersByTimeAsync(30_000); });
  expect(store.reads).toBe(reads);
});

it("so sánh từng góc, đổi ảnh hiện tại rồi quay lại, tạo lại thì hỏi trước", async () => {
  const { writes } = await mount({ projection: drawn });
  expect(await screen.findByLabelText("Xem ảnh mặt trước dự đoán")).toBeVisible();
  await tap("Mặt bên");
  expect(await screen.findByLabelText("Xem ảnh mặt bên dự đoán")).toBeVisible();
  expect(screen.getByLabelText("Xem ảnh mặt bên hiện tại")).toBeVisible();
  await tap("Đổi ảnh hiện tại");
  await tap("Đổi ảnh mặt trước");
  await tap("Chọn từ thư viện");
  expect(await screen.findByText("Đã lưu ảnh mặt trước.")).toBeVisible();
  expect(pickPhoto).toHaveBeenCalledWith("library");
  await tap("Xem lại ảnh dự đoán");
  await tap("Tạo lại ảnh");
  expect(await screen.findByText("Ảnh mới thay ảnh dự đoán đang có")).toBeVisible();
  await tap("Để sau");
  expect(writes).toHaveLength(1);
  await tap("Tạo lại ảnh");
  await tap("Xác nhận: Tạo ảnh");
  expect(await screen.findByText(/^Đang tạo ảnh/)).toBeVisible();
  expect(writes.at(-1)!.body).toEqual({ requestId: expect.any(String), again: true });
  await tap("Quay lại giai đoạn");
  expect(await screen.findByLabelText("Ảnh giai đoạn 2")).toBeVisible();
});

it("mất phản hồi thì gửi lại đúng lượt cũ, bấm liền tay chỉ gửi một lần", async () => {
  let broken = true;
  const { writes } = await mount({}, () => broken ? fail(503, "X", "Máy chủ đang bận.") : undefined);
  await tap("Tạo ảnh dự đoán");
  const confirm = await screen.findByLabelText("Xác nhận: Tạo ảnh");
  await act(async () => { await Promise.all([fireEvent.press(confirm), fireEvent.press(confirm)]); });
  await waitFor(() => expect(writes).toHaveLength(1));
  await waitFor(() => expect(screen.getByLabelText("Xác nhận: Tạo ảnh")).toBeEnabled());
  broken = false;
  await tap("Xác nhận: Tạo ảnh");
  expect(await screen.findByText(/^Đang tạo ảnh/)).toBeVisible();
  expect(writes).toHaveLength(2);
  expect(writes[1]!.body).toEqual(writes[0]!.body);
});

it.each([
  ["busy", 1, /đang quá tải nên chưa vẽ được. Lượt này không bị tính/], ["rejected", 1, /không nhận hai ảnh này/],
  ["unavailable", 1, /hãy báo quản trị viên/], ["photos", 1, /Hãy thêm lại ảnh/], ["other", 2, /^Chưa tạo được ảnh dự đoán/],
] as const)("lượt gần nhất hỏng (%s) thì nói lý do và cho thử lại", async (problem, used, text) => {
  await mount({ projection: { ...none, state: "failed", used, problem } });
  expect(await screen.findByText(text)).toBeVisible();
  expect(screen.getByLabelText("Tạo ảnh dự đoán")).toBeEnabled();
});

it("hết lượt hoặc khách chưa đồng ý thì khóa nút, ảnh đã có vẫn xem được", async () => {
  await mount({ projection: { ...drawn, used: 3 } });
  expect(await screen.findByLabelText("Tạo lại ảnh")).toBeDisabled();
  expect(screen.getByText("Đã dùng 3 trên 3 lượt")).toBeVisible();
  expect(screen.getByLabelText("Xem ảnh mặt trước dự đoán")).toBeVisible();
  await screen.unmount();
  await mount({ consented: false });
  expect(await screen.findByText(/^Khách chưa đồng ý lưu ảnh/)).toBeVisible();
  expect(screen.getByLabelText("Tạo ảnh dự đoán")).toBeDisabled();
  expect(screen.getByLabelText("Đổi ảnh mặt trước")).toBeDisabled();
});
