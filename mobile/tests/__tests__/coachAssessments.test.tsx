import "../mealDevice";
import NetInfo from "@react-native-community/netinfo";
import type { CoachAssessment, CoachAssessmentSheet } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { CoachClients } from "../../src/coach/CoachClients";
import { coachMember, trainer } from "../coachFixtures";
import { fail, ok } from "../fixtures";
import { assessments, calendar, emptyProgress } from "../journalFixtures";
import { expectKeyboardScroll, restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(() => { restoreViewport(); jest.restoreAllMocks(); });

const client = { id: "a".repeat(24), name: "Đặng Bảo Anh" };
const { today, periods } = calendar;
const [lastWeek, thisWeek] = [periods[0]!.startDateKey, periods[1]!.startDateKey];
const root = "/coach-body-assessments/" + client.id;
const empty = { leanKg: null, fatKg: null, leanReferencePercent: null, fatReferencePercent: null };
const full = { leanKg: 3.1, fatKg: 1.25, leanReferencePercent: 104.5, fatReferencePercent: 98 };
const all = (part: typeof full | typeof empty) => ({ leftArm: part, rightArm: part, trunk: part, leftLeg: part, rightLeg: part });
const sheet: CoachAssessmentSheet = {
  measuredDateKey: today, deviceLabel: "InBody 270", referenceBasis: "current_weight", note: "Đo buổi sáng", segments: all(full),
};
const none: CoachAssessment = { weekStartDateKey: thisWeek, revision: 0, draft: null, published: null };

type Write = { method: string; path: string; body: Record<string, unknown> };
async function mount({ saved = none, write, lost = () => false }: {
  saved?: CoachAssessment; lost?: () => boolean; write?: (call: Write) => Response | Promise<Response> | undefined;
} = {}) {
  const context = coachMember({ ...trainer, clientsEnabled: true });
  const calls: Write[] = [];
  const reads: string[] = [];
  let current = saved;
  context.fetchImpl.mockImplementation((path: string, method: string, body: Record<string, unknown>) => {
    if (method && method !== "GET") {
      const call = { method, path, body };
      calls.push(call);
      const answer = write?.(call);
      if (answer) return answer;
      const revision = Number(body.expectedRevision) + 1;
      current = path.endsWith("/publish") ? { ...current, revision, draft: null, published: current.draft }
        : { ...current, revision, draft: body.draft as CoachAssessmentSheet };
      return ok(current);
    }
    reads.push(path);
    if (path === "/coach-clients") return ok(lost() ? [] : [{ ...client, sessions: 6 }]);
    if (lost()) return fail(404, "COACH_CLIENT_UNAVAILABLE", "Khách hàng không còn trong danh sách.");
    if (path === root || path === root + "?weekStartDateKey=" + thisWeek) return ok({ ...current, today, periods });
    if (path === root + "?weekStartDateKey=" + lastWeek) return ok({ ...none, weekStartDateKey: lastWeek, today, periods });
    if (path.startsWith("/coach-clients/" + client.id + "/body-assessments")) return ok(assessments);
    if (path.startsWith("/coach-clients/" + client.id + "?")) return ok({
      client, dateKey: today, target: null, progress: emptyProgress, weekly: null, habits: [], journal: null, nutrition: null,
      coachingDay: null,
    });
    throw new Error("Yêu cầu ngoài kịch bản: " + path);
  });
  const view = (shown: boolean) => <AuthGate session={context.session}>{shown ? <CoachClients /> : null}</AuthGate>;
  const { rerender } = await render(view(true));
  await tap("Xem hồ sơ " + client.name + ", còn 6 buổi");
  await tap("Tiến trình");
  await tap("Kết quả đo thành phần cơ thể");
  await tap("Nhập số đo");
  await screen.findByLabelText("Thiết bị hoặc nguồn đo");
  return { calls, reads, show: (shown: boolean) => rerender(view(shown)) };
}

const tap = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const type = async (label: string, value: string) => fireEvent.changeText(await screen.findByLabelText(label), value);
function network() {
  const listeners = new Set<Parameters<typeof NetInfo.addEventListener>[0]>();
  jest.spyOn(NetInfo, "addEventListener").mockImplementation(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  });
  return (isConnected: boolean) => act(async () => { listeners.forEach(listener => listener({ isConnected } as never)); });
}

it.each(screenWidths)("nhập phiếu mới rồi gửi: nói rõ còn thiếu gì, nhận dấu phẩy, hỏi lại khi thiếu vùng ở %i px", async width => {
  setViewport(width);
  const { calls, reads } = await mount();
  expect(screen.getByLabelText("Lưu nháp")).toBeDisabled();
  await tap("Gửi cho khách");
  expect(await screen.findByText("Hãy chọn ngày đo.")).toBeVisible();
  await tap("Chọn ngày đo");
  await tap("Ngày trước");
  await tap("Chọn ngày này");
  expect(await screen.findByText("Thứ Năm, 17 tháng 12")).toBeVisible();
  await tap("Gửi cho khách");
  expect(await screen.findByText("Hãy nhập thiết bị hoặc nguồn đo.")).toBeVisible();
  await type("Thiết bị hoặc nguồn đo", " InBody 270 ");
  await tap("Gửi cho khách");
  expect(await screen.findByText("Hãy nhập ít nhất một số đo khối lượng (kg).")).toBeVisible();
  expectKeyboardScroll(screen.getByLabelText("Khối nạc tay trái (kg)"));
  await type("Khối nạc tay trái (kg)", "3,1");
  await type("Khối nạc tay trái (% tham chiếu)", "104,5");
  await type("Khối nạc bụng (kg)", "301");
  expect(screen.getByText("Nhập số từ 0 đến 300.")).toBeVisible();
  await tap("Khối mỡ");
  await tap("Gửi cho khách");
  expect(await screen.findByText("Có ô khối nạc chưa đúng. Hãy sửa ô đang báo đỏ.")).toBeVisible();
  await type("Khối nạc bụng (kg)", "");
  await tap("Theo cân nặng hiện tại");
  expect(calls).toHaveLength(0);
  await tap("Gửi cho khách");
  expect(await screen.findByText(/Khối nạc: tay phải, bụng, chân trái, chân phải\.\s*Khối mỡ: tay trái, tay phải/)).toBeVisible();
  await tap("Nhập thêm");
  expect(calls).toHaveLength(0);
  await tap("Gửi cho khách");
  await tap("Xác nhận: Vẫn gửi");
  expect(await screen.findByText("Đã gửi kết quả đo cho Đặng Bảo Anh.")).toBeVisible();
  const requestId = expect.any(String);
  expect(calls).toEqual([
    { method: "PUT", path: root + "/" + thisWeek, body: { requestId, expectedRevision: 0, reason: "", draft: {
      measuredDateKey: "2026-12-17", deviceLabel: "InBody 270", referenceBasis: "current_weight", note: "",
      segments: { ...all(empty), leftArm: { ...empty, leanKg: 3.1, leanReferencePercent: 104.5 } },
    } } },
    { method: "POST", path: root + "/" + thisWeek + "/publish", body: { requestId, expectedRevision: 1, confirmPartial: true } },
  ]);
  expect(reads.filter(path => path.includes("/body-assessments?"))).toHaveLength(2);
}, 40_000);

it("lưu nháp thì ở lại màn và nói rõ khách chưa thấy", async () => {
  const { calls } = await mount();
  await type("Ghi chú cho khách", "Đo lúc đói");
  await tap("Lưu nháp");
  expect(await screen.findByText("Đã lưu nháp. Khách chỉ thấy sau khi bạn gửi.")).toBeVisible();
  expect(screen.getByText("Bản nháp chưa gửi")).toBeVisible();
  expect(screen.getByText("Khách chưa thấy số đo này.")).toBeVisible();
  expect(screen.getByLabelText("Lưu nháp")).toBeDisabled();
  expect(calls).toMatchObject([{ method: "PUT", body: { draft: { note: "Đo lúc đói", measuredDateKey: null } } }]);
});

it("sửa kết quả đã gửi cần lý do, gửi lỗi giữa chừng thì chỉ gửi lại bước còn thiếu", async () => {
  let failed = false;
  const { calls } = await mount({
    saved: { ...none, revision: 2, published: sheet },
    write: ({ path }) => {
      if (!path.endsWith("/publish") || failed) return undefined;
      failed = true;
      return fail(503, "UNAVAILABLE", "Máy chủ đang bận.");
    },
  });
  expect(screen.getByText("Đã gửi cho khách")).toBeVisible();
  expect(screen.getByLabelText("Gửi cho khách")).toBeDisabled();
  expect(screen.queryByLabelText("Lý do cập nhật")).toBeNull();
  await tap("Khối mỡ");
  expect((await screen.findByLabelText("Khối mỡ tay trái (kg)")).props.value).toBe("1,25");
  await type("Khối mỡ tay trái (kg)", "1.3");
  await tap("Gửi cho khách");
  expect(await screen.findByText("Hãy ghi lý do cập nhật, vì khách đã nhận kết quả của kỳ này.")).toBeVisible();
  await type("Lý do cập nhật", "Nhập nhầm");
  await tap("Gửi cho khách");
  expect(await screen.findByText("Máy chủ đang bận.")).toBeVisible();
  expect(screen.getByText("Khách đang xem kết quả đo ngày 18/12/2026.")).toBeVisible();
  await tap("Thử lưu lại");
  expect(await screen.findByText("Đã gửi kết quả đo cho Đặng Bảo Anh.")).toBeVisible();
  expect(calls.map(({ method, body }) => [method, body.expectedRevision])).toEqual([["PUT", 2], ["POST", 3], ["POST", 3]]);
  expect(calls[0]!.body).toMatchObject({ reason: "Nhập nhầm", draft: { segments: { leftArm: { ...full, fatKg: 1.3 } } } });
  expect(calls[2]!.body).toEqual(calls[1]!.body);
});

it("bản vừa bị sửa ở nơi khác thì mời tải lại, không ghi đè", async () => {
  const { calls } = await mount({
    saved: { ...none, revision: 1, draft: sheet }, write: () => fail(409, "BODY_ASSESSMENT_STALE", "Kết quả đo vừa được sửa ở nơi khác."),
  });
  await type("Ghi chú cho khách", "Bản của tôi");
  await tap("Lưu nháp");
  expect(await screen.findByText("Kết quả đo vừa được sửa ở nơi khác.")).toBeVisible();
  expect(screen.getByLabelText("Ghi chú cho khách").props.value).toBe("Bản của tôi");
  await tap("Tải bản mới");
  await waitFor(() => expect(screen.getByLabelText("Ghi chú cho khách").props.value).toBe("Đo buổi sáng"));
  expect(calls).toHaveLength(1);
});

it("đổi kỳ hoặc quay lại khi đang nhập dở thì hỏi trước", async () => {
  const { reads } = await mount();
  await type("Thiết bị hoặc nguồn đo", "InBody 270");
  await tap("Đổi kỳ theo dõi");
  await tap("Tuần 1, 01/12 – 13/12");
  expect(await screen.findByText("Bỏ phần đang nhập?")).toBeVisible();
  await tap("Nhập tiếp");
  expect(screen.getByLabelText("Thiết bị hoặc nguồn đo").props.value).toBe("InBody 270");
  await tap("Đổi kỳ theo dõi");
  await tap("Tuần 1, 01/12 – 13/12");
  await tap("Xác nhận: Bỏ thay đổi");
  expect(await screen.findByText("1 đến 13 tháng 12")).toBeVisible();
  expect(screen.getByLabelText("Thiết bị hoặc nguồn đo").props.value).toBe("");
  expect(reads).toContain(root + "?weekStartDateKey=" + lastWeek);
  await tap("Quay lại thành phần cơ thể");
  expect(await screen.findByLabelText("Nhập số đo")).toBeVisible();
});

it("mất mạng hoặc app xuống nền vẫn giữ phần đang nhập", async () => {
  const connect = network();
  const { calls, show } = await mount();
  await type("Khối nạc tay trái (kg)", "3,1");
  await connect(false);
  expect(screen.getByText("Đang mất mạng. Bạn cứ nhập tiếp, có mạng lại thì lưu.")).toBeVisible();
  expect(screen.getByLabelText("Lưu nháp")).toBeDisabled();
  await connect(true);
  await show(false);
  expect(screen.queryByLabelText("Khối nạc tay trái (kg)")).toBeNull();
  await show(true);
  expect((await screen.findByLabelText("Khối nạc tay trái (kg)")).props.value).toBe("3,1");
  await tap("Lưu nháp");
  expect(await screen.findByText("Bản nháp chưa gửi")).toBeVisible();
  expect(calls).toHaveLength(1);
});

it("khách vừa đổi HLV thì đóng phiếu, bỏ số đang nhập và không mở lại", async () => {
  let lost = false;
  const { calls, show } = await mount({ lost: () => lost, write: () => {
    lost = true;
    return fail(404, "COACH_CLIENT_UNAVAILABLE", "Khách hàng không còn trong danh sách.");
  } });
  await type("Khối nạc tay trái (kg)", "3,1");
  await tap("Lưu nháp");
  expect(await screen.findByText("Khách hàng không còn trong danh sách.")).toBeVisible();
  expect(screen.queryByLabelText("Khối nạc tay trái (kg)")).toBeNull();
  expect(screen.queryByText(client.name)).toBeNull();
  expect(calls).toHaveLength(1);
  await show(false);
  await show(true);
  expect(await screen.findByText("Khách của tôi")).toBeVisible();
  expect(screen.queryByText(client.name)).toBeNull();
});

it("mở lại app mà khách đã đổi HLV thì không hiện tên và rời màn không hỏi", async () => {
  let lost = false;
  const { show } = await mount({ lost: () => lost });
  await type("Khối nạc tay trái (kg)", "3,1");
  await show(false);
  lost = true;
  await show(true);
  expect(await screen.findByText("Khách hàng không còn trong danh sách.")).toBeVisible();
  expect(screen.queryByText(client.name)).toBeNull();
  await tap("Quay lại thành phần cơ thể");
  expect(screen.queryByText("Bỏ phần đang nhập?")).toBeNull();
});
