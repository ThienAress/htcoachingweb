import { z } from "zod";
import { successEnvelope } from "./common.js";
import { workoutParams } from "./workouts.js";

const { id } = workoutParams.shape;
const time = z.iso.datetime();
const count = z.int().nonnegative();
/**
 * App chỉ xem trạng thái gói (ADR 0004): không có giá, cách mua hay thông tin thanh toán. `endAt` là hạn dùng khi còn hiệu lực,
 * là ngày kết thúc khi đã hết, null khi chưa có.
 */
const subscription = z.strictObject({
  id, name: z.string(), billingCycle: z.enum(["trial", "month", "year"]),
  state: z.enum(["active", "expired", "cancelled", "replaced"]), endAt: time.nullable(),
});
export const packagesResponse = successEnvelope(z.strictObject({
  training: z.array(z.strictObject({
    id, name: z.string(), coachName: z.string().nullable(), state: z.enum(["pending", "active", "finished", "cancelled"]),
    sessions: count.nullable(), totalSessions: count.nullable(), createdAt: time, endAt: time.nullable(),
  })).max(50),
  fitness: z.array(subscription).max(50),
  coach: z.array(subscription.extend({ maxClients: count, f1: z.boolean() })).max(50),
}));

export type Packages = z.infer<typeof packagesResponse>["data"];
export type TrainingPackage = Packages["training"][number];
export type SubscriptionPackage = Packages["fitness"][number] | Packages["coach"][number];
