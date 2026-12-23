import "../mealDevice";
import type { CoachClientAttention, CoachClientOverview, CoachingComment } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { CoachClients } from "../../src/coach/CoachClients";
import { dayLabel } from "../../src/progress/chart";
import { shiftDateKey, vietnamDateKey } from "../../src/ui/dates";
import { coachMember, trainer } from "../coachFixtures";
import { fail, ok, pending, response } from "../fixtures";
import { emptyProgress } from "../journalFixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(() => { restoreViewport(); jest.restoreAllMocks(); });

const client = { id: "a".repeat(24), name: "Đặng Bảo Anh" };
const root = "/coach-clients/" + client.id;
const today = vietnamDateKey();
const before = shiftDateKey(today, -2);
const thread = "/coach-online-workouts/" + client.id + "/" + today + "/comments";
const pain: CoachClientAttention = { code: "pain_high", dateKey: before, count: 1 };
const stress: CoachClientAttention = { code: "stress_high", dateKey: today, count: 3 };
const coachingDay = { title: "Thân dưới", note: "", completed: false, feedback: "", exercises: [] };
const comment = (body: string, isMine: boolean, id = "1"): CoachingComment => ({
  id: id.repeat(24), actorRole: isMine ? "trainer" : "user", isMine, body, status: "visible",
  createdAt: "2026-12-20T03:00:00.000Z", editedAt: null,
});
const tap = async (label: string) => fireEvent.press(await screen.findByLabelText(label));

async function mount({ attention = () => ok([]), day = null, comments = () => [], send }: {
  attention?: (path: string) => Response; day?: CoachClientOverview["coachingDay"]; comments?: () => CoachingComment[];
  send?: (body: { requestId: string; body: string }) => Response | Promise<Response>;
} = {}) {
  const context = coachMember({ ...trainer, clientsEnabled: true });
  const reads: string[] = [];
  context.fetchImpl.mockImplementation((path: string, method: string, body: { requestId: string; body: string }) => {
    if (method === "POST" && path === thread && send) return send(body);
    reads.push(path);
    if (path === "/coach-clients") return ok([{ ...client, sessions: 6 }]);
    if (path.startsWith("/coach-attention-items/" + client.id + "?")) return attention(path);
    if (path.startsWith(root + "?")) return ok({
      client, dateKey: new URLSearchParams(path.split("?")[1]).get("dateKey"), target: null, progress: emptyProgress, weekly: null,
      habits: [], journal: null, nutrition: null, coachingDay: day,
    });
    if (path.startsWith(thread + "?")) {
      const items = comments();
      return ok({ items, canComment: true, pagination: { page: 1, limit: 20, total: items.length } });
    }
    throw new Error("Yêu cầu ngoài kịch bản: " + path);
  });
  await render(<AuthGate session={context.session}><CoachClients /></AuthGate>);
  await tap("Xem hồ sơ " + client.name + ", còn 6 buổi");
  await screen.findByText("Chưa có bữa ăn đã gửi trong ngày.");
  return { reads };
}

it.each(screenWidths)("mục cần chú ý hiện ngay khi mở hồ sơ, đau xếp trước, chạm thì mở nhật ký ngày đó, ở %i px", async width => {
  setViewport(width);
  const { reads } = await mount({ attention: () => ok([stress, pain]) });
  expect(await screen.findByText("Cần chú ý")).toBeVisible();
  const rows = screen.getAllByText(/^(Mức đau cần được chú ý|Căng thẳng ở mức cao)$/);
  expect(rows.map(row => row.props.children)).toEqual(["Mức đau cần được chú ý", "Căng thẳng ở mức cao"]);
  expect(screen.getByText("3 ngày trong bảy ngày qua, gần nhất " + dayLabel(today))).toBeVisible();
  await tap("Mức đau cần được chú ý, mở nhật ký ngày " + dayLabel(before));
  expect(await screen.findByText("Khách chưa gửi nhật ký ngày này.")).toBeVisible();
  expect(screen.getByLabelText("Nhật ký").props.accessibilityState).toEqual({ checked: true });
  await waitFor(() => expect(reads).toContain(root + "?dateKey=" + before + "&days=30"));
});

it("không có gì cần chú ý thì chỉ mục Sức khỏe nói rõ", async () => {
  await mount();
  expect(screen.queryByText(/Cần chú ý|Không có mục cần ưu tiên/)).toBeNull();
  await tap("Sức khỏe");
  expect(await screen.findByText("Không có mục cần ưu tiên trong bảy ngày qua.")).toBeVisible();
});

it("tải lỗi thì báo và tải lại được, mất quyền xem thì không báo thêm", async () => {
  let failed = true;
  await mount({ attention: () => failed ? fail(503, "TEMPORARY") : ok([pain]) });
  expect(await screen.findByText("Chưa tải được mục cần chú ý.")).toBeVisible();
  failed = false;
  await tap("Tải lại mục cần chú ý");
  expect(await screen.findByText("Mức đau cần được chú ý")).toBeVisible();
  expect(screen.queryByText("Chưa tải được mục cần chú ý.")).toBeNull();
});

it("khách không còn trong phạm vi thì không báo lỗi riêng cho mục cần chú ý", async () => {
  await mount({ attention: () => fail(404, "COACH_CLIENT_UNAVAILABLE") });
  expect(screen.queryByText("Chưa tải được mục cần chú ý.")).toBeNull();
});

it("trao đổi về buổi trực tuyến: đọc tin của khách, gửi một lần, mất mạng thì giữ lời nhắn và gửi lại đúng mã cũ", async () => {
  const sent: { requestId: string; body: string }[] = [];
  const store = [comment("Em hơi đau gối", false)];
  const first = pending<Response>();
  await mount({ day: coachingDay, comments: () => store, send: body => {
    sent.push(body);
    if (sent.length === 1) return first.promise;
    store.push(comment(body.body, true, "2"));
    return response(201, { success: true, data: comment(body.body, true, "2") });
  } });
  await tap("Giáo án");
  expect(await screen.findByText("Em hơi đau gối")).toBeVisible();
  expect(screen.getByText("Trao đổi với khách")).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText("Viết nhận xét"), " Giảm tạ còn 20 kg nhé ");
  await tap("Gửi nhận xét");
  await tap("Gửi nhận xét");
  await waitFor(() => expect(screen.getByLabelText("Gửi nhận xét")).toBeDisabled());
  await act(async () => first.resolve(fail(503, "TEMPORARY", "Chưa gửi được, vui lòng thử lại.")));
  expect(await screen.findByText("Chưa gửi được, vui lòng thử lại.")).toBeVisible();
  await waitFor(() => expect(screen.getByLabelText("Gửi nhận xét")).toBeEnabled());
  await tap("Gửi nhận xét");
  expect(await screen.findByText("Giảm tạ còn 20 kg nhé")).toBeVisible();
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual({ requestId: sent[0]!.requestId, body: "Giảm tạ còn 20 kg nhé" });
});

it("ngày chưa giao bài thì không có khung trao đổi", async () => {
  const { reads } = await mount();
  await tap("Giáo án");
  expect(await screen.findByText("Chưa có buổi huấn luyện trực tuyến ngày này.")).toBeVisible();
  expect(screen.queryByText("Trao đổi với khách")).toBeNull();
  expect(reads.some(path => path.includes("/comments"))).toBe(false);
});
