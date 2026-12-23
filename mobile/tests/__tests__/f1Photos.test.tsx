import "../mealDevice";
import type { F1Photos, F1PhotoView } from "@htcoaching/contracts";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { F1Customers } from "../../src/f1/F1Customers";
import { pickPhoto, removeTemporary } from "../../src/meals/pickPhoto";
import { coachMember, trainer } from "../coachFixtures";
import { readyCustomer } from "../f1Fixtures";
import { fail, ok } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(() => {
  restoreViewport();
  jest.mocked(pickPhoto).mockReset().mockResolvedValue("file:///picked.jpg");
  jest.mocked(removeTemporary).mockClear();
});

const root = "/f1-customers/" + readyCustomer.id;
const photo = (view: F1PhotoView, mark = "a") => ({ id: mark.repeat(24), view, createdAt: "2026-12-20T03:00:00.000Z" });

async function mount(state: F1Photos = { consented: true, photos: [] }, answer?: (method: string) => Response | undefined) {
  const context = coachMember({ ...trainer, clientsEnabled: true, f1Enabled: true });
  let shown = state;
  const writes: string[] = [];
  context.fetchImpl.mockImplementation(async (path: string, method: string) => {
    if (path === "/f1-customers") return ok([{ id: readyCustomer.id, code: readyCustomer.code, name: readyCustomer.name, stage: "assessment", readiness: "ready" }]);
    if (path === root) return ok({ ...readyCustomer, stage: "assessment" });
    if (path.endsWith("/url")) return ok({ url: "https://media.example.com/a.jpg", expiresInSeconds: 300 });
    if (method === "GET") return ok(shown);
    writes.push(method + " " + path);
    const special = answer?.(method);
    if (special) return special;
    const view = path.split("/").at(-1) as F1PhotoView;
    const rest = shown.photos.filter(item => item.view !== view);
    shown = { ...shown, photos: method === "PUT" ? [...rest, photo(view, "b")] : rest };
    return ok(shown);
  });
  await render(<AuthGate session={context.session}><F1Customers leave={jest.fn()} /></AuthGate>);
  await fireEvent.press(await screen.findByLabelText(/^Mở /));
  await fireEvent.press(await screen.findByLabelText("Mở ảnh tư thế"));
  return { ...context, writes };
}
const tap = async (label: string) => fireEvent.press(await screen.findByLabelText(label));

it.each(screenWidths)("thêm, xem và xóa ảnh từng góc, ở %i px", async width => {
  setViewport(width, 1.3);
  const { writes } = await mount();
  expect(await screen.findAllByText("Chưa có ảnh")).toHaveLength(3);
  await tap("Chụp ảnh mặt trước");
  expect(await screen.findByText("Đã lưu ảnh mặt trước.")).toBeVisible();
  expect(pickPhoto).toHaveBeenLastCalledWith("camera");
  expect(removeTemporary).toHaveBeenCalledWith("file:///picked.jpg");
  expect(await screen.findByLabelText("Xem ảnh mặt trước")).toBeVisible();
  await tap("Chọn ảnh mặt bên từ thư viện");
  expect(await screen.findByText("Đã lưu ảnh mặt bên.")).toBeVisible();
  await tap("Xóa ảnh mặt trước");
  expect(await screen.findByText("Xóa ảnh mặt trước?")).toBeVisible();
  await tap("Xác nhận: Xóa ảnh");
  expect(await screen.findByText("Đã xóa ảnh mặt trước.")).toBeVisible();
  expect(screen.queryByLabelText("Xem ảnh mặt trước")).toBeNull();
  expect(writes).toEqual(["PUT " + root + "/photos/front", "PUT " + root + "/photos/side", "DELETE " + root + "/photos/front"]);
  await tap("Hồ sơ khách F1");
  expect(await screen.findByLabelText("Mở ảnh tư thế")).toBeVisible();
});

it("khách chưa đồng ý lưu ảnh thì không thêm được, vẫn xóa được ảnh cũ", async () => {
  await mount({ consented: false, photos: [photo("back")] });
  expect(await screen.findByText(/^Khách chưa đồng ý lưu ảnh/)).toBeVisible();
  expect(screen.getByLabelText("Chụp ảnh mặt trước")).toBeDisabled();
  expect(screen.getByLabelText("Chọn ảnh mặt sau từ thư viện")).toBeDisabled();
  expect(screen.getByLabelText("Xóa ảnh mặt sau")).toBeEnabled();
});

it("bỏ chọn ảnh thì không gửi gì, lưu lỗi thì giữ nguyên ảnh cũ", async () => {
  const { writes } = await mount({ consented: true, photos: [photo("front")] }, () => fail(400, "INVALID_F1_PHOTO", "Ảnh chưa hợp lệ. Vui lòng chọn một ảnh khác, tối đa 5 MB."));
  jest.mocked(pickPhoto).mockResolvedValueOnce(undefined);
  await tap("Chụp ảnh mặt trước");
  await waitFor(() => expect(screen.getByLabelText("Chụp ảnh mặt trước")).toBeEnabled());
  expect(writes).toEqual([]);
  await tap("Chọn ảnh mặt trước từ thư viện");
  expect(await screen.findByText("Ảnh chưa hợp lệ. Vui lòng chọn một ảnh khác, tối đa 5 MB.")).toBeVisible();
  expect(screen.getByLabelText("Xem ảnh mặt trước")).toBeVisible();
  expect(removeTemporary).toHaveBeenCalledTimes(1);
});
