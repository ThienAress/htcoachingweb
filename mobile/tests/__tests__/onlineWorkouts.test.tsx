import "../mealDevice";
import NetInfo from "@react-native-community/netinfo";
import type { OnlineWorkout } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { Linking, RefreshControl } from "react-native";
import Day from "../../app/online-workout";
import Days from "../../app/online-workouts";
import { ApiError } from "../../src/api/client";
import { AuthGate } from "../../src/auth/AuthGate";
import { removeTemporary } from "../../src/meals/pickPhoto";
import { pickVideo } from "../../src/workouts/pickVideo";
import { member } from "../customerFixtures";
import { fail, ok, pending } from "../fixtures";
import { thread } from "../mealFixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";

const dateKey = "2026-12-24";
jest.mock("expo-router", () => ({
  useIsFocused: () => true, useLocalSearchParams: () => ({ dateKey: "2026-12-24" }), router: { push: jest.fn(), replace: jest.fn() },
}));
jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
jest.mock("../../src/workouts/pickVideo", () => ({ pickVideo: jest.fn() }));
const pick = pickVideo as jest.Mock;
beforeEach(() => jest.clearAllMocks());
afterEach(() => { restoreViewport(); jest.restoreAllMocks(); });

const root = "/online-workouts";
const [squatId, thrustId] = ["1".repeat(24), "2".repeat(24)] as [string, string];
const video = { uri: "file:///cache/tap.mov", name: "video.mov", type: "video/quicktime" };
const plain = { sets: 4, reps: "10-12", rest: "60s", videoUrl: "", videoUrl2: "", completed: false, feedback: "", feedbackVideoUrl: null };
const fresh: OnlineWorkout = {
  id: "d".repeat(24), dateKey, title: "Thân dưới", note: "Khởi động kỹ", coachName: "Nam", completed: false,
  exercises: [
    { ...plain, id: squatId, name: "Goblet Squat", videoUrl: "https://youtu.be/mau-1", videoUrl2: "https://youtu.be/mau-2" },
    { ...plain, id: thrustId, name: "Hip Thrust", videoUrl: "/uploads/cu.mp4" },
  ],
};
const signed = "https://signed.example.test/tap";
function change(day: OnlineWorkout, id: string, part: Partial<OnlineWorkout["exercises"][number]>): OnlineWorkout {
  const exercises = day.exercises.map(item => item.id === id ? { ...item, ...part } : item);
  return { ...day, exercises, completed: exercises.every(item => item.completed) };
}

type Write = { method: string; path: string; body: unknown };
async function mount(start: OnlineWorkout | null = fresh, write?: (call: Write) => Response | Promise<Response> | undefined) {
  const { session, fetchImpl } = member();
  const store = { day: start };
  const calls: Write[] = [];
  const reads: string[] = [];
  fetchImpl.mockImplementation(async (url: string, init: RequestInit) => {
    const path = url.split("/api/v1")[1]!;
    if (init.method === "GET") {
      if (path === root + "/" + dateKey) { reads.push(path); return ok(store.day); }
      if (path.startsWith("/coaching-comments/coaching_day/" + fresh.id)) return ok(thread);
      throw new Error("Yêu cầu ngoài kịch bản: " + path);
    }
    const call = { method: init.method!, path, body: init.body instanceof FormData ? "tệp" : init.body && JSON.parse(String(init.body)) };
    calls.push(call);
    const answer = await write?.(call);
    if (answer) return answer;
    const id = path.split("/")[4]!;
    store.day = change(store.day!, id, path.endsWith("/note") ? { feedback: call.body.note }
      : { completed: init.method === "PUT", feedbackVideoUrl: init.method === "PUT" ? signed : null });
    return ok(store.day);
  });
  await render(<AuthGate session={session}><Day /></AuthGate>);
  return { calls, reads, store };
}
const tap = async (label: string | RegExp) => fireEvent.press(await screen.findByLabelText(label));
const path = (id: string, action: string) => root + "/" + dateKey + "/exercises/" + id + "/" + action;

it("danh sách ngày: tiến độ, mở đúng ngày, ngày trống và lỗi", async () => {
  const { session, fetchImpl } = member();
  const items = [
    { dateKey, title: "Thân dưới", completed: false, exerciseCount: 3, completedCount: 1 },
    { dateKey: "2026-12-23", title: "Thân trên", completed: true, exerciseCount: 2, completedCount: 2 },
    { dateKey: "2026-12-22", title: "Toàn thân", completed: false, exerciseCount: 4, completedCount: 0 },
  ];
  fetchImpl.mockResolvedValueOnce(fail(503, "TEMPORARY", "Chưa tải được. Vui lòng thử lại."))
    .mockResolvedValueOnce(ok({ page: 1, limit: 20, total: 0, items: [] }))
    .mockResolvedValueOnce(ok({ page: 1, limit: 20, total: 3, items }));
  await render(<AuthGate session={session}><Days /></AuthGate>);
  await tap("Thử lại");
  expect(await screen.findByText(/HLV chưa giao bài tập trực tuyến nào/)).toBeVisible();
  const control = RefreshControl as typeof RefreshControl & { latestRef: RefreshControl };
  await act(async () => { await control.latestRef.props.onRefresh?.(); });
  expect(await screen.findByText("1/3\u00a0bài đã tập")).toBeVisible();
  expect(screen.getByText("4\u00a0bài")).toBeVisible();
  expect(screen.getByText("Hoàn thành")).toBeVisible();
  await tap("Xem Thân dưới ngày 24/12/2026, đang tập");
  expect(router.push).toHaveBeenCalledWith({ pathname: "/online-workout", params: { dateKey } });
});

it.each(screenWidths)("tập lần lượt từng bài rồi xong cả buổi, ở %i px", async width => {
  setViewport(width);
  pick.mockResolvedValue(video);
  const append = jest.spyOn(FormData.prototype, "append");
  const { calls } = await mount();
  expect(await screen.findByText("HLV Nam, 0/2 bài đã tập")).toBeVisible();
  expect(screen.getByText("Khởi động kỹ")).toBeVisible();
  expect(screen.getByLabelText(/^Bài 2, Hip Thrust, .*Quay xong bài Goblet Squat để mở$/)).toBeDisabled();
  expect(screen.queryByLabelText("Quay video bài Hip Thrust")).toBeNull();

  await tap("Quay video bài Goblet Squat");
  expect(await screen.findByText("HLV Nam, 1/2 bài đã tập")).toBeVisible();
  expect(pick).toHaveBeenLastCalledWith("camera");
  expect(append).toHaveBeenCalledWith("video", video);
  expect(removeTemporary).toHaveBeenCalledWith(video.uri);
  // Bài vừa gửi vẫn mở để khách ghi cảm nhận, rồi mới sang bài sau.
  expect(screen.getByLabelText("Xem video của bạn, bài Goblet Squat")).toBeVisible();
  await tap("Sang bài tiếp theo");
  expect(screen.getByLabelText("Quay video bài Hip Thrust")).toBeVisible();
  expect(screen.queryByLabelText("Xem video mẫu bài Hip Thrust")).toBeNull();

  await tap("Chọn video có sẵn cho bài Hip Thrust");
  expect(await screen.findByText("Bạn đã tập xong buổi này")).toBeVisible();
  expect(pick).toHaveBeenLastCalledWith("library");
  expect(calls.map(call => call.method + " " + call.path)).toEqual(["PUT " + path(squatId, "video"), "PUT " + path(thrustId, "video")]);
  expect(screen.queryByLabelText("Sang bài tiếp theo")).toBeNull();
}, 30_000);

it("đang gửi thì khóa nút, gửi hỏng thì gửi lại đúng video vừa quay", async () => {
  pick.mockResolvedValue(video);
  const first = pending<Response>();
  let count = 0;
  const { calls } = await mount(fresh, () => count++ ? undefined : first.promise);
  await tap("Quay video bài Goblet Squat");
  expect(await screen.findByText(/Đang gửi video cho HLV/)).toBeVisible();
  expect(screen.queryByLabelText("Quay video bài Goblet Squat")).toBeNull();
  await act(async () => first.resolve(fail(503, "TEMPORARY", "Máy chủ đang bận. Vui lòng thử lại.")));
  expect(await screen.findByText("Máy chủ đang bận. Vui lòng thử lại.")).toBeVisible();
  expect(removeTemporary).not.toHaveBeenCalled();
  await tap("Gửi lại video vừa rồi");
  expect(await screen.findByText("HLV Nam, 1/2 bài đã tập")).toBeVisible();
  expect(pick).toHaveBeenCalledTimes(1);
  expect(calls).toHaveLength(2);
});

it("video sai thời lượng hoặc thôi không chọn thì không gửi gì", async () => {
  pick.mockRejectedValueOnce(new ApiError("Video ngắn hơn 15 giây.")).mockResolvedValueOnce(undefined);
  const { calls } = await mount();
  await tap("Quay video bài Goblet Squat");
  expect(await screen.findByText("Video ngắn hơn 15 giây.")).toBeVisible();
  await tap("Quay video bài Goblet Squat");
  await waitFor(() => expect(screen.queryByText("Video ngắn hơn 15 giây.")).toBeNull());
  expect(calls).toEqual([]);
});

it("xem video lấy đường dẫn mới, thay được video và hỏi lại trước khi gỡ", async () => {
  pick.mockResolvedValue(video);
  const opened = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  const { calls, reads, store } = await mount(change(fresh, squatId, { completed: true, feedbackVideoUrl: signed + "-cu" }));
  await tap(/^Bài 1, Goblet Squat, .*Đã tập$/);
  await tap("Xem video mẫu 2 bài Goblet Squat");
  await waitFor(() => expect(opened).toHaveBeenLastCalledWith("https://youtu.be/mau-2"));
  store.day = change(fresh, squatId, { completed: true, feedbackVideoUrl: signed + "-moi" });
  await tap("Xem video của bạn, bài Goblet Squat");
  await waitFor(() => expect(opened).toHaveBeenLastCalledWith(signed + "-moi"));
  expect(reads).toHaveLength(2);

  await tap("Thay video bài Goblet Squat");
  await tap("Giữ video cũ");
  await tap("Thay video bài Goblet Squat");
  await tap("Chọn video có sẵn cho bài Goblet Squat");
  expect(await screen.findByLabelText("Gỡ video bài Goblet Squat")).toBeVisible();
  await tap("Gỡ video bài Goblet Squat");
  expect(calls).toHaveLength(1);
  await tap("Xác nhận: Gỡ video");
  expect(await screen.findByText("HLV Nam, 0/2 bài đã tập")).toBeVisible();
  expect(calls.at(-1)).toMatchObject({ method: "DELETE", path: path(squatId, "video") });
  expect(screen.queryByText("Gỡ video bài Goblet Squat?")).toBeNull();
});

it("cảm nhận tự lưu khi rời ô, thu gọn bài không mất chữ đang gõ, lưu hỏng thì lưu lại được", async () => {
  let broken = true;
  const { calls } = await mount(fresh, () => broken ? fail(503, "TEMPORARY", "Chưa lưu được. Vui lòng thử lại.") : undefined);
  const field = await screen.findByLabelText("Cảm nhận về bài này");
  await fireEvent.changeText(field, " Hơi nặng ");
  await tap(/^Bài 1, Goblet Squat/);
  expect(screen.queryByLabelText("Cảm nhận về bài này")).toBeNull();
  await tap(/^Bài 1, Goblet Squat/);
  expect(screen.getByLabelText("Cảm nhận về bài này")).toHaveDisplayValue(" Hơi nặng ");
  await fireEvent(screen.getByLabelText("Cảm nhận về bài này"), "blur");
  expect(await screen.findByText("Chưa lưu được. Vui lòng thử lại.")).toBeVisible();
  broken = false;
  await tap("Lưu cảm nhận bài Goblet Squat");
  expect(await screen.findByText("Đã lưu cảm nhận.")).toBeVisible();
  expect(calls.map(call => call.body)).toEqual([{ note: "Hơi nặng" }, { note: "Hơi nặng" }]);
  await fireEvent(screen.getByLabelText("Cảm nhận về bài này"), "blur");
  expect(calls).toHaveLength(2);
});

it("HLV vừa bỏ bài đang mở thì báo cho khách và tải lại buổi tập", async () => {
  const { store } = await mount(fresh, () => fail(404, "ONLINE_WORKOUT_EXERCISE_GONE", "HLV vừa bỏ hoặc đổi bài này."));
  await fireEvent.changeText(await screen.findByLabelText("Cảm nhận về bài này"), "Ổn");
  store.day = { ...fresh, exercises: fresh.exercises.slice(1) };
  await tap("Lưu cảm nhận bài Goblet Squat");
  expect(await screen.findByText("HLV vừa bỏ hoặc đổi bài này.")).toBeVisible();
  await waitFor(() => expect(screen.queryByText("Goblet Squat")).toBeNull());
  expect(screen.getByLabelText("Quay video bài Hip Thrust")).toBeVisible();
});

it("HLV đã bỏ cả ngày thì mời xem các ngày khác", async () => {
  await mount(null);
  expect(await screen.findByText("HLV đã bỏ bài tập của ngày này.")).toBeVisible();
  await tap("Xem các ngày khác");
  expect(router.replace).toHaveBeenCalledWith("/online-workouts");
});

it("mất mạng thì khóa phần gửi video, chữ đang gõ vẫn còn", async () => {
  const listeners = new Set<Parameters<typeof NetInfo.addEventListener>[0]>();
  jest.spyOn(NetInfo, "addEventListener").mockImplementation(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  });
  const { calls } = await mount();
  await fireEvent.changeText(await screen.findByLabelText("Cảm nhận về bài này"), "Ổn");
  await act(async () => { listeners.forEach(listener => listener({ isConnected: false } as never)); });
  expect(screen.getByLabelText("Quay video bài Goblet Squat")).toBeDisabled();
  expect(screen.getByLabelText("Lưu cảm nhận bài Goblet Squat")).toBeDisabled();
  await fireEvent(screen.getByLabelText("Cảm nhận về bài này"), "blur");
  expect(screen.getByLabelText("Cảm nhận về bài này")).toHaveDisplayValue("Ổn");
  expect(calls).toEqual([]);
});
