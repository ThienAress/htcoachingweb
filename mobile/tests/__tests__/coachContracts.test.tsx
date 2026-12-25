import "../mealDevice";
import type { CoachContract, CoachContractEditRequest, CoachContractOrder } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { shareAsync } from "expo-sharing";
import { AuthGate } from "../../src/auth/AuthGate";
import { CoachClients } from "../../src/coach/CoachClients";
import { pickSignature } from "../../src/contracts/pickSignature";
import { coachMember, trainer } from "../coachFixtures";
import { drawSignature, emptyContract, listedContract, orderId, readyContract, signature } from "../contractFixtures";
import { fail, ok, pending } from "../fixtures";
import { tap, tapLocked } from "../tap";
import { expectKeyboardScroll, restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
jest.mock("../../src/contracts/pickSignature", () => ({ pickSignature: jest.fn() }));
jest.mock("../../src/ui/useVietnamToday", () => ({ useVietnamToday: () => "2026-12-25" }));
const mockOffline = jest.fn(() => false);
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => mockOffline() }));
const mockWrite = jest.fn();
jest.mock("expo-file-system", () => ({
  Paths: { cache: { uri: "file:///cache/" } },
  File: class {
    exists = false;
    uri: string;
    constructor(folder: string | { uri: string }, name = "") { this.uri = typeof folder === "string" ? folder : folder.uri + name; }
    write = async (text: string, options: object) => mockWrite(this.uri, text, options);
  },
}));
jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => {}) }));
beforeEach(() => mockOffline.mockReturnValue(false));
afterEach(restoreViewport);

const root = "/coach-contracts";
const order: CoachContractOrder = { id: orderId, name: "Bảo Anh", package: "Cá nhân 12 buổi", sessions: 12, hasAccount: true, approvedAt: null };
const other = (part: Partial<CoachContract>, name: string): CoachContract =>
  ({ ...readyContract, client: { ...readyContract.client, name }, ...part });
type Write = { method: string; path: string; body: Record<string, unknown> };
type Setup = { items?: CoachContract[]; orders?: CoachContractOrder[]; write?: (call: Write) => Response | Promise<Response> | undefined };

/** Máy chủ giả giữ bản vừa lưu như máy chủ thật, phần nào vừa gửi thì coi như đã đủ. */
async function mount({ items = [], orders = [order], write }: Setup = {}) {
  const context = coachMember({ ...trainer, clientsEnabled: true });
  const store = new Map(items.map(item => [item.id, item]));
  const calls: Write[] = [];
  context.fetchImpl.mockImplementation((path: string, method: string, body: Record<string, unknown>) => {
    const item = store.get(path.split("/")[2] ?? "");
    if (method && method !== "GET") {
      calls.push({ method, path, body });
      const answer = write?.({ method, path, body });
      if (answer) return answer;
      if (path === root) {
        store.set(emptyContract.id, emptyContract);
        return ok(emptyContract);
      }
      const { expectedRevision: _old, signature: drawn, terms, ...parts } = (body ?? {}) as unknown as CoachContractEditRequest;
      const gone = [...Object.keys(parts), terms && "terms", drawn && "signature", "coach" in parts && "parties"];
      const next: CoachContract = path.endsWith("/send") ? { ...item!, status: "sent", sentAt: "2026-12-25T07:20:00.000Z" }
        : path.endsWith("/cancel") ? { ...item!, status: "cancelled" }
        : { ...item!, ...parts, terms: { ...item!.terms, ...terms }, coachSignature: drawn ?? item!.coachSignature, revision: item!.revision + 1,
          missing: item!.missing.filter(part => !gone.includes(part)) };
      store.set(next.id, next);
      return ok(next);
    }
    if (path === "/coach-clients") return ok([]);
    if (path === root) return ok([...store.values()].map(listedContract));
    if (path === root + "/available-packages") return ok(orders);
    if (path.endsWith("/pdf")) return ok({ fileName: "hop-dong-AAAAAA.pdf", base64: "JVBERi0xLjQK" });
    if (item && path === root + "/" + item.id) return ok(item);
    throw new Error("Yêu cầu ngoài kịch bản: " + path);
  });
  const view = (shown: boolean) => <AuthGate session={context.session}>{shown ? <CoachClients /> : null}</AuthGate>;
  const { rerender } = await render(view(true));
  const lock = async () => {
    await rerender(view(false));
    await rerender(view(true));
  };
  await tap("Hợp đồng");
  return { ...context, calls, lock, store };
}
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);

it.each(screenWidths)("HLV soạn từ gói, điền đủ bốn phần rồi gửi cho khách, ở %i px", async width => {
  setViewport(width);
  const { calls } = await mount();
  expect(await screen.findByText("Chưa có hợp đồng nào")).toBeVisible();
  await tap("Soạn hợp đồng");
  await tap("Bảo Anh");
  expect(await screen.findByText("Còn thiếu năm sinh, địa chỉ của bạn")).toBeVisible();
  expect(screen.getByText("Còn thiếu giá và ngày tập")).toBeVisible();
  expect(screen.getByText("Khách cần ký trước 01/01/2027.")).toBeVisible();

  await tap(/^Thông tin hai bên/);
  expectKeyboardScroll(await screen.findByLabelText("Năm sinh của bạn"));
  await tap("Lưu");
  expect(await screen.findByText("Vui lòng nhập năm sinh.")).toBeVisible();
  expect(calls).toHaveLength(1);
  await type("Năm sinh của bạn", "1995");
  await type("Địa chỉ của bạn", " 12 Nguyễn Trãi, Quận 1 ");
  await type("Số điện thoại của khách", "0987 654 321");
  await tap("Lưu");
  expect(await screen.findByText("Hoàng Nam và Bảo Anh")).toBeVisible();

  await tap(/^Gói và giá/);
  await type("Giá mỗi buổi", "500000");
  expect(screen.getByLabelText("Giá mỗi buổi")).toHaveProp("value", "500.000");
  expect(screen.getByLabelText("Tổng tiền")).toHaveProp("value", "6.000.000");
  await tap("Ngày bắt đầu, 25/12/2026");
  await tap("Tháng sau");
  await tap("Thứ Sáu 01/01");
  await tap("3 tháng");
  expect(await screen.findByLabelText("Ngày kết thúc, 31/03/2027")).toBeVisible();
  await tap("Lưu");
  expect(await screen.findByText("12 buổi, 6.000.000\u00a0đ, đến 31/03/2027")).toBeVisible();

  await tap("Chữ ký của bạn, Chưa ký");
  expect(await screen.findByLabelText("Dùng chữ ký này")).toBeDisabled();
  await drawSignature();
  await tap("Dùng chữ ký này");
  await tap("Xem trước và gửi");
  expect(await screen.findByText("Ký sau khi đọc hết")).toBeVisible();
  await tap("Gửi cho Bảo Anh");
  expect(await screen.findByText("Khách nhận email ở baoanh@example.com và thấy hợp đồng ngay trong app.")).toBeVisible();
  await tap("Xác nhận: Gửi");
  expect(await screen.findByText("Đã gửi hợp đồng cho Bảo Anh. Khách nhận email và thấy ngay trong app.")).toBeVisible();
  expect(screen.getByText("Chờ ký")).toBeVisible();
  expect(screen.getByText("14:20 ngày 25/12/2026")).toBeVisible();
  expect(screen.queryByText("Hủy bản nháp")).toBeNull();

  const path = root + "/" + emptyContract.id;
  expect(calls).toEqual([
    { method: "POST", path: root, body: { orderId } },
    { method: "PUT", path, body: { expectedRevision: 3, coach: readyContract.coach, client: readyContract.client } },
    { method: "PUT", path, body: { expectedRevision: 4, terms: {
      sessions: 12, pricePerSession: 500000, totalAmount: 6000000, startDate: "2027-01-01", endDate: "2027-03-31",
    } } },
    { method: "PUT", path, body: { expectedRevision: 5, signature: expect.stringMatching(/^data:image\/png;base64,iVBOR/) } },
    { method: "POST", path: path + "/send", body: { expectedRevision: 6 } },
  ]);
});

it("danh sách chia theo tình trạng, quá 20 hợp đồng thì bấm xem thêm", async () => {
  const id = (index: number) => index.toString(16).padStart(24, "0");
  await mount({ items: [
    emptyContract, other({ id: id(1), status: "viewed" }, "Linh Trần"), other({ id: id(2), status: "sent" }, "Quốc Huy"),
    other({ id: id(3), status: "expired" }, "Đức Anh"), other({ id: id(4), status: "cancelled" }, "Minh Khôi"),
    ...Array.from({ length: 23 }, (_, i) => other({ id: id(10 + i), status: "signed", signedAt: "2026-12-20T06:00:00.000Z" }, "Khách " + (i + 1))),
  ] });
  for (const text of [
    "Bản nháp", "Còn thiếu thông tin hai bên, giá, chữ ký của bạn", "Chờ khách ký", "Đã xem, ký trước 01/01", "Chưa mở, ký trước 01/01",
    "Đã ký", "Khách 20", "Đã đóng", "Hết hạn ký ngày 01/01/2027", "Đã hủy",
  ]) expect(await screen.findByText(text)).toBeVisible();
  expect(screen.queryByText("Khách 21")).toBeNull();
  await tap("Xem thêm, Đã ký");
  expect(await screen.findByText("Khách 23")).toBeVisible();
  expect(screen.queryByText("Xem thêm")).toBeNull();
});

it("gói chưa gắn tài khoản thì nói cách xử lý, tạo lỗi thì báo và bấm lại được", async () => {
  let failing = true;
  const { calls } = await mount({
    orders: [order, { ...order, id: "e".repeat(24), name: "Ngọc Mai", hasAccount: false }],
    write: () => failing ? fail(409, "CONTRACT_EXISTS", "Gói này đã có hợp đồng.") : undefined,
  });
  await tap("Soạn hợp đồng");
  expect(await screen.findByText("Gói chưa gắn với tài khoản của khách. Hãy nhờ quản trị viên gắn trước.")).toBeVisible();
  expect(screen.queryByLabelText("Ngọc Mai")).toBeNull();
  await tap("Bảo Anh");
  expect(await screen.findByText("Gói này đã có hợp đồng.")).toBeVisible();
  failing = false;
  await tap("Bảo Anh");
  expect(await screen.findByText("Bản nháp")).toBeVisible();
  expect(calls).toHaveLength(2);
});

it("sửa giá: tự tính lại tổng, vẫn sửa tay được, ngày kết thúc phải sau ngày bắt đầu", async () => {
  const { calls } = await mount({ items: [{ ...readyContract, terms: { ...readyContract.terms, endDate: null }, missing: ["terms"] }] });
  await tap("Bảo Anh");
  await tap(/^Gói và giá/);
  await type("Tổng tiền", "5.500.000");
  expect(await screen.findByText("Bạn đã sửa tay. Tính ra 6.000.000\u00a0đ cho 12 buổi nhân 500.000\u00a0đ.")).toBeVisible();
  await tap("Thêm một buổi");
  expect(screen.getByLabelText("Tổng tiền")).toHaveProp("value", "6.500.000");
  await tap("Lưu");
  expect(await screen.findByText("Vui lòng chọn ngày kết thúc.")).toBeVisible();
  await tap("Ngày kết thúc, chưa chọn");
  expect(await screen.findByLabelText("Tháng trước")).toBeDisabled();
  await tap("Thứ Bảy 30/01");
  // Dời ngày bắt đầu qua ngày kết thúc thì phải báo, không gửi đi.
  await tap("Ngày bắt đầu, 01/01/2027");
  await tap("Tháng sau");
  await tap("Thứ Hai 01/02");
  await tap("Lưu");
  expect(await screen.findByText("Ngày kết thúc phải sau ngày bắt đầu.")).toBeVisible();
  expect(calls).toEqual([]);
  await tap("1 tháng");
  await tap("Lưu");
  expect(await screen.findByText("13 buổi, 6.500.000\u00a0đ, đến 28/02/2027")).toBeVisible();
});

it("nội quy: sửa điều khoản, thêm mục và xóa mục đều giữ nguyên các mục khác", async () => {
  const [first, second] = readyContract.sections as [CoachContract["sections"][number], CoachContract["sections"][number]];
  const { calls } = await mount({ items: [readyContract] });
  await tap("Bảo Anh");
  await tap(/^Nội quy/);
  expect(await screen.findByText("2 điều khoản")).toBeVisible();
  await tap("Sửa mục " + second.title);
  await tap("Xóa điều khoản 1");
  await tap("Thêm điều khoản");
  await type("Điều khoản 2", " Báo trước 12 giờ. ");
  await tap("Lưu");
  await tap("Thêm mục");
  await tap("Lưu");
  expect(await screen.findByText("Vui lòng nhập tiêu đề.")).toBeVisible();
  expect(screen.getByText("Vui lòng nhập ít nhất một điều khoản.")).toBeVisible();
  await type("Tiêu đề", "3. BẢO LƯU");
  await type("Điều khoản 1", "Bảo lưu tối đa 30 ngày.");
  await tap("Lưu");
  await tap("Sửa mục " + first.title);
  expect(await screen.findByLabelText("Nội dung")).toHaveProp("value", first.content);
  await tap("Xóa mục này");
  await tap("Xác nhận: Xóa");
  await waitFor(() => expect(screen.queryByText(first.title)).toBeNull());
  const edited = { ...second, items: ["Theo dõi kỹ thuật.", "Báo trước 12 giờ."] };
  const added = { title: "3. BẢO LƯU", content: "", items: ["Bảo lưu tối đa 30 ngày."] };
  expect(calls.map(({ body }) => body)).toEqual([
    { expectedRevision: 3, sections: [first, edited] }, { expectedRevision: 4, sections: [first, edited, added] },
    { expectedRevision: 5, sections: [edited, added] },
  ]);
});

it("chữ ký chọn từ ảnh, ký lại, và báo lỗi khi ảnh không dùng được", async () => {
  const { calls } = await mount({ items: [readyContract] });
  await tap("Bảo Anh");
  await tap(/^Chữ ký của bạn/);
  expect(await screen.findByLabelText("Ô ký tên, đã ký")).toBeVisible();
  jest.mocked(pickSignature).mockRejectedValueOnce(new Error("hỏng"));
  await tap("Chọn ảnh");
  expect(await screen.findByText("Không đọc được ảnh. Hãy chọn lại ảnh khác.")).toBeVisible();
  await tap("Ký lại");
  expect(await screen.findByText("Ký trong khung này bằng ngón tay")).toBeVisible();
  jest.mocked(pickSignature).mockResolvedValueOnce(signature);
  await tap("Chọn ảnh");
  await tap("Dùng chữ ký này");
  expect(await screen.findByText("Soạn hợp đồng")).toBeVisible();
  expect(calls.map(({ body }) => body)).toEqual([{ expectedRevision: 3, signature }]);
});

it("bản này vừa được sửa ở nơi khác: giữ phần đang nhập, chỉ mở bản mới chứ không ghi đè", async () => {
  const { calls, store } = await mount({ items: [readyContract], write: ({ path }) =>
    path.endsWith("/cancel") ? undefined : fail(409, "CONTRACT_REVISION_CONFLICT", "Hợp đồng vừa thay đổi.") });
  await tap("Bảo Anh");
  await tap(/^Gói và giá/);
  await type("Tổng tiền", "5500000");
  await tap("Lưu");
  expect(await screen.findByText(
    "Hợp đồng vừa được sửa ở nơi khác. Phần bạn đang nhập vẫn còn. Hãy chép lại chỗ cần giữ rồi mở bản mới.")).toBeVisible();
  expect(screen.getByLabelText("Tổng tiền")).toHaveProp("value", "5.500.000");
  expect(screen.getByLabelText("Lưu")).toBeDisabled();
  store.set(readyContract.id, { ...readyContract, revision: 9, terms: { ...readyContract.terms, totalAmount: 7000000 } });
  await tap("Mở bản mới");
  expect(await screen.findByText("12 buổi, 7.000.000\u00a0đ, đến 31/03/2027")).toBeVisible();
  await tap("Xem trước và gửi");
  await tap("Gửi cho Bảo Anh");
  await tap("Xác nhận: Gửi");
  expect(await screen.findByText("Hợp đồng vừa được sửa ở nơi khác. Hãy mở bản mới và xem lại trước khi gửi.")).toBeVisible();
  expect(screen.queryByLabelText("Gửi cho Bảo Anh")).toBeNull();
  await tap("Mở bản mới");
  expect(await screen.findByText("Bản nháp")).toBeVisible();
  expect(calls.at(-1)).toEqual({ method: "POST", path: root + "/" + readyContract.id + "/send", body: { expectedRevision: 9 } });
});

it("bấm gửi hai lần chỉ gửi một, khóa máy hay mất mạng vẫn giữ phần đang nhập", async () => {
  const answer = pending<Response>();
  const { calls, lock } = await mount({ items: [readyContract], write: () => answer.promise });
  await tap("Bảo Anh");
  await tap("Xem trước và gửi");
  await tap("Gửi cho Bảo Anh");
  await tap("Xác nhận: Gửi");
  await tapLocked("Xác nhận: Gửi");
  expect(calls).toHaveLength(1);
  await act(async () => answer.resolve(fail(503, "TEMPORARY", "Đang tạm gián đoạn. Vui lòng thử lại.")));
  expect(await screen.findByText("Đang tạm gián đoạn. Vui lòng thử lại.")).toBeVisible();
  await tap("Xem lại");
  await tap("Quay lại hợp đồng");
  await tap(/^Thông tin hai bên/);
  await type("Địa chỉ của bạn", "45 Lê Lợi");
  await lock();
  expect(await screen.findByLabelText("Địa chỉ của bạn")).toHaveProp("value", "45 Lê Lợi");
  mockOffline.mockReturnValue(true);
  await lock();
  expect(await screen.findByText("Đang mất mạng. Bạn cứ nhập tiếp, có mạng lại thì lưu.")).toBeVisible();
  await tapLocked("Lưu");
  expect(calls).toHaveLength(1);
  await tap("Quay lại hợp đồng");
  await tap("Xác nhận: Bỏ");
  expect(await screen.findByText("Chưa tải được hợp đồng")).toBeVisible();
});

it("hủy hợp đồng đã gửi thì hỏi lại, xong về danh sách", async () => {
  const { calls } = await mount({ items: [other({ status: "viewed", sentAt: "2026-12-25T03:20:00.000Z", viewedAt: "2026-12-25T05:20:00.000Z" }, "Bảo Anh")] });
  await tap("Bảo Anh");
  expect(await screen.findByText("Khách đã xem hết")).toBeVisible();
  expect(screen.getByText("Trước ngày 01/01/2027")).toBeVisible();
  await tap("Hủy hợp đồng");
  expect(await screen.findByText("Hủy hợp đồng với Bảo Anh?")).toBeVisible();
  await tap("Xác nhận: Hủy");
  expect(await screen.findByText("Đã hủy hợp đồng với Bảo Anh.")).toBeVisible();
  expect(calls).toEqual([{ method: "POST", path: root + "/" + readyContract.id + "/cancel", body: undefined }]);
});

it("khách vừa ký xong thì không hủy được nữa và màn hiện đúng tình trạng mới", async () => {
  const sent = other({ status: "viewed", sentAt: "2026-12-25T03:20:00.000Z", viewedAt: "2026-12-25T05:20:00.000Z" }, "Bảo Anh");
  const { store } = await mount({ items: [sent], write: () => {
    store.set(sent.id, { ...sent, status: "signed", signedAt: "2026-12-25T06:20:00.000Z", clientSignature: signature });
    return fail(409, "CONTRACT_INVALID_STATE", "Hợp đồng đã ký nên không hủy được.");
  } });
  await tap("Bảo Anh");
  await tap("Hủy hợp đồng");
  await tap("Xác nhận: Hủy");
  expect(await screen.findByText("Hợp đồng đã ký nên không hủy được.")).toBeVisible();
  await tap("Giữ lại");
  expect(await screen.findByText("13:20 ngày 25/12/2026")).toBeVisible();
  expect(screen.queryByLabelText("Hủy hợp đồng")).toBeNull();
});

it("hợp đồng đã ký tải được bản PDF, bản hết hạn soạn lại được", async () => {
  const signed = other({ status: "signed", sentAt: "2026-12-25T03:20:00.000Z", signedAt: "2026-12-25T06:20:00.000Z", clientSignature: signature }, "Thu Hà");
  const expired = other({ id: "f".repeat(24), status: "expired", sentAt: "2026-12-25T03:20:00.000Z" }, "Đức Anh");
  const { calls, fetchImpl } = await mount({ items: [signed, expired] });
  await tap("Thu Hà");
  await tap("Tải bản PDF");
  await waitFor(() => expect(shareAsync).toHaveBeenCalledWith("file:///cache/hop-dong-AAAAAA.pdf", expect.objectContaining({ mimeType: "application/pdf" })));
  expect(mockWrite).toHaveBeenCalledWith("file:///cache/hop-dong-AAAAAA.pdf", "JVBERi0xLjQK", { encoding: "base64" });
  await tap("Tải bản PDF");
  await waitFor(() => expect(shareAsync).toHaveBeenCalledTimes(2));
  expect(fetchImpl.mock.calls.filter(([path]) => String(path).endsWith("/pdf"))).toHaveLength(1);
  await tap("Danh sách hợp đồng");
  await tap("Đức Anh");
  expect(await screen.findByText("Hợp đồng đã hết hạn ký. Khách không ký được bản này nữa.")).toBeVisible();
  expect(within(screen.getByText("Khách chưa mở hợp đồng").parent!).getByText("Hết hạn ký ngày 01/01/2027")).toBeVisible();
  await tap("Soạn lại hợp đồng");
  expect(await screen.findByText("Bản nháp")).toBeVisible();
  expect(calls).toEqual([{ method: "POST", path: root, body: { orderId } }]);
});
