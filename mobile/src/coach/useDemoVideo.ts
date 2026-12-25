import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ApiError, userMessage } from "../api/client";
import type { WorkoutVideo } from "../api/onlineWorkouts";
import { useMember } from "../auth/AuthGate";
import { removeTemporary } from "../meals/pickPhoto";
import { sheetClosed } from "../ui/systemPicker";
import { pickVideo } from "../workouts/pickVideo";
import { useKept } from "./formWork";

export type VideoSlot = "videoUrl" | "videoUrl2";
export type VideoSource = Parameters<typeof pickVideo>[0];
type Job = { slot: VideoSlot; video: WorkoutVideo; stop: AbortController; sending: Promise<string> };
/** Còn `video` thì gửi lại được đúng video vừa chọn. */
type Failure = { slot: VideoSlot; message: string; video?: WorkoutVideo };

/** Tải video mẫu lên, mỗi lúc một video. Khóa máy làm bảng nhập đóng thì mở lại vẫn thấy lượt tải đang chạy. */
export function useDemoVideo(done: (slot: VideoSlot, url: string) => void) {
  const { session: { coachOnline } } = useMember();
  const [job, setJob] = useKept<Job | undefined>("upload", undefined);
  const [failure, setFailure] = useKept<Failure | undefined>("uploadFailure", undefined);
  const [picking, setPicking] = useState<VideoSlot>();
  const busy = useRef(false);
  const left = useRef(false);

  const finish = useEffectEvent(({ slot, video }: Job, url: string) => {
    removeTemporary(video.uri);
    setJob(undefined);
    done(slot, url);
  });
  const fail = useEffectEvent(({ slot, video }: Job, error: unknown) => {
    const refused = error instanceof ApiError && error.status === 400;
    if (refused) removeTemporary(video.uri);
    setJob(undefined);
    setFailure({ slot, message: userMessage(error, "Chưa tải được video. Vui lòng thử lại."), video: refused ? undefined : video });
  });
  useEffect(() => {
    if (!job) return;
    let live = true;
    job.sending.then(url => { if (live) finish(job, url); }, error => { if (live) fail(job, error); });
    return () => { live = false; };
  }, [job]);

  function forget() {
    if (failure?.video) removeTemporary(failure.video.uri);
    setFailure(undefined);
  }
  function send(slot: VideoSlot, video: WorkoutVideo) {
    const stop = new AbortController();
    setFailure(undefined);
    const sending = coachOnline.saveDemoVideo(video, stop.signal).then(({ url }) => url);
    // Lỗi được xử lý ở effect phía trên. Dừng tải thì không ai cần kết quả nữa.
    sending.catch(() => {});
    setJob({ slot, video, stop, sending });
  }
  function stop() {
    if (!job) return;
    job.stop.abort();
    removeTemporary(job.video.uri);
    setJob(undefined);
  }
  async function choose(slot: VideoSlot, source: VideoSource) {
    if (busy.current || job) return;
    busy.current = true;
    setPicking(slot);
    try {
      await sheetClosed();
      const video = await pickVideo(source, true);
      if (!video) return;
      if (left.current) return removeTemporary(video.uri);
      forget();
      send(slot, video);
    } catch (error) {
      if (left.current) return;
      forget();
      setFailure({ slot, message: userMessage(error, "Không đọc được video. Hãy chọn video khác.") });
    } finally {
      busy.current = false;
      setPicking(undefined);
    }
  }
  return {
    choose, stop, picking, sending: job?.slot, failure, working: !!job || !!picking,
    retry: () => { if (failure?.video) send(failure.slot, failure.video); },
    /** Đóng hẳn bảng nhập: dừng lượt tải và xóa bản tạm. */
    leave: () => {
      left.current = true;
      stop();
      forget();
    },
  };
}
export type DemoUpload = ReturnType<typeof useDemoVideo>;
