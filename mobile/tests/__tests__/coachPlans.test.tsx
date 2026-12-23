import "../mealDevice";
import NetInfo from "@react-native-community/netinfo";
import { act, screen } from "@testing-library/react-native";
import { an, entry, minh, mountPlans, planId, planOf, root, rowLabel, tap, today, type } from "../coachPlanFixtures";
import { fail, ok, pending } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(restoreViewport);

const draft = planOf();
const openDraft = () => tap(rowLabel(draft, "nháp"));
const fields = ({ name, sets, reps, tempo, duration, coachingTips }: ReturnType<typeof entry>) =>
  ({ name, sets, reps, tempo, duration, coachingTips });

it.each(screenWidths)("soạn giáo án mới, thêm bài rồi gửi cho khách ở %i px", async width => {
  setViewport(width);
  const { calls } = await mountPlans();
  expect(await screen.findByText("Chưa có giáo án nào. Bấm Soạn mới để bắt đầu.")).toBeVisible();
  await tap("Soạn giáo án mới");
  await tap("Gửi cho khách");
  expect(await screen.findByText("Hãy chọn khách cho giáo án này.")).toBeVisible();
  await tap("Chọn khách");
  await tap("Chọn " + minh.name);
  await tap("Lưu nháp");
  expect(await screen.findByText("Hãy đặt tên giáo án.")).toBeVisible();
  await type("Tên giáo án", "  Lưng xô ");
  await tap("Gửi cho khách");
  expect(await screen.findByText("Hãy thêm ít nhất một bài tập rồi mới gửi cho khách.")).toBeVisible();
  expect(calls).toHaveLength(0);

  await tap("Thêm bài vào Khởi động");
  expect(await screen.findByLabelText("Số hiệp (Sets)")).toHaveDisplayValue("");
  await type("Tên bài tập", "Cat Cow");
  await type("Số hiệp (Sets)", "2");
  await tap("Thêm vào giáo án");
  await tap("Thêm bài vào Bài tập cô lập");
  await type("Tên bài tập", "Lat Pulldown");
  await tap("Thêm một hiệp");
  await type("Nhịp độ (Tempo)", "3-1-1");
  await type("Lưu ý", "Kéo bằng khuỷu tay");
  await tap("Thêm vào giáo án");
  expect(await screen.findByText("4 sets, 10 reps, Nhịp 3-1-1")).toBeVisible();
  await type("Ghi chú cho khách", "Ngủ sớm");
  await tap("Gửi cho khách");
  expect(await screen.findByText("Gửi giáo án cho Lê Minh?")).toBeVisible();
  expect(calls).toHaveLength(0);
  await tap("Xác nhận: Gửi giáo án");
  expect(await screen.findByText("Đã gửi giáo án Lưng xô cho Lê Minh.")).toBeVisible();
  expect(calls).toEqual([{ method: "POST", path: root, body: {
    clientRequestId: expect.any(String), clientId: minh.id, title: "Lưng xô", dateKey: today, trainerNote: "Ngủ sớm", status: "published",
    sections: [
      { name: "WARM UP", icon: "🔥", exercises: [{ name: "Cat Cow", sets: "2", reps: "", tempo: "", duration: "", coachingTips: "" }] },
      { name: "STRENGTH PREPARATION", icon: "🏋️", exercises: [] },
      { name: "ISOLATION TRAINING", icon: "🍑", exercises: [
        { name: "Lat Pulldown", sets: "4", reps: "10", tempo: "3-1-1", duration: "", coachingTips: "Kéo bằng khuỷu tay" },
      ] },
      { name: "COOLDOWN / STRETCHING", icon: "🧘", exercises: [] },
    ],
  } }]);
}, 40_000);

it("sửa bản nháp: đổi bài, chuyển phần, đổi tên, thêm và xóa phần", async () => {
  const { calls } = await mountPlans({ plans: [draft] });
  await openDraft();
  expect(await screen.findByLabelText("Tên giáo án")).toHaveDisplayValue("Thân dưới");
  expect(screen.getByLabelText("Lưu nháp")).toBeDisabled();
  await tap("Sửa Goblet Squat");
  await type("Số lần lặp (Reps)", "8-10");
  await tap("Lưu thay đổi");
  await tap("Sửa Leg Press");
  await tap("Khởi động");
  await tap("Lưu thay đổi");
  await tap("Xóa Jumping Jack");
  await tap("Xác nhận: Xóa bài");
  await tap("Sửa phần Phần chính");
  await tap("Bài tập đa khớp");
  await tap("Lưu tên phần");
  await tap("Thêm phần");
  await type("Tên phần", "thả lỏng và giãn cơ");
  await act(async () => { screen.getAllByLabelText("Thêm phần").at(-1)!.props.onClick?.(); });
  await tap("Lưu nháp");
  expect(await screen.findByText("Đã lưu nháp Thân dưới của Đặng Bảo Anh.")).toBeVisible();
  const [squat, press] = draft.sections[1]!.exercises;
  expect(calls).toEqual([{ method: "PUT", path: root + "/" + planId, body: {
    clientId: an.id, title: "Thân dưới", dateKey: today, trainerNote: "Mang giày bệt", status: "draft", updatedAt: draft.updatedAt,
    sections: [
      { name: "WARM UP", icon: "🔥", exercises: [fields(press!)] },
      { name: "COMPOUND TRAINING", icon: "💪", exercises: [{ ...fields(squat!), reps: "8-10" }] },
      { name: "COOLDOWN / STRETCHING", icon: "🧘", exercises: [] },
    ],
  } }]);
});

it("xóa phần còn bài thì hỏi lại, phần cuối cùng không xóa được", async () => {
  await mountPlans({ plans: [draft] });
  await openDraft();
  await tap("Sửa phần Phần chính");
  await tap("Xóa phần này");
  expect(await screen.findByText("2 bài trong phần này cũng bị bỏ.")).toBeVisible();
  await tap("Xác nhận: Xóa phần");
  expect(screen.queryByText("Goblet Squat")).toBeNull();
  await tap("Sửa phần Khởi động");
  expect(await screen.findByLabelText("Lưu tên phần")).toBeVisible();
  expect(screen.queryByLabelText("Xóa phần này")).toBeNull();
});

it("mất phản hồi thì bấm lại dùng đúng mã cũ, đổi nội dung mới đổi mã, bấm đúp chỉ gửi một lần", async () => {
  const late = pending<Response>();
  const answers = [() => Promise.reject(new TypeError()), () => fail(503, "UNAVAILABLE", "Chưa lưu được."), () => late.promise];
  const { calls } = await mountPlans({ write: () => answers.shift()!() });
  await tap("Soạn giáo án mới");
  await tap("Chọn khách");
  await tap("Chọn " + an.name);
  await type("Tên giáo án", "Vai");
  await tap("Lưu nháp");
  expect(await screen.findByText(/Kiểm tra Wi-Fi/)).toBeVisible();
  await tap("Lưu nháp");
  expect(await screen.findByText("Chưa lưu được.")).toBeVisible();
  await type("Tên giáo án", "Vai sau");
  expect(screen.queryByText("Chưa lưu được.")).toBeNull();
  await tap("Lưu nháp");
  await tap("Lưu nháp");
  expect(calls).toHaveLength(3);
  const ids = calls.map(call => call.body.clientRequestId);
  expect(ids[1]).toBe(ids[0]);
  expect(ids[2]).not.toBe(ids[0]);
  await act(async () => late.resolve(ok(planOf({ title: "Vai sau" }))));
  expect(await screen.findByText("Đã lưu nháp Vai sau của Đặng Bảo Anh.")).toBeVisible();
});

it("giáo án vừa sửa ở nơi khác thì mở lại bản mới, không ghi đè", async () => {
  await mountPlans({ plans: [draft], write: () => fail(409, "WORKOUT_PLAN_CHANGED", "Giáo án vừa được sửa ở nơi khác.") });
  await openDraft();
  await type("Tên giáo án", "Bản của tôi");
  await tap("Lưu nháp");
  expect(await screen.findByText("Giáo án vừa được sửa ở nơi khác.")).toBeVisible();
  await tap("Bỏ bản đang sửa, mở bản mới");
  expect(await screen.findByLabelText("Tên giáo án")).toHaveDisplayValue("Thân dưới");
});

it("nghe điện thoại hoặc mất mạng giữa chừng vẫn còn bản đang soạn, bỏ thì phải xác nhận", async () => {
  const listeners = new Set<Parameters<typeof NetInfo.addEventListener>[0]>();
  const spy = jest.spyOn(NetInfo, "addEventListener").mockImplementation(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  });
  const connect = (isConnected: boolean) => act(async () => { listeners.forEach(listener => listener({ isConnected } as never)); });
  const { leave, enter } = await mountPlans({ plans: [draft] });
  await openDraft();
  await type("Tên giáo án", "Đang dở");
  await leave();
  expect(screen.queryByLabelText("Tên giáo án")).toBeNull();
  await enter();
  expect(await screen.findByLabelText("Tên giáo án")).toHaveDisplayValue("Đang dở");
  await connect(false);
  expect(await screen.findByText("Đang mất mạng. Bạn cứ soạn tiếp, có mạng lại thì lưu.")).toBeVisible();
  expect(screen.getByLabelText("Lưu nháp")).toBeDisabled();
  await type("Tên giáo án", "Đang dở 2");
  await connect(true);
  await tap("Danh sách giáo án");
  expect(await screen.findByText("Bỏ phần đang soạn?")).toBeVisible();
  await tap("Soạn tiếp");
  expect(screen.getByLabelText("Tên giáo án")).toHaveDisplayValue("Đang dở 2");
  await tap("Danh sách giáo án");
  await tap("Xác nhận: Bỏ thay đổi");
  expect(await screen.findByLabelText(rowLabel(draft, "nháp"))).toBeVisible();
  spy.mockRestore();
});

it("tìm theo tên và lọc theo khách, không gửi tên khách lên đường dẫn", async () => {
  const { reads } = await mountPlans({ plans: [draft] });
  await type("Tìm giáo án theo tên", " thân ");
  await act(async () => { await screen.getByLabelText("Tìm giáo án theo tên").props.onSubmitEditing?.({ nativeEvent: { text: "" } }); });
  await tap("Lọc theo khách");
  await tap("Chọn " + minh.name);
  await tap("Bỏ lọc khách " + minh.name);
  await tap("Xóa ô tìm");
  await screen.findByLabelText(rowLabel(draft, "nháp"));
  const query = "?page=1&limit=20", search = "&search=th%C3%A2n";
  expect(reads.filter(path => path.startsWith(root))).toEqual([
    root + query, root + query + search, root + query + search + "&clientId=" + minh.id, root + query + search, root + query,
  ]);
});

it("khóa máy khi đang sửa một bài vẫn còn phần vừa nhập của bài đó", async () => {
  const { leave, enter, calls } = await mountPlans({ plans: [draft] });
  await openDraft();
  await tap("Sửa Goblet Squat");
  await type("Lưu ý", "Hạ chậm 3 giây");
  await leave();
  expect(screen.queryByLabelText("Lưu ý")).toBeNull();
  await enter();
  expect(await screen.findByLabelText("Lưu ý")).toHaveDisplayValue("Hạ chậm 3 giây");
  await tap("Lưu thay đổi");
  expect(await screen.findByText("Hạ chậm 3 giây")).toBeVisible();
  await tap("Lưu nháp");
  expect(await screen.findByText(/^Đã lưu nháp Thân dưới/)).toBeVisible();
  expect(calls).toHaveLength(1);
});
