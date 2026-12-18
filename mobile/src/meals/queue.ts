import { mealParams, mealRequest, todayParams, type MealDay, type MealRequest } from "@htcoaching/contracts";
import { ApiError } from "../api/client";
import type { MealsApi } from "../api/meals";
import type { Job, MealJob, QueueStorage } from "./storage";

type Sender = Pick<MealsApi, "day" | "save" | "submit" | "upload">;
type Connection = { owner: string; api: Sender };
export type Draft = {
  dateKey: string;
  entryId?: string;
  label: string;
  body: MealRequest;
  source?: string;
  keepPhoto?: boolean;
};
const waiting = { state: "waiting", attempts: 0, nextAt: 0, message: undefined } as const;
const storageError = "Chưa lưu được trên máy. Hãy kiểm tra dung lượng và thử lại.";
const maxAttempts = 6;

export class MealQueue {
  private store?: QueueStorage;
  private connection?: Connection;
  private jobs: Job[] = [];
  private listeners = new Set<() => void>();
  private saved = new Set<(day: MealDay) => void>();
  private connected = false;
  private needsLogin = false;
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<void>;
  error = "";

  constructor(private readonly storage: QueueStorage | (() => QueueStorage), private readonly uuid: () => string) {}

  private get db() {
    this.store ??= typeof this.storage === "function" ? this.storage() : this.storage;
    return this.store;
  }

  snapshot = () => this.jobs;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  onSaved(listener: (day: MealDay) => void) {
    this.saved.add(listener);
    return () => { this.saved.delete(listener); };
  }

  private publish(jobs: Job[]) {
    this.jobs = jobs;
    this.listeners.forEach(listener => listener());
  }

  connect(owner: string, api: Sender) {
    this.pause();
    this.error = "";
    this.needsLogin = false;
    try {
      const jobs = this.db.connect(owner);
      this.connection = { owner, api };
      this.publish(jobs.map(job => job.state === "failed" ? job : { ...job, state: "waiting", nextAt: 0 }));
    } catch {
      this.error = storageError;
      this.publish([]);
    }
  }

  pause() {
    this.connection = undefined;
    this.running = undefined;
    this.connected = false;
    clearTimeout(this.timer);
    this.publish([]);
  }

  erase() {
    this.pause();
    this.db.erase();
  }

  online(available: boolean) {
    if (available && !this.connected) {
      this.publish(this.jobs.map(job => job.state === "waiting" ? { ...job, nextAt: 0 } : job));
    }
    this.connected = available;
    return this.flush();
  }

  private put<T extends Job>(job: T, source?: string) {
    if (job.ownerUserId !== this.connection?.owner) throw new ApiError(storageError);
    this.db.put(job, source);
    const index = this.jobs.findIndex(row => row.id === job.id);
    const next = this.jobs.slice();
    next[index < 0 ? next.length : index] = job;
    this.publish(next);
    return job;
  }

  private prune() {
    try {
      this.db.prune();
    } catch {
      // Lúc mở lại, dọn tệp thừa mà không gửi lại bữa đã được xác nhận.
      this.error = "Chưa dọn được ảnh tạm. Ứng dụng sẽ thử lại khi mở lần sau.";
      this.publish(this.jobs.slice());
    }
  }

  enqueue(draft: Draft) {
    const id = draft.entryId ?? this.uuid();
    const { dateKey, label, body, source } = draft;
    if (!this.connection) throw new ApiError(storageError);
    if (!mealParams.safeParse({ dateKey, entryId: id }).success || !mealRequest.safeParse(body).success) {
      throw new ApiError("Vui lòng kiểm tra lại thông tin bữa ăn.");
    }
    const old = this.jobs.find(job => job.id === id);
    const day = this.jobs.filter(job => job.dateKey === dateKey);
    if (old && (old.kind !== "meal" || old.dateKey !== dateKey || old.state === "sending")) {
      throw new ApiError("Bữa ăn đang gửi. Vui lòng đợi một chút.");
    }
    if (!old && day.some(job => job.kind === "submit")) throw new ApiError("Ngày này đang chờ nộp.");
    if (!old && day.length >= 10) throw new ApiError("Bạn đã ghi đủ 10 bữa trong ngày.");
    const keep = !source && draft.keepPhoto && old;
    const job: MealJob = {
      kind: "meal", id, ownerUserId: this.connection.owner, dateKey, label, body, ...waiting,
      clientKey: source ? this.uuid() : keep ? old.clientKey : undefined,
      uploadedId: keep ? old.uploadedId : undefined,
    };
    this.put(job, source);
    if (old?.clientKey && !keep) this.prune();
    void this.flush();
    return job;
  }

  photo(job: MealJob) {
    if (!job.clientKey || job.ownerUserId !== this.connection?.owner) return;
    try {
      return this.db.uri(job.clientKey);
    } catch {
      return undefined;
    }
  }

  submit(dateKey: string) {
    if (!this.connection || !todayParams.safeParse({ dateKey }).success) throw new ApiError(storageError);
    if (this.jobs.some(job => job.kind === "submit" && job.dateKey === dateKey)) return;
    this.put({ kind: "submit", id: this.uuid(), ownerUserId: this.connection.owner, dateKey, ...waiting });
    void this.flush();
  }

  discard(id: string) {
    const job = this.jobs.find(row => row.id === id);
    if (!job || job.state === "sending") return;
    const cancelSubmit = job.kind === "meal";
    this.db.remove(job, cancelSubmit);
    this.publish(this.jobs.filter(row =>
      row.id !== id && !(cancelSubmit && row.dateKey === job.dateKey && row.kind === "submit")));
    this.prune();
    void this.flush();
  }

  retry(id: string) {
    const job = this.jobs.find(row => row.id === id);
    if (job && job.state !== "sending") this.put({ ...job, ...waiting });
    return this.flush();
  }

  private ready() {
    const meals = new Set(this.jobs.filter(job => job.kind === "meal").map(job => job.dateKey));
    return this.jobs.filter(job => job.state === "waiting" && (job.kind === "meal" || !meals.has(job.dateKey)))
      .sort((a, b) => a.nextAt - b.nextAt)[0];
  }

  flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.running) return this.running;
    if (!this.connected || !this.connection || this.needsLogin || !this.ready()) return Promise.resolve();
    const session = this.connection;
    this.running = this.drain(session).catch(() => {
      if (this.connection !== session) return;
      this.error = storageError;
      this.connected = false;
      this.publish(this.jobs.slice());
    }).finally(() => {
      if (this.connection !== session) return;
      this.running = undefined;
      const next = this.ready();
      if (next && this.connected && !this.needsLogin) {
        this.timer = setTimeout(() => { void this.flush(); }, Math.max(0, next.nextAt - Date.now()));
      }
    });
    return this.running;
  }

  private async drain(session: Connection) {
    while (this.connection === session && this.connected && !this.needsLogin) {
      const next = this.ready();
      if (!next || next.nextAt > Date.now()) return;
      let job: Job = this.put({ ...next, state: "sending" });
      const { api } = session;
      let day: MealDay;
      try {
        if (job.kind === "meal") {
          if (job.clientKey && !job.uploadedId) {
            const upload = await api.upload(this.db.uri(job.clientKey), job.clientKey);
            if (this.connection !== session) return;
            job = this.put({ ...job, uploadedId: upload.photoId });
          }
          const body = job.uploadedId ? { ...job.body, photoId: job.uploadedId } : job.body;
          day = await api.save(job.dateKey, job.id, body);
          const entry = day.entries.find(item => item.entryId === next.id);
          if (!entry || (body.photoId !== undefined && (entry.photoId ?? null) !== body.photoId)) {
            throw new ApiError();
          }
        } else {
          if (job.expectedRevision === undefined) {
            const current = await api.day(job.dateKey);
            if (this.connection !== session) return;
            if (current.dateKey !== job.dateKey) throw new ApiError();
            if (current.submittedAt) {
              this.confirm(job, current);
              continue;
            }
            job = this.put({ ...job, expectedRevision: current.revision });
          }
          day = await api.submit(job.dateKey, { requestId: job.id, expectedRevision: job.expectedRevision! });
          if (!day.submittedAt) throw new ApiError();
        }
        if (day.dateKey !== job.dateKey) throw new ApiError();
      } catch (error) {
        if (this.connection !== session) return;
        this.failed(job, error);
        continue;
      }
      if (this.connection === session) this.confirm(job, day);
    }
  }

  private confirm(job: Job, day: MealDay) {
    this.db.remove(job, false);
    this.publish(this.jobs.filter(row => row.id !== job.id));
    if (job.kind === "meal" && job.clientKey) this.prune();
    this.saved.forEach(listener => listener(day));
  }

  private failed(job: Job, error: unknown) {
    if (error instanceof ApiError && error.status === 401) {
      this.needsLogin = true;
      this.put({ ...job, state: "waiting", message: "Vui lòng đăng nhập lại để tiếp tục gửi." });
      return;
    }
    if (error instanceof ApiError && [400, 403, 404, 409, 413, 422].includes(error.status)) {
      if (job.kind === "meal" && job.clientKey && error.code === "MEAL_PHOTO_NOT_FOUND") job = { ...job, uploadedId: undefined };
      if (job.kind === "submit" && error.code === "STALE_REVISION") job = { ...job, expectedRevision: undefined };
      this.put({ ...job, state: "failed", message: error.message });
      return;
    }
    const attempts = job.attempts + 1;
    if (attempts >= maxAttempts) {
      this.put({ ...job, attempts, state: "failed", message: "Chưa gửi được, thử lại" });
      return;
    }
    const delay = Math.round(1000 * 2 ** attempts * (1 + Math.random() / 2));
    this.put({ ...job, attempts, state: "waiting", nextAt: Date.now() + delay });
  }
}
