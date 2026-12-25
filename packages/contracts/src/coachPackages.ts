import { z } from "zod";
import { successEnvelope } from "./common.js";
import { workoutParams } from "./workouts.js";

const { id } = workoutParams.shape;
const time = z.iso.datetime();
const count = z.int().nonnegative();

/** Đúng bảy tên gói mà trang đơn hàng trên web đang lưu. App đổi sang tên dễ đọc khi hiển thị. */
export const trainingPackageName = z.enum([
  "Trail(Trải nghiệm)", "Cơ Bản(1-1)", "Nâng Cao(1-1)", "Vip(1-1)", "Cơ Bản(Online)", "Nâng Cao(Online)", "Vip(Online)",
]);

const text = (max: number) => z.string().trim().min(1).max(max);
/** Phần HLV sửa được khi gói đang tập, giống trên web. */
export const coachPackageContactRequest = z.strictObject({
  name: text(100),
  phone: z.string().trim().regex(/^(?:(?:\+?84|0)(?:3[2-9]|5[25689]|7[06-9]|8[1-9]|9\d)\d{7})?$/),
  gym: text(200), schedule: text(300), note: z.string().trim().max(2000),
});
export const coachPackageRequest = coachPackageContactRequest.extend({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  package: trainingPackageName, sessions: z.int().min(1).max(10000),
});
/** `updatedAt` là bản HLV đang xem. Gói đang chờ sửa được mọi ô, gói đang tập chỉ sửa phần liên hệ. */
export const coachPackageEditRequest = z.union([
  coachPackageRequest.extend({ updatedAt: time }), coachPackageContactRequest.extend({ updatedAt: time }),
]);

const item = z.strictObject({
  id, name: z.string(), package: z.string(), state: z.enum(["pending", "active", "finished", "cancelled"]),
  sessions: count.nullable(), totalSessions: count.nullable(), createdAt: time, endAt: time.nullable(),
});
/** Danh sách không có email, số điện thoại. Gói đã kết thúc chỉ trả 100 gói gần nhất. */
export const coachPackagesResponse = successEnvelope(z.array(item).max(1100));
export const coachPackageResponse = successEnvelope(item.extend({
  client: z.strictObject({ id, name: z.string() }).nullable(),
  email: z.string(), phone: z.string(), gym: z.string(), schedule: z.string(), note: z.string(), updatedAt: time,
}));

export type CoachPackageRequest = z.infer<typeof coachPackageRequest>;
export type CoachPackageEditRequest = z.infer<typeof coachPackageEditRequest>;
export type CoachPackageItem = z.infer<typeof coachPackagesResponse>["data"][number];
export type CoachPackage = z.infer<typeof coachPackageResponse>["data"];
