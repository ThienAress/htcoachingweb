import { z } from "zod";
import { successEnvelope } from "./common.js";

const id = z.string().regex(/^[a-f0-9]{24}$/i);
const search = z.string().max(50).optional();
const count = z.int().nonnegative();

export const coachCapabilities = z.strictObject({
  coachMode: z.boolean(),
  customerMode: z.boolean(),
  checkinEnabled: z.boolean(),
  mealScanEnabled: z.boolean().optional(),
  assistantEnabled: z.boolean().optional(),
  mealFeedEnabled: z.boolean().optional(),
  clientsEnabled: z.boolean().optional(),
  f1Enabled: z.boolean().optional(),
  canDelete: z.boolean(),
});
export const coachCapabilitiesResponse = successEnvelope(coachCapabilities);

export const checkinOptionsQuery = z.strictObject({
  search,
  limit: z.string().regex(/^(?:[1-9]|[1-4][0-9]|50)$/).optional(),
});
const checkinOption = z.strictObject({
  id,
  name: z.string(),
  package: z.string(),
  sessions: z.int().positive(),
  checkedInTodayAt: z.iso.datetime().optional(),
});
export const checkinOptionsResponse = successEnvelope(z.array(checkinOption).max(50));

export const checkinParams = z.strictObject({ id });
const fields = {
  time: z.iso.datetime({ offset: true }).optional(),
  muscle: z.string().max(200).regex(/\S/),
  note: z.string().max(2000).optional(),
};
export const checkinCreateRequest = z.strictObject({
  orderId: id,
  clientRequestId: z.uuidv4(),
  ...fields,
});
export const checkinUpdateRequest = z.strictObject(fields).partial().refine(
  value => value.time !== undefined || value.muscle !== undefined || value.note !== undefined,
);

export const checkinHistoryQuery = z.strictObject({
  search,
  page: z.string().regex(/^[1-9][0-9]{0,5}$/).optional(),
  limit: z.string().regex(/^(?:[1-9][0-9]?|100)$/).optional(),
  month: z.string().regex(/^(?:0?[1-9]|1[0-2])$/).optional(),
  year: z.string().regex(/^[1-9][0-9]{3}$/).optional(),
}).refine(({ month, year }) => Boolean(month) === Boolean(year));

const checkin = z.strictObject({
  id,
  name: z.string(),
  package: z.string(),
  time: z.iso.datetime(),
  muscle: z.string(),
  note: z.string(),
  remainingSessions: count,
});
const checkinHistory = z.strictObject({
  items: z.array(checkin).max(100),
  pagination: z.strictObject({
    page: z.int().positive(),
    limit: z.int().min(1).max(100),
    total: count,
    totalPages: count,
  }),
});
export const checkinHistoryResponse = successEnvelope(checkinHistory);
export const checkinCreateResponse = successEnvelope(z.strictObject({
  checkin,
  idempotentReplay: z.boolean(),
}));
export const checkinUpdateResponse = successEnvelope(checkin);
export const checkinDeleteResponse = successEnvelope(z.strictObject({ refundedSessions: z.literal(1) }));

export type CoachCapabilities = z.infer<typeof coachCapabilities>;
export type CheckinOption = z.infer<typeof checkinOption>;
export type CheckinCreateRequest = z.infer<typeof checkinCreateRequest>;
export type CheckinUpdateRequest = z.infer<typeof checkinUpdateRequest>;
export type CoachCheckin = z.infer<typeof checkin>;
export type CheckinHistoryData = z.infer<typeof checkinHistory>;
