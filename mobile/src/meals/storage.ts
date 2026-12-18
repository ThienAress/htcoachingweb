import type { MealRequest } from "@htcoaching/contracts";

type BaseJob = {
  id: string;
  ownerUserId: string;
  dateKey: string;
  state: "waiting" | "sending" | "failed";
  attempts: number;
  nextAt: number;
  message?: string;
};
export type MealJob = BaseJob & {
  kind: "meal";
  label: string;
  body: MealRequest;
  clientKey?: string;
  uploadedId?: string;
};
export type Job = MealJob | (BaseJob & { kind: "submit"; expectedRevision?: number });

type Database = {
  execSync(sql: string): void;
  getAllSync(sql: string): { payload: string }[];
  runSync(sql: string, ...params: string[]): unknown;
};

type PhotoFiles = {
  copy(uri: string, key: string): void;
  uri(key: string): string;
  prune(keep: Set<string>): void;
};

const keys = (jobs: Job[]) => new Set(jobs.flatMap(job =>
  job.kind === "meal" && job.clientKey ? [job.clientKey] : []));

export function createStorage(db: Database, files: PhotoFiles) {
  db.execSync(`
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS meal_queue (
      id TEXT PRIMARY KEY NOT NULL,
      ownerUserId TEXT NOT NULL,
      dateKey TEXT NOT NULL,
      kind TEXT NOT NULL,
      payload TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS one_submit_per_day
      ON meal_queue(ownerUserId, dateKey) WHERE kind = 'submit';
  `);

  function load() {
    return db.getAllSync("SELECT payload FROM meal_queue ORDER BY rowid").map(row => JSON.parse(row.payload) as Job);
  }

  function prune() {
    files.prune(keys(load()));
  }

  return {
    connect(owner: string) {
      db.runSync("DELETE FROM meal_queue WHERE ownerUserId <> ?", owner);
      const jobs = load();
      files.prune(keys(jobs));
      return jobs.filter(job => job.ownerUserId === owner);
    },
    put(job: Job, source?: string) {
      const copied = job.kind === "meal" && job.clientKey && source;
      try {
        if (copied) files.copy(copied, job.clientKey!);
        db.runSync(`INSERT INTO meal_queue (id, ownerUserId, dateKey, kind, payload) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT (id) DO UPDATE SET payload = excluded.payload`,
        job.id, job.ownerUserId, job.dateKey, job.kind, JSON.stringify(job));
      } catch (error) {
        if (copied) prune();
        throw error;
      }
    },
    remove(job: Job, cancelSubmit: boolean) {
      // Một lệnh duy nhất để khi khởi động lại không nộp ngày còn thiếu bữa.
      if (cancelSubmit) {
        db.runSync("DELETE FROM meal_queue WHERE ownerUserId = ? AND dateKey = ? AND (id = ? OR kind = 'submit')",
          job.ownerUserId, job.dateKey, job.id);
      } else {
        db.runSync("DELETE FROM meal_queue WHERE ownerUserId = ? AND id = ?", job.ownerUserId, job.id);
      }
    },
    erase() {
      db.runSync("DELETE FROM meal_queue");
      files.prune(new Set());
    },
    uri: files.uri,
    prune,
  };
}

export type QueueStorage = ReturnType<typeof createStorage>;
