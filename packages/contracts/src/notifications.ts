import { z } from "zod";
import { successEnvelope } from "./common.js";

const notificationId = z.string().regex(/^[a-fA-F0-9]{24}$/);
export const notificationParams = z.strictObject({ notificationId });
export const notificationQuery = z.strictObject({
  status: z.enum(["all", "unread"]).optional(),
  page: z.string().regex(/^[1-9][0-9]*$/)
    .refine(value => Number.isSafeInteger(Number(value) * 50)).optional(),
  limit: z.string().regex(/^(?:[1-9]|[1-4][0-9]|50)$/).optional(),
});

const count = z.int().nonnegative();
export const notification = z.strictObject({
  id: notificationId,
  title: z.string().min(1),
  missingFields: z.array(z.string()),
  createdAt: z.iso.datetime(),
  readAt: z.iso.datetime().nullable(),
});
export const notifications = z.strictObject({
  items: z.array(notification).max(50),
  unreadCount: count,
  pagination: z.strictObject({ page: z.int().positive(), limit: z.int().min(1).max(50), total: count }),
});

const switches = {
  inAppEnabled: z.boolean(),
  comments: z.boolean(),
  journal: z.boolean(),
  weekly: z.boolean(),
};
export const notificationPreferencesRequest = z.strictObject({
  ...switches,
  expectedRevision: count,
  morningHealthEmail: z.boolean().optional(),
  checkinEmail: z.boolean().optional(),
});
export const notificationPreferences = z.strictObject({
  ...switches,
  morningHealthEmail: z.boolean(),
  checkinEmail: z.boolean(),
  customerEmailConfigured: z.boolean(),
  emailEligible: z.boolean(),
  revision: count,
});

export const notificationsResponse = successEnvelope(notifications);
export const notificationReadResponse = successEnvelope(notification);
export const notificationsReadAllResponse = successEnvelope(z.strictObject({ updated: count }));
export const notificationPreferencesResponse = successEnvelope(notificationPreferences);
export type NotificationQuery = z.infer<typeof notificationQuery>;
export type Notifications = z.infer<typeof notifications>;
export type NotificationPreferences = z.infer<typeof notificationPreferences>;
export type NotificationPreferencesRequest = z.infer<typeof notificationPreferencesRequest>;
