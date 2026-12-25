import "../mealDevice";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";
import { Linking } from "react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { OnlineExercises } from "../../src/coach/OnlineExercises";
import type { OnlineExercise } from "../../src/coach/onlineWork";
import { removeTemporary } from "../../src/meals/pickPhoto";
import { pickVideo } from "../../src/workouts/pickVideo";
import { coachMember, trainer } from "../coachFixtures";
import { fail, ok, pending } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";
import { tap, tapLocked } from "../tap";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
jest.mock("../../src/workouts/pickVideo", () => ({ pickVideo: jest.fn() }));
jest.mock("../../src/ui/systemPicker", () => ({ sheetClosed: async () => {} }));
const pick = jest.mocked(pickVideo);
const video = { uri: "file:///cache/mau.mov", name: "video.mov", type: "video/quicktime" };
const url = "https://res.cloudinary.com/demo/video/upload/v1/htcoaching/coaching-videos/mau.mov";
const sendingText = "Đang tải video lên. Bạn giữ app mở tới khi xong nhé.";
beforeEach(() => { pick.mockReset().mockResolvedValue(video); jest.mocked(removeTemporary).mockClear(); });
afterEach(() => { restoreViewport(); jest.restoreAllMocks(); });

async function mount(answer: () => Response | Promise<Response>) {
  const context = coachMember({ ...trainer, clientsEnabled: true });
  const list: { current: OnlineExercise[] } = { current: [] };
  const signals: AbortSignal[] = [];
  context.fetchImpl.mockImplementation((path: string, method: string) => {
    if (method !== "POST" || path !== "/coach-demo-videos") throw new Error("Yêu cầu ngoài kịch bản: " + path);
    return answer();
  });
  const send = context.send.getMockImplementation()!;
  context.send.mockImplementation((path, init) => {
    if (path.endsWith("/coach-demo-videos")) signals.push(init.signal!);
    return send(path, init);
  });
  function Day() {
    const [exercises, setExercises] = useState<OnlineExercise[]>([]);
    return <OnlineExercises client={{ id: "a".repeat(24), name: "Bảo Anh" }} dateKey="2026-12-24" lost={jest.fn()} exercises={exercises}
      saved={null} disabled={false} change={next => { list.current = next; setExercises(next); }} />;
  }
  const view = (shown: boolean) => <AuthGate session={context.session}>{shown ? <Day /> : null}</AuthGate>;
  const { rerender } = await render(view(true));
  await tap("Thêm bài");
  await fireEvent.changeText(await screen.findByLabelText("Tên bài tập"), "Hip Thrust");
  return { ...context, list, signals, show: (shown: boolean) => rerender(view(shown)) };
}
async function choose(slot: 1 | 2, source = "Chọn video có sẵn") {
  await tap("Quay hoặc chọn video cho video mẫu " + slot);
  expect(await screen.findByText("Tối đa 25 MB. Ai có link đều xem được, nên đừng quay mặt khách của bạn.")).toBeVisible();
  await tap(source);
}

it.each(screenWidths)("chọn video, chờ tải xong, xem thử rồi lưu vào bài, ở %i px", async width => {
  setViewport(width, 1.3);
  const answer = pending<Response>();
  const append = jest.spyOn(FormData.prototype, "append").mockImplementation(() => {});
  const { list, fetchImpl } = await mount(() => answer.promise);
  await choose(1);
  expect(await screen.findByText(sendingText)).toBeVisible();
  expect(pick).toHaveBeenCalledWith("library", true);
  expect(append).toHaveBeenCalledWith("video", video);
  expect(screen.queryByLabelText("Video mẫu 1")).toBeNull();
  expect(screen.getByText("Đợi tải xong video mẫu để lưu.")).toBeVisible();
  await tapLocked("Thêm vào buổi tập");
  await tapLocked("Quay hoặc chọn video cho video mẫu 2");
  await act(async () => answer.resolve(ok({ url })));
  expect(await screen.findByText("Video đã tải lên")).toBeVisible();
  expect(removeTemporary).toHaveBeenCalledWith(video.uri);
  const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue();
  await tap("Xem thử video mẫu 1");
  expect(openURL).toHaveBeenCalledWith(url);
  await tap("Thêm vào buổi tập");
  expect(list.current).toMatchObject([{ name: "Hip Thrust", videoUrl: url, videoUrl2: "" }]);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
}, 30_000);

it("thôi không chọn thì giữ nguyên, bỏ video đã tải thì dán link lại được", async () => {
  await mount(() => ok({ url }));
  await tap("Quay hoặc chọn video cho video mẫu 2");
  await tap("Thôi");
  expect(pick).not.toHaveBeenCalled();
  pick.mockResolvedValueOnce(undefined);
  await choose(2, "Quay video");
  await waitFor(() => expect(screen.getByLabelText("Quay hoặc chọn video cho video mẫu 2")).toBeEnabled());
  expect(pick).toHaveBeenCalledWith("camera", true);
  await choose(2, "Quay video");
  await tap("Bỏ video mẫu 2");
  await fireEvent.changeText(await screen.findByLabelText("Video mẫu 2"), "https://youtu.be/abc");
  expect(await screen.findByLabelText("Xem thử video mẫu 2")).toBeVisible();
});

it("video nặng thì báo rồi chọn video khác, rớt mạng thì tải lại đúng video vừa rồi", async () => {
  const answers = [() => Promise.reject(new Error("mất mạng")), () => fail(400, "INVALID_COACH_DEMO_VIDEO", "Video chưa hợp lệ."), () => ok({ url })];
  const { fetchImpl } = await mount(() => answers.shift()!());
  const heavy = "Video nặng hơn 25 MB. Hãy cắt ngắn hoặc quay ở 720p rồi thử lại.";
  const { ApiError } = jest.requireActual<typeof import("../../src/api/client")>("../../src/api/client");
  pick.mockRejectedValueOnce(new ApiError(heavy));
  await choose(1);
  expect(await screen.findByText(heavy)).toBeVisible();
  expect(screen.queryByLabelText("Tải lại video vừa rồi")).toBeNull();
  await tap("Chọn video khác cho video mẫu 1");
  await tap("Chọn video có sẵn");
  await tap("Tải lại video vừa rồi");
  expect(pick).toHaveBeenCalledTimes(2);
  expect(await screen.findByText("Video chưa hợp lệ.")).toBeVisible();
  expect(removeTemporary).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText("Tải lại video vừa rồi")).toBeNull();
  await tap("Chọn video khác cho video mẫu 1");
  await tap("Chọn video có sẵn");
  expect(await screen.findByText("Video đã tải lên")).toBeVisible();
  expect(fetchImpl).toHaveBeenCalledTimes(3);
});

it("dừng tải hoặc bỏ bài thì ngắt lượt tải và xóa bản tạm", async () => {
  const { signals, list } = await mount(() => new Promise<Response>(() => {}));
  await choose(1);
  await tap("Dừng tải video mẫu 1");
  expect(signals.map(({ aborted }) => aborted)).toEqual([true]);
  expect(await screen.findByLabelText("Video mẫu 1")).toHaveDisplayValue("");
  await choose(2);
  expect(await screen.findByText(sendingText)).toBeVisible();
  await tap("Hủy");
  expect(signals[1]!.aborted).toBe(false);
  await tap("Bỏ thay đổi");
  expect(signals[1]!.aborted).toBe(true);
  expect(removeTemporary).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("Thêm bài tập")).toBeNull();
  expect(list.current).toEqual([]);
});

it("khóa máy giữa lúc tải, mở lại vẫn nhận được video", async () => {
  const answer = pending<Response>();
  const { show, fetchImpl } = await mount(() => answer.promise);
  await choose(1);
  await screen.findByText(sendingText);
  await show(false);
  expect(screen.queryByText(sendingText)).toBeNull();
  await show(true);
  expect(await screen.findByText(sendingText)).toBeVisible();
  await show(false);
  await act(async () => answer.resolve(ok({ url })));
  await show(true);
  expect(await screen.findByText("Video đã tải lên")).toBeVisible();
  expect(screen.getByDisplayValue("Hip Thrust")).toBeVisible();
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});
