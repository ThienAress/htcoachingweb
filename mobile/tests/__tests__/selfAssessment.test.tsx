import "../mealDevice";
import NetInfo from "@react-native-community/netinfo";
import type { SelfAssessment, SelfAssessmentDraft } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import Assessment from "../../app/self-assessment";
import { AuthGate } from "../../src/auth/AuthGate";
import { member } from "../customerFixtures";
import { fail, ok, pending } from "../fixtures";
import { draft, emptyState, filled, held, rated, unrated } from "../selfAssessmentFixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";
import { tap } from "../tap";

jest.mock("expo-router", () => ({
  useIsFocused: () => true, router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
beforeEach(() => jest.clearAllMocks());
afterEach(() => { restoreViewport(); jest.restoreAllMocks(); });

const root = "/self-assessments";
type Write = { method: string; path: string; body: Partial<SelfAssessmentDraft> & { consent?: unknown } | undefined };
type Extra = {
  history?: unknown[]; write?: (call: Write) => Response | Promise<Response> | undefined;
  permission?: SelfAssessmentDraft["testPermission"]; result?: typeof rated;
};
async function mount(start: SelfAssessment = emptyState, { history = [], write, permission, result = rated }: Extra = {}) {
  const { session, fetchImpl } = member();
  const store = { state: start, reads: 0 };
  const calls: Write[] = [];
  fetchImpl.mockImplementation(async (url: string, init: RequestInit) => {
    const path = url.split("/api/v1")[1]!;
    if (init.method === "GET") {
      if (path === root + "/me") { store.reads++; return ok(store.state); }
      if (path === root + "?page=1") return ok({ page: 1, limit: 10, total: history.length, items: history });
      throw new Error("Yêu cầu ngoài kịch bản: " + path);
    }
    const call: Write = { method: init.method!, path, body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    const answer = await write?.(call);
    if (answer) return answer;
    if (path.endsWith("/submit")) {
      store.state = { ...store.state, draft: null, consented: true, latest: result, retestAt: "2027-01-20T09:00:00.000Z", retestEarly: true };
      return ok(result);
    }
    const { consent: _consent, step, ...part } = call.body!;
    const old = store.state.draft ?? draft;
    const saved = { ...old, ...part, step: Math.max(store.state.draft ? old.step : 0, step!) as SelfAssessmentDraft["step"], testPermission: permission ?? old.testPermission };
    store.state = { ...store.state, consented: true, draft: saved };
    return ok(saved);
  });
  const view = await render(<AuthGate session={session}><Assessment /></AuthGate>);
  return { calls, store, view, session };
}
const type = async (label: string, value: string) => fireEvent.changeText(await screen.findByLabelText(label), value);
const atStep = (part: Partial<SelfAssessmentDraft>, more: Partial<SelfAssessment> = {}): SelfAssessment =>
  ({ ...emptyState, consented: true, draft: { ...filled, ...part }, ...more });

it.each(screenWidths)("đi hết ba bước rồi xem kết quả, ở %i px", async width => {
  setViewport(width, 1.3);
  const { calls } = await mount();
  expect(await screen.findByText("Tự đánh giá thể lực của bạn")).toBeVisible();
  await tap("Bắt đầu đánh giá");
  expect(screen.getByText("Bước 1 trên 3: Sàng lọc sức khỏe")).toBeVisible();
  await tap("Tiếp tục");
  expect(screen.getByText("Bạn cần đồng ý lưu thông tin sức khỏe để tiếp tục.")).toBeVisible();
  expect(screen.getByText("Còn 1 mục cần xem lại, đang báo đỏ ở trên.")).toBeVisible();
  expect(calls).toEqual([]);
  await fireEvent(screen.getByLabelText("Cho phép lưu thông tin sức khỏe"), "valueChange", true);
  expect(screen.queryByLabelText("Đầu gối")).toBeNull();
  await tap("Tăng mức độ đau");
  await tap("Đầu gối");
  await tap("Tiếp tục");

  expect(await screen.findByText("Bước 2 trên 3: Thông tin cá nhân")).toBeVisible();
  await tap("Tiếp tục");
  expect(screen.getByText("Còn 7 mục cần xem lại, đang báo đỏ ở trên.")).toBeVisible();
  expect(screen.getByText("Vui lòng nhập cân nặng.")).toBeVisible();
  await tap("Nam");
  await type("Tuổi (tuổi)", "9");
  await type("Chiều cao (cm)", "175");
  await type("Cân nặng (kg)", "80,5");
  await tap("Đang tập đều");
  await tap("6 tháng đến 2 năm");
  await tap("Tăng cơ");
  await tap("Tiếp tục");
  expect(screen.getByText(/^Tuổi cần từ \d+ đến \d+\.$/)).toBeVisible();
  await type("Tuổi (tuổi)", "30");
  await tap("Tiếp tục");

  expect(await screen.findByText("Bước 3 trên 3: Tự kiểm tra thể lực")).toBeVisible();
  await tap("Xem kết quả");
  expect(screen.getByText("Hãy nhập kết quả ít nhất một bài để có đánh giá.")).toBeVisible();
  await type("Số lần hít đất (lần)", "24");
  await type("Thời gian đi bộ (phút)", "15,5");
  await tap("Xem kết quả");
  expect(screen.getByText("Vui lòng chọn cách hít đất bạn đã làm.")).toBeVisible();
  expect(screen.getByText("Vui lòng nhập nhịp tim cuối bài.")).toBeVisible();
  await tap("Chuẩn");
  await type("Nhịp tim cuối bài (lần/phút)", "142");
  await tap("Xem kết quả");

  expect(await screen.findByText("Kết quả ngày 23/12/2026")).toBeVisible();
  expect(calls.map(call => call.method + " " + call.path)).toEqual([
    "PUT " + root + "/me/draft", "PUT " + root + "/me/draft", "PUT " + root + "/me/draft", "POST " + root + "/" + draft.id + "/submit",
  ]);
  expect(calls[0]!.body).toEqual({
    step: 1, consent: { allowDataStorage: true },
    screening: { ...draft.screening, hasPainNow: true, painLevel: 1, painLocation: ["knee"] },
  });
  expect(calls[1]!.body).toMatchObject({
    step: 2, profile: { age: 30, gender: "male", heightCm: 175, weightKg: 80.5, waistCm: null },
    training: { currentlyTraining: true, trainingExperience: "intermediate", primaryGoal: "muscle_gain" },
  });
  expect(calls[2]!.body).toEqual({
    step: 3,
    tests: {
      upperBodyPush: { variant: "standard", reps: 24 }, lowerBody: { variant: "", reps: null },
      coreEndurance: { variant: "", seconds: null }, cardio: { variant: "standard", minutes: 15.5, endHeartRate: 142 },
    },
  });
  expect(calls[3]!.body).toBeUndefined();
}, 30_000);

it("kết quả: mức chung, lưu ý an toàn, ba nhóm gợi ý và nguồn tham khảo", async () => {
  await mount({ ...emptyState, consented: true, latest: rated, retestAt: "2027-01-20T09:00:00.000Z", retestEarly: true });
  expect(await screen.findByText("Mức thể lực tổng")).toBeVisible();
  expect(screen.getByText(/^Đầu gối: Giảm độ sâu/)).toBeVisible();
  expect(screen.getByText("Push-Up: 24\u00a0lần (chuẩn)")).toBeVisible();
  expect(screen.getByText("Rockport 1-Mile Walk: 15,5\u00a0phút, VO2max ước lượng 41,1")).toBeVisible();
  expect(screen.getByText("Lưu làm mốc")).toBeVisible();
  expect(screen.getByText("Cấp độ 2, Giai đoạn 2: Sức mạnh bền (Strength Endurance)")).toBeVisible();
  expect(screen.queryByText(/fair|very_good|moderate|upperBody|obese/)).toBeNull();
  await tap("Mở thư viện bài tập");
  expect(router.push).toHaveBeenLastCalledWith("/exercises");
  await tap("Ăn và nghỉ");
  expect(screen.getByLabelText(/^Đạm mỗi ngày: 128–176/)).toBeVisible();
  await tap("Tính TDEE");
  expect(router.push).toHaveBeenLastCalledWith("/tdee");
  await tap("Cơ thể");
  expect(screen.getByText("Béo phì độ 1")).toBeVisible();
  expect(screen.queryByText(rated.result.references[0]!)).toBeNull();
  await tap("Nguồn tham khảo");
  expect(screen.getByText(rated.result.references[0]!)).toBeVisible();
});

it("có dấu hiệu cần khám thì không cho làm bài kiểm tra, chỉ nhận lời khuyên", async () => {
  const { calls } = await mount(atStep({ step: 1 }), { permission: "hold_test", result: held });
  await tap("Tiếp tục");
  expect(await screen.findByText("Chưa nên làm bài kiểm tra thể lực")).toBeVisible();
  expect(screen.queryByLabelText("Số lần hít đất (lần)")).toBeNull();
  await tap("Xem lại phần sàng lọc");
  expect(screen.getByText("Bước 1 trên 3: Sàng lọc sức khỏe")).toBeVisible();
  await tap("Tiếp tục");
  await tap("Tiếp tục");
  await tap("Xem lời khuyên an toàn");
  expect(await screen.findByText("Bạn nên đi khám trước khi tập")).toBeVisible();
  expect(calls.filter(call => call.body?.step === 3)).toEqual([]);
  expect(calls.at(-1)).toMatchObject({ method: "POST", path: root + "/" + draft.id + "/submit" });
  expect(screen.queryByText("Gợi ý cho bạn")).toBeNull();
  expect(screen.getByText("Chỉ số cơ thể")).toBeVisible();
});

it("cần thận trọng thì chỉ còn cách làm nhẹ, cách chuẩn đã chọn từ trước bị bỏ", async () => {
  await mount(atStep({ testPermission: "modified_test", tests: { ...draft.tests, upperBodyPush: { variant: "standard", reps: 12 } } }));
  expect(await screen.findByLabelText("Quỳ gối")).toBeVisible();
  expect(screen.queryByLabelText("Chuẩn")).toBeNull();
  expect(screen.queryByLabelText("Plank đầy đủ")).toBeNull();
  await tap("Xem kết quả");
  expect(screen.getByText("Vui lòng chọn cách hít đất bạn đã làm.")).toBeVisible();
});

it("đang lưu thì khóa nút, lỗi mạng giữ nguyên phần đã nhập và lưu lại được", async () => {
  const first = pending<Response>();
  let count = 0;
  const { calls } = await mount(atStep({}), { write: () => count++ ? undefined : first.promise });
  await type("Số lần đứng lên (lần)", "18");
  await tap("Xem kết quả");
  await waitFor(() => expect(screen.getByLabelText("Xem kết quả")).toBeDisabled());
  await tap("Quay lại bước trước");
  expect(screen.getByText("Bước 3 trên 3: Tự kiểm tra thể lực")).toBeVisible();
  await act(async () => first.resolve(fail(503, "TEMPORARY", "Máy chủ đang bận. Vui lòng thử lại.")));
  expect(await screen.findByText(/^Chưa lưu được\. Những gì bạn nhập vẫn còn\./)).toBeVisible();
  expect(screen.getByLabelText("Số lần đứng lên (lần)")).toHaveDisplayValue("18");
  await tap("Thử lưu lại");
  expect(await screen.findByText("Kết quả ngày 23/12/2026")).toBeVisible();
  expect(calls).toHaveLength(3);
});

it("bản làm dở vừa đổi ở máy khác thì tải bản mới", async () => {
  const { store } = await mount(atStep({ step: 1 }), {
    write: () => fail(409, "SELF_ASSESSMENT_DRAFT_CONFLICT", "Bài đánh giá vừa được cập nhật ở nơi khác."),
  });
  await tap("Tiếp tục");
  expect(await screen.findByText("Bài đánh giá vừa được cập nhật ở nơi khác.")).toBeVisible();
  store.state = atStep({ step: 2 });
  await tap("Tải bản mới");
  expect(await screen.findByText("Bước 3 trên 3: Tự kiểm tra thể lực")).toBeVisible();
});

it("gói hết hạn giữa chừng thì báo rõ, không còn ô nhập và không có lời mời mua", async () => {
  const { store } = await mount(atStep({}), {
    write: () => fail(403, "SELF_ASSESSMENT_ACCESS_REQUIRED", "Bạn cần gói HT Fitness+ còn hiệu lực."),
  });
  await type("Số lần đứng lên (lần)", "18");
  store.state = { ...emptyState, canWrite: false, consented: true, latest: rated, retestEarly: true };
  await tap("Xem kết quả");
  expect(await screen.findByText("Bạn cần gói HT Fitness+ còn hiệu lực.")).toBeVisible();
  expect(await screen.findByText("Gói HT Fitness+ không còn hiệu lực nên bạn chỉ xem lại được kết quả.")).toBeVisible();
  expect(screen.queryByLabelText("Làm lại đánh giá")).toBeNull();
  expect(screen.queryByText(/mua|gia hạn|nâng cấp|đăng ký/i)).toBeNull();
});

it("chưa có gói và chưa từng đánh giá thì chỉ nói dành cho ai", async () => {
  await mount({ ...emptyState, canWrite: false });
  expect(await screen.findByText("Dành cho thành viên HT Fitness+")).toBeVisible();
  expect(screen.queryByLabelText("Bắt đầu đánh giá")).toBeNull();
  expect(screen.queryByText(/mua|gia hạn|nâng cấp|đăng ký/i)).toBeNull();
  await tap("Quay lại");
  expect(router.back).toHaveBeenCalledTimes(1);
});

it("làm lại sớm thì hỏi trước, đang làm dở vẫn xem được kết quả gần nhất", async () => {
  const { calls } = await mount({ ...emptyState, consented: true, latest: rated, retestAt: "2027-01-20T09:00:00.000Z", retestEarly: true });
  await tap("Làm lại đánh giá");
  expect(screen.getByText("Nên làm lại sau 28 ngày, từ 20/01/2027, để thấy rõ tiến bộ.")).toBeVisible();
  await tap("Để sau");
  expect(screen.queryByText("Bước 1 trên 3: Sàng lọc sức khỏe")).toBeNull();
  await tap("Làm lại đánh giá");
  await tap("Xác nhận: Vẫn làm lại");
  expect(await screen.findByText("Bước 1 trên 3: Sàng lọc sức khỏe")).toBeVisible();
  await tap("Tiếp tục");
  expect(await screen.findByText("Bước 2 trên 3: Thông tin cá nhân")).toBeVisible();
  expect(calls).toHaveLength(1);
  await tap("Xem kết quả gần nhất");
  expect(await screen.findByText("Kết quả ngày 23/12/2026")).toBeVisible();
  await tap("Làm tiếp bản đang dở");
  expect(await screen.findByText("Bước 2 trên 3: Thông tin cá nhân")).toBeVisible();
});

it("xem lại các lần trước rồi quay về kết quả mới nhất", async () => {
  await mount({ ...emptyState, consented: true, latest: rated }, { history: [rated, unrated, held] });
  expect(await screen.findByText("Các lần đánh giá trước")).toBeVisible();
  expect(screen.queryByLabelText(/^Ngày 23\/12\/2026/)).toBeNull();
  expect(within(screen.getByLabelText(/^Ngày 15\/10\/2026/)).getByText("Nên đi khám trước khi tập")).toBeVisible();
  await tap(/^Ngày 20\/11\/2026/);
  expect(await screen.findByText("Chưa đủ dữ liệu để xếp mức")).toBeVisible();
  expect(screen.queryByLabelText("Làm lại đánh giá")).toBeNull();
  await tap("Quay lại kết quả mới nhất");
  expect(await screen.findByText("Kết quả ngày 23/12/2026")).toBeVisible();
  expect(screen.getByLabelText("Làm lại đánh giá")).toBeVisible();
});

it("tải lỗi thì thử lại được, mất mạng giữa chừng vẫn nhập tiếp nhưng chưa lưu", async () => {
  const listeners = new Set<Parameters<typeof NetInfo.addEventListener>[0]>();
  jest.spyOn(NetInfo, "addEventListener").mockImplementation(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  });
  const { session, fetchImpl } = member();
  fetchImpl.mockResolvedValueOnce(fail(503, "TEMPORARY", "Chưa tải được. Vui lòng thử lại."));
  fetchImpl.mockImplementation(async () => ok(atStep({})));
  await render(<AuthGate session={session}><Assessment /></AuthGate>);
  await tap("Thử lại");
  await type("Số lần đứng lên (lần)", "18");
  const before = fetchImpl.mock.calls.length;
  await act(async () => { listeners.forEach(listener => listener({ isConnected: false } as never)); });
  expect(screen.getByText("Đang mất mạng. Bạn cứ nhập tiếp, có mạng lại thì lưu.")).toBeVisible();
  expect(screen.getByLabelText("Xem kết quả")).toBeDisabled();
  await type("Số lần đứng lên (lần)", "19");
  expect(screen.getByLabelText("Số lần đứng lên (lần)")).toHaveDisplayValue("19");
  await waitFor(() => expect(fetchImpl.mock.calls).toHaveLength(before));
});
