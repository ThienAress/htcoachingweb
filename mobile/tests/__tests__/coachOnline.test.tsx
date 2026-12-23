import "../mealDevice";
import NetInfo from "@react-native-community/netinfo";
import type { CoachOnlineWorkout, CoachOnlineWorkoutRequest } from "@htcoaching/contracts";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { CoachClients } from "../../src/coach/CoachClients";
import { shiftDateKey, vietnamDateKey } from "../../src/ui/dates";
import { dayLabel } from "../../src/workouts/bookingTime";
import { displayDay } from "../../src/workouts/labels";
import { coachMember, trainer } from "../coachFixtures";
import { fail, ok } from "../fixtures";
import { emptyProgress } from "../journalFixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(() => { restoreViewport(); jest.restoreAllMocks(); });

const client = { id: "a".repeat(24), name: "Đặng Bảo Anh" };
const today = vietnamDateKey();
const [tomorrow, later] = [shiftDateKey(today, 1), shiftDateKey(today, 2)];
const root = "/coach-online-workouts";
const day = (dateKey: string) => root + "/" + client.id + "/" + dateKey;
const [squatId, thrustId, libraryId] = ["1", "2", "3"].map(value => value.repeat(24)) as [string, string, string];
const plain = { sets: 4, reps: "10-12", rest: "60s", videoUrl: "", videoUrl2: "" };
const untouched = { completed: false, feedback: "", feedbackVideoUrl: null };
const demo = "https://youtu.be/abcdefghijk";
const libraryItem = { id: libraryId, name: "Bulgarian Split Squat", muscleGroup: "Legs", imageUrl: null, technicalDifficultyRating: 3 };
const saved: CoachOnlineWorkout = {
  dateKey: today, revision: 3, title: "Thân dưới", note: "Khởi động kỹ", completed: false, feedback: "Hơi mệt",
  exercises: [
    { id: squatId, name: "Goblet Squat", ...plain, completed: true, feedback: "Nặng vừa", feedbackVideoUrl: "https://signed.example.test/cu" },
    { id: thrustId, name: "Hip Thrust", ...plain, ...untouched },
  ],
};

type Write = { method: string; path: string; body: CoachOnlineWorkoutRequest };
async function mount({ days = {}, write, lost = () => false, open = true }: {
  days?: Record<string, CoachOnlineWorkout>; lost?: () => boolean; open?: boolean;
  write?: (call: Write) => Response | Promise<Response> | undefined;
} = {}) {
  const context = coachMember({ ...trainer, clientsEnabled: true });
  const calls: Write[] = [];
  const reads: string[] = [];
  const store = { ...days };
  context.fetchImpl.mockImplementation((path: string, method: string, body: CoachOnlineWorkoutRequest) => {
    const dateKey = path.split("/").at(-1)!;
    if (method && method !== "GET") {
      const call = { method, path, body };
      calls.push(call);
      const answer = write?.(call);
      if (answer) return answer;
      if (method === "DELETE") {
        delete store[dateKey];
        return ok({ dateKey });
      }
      const { revision, title, note, exercises } = body;
      store[dateKey] = {
        dateKey, title, note, revision: (revision ?? -1) + 1, completed: false, feedback: "",
        exercises: exercises.map((item, index) => ({ ...item, ...untouched, id: item.id ?? String(index + 5).repeat(24) })),
      };
      return ok(store[dateKey]);
    }
    reads.push(path);
    if (path === "/coach-clients") return ok(lost() ? [] : [{ ...client, sessions: 6 }]);
    if (path.startsWith("/exercises?")) return ok({
      page: 1, limit: 20, total: 1, muscleGroups: ["Legs"], items: [{ ...libraryItem, preview: "Đứng một chân." }],
    });
    if (path === "/exercises/" + libraryId) return ok({ ...libraryItem, videoUrl: demo, description: "", instructions: [] });
    if (lost()) return fail(404, "COACH_CLIENT_UNAVAILABLE", "Khách hàng không còn trong danh sách.");
    if (path.startsWith(root + "?clientId=" + client.id)) {
      const items = Object.values(store).sort((a, b) => b.dateKey.localeCompare(a.dateKey)).map(({ dateKey, title, completed, exercises }) => ({
        dateKey, title, completed, exerciseCount: exercises.length, completedCount: exercises.filter(item => item.completed).length,
      }));
      return ok({ page: 1, limit: 20, total: items.length, items });
    }
    if (path.startsWith(root + "/")) return ok(store[dateKey] ?? null);
    if (path.startsWith("/coach-clients/" + client.id + "?")) return ok({
      client, dateKey: today, target: null, progress: emptyProgress, weekly: null, habits: [], journal: null, nutrition: null, coachingDay: null,
    });
    throw new Error("Yêu cầu ngoài kịch bản: " + path);
  });
  const view = (shown: boolean) => <AuthGate session={context.session}>{shown ? <CoachClients /> : null}</AuthGate>;
  const { rerender } = await render(view(true));
  await tap("Xem hồ sơ " + client.name + ", còn 6 buổi");
  await tap("Giáo án");
  if (open) {
    await tap("Bài tập trực tuyến theo ngày");
    await screen.findByText(/Đặng Bảo Anh\. Bấm Soạn bài|Các ngày bạn đã giao/);
  }
  return { calls, reads, store, show: (shown: boolean) => rerender(view(shown)) };
}

const tap = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const type = async (label: string, value: string) => fireEvent.changeText(await screen.findByLabelText(label), value);
const openDay = () => tap("Mở bài ngày " + displayDay(today) + ", Thân dưới, chưa xong");
function network() {
  const listeners = new Set<Parameters<typeof NetInfo.addEventListener>[0]>();
  jest.spyOn(NetInfo, "addEventListener").mockImplementation(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  });
  return (isConnected: boolean) => act(async () => { listeners.forEach(listener => listener({ isConnected } as never)); });
}

it.each(screenWidths)("soạn ngày mới rồi gửi: chọn ngày, bài từ thư viện kèm video mẫu, bài tự nhập, ở %i px", async width => {
  setViewport(width);
  const { calls } = await mount({ days: { [today]: saved } });
  expect(await screen.findByText("1/2 bài đã tập")).toBeVisible();
  await tap("Soạn bài");
  // Hôm nay đã có bài nên gợi ý ngày mai.
  await screen.findByLabelText("Tên buổi tập");
  await tap(dayLabel(later));
  await screen.findByLabelText("Tên buổi tập");
  expect(screen.getByLabelText("Gửi cho khách")).toBeDisabled();
  await type("Ghi chú cho cả buổi", "Giữ lưng thẳng");
  await tap("Gửi cho khách");
  expect(await screen.findByText("Hãy đặt tên buổi tập.")).toBeVisible();
  await type("Tên buổi tập", " Chân ");
  await tap("Gửi cho khách");
  expect(await screen.findByText("Hãy thêm ít nhất một bài tập.")).toBeVisible();

  await tap("Thêm bài");
  await tap("Chọn từ thư viện");
  await tap("Chọn Bulgarian Split Squat");
  expect(await screen.findByLabelText("Video mẫu 1")).toHaveProp("value", demo);
  await tap("Thêm một hiệp");
  await tap("Nghỉ 90 giây");
  await tap("Thêm vào buổi tập");
  expect(await screen.findByText("5 sets, 10-12 reps, nghỉ 90s")).toBeVisible();

  await tap("Thêm bài");
  await type("Tên bài tập", "Wall Sit");
  await type("Video mẫu 2", "youtube.com/abc");
  expect(screen.getByText("Link cần bắt đầu bằng https:// và không có dấu cách.")).toBeVisible();
  expect(screen.getByLabelText("Thêm vào buổi tập")).toBeDisabled();
  await type("Video mẫu 2", "");
  await type("Số hiệp (Sets)", "21");
  expect(screen.getByText("Số hiệp cần là số từ 1 đến 20.")).toBeVisible();
  await type("Số hiệp (Sets)", "3");
  await tap("Thêm vào buổi tập");
  expect(calls).toHaveLength(0);
  await tap("Gửi cho khách");
  expect(await screen.findByText("Đã gửi bài tập " + dayLabel(later) + " cho Đặng Bảo Anh.")).toBeVisible();
  expect(calls).toEqual([{ method: "PUT", path: day(later), body: {
    revision: null, title: "Chân", note: "Giữ lưng thẳng", exercises: [
      { id: null, name: "Bulgarian Split Squat", ...plain, sets: 5, rest: "90s", videoUrl: demo },
      { id: null, name: "Wall Sit", ...plain, sets: 3 },
    ],
  } }]);
}, 40_000);

it("xem kết quả của khách, mở video bằng đường dẫn mới lấy và không cho xóa bài khách đã tập", async () => {
  const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  const { calls, store } = await mount({ days: { [today]: saved } });
  await openDay();
  expect(await screen.findByText("Đã gửi, khách chưa tập xong")).toBeVisible();
  expect(screen.getByText("Hơi mệt")).toBeVisible();
  expect(screen.getByText("Nặng vừa")).toBeVisible();
  expect(screen.queryByLabelText("Xóa Goblet Squat")).toBeNull();
  store[today] = { ...saved, exercises: [{ ...saved.exercises[0]!, feedbackVideoUrl: "https://signed.example.test/moi" }, saved.exercises[1]!] };
  await tap("Xem video khách quay bài Goblet Squat");
  expect(openUrl.mock.calls).toEqual([["https://signed.example.test/moi"]]);
  store[today] = { ...saved, exercises: [{ ...saved.exercises[0]!, feedbackVideoUrl: null }, saved.exercises[1]!] };
  await tap("Xem video khách quay bài Goblet Squat");
  expect(await screen.findByText("Khách đã gỡ video này.")).toBeVisible();

  await tap("Xóa Hip Thrust");
  await tap("Xác nhận: Xóa bài");
  await tap("Sửa Goblet Squat");
  await type("Số lần lặp (Reps)", "8");
  await tap("Lưu thay đổi");
  await tap("Lưu và cập nhật cho khách");
  expect(await screen.findByText("Đã cập nhật bài tập " + dayLabel(today) + " cho Đặng Bảo Anh.")).toBeVisible();
  expect(calls).toMatchObject([{ method: "PUT", path: day(today), body: {
    revision: 3, title: "Thân dưới", exercises: [{ id: squatId, name: "Goblet Squat", ...plain, reps: "8" }],
  } }]);
});

it("xóa cả ngày thì cảnh báo mất phần khách đã gửi", async () => {
  const { calls } = await mount({ days: { [today]: saved } });
  await openDay();
  await tap("Xóa bài tập ngày này");
  expect(await screen.findByText(/mất luôn phần khách đã gửi, kể cả video/)).toBeVisible();
  await tap("Giữ lại");
  expect(calls).toHaveLength(0);
  await tap("Xóa bài tập ngày này");
  await tap("Xác nhận: Xóa");
  expect(await screen.findByText("Đã xóa bài tập " + dayLabel(today) + ".")).toBeVisible();
  expect(calls).toMatchObject([{ method: "DELETE", path: day(today) }]);
  expect(await screen.findByText("Chưa giao ngày nào cho Đặng Bảo Anh. Bấm Soạn bài để bắt đầu.")).toBeVisible();
});

it("đổi ngày hoặc rời màn khi đang soạn thì hỏi trước, chưa sửa gì thì đi luôn", async () => {
  await mount({ open: false });
  await tap("Soạn bài cho ngày này");
  await screen.findByLabelText("Tên buổi tập");
  await tap(dayLabel(tomorrow));
  await type("Tên buổi tập", "Chân");
  await tap(dayLabel(later));
  await tap("Soạn tiếp");
  expect(screen.getByLabelText("Tên buổi tập")).toHaveProp("value", "Chân");
  await tap(dayLabel(later));
  await tap("Xác nhận: Bỏ thay đổi");
  expect(await screen.findByLabelText("Tên buổi tập")).toHaveProp("value", "");
  expect(screen.getByText(dayLabel(later))).toBeVisible();
  await tap("Quay lại hồ sơ");
  expect(await screen.findByLabelText("Soạn bài cho ngày này")).toBeVisible();
});

it("mất mạng hay khóa máy giữa chừng vẫn giữ bài đang soạn, gửi lỗi thì gửi lại đúng nội dung", async () => {
  const connected = network();
  let failed = false;
  const { calls, show } = await mount({ write: () => {
    if (failed) return undefined;
    failed = true;
    return fail(503, "UNAVAILABLE", "Chưa lưu được bài tập.");
  } });
  await tap("Soạn bài");
  await type("Tên buổi tập", "Chân");
  await tap("Thêm bài");
  await type("Tên bài tập", "Wall Sit");
  await tap("Thêm vào buổi tập");
  await connected(false);
  expect(await screen.findByText("Đang mất mạng. Bạn cứ soạn tiếp, có mạng lại thì gửi.")).toBeVisible();
  expect(screen.getByLabelText("Gửi cho khách")).toBeDisabled();
  await connected(true);
  await show(false);
  await show(true);
  expect(await screen.findByLabelText("Tên buổi tập")).toHaveProp("value", "Chân");
  await tap("Gửi cho khách");
  expect(await screen.findByText("Chưa lưu được bài tập.")).toBeVisible();
  await tap("Thử lưu lại");
  expect(await screen.findByText("Đã gửi bài tập " + dayLabel(today) + " cho Đặng Bảo Anh.")).toBeVisible();
  expect(calls).toHaveLength(2);
  expect(calls[1]).toEqual(calls[0]);
});

it("khách vừa tập trong lúc HLV sửa thì báo và cho tải bản mới", async () => {
  const { store } = await mount({
    days: { [today]: saved }, write: () => fail(409, "ONLINE_WORKOUT_CHANGED", "Bài tập vừa thay đổi ở nơi khác."),
  });
  await openDay();
  await type("Tên buổi tập", "Mông");
  store[today] = { ...saved, revision: 4, title: "Tên mới" };
  await tap("Lưu và cập nhật cho khách");
  expect(await screen.findByText("Bài tập vừa thay đổi ở nơi khác.")).toBeVisible();
  await tap("Tải bản mới");
  expect(await screen.findByDisplayValue("Tên mới")).toBeVisible();
  expect(screen.getByLabelText("Lưu và cập nhật cho khách")).toBeDisabled();
});

it("mất quyền xem khách khi đang soạn thì bỏ bài đang soạn và ẩn tên khách", async () => {
  let gone = false;
  const { show } = await mount({
    lost: () => gone, write: () => {
      gone = true;
      return fail(404, "COACH_CLIENT_UNAVAILABLE", "Khách hàng không còn trong danh sách.");
    },
  });
  await tap("Soạn bài");
  await type("Tên buổi tập", "Chân");
  await tap("Thêm bài");
  await type("Tên bài tập", "Wall Sit");
  await tap("Thêm vào buổi tập");
  await tap("Gửi cho khách");
  expect(await screen.findByText("Khách hàng không còn trong danh sách.")).toBeVisible();
  expect(screen.queryByText(client.name)).toBeNull();
  await show(false);
  await show(true);
  expect(await screen.findByText("Chưa có khách đang phụ trách.")).toBeVisible();
});

it("khóa máy khi đang nhập một bài vẫn còn phần vừa nhập, kể cả khi buổi chưa có gì", async () => {
  const { calls, show } = await mount();
  await tap("Soạn bài");
  await tap("Thêm bài");
  await type("Tên bài tập", "Wall Sit");
  await tap("Nghỉ 90 giây");
  await show(false);
  await show(true);
  expect(await screen.findByLabelText("Tên bài tập")).toHaveDisplayValue("Wall Sit");
  await tap("Hủy");
  expect(await screen.findByText("Bỏ thay đổi của bài tập này?")).toBeVisible();
  await tap("Tiếp tục sửa");
  await tap("Thêm vào buổi tập");
  await type("Tên buổi tập", "Chân");
  await tap("Gửi cho khách");
  expect(await screen.findByText("Đã gửi bài tập " + dayLabel(today) + " cho Đặng Bảo Anh.")).toBeVisible();
  expect(calls[0]!.body.exercises).toEqual([{ ...plain, id: null, name: "Wall Sit", rest: "90s" }]);
});
