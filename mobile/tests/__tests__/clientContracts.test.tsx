import "../mealDevice";
import type { MyContract, MyContractItem } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import Contracts from "../../app/contracts";
import TodayScreen from "../../app/index";
import { PackageList } from "../../src/account/PackageList";
import { AuthGate } from "../../src/auth/AuthGate";
import { coachMember, customer } from "../coachFixtures";
import { drawSignature, sentToMe, signature } from "../contractFixtures";
import { inbox, packages, today } from "../customerFixtures";
import { fail, ok, pending } from "../fixtures";
import { tap, tapLocked } from "../tap";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: jest.fn(() => ({ id: "a".repeat(24) })),
  Redirect: ({ href }: { href: string }) => jest.requireActual<typeof import("react")>("react")
    .createElement(jest.requireActual<typeof import("react-native")>("react-native").Text, null, "Về " + href),
}));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
const mockOffline = jest.fn(() => false);
jest.mock("../../src/ui/useOffline", () => ({ useOffline: () => mockOffline() }));
jest.mock("expo-file-system", () => ({
  Paths: { cache: { uri: "file:///cache/" } },
  File: class {
    exists = false;
    uri: string;
    constructor(folder: string | { uri: string }, name = "") { this.uri = typeof folder === "string" ? folder : folder.uri + name; }
    write = async () => {};
  },
}));
jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => {}) }));
beforeEach(() => mockOffline.mockReturnValue(false));
afterEach(restoreViewport);

const root = "/me/contracts/" + sentToMe.id;
const signedToMe: MyContract = {
  ...sentToMe, status: "signed", viewedAt: "2026-12-25T07:00:00.000Z", signedAt: "2026-12-25T08:12:00.000Z", clientSignature: signature,
};
const listed = ({ id, status, terms, createdAt, expiresAt, signedAt, coach }: MyContract): MyContractItem => ({
  id, status, packageName: terms.packageName, sessions: terms.sessions, totalAmount: terms.totalAmount, createdAt, expiresAt, signedAt, coachName: coach.name,
});
type Write = { path: string; body: unknown };

async function mount(first: MyContract, { screen: shown = <Contracts />, write, list }: {
  screen?: React.ReactNode; write?: (path: string, change: (next: MyContract) => void) => Response | Promise<Response> | undefined; list?: () => Response;
} = {}) {
  const context = coachMember(customer);
  const calls: Write[] = [];
  let current = first;
  context.fetchImpl.mockImplementation((path: string, method: string, body: unknown) => {
    if (method && method !== "GET") {
      calls.push({ path, body });
      const answer = write?.(path, next => { current = next; });
      if (answer) return answer;
      if (path.endsWith("/download")) {
        current = { ...current, downloadedAt: "2026-12-25T09:00:00.000Z" };
        return ok({ fileName: "hop-dong-AAAAAA.pdf", base64: "JVBERi0xLjQK" });
      }
      current = path.endsWith("/view") ? { ...current, status: "viewed", viewedAt: "2026-12-25T07:00:00.000Z" } : signedToMe;
      return ok(current);
    }
    if (path === root) return ok(current);
    if (path === "/me/contracts") return list?.() ?? ok([listed(current)]);
    if (path === "/me/packages") return ok(packages);
    if (path.startsWith("/notifications")) return ok(inbox);
    return ok(today);
  });
  await render(<AuthGate session={context.session}>{shown}</AuthGate>);
  return { ...context, calls };
}
const area = () => screen.getByLabelText("Nội dung hợp đồng");
const scrollTo = (y: number) => fireEvent.scroll(area(), { nativeEvent: {
  contentOffset: { x: 0, y }, contentSize: { width: 390, height: 2000 }, layoutMeasurement: { width: 390, height: 600 },
} });

it.each(screenWidths)("khách đọc hết mới ký được, ký xong thấy lúc hoàn tất và tải bản PDF, ở %i px", async width => {
  setViewport(width);
  const { calls } = await mount(sentToMe);
  expect(await screen.findByLabelText("Đọc hết để ký")).toBeDisabled();
  expect(screen.getByText("Bạn chưa ký")).toBeVisible();
  await scrollTo(400);
  expect(screen.getByLabelText("Đã đọc 50%")).toBeVisible();
  expect(calls).toEqual([]);
  await scrollTo(1400);
  await scrollTo(1300);
  await tap("Ký hợp đồng");
  expect(await screen.findByLabelText("Xác nhận ký")).toBeDisabled();
  await tap(/^Tôi đã đọc, hiểu rõ/);
  expect(screen.getByLabelText("Xác nhận ký")).toBeDisabled();
  await drawSignature();
  await tap("Xác nhận ký");
  expect(await screen.findByText("Bạn đã ký hợp đồng. Hoàn tất lúc 15:12 ngày 25/12/2026.")).toBeVisible();
  expect(screen.getByLabelText("Bên B, đã ký")).toBeVisible();
  expect(calls).toEqual([
    { path: root + "/view", body: undefined },
    { path: root + "/sign", body: { acceptedTerms: true, signature: expect.stringMatching(/^data:image\/png;base64,iVBOR/) } },
  ]);
  await tap("Tải bản PDF");
  await waitFor(() => expect(shareAsync).toHaveBeenCalledWith("file:///cache/hop-dong-AAAAAA.pdf", expect.objectContaining({ mimeType: "application/pdf" })));
});

it("hợp đồng ngắn vừa một màn thì mở ra là đã đọc hết", async () => {
  const { calls } = await mount(sentToMe);
  await screen.findByLabelText("Đọc hết để ký");
  await fireEvent(area(), "layout", { nativeEvent: { layout: { height: 900 } } });
  await fireEvent(area(), "contentSizeChange", 390, 800);
  expect(await screen.findByLabelText("Ký hợp đồng")).toBeEnabled();
  expect(calls).toEqual([{ path: root + "/view", body: undefined }]);
});

it("chưa báo được đã đọc thì nói rõ, bấm ký là thử lại rồi sang màn ký", async () => {
  let failing = true;
  const { calls } = await mount(sentToMe, { write: () => failing ? fail(503, "TEMPORARY", "Đang tạm gián đoạn. Vui lòng thử lại.") : undefined });
  await screen.findByLabelText("Đọc hết để ký");
  await scrollTo(1400);
  expect(await screen.findByText("Đang tạm gián đoạn. Vui lòng thử lại.")).toBeVisible();
  failing = false;
  await tap("Ký hợp đồng");
  expect(await screen.findByLabelText("Xác nhận ký")).toBeVisible();
  expect(calls).toHaveLength(2);
});

it("bấm ký hai lần chỉ gửi một, lỗi thì giữ nét ký để gửi lại", async () => {
  const answers = [pending<Response>()];
  const { calls } = await mount({ ...sentToMe, status: "viewed" }, { write: () => answers.shift()?.promise });
  await tap("Ký hợp đồng");
  await tap(/^Tôi đã đọc, hiểu rõ/);
  await drawSignature();
  const first = answers[0]!;
  await tap("Xác nhận ký");
  await tapLocked("Xác nhận ký");
  expect(calls).toHaveLength(1);
  await act(async () => first.resolve(fail(503, "TEMPORARY", "Đang tạm gián đoạn. Vui lòng thử lại.")));
  expect(await screen.findByText(/^Chưa gửi được/)).toBeVisible();
  expect(screen.getByLabelText("Ô ký tên, đã ký")).toBeVisible();
  await tap("Xác nhận ký");
  expect(await screen.findByText(/^Bạn đã ký hợp đồng/)).toBeVisible();
  expect(calls).toHaveLength(2);
});

it("mất trả lời lúc ký: tải lại để thấy đang hoàn tất, không bắt ký lần nữa", async () => {
  const { calls, fetchImpl } = await mount({ ...sentToMe, status: "viewed" }, { write: (_path, change) => {
    change({ ...sentToMe, status: "signing" });
    return fail(503, "TEMPORARY");
  } });
  await tap("Ký hợp đồng");
  await tap(/^Tôi đã đọc, hiểu rõ/);
  await drawSignature();
  await tap("Xác nhận ký");
  expect(await screen.findByText(/^Đang hoàn tất hợp đồng\./)).toBeVisible();
  expect(screen.queryByLabelText("Xác nhận ký")).toBeNull();
  const reads = () => fetchImpl.mock.calls.filter(([path, method]) => path === root && method !== "POST").length;
  const before = reads();
  await tap("Kiểm tra lại");
  await waitFor(() => expect(reads()).toBe(before + 1));
  expect(calls).toHaveLength(1);
});

it("chỉ tải một lần: đóng bảng lưu vẫn mở lại được, vào lại màn thì báo đã tải", async () => {
  jest.mocked(shareAsync).mockClear();
  const { calls } = await mount(signedToMe);
  jest.mocked(isAvailableAsync).mockResolvedValueOnce(false);
  await tap("Tải bản PDF");
  expect(await screen.findByText("Máy này chưa hỗ trợ lưu tệp. Bạn nhắn HLV gửi bản PDF nhé.")).toBeVisible();
  expect(calls).toEqual([]);
  jest.mocked(shareAsync).mockRejectedValueOnce(new Error("đóng"));
  await tap("Tải bản PDF");
  expect(await screen.findByText("Chưa mở được bản PDF. Bạn thử lại nhé.")).toBeVisible();
  await tap("Tải bản PDF");
  await waitFor(() => expect(shareAsync).toHaveBeenCalledTimes(2));
  expect(calls).toEqual([{ path: root + "/download", body: undefined }]);
  await act(async () => screen.unmount());

  await mount({ ...signedToMe, downloadedAt: "2026-12-25T09:00:00.000Z" });
  expect(await screen.findByText("Bạn đã tải bản PDF ngày 25/12/2026. Cần thêm một bản thì nhắn HLV gửi lại.")).toBeVisible();
  expect(screen.queryByLabelText("Tải bản PDF")).toBeNull();
  await tap("Đọc lại hợp đồng");
  expect(await screen.findByText("Mỗi buổi 1 giờ 30 phút.")).toBeVisible();
});

it("hết hạn hoặc HLV đã hủy thì không có nút ký", async () => {
  await mount({ ...sentToMe, status: "expired" });
  expect(await screen.findByText("Hợp đồng đã hết hạn ký. Bạn nhắn HLV Hoàng Nam gửi lại bản mới nhé.")).toBeVisible();
  expect(screen.queryByLabelText("Ký hợp đồng")).toBeNull();
  await act(async () => screen.unmount());
  await mount({ ...sentToMe, status: "cancelled" });
  expect(await screen.findByText("HLV đã hủy hợp đồng này. Nếu có bản mới, bạn sẽ thấy ở Hôm nay.")).toBeVisible();
  expect(screen.queryByLabelText("Ký hợp đồng")).toBeNull();
});

it("Hôm nay báo hợp đồng chờ ký, lỗi tải thì không chắn màn", async () => {
  await mount(sentToMe, { screen: <TodayScreen /> });
  await tap("Hợp đồng chờ bạn ký, HLV Hoàng Nam gửi, ký trước 01/01/2027");
  expect(router.push).toHaveBeenCalledWith({ pathname: "/contracts", params: { id: sentToMe.id } });
  await act(async () => screen.unmount());
  await mount(sentToMe, { screen: <TodayScreen />, list: () => fail(503, "TEMPORARY") });
  expect(await screen.findByLabelText("Mở nhật ký và thói quen")).toBeVisible();
  expect(screen.queryByText("Hợp đồng chờ bạn ký")).toBeNull();
});

it("Gói của tôi liệt kê hợp đồng, tải lỗi thì thử lại được", async () => {
  let failing = true;
  await mount(sentToMe, { screen: <PackageList back={jest.fn()} />, list: () => failing ? fail(503, "TEMPORARY", "Đang tạm gián đoạn.") : ok([
    listed(sentToMe), listed({ ...signedToMe, id: "b".repeat(24) }), listed({ ...sentToMe, id: "c".repeat(24), status: "expired" }),
    listed({ ...sentToMe, id: "e".repeat(24), status: "cancelled" }), listed({ ...sentToMe, id: "f".repeat(24), status: "signing" }),
  ]) });
  expect(await screen.findByText("Đang dùng")).toBeVisible();
  await screen.findByLabelText("Thử lại");
  failing = false;
  await tap("Thử lại");
  for (const text of ["Hợp đồng chờ bạn ký", "Chờ bạn ký, trước 01/01/2027", "Đã ký ngày 25/12/2026", "Hết hạn ký ngày 01/01/2027", "HLV đã hủy", "Đang hoàn tất"]) {
    expect(await screen.findByText(text)).toBeVisible();
  }
});

it("đường dẫn thiếu mã hợp đồng thì về Hôm nay", async () => {
  jest.mocked(useLocalSearchParams).mockReturnValueOnce({}).mockReturnValueOnce({});
  await mount(sentToMe);
  expect(await screen.findByText("Về /")).toBeVisible();
});
