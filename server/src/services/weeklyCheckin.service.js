import mongoose from "mongoose";
import WeeklyCheckin from "../models/WeeklyCheckin.js";
import { incrementMetric } from "../observability/metrics.js";
import {
  assertWeeklyCheckinEditWindow,
  assertWeeklyCheckinWritesEnabled,
  resolveWeeklyCheckinWriteAccess,
  weeklyCheckinError,
} from "./weeklyCheckinAccess.service.js";
import {
  createWeeklyCheckinRevision,
  findWeeklyCheckinReplay,
} from "./weeklyCheckinCommand.service.js";
import { toWeeklyCheckinDto } from "./weeklyCheckinDto.service.js";
import {
  buildWeeklyCheckinChanges,
  normalizeWeeklyCheckinPatch,
  weeklyCheckinFingerprint,
} from "./weeklyCheckinPatch.service.js";
import { withNotificationTransaction } from "./inAppNotification.service.js";
import { getMissingWeeklyCheckinFieldKeys } from "./coachingSubmissionCompleteness.service.js";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const assertCommandInput = ({ expectedRevision, requestId }) => {
  if (!Number.isInteger(expectedRevision) || expectedRevision < 0) {
    throw weeklyCheckinError(400, "expectedRevision không hợp lệ", "INVALID_REVISION");
  }
  if (!UUID_PATTERN.test(String(requestId || ""))) {
    throw weeklyCheckinError(400, "requestId không hợp lệ", "INVALID_REQUEST_ID");
  }
};

const stale = () =>
  weeklyCheckinError(
    409,
    "Báo cáo tuần đã thay đổi, vui lòng tải bản mới",
    "STALE_WEEKLY_CHECKIN_REVISION",
  );

const replayResult = (result) => ({
  data: toWeeklyCheckinDto(result.checkin),
  idempotentReplay: Boolean(result.idempotentReplay),
});

const resolveWeeklyCommandAccess = async ({ actor, action, session = null }) => {
  const assignment = await resolveWeeklyCheckinWriteAccess({
    clientId: actor.id,
    clientRole: actor.role,
    session,
  });
  if (assignment.mode === "self_managed" && action !== "update") {
    throw weeklyCheckinError(
      403,
      "HT Fitness+ tự quản lý chỉ lưu số đo cá nhân, không gửi báo cáo cho HLV",
      "SELF_MANAGED_WEEKLY_ACTION_FORBIDDEN",
    );
  }
  return assignment;
};

const applyClientCommand = async ({
  actor,
  weekStartDateKey,
  expectedRevision,
  requestId,
  patch,
  action,
  reason = "",
  now = new Date(),
}) => {
  assertWeeklyCheckinWritesEnabled();
  if (actor.role !== "user") {
    throw weeklyCheckinError(
      403,
      "Chỉ khách hàng được sửa báo cáo tuần",
      "CLIENT_ONLY",
    );
  }
  const writeMode = assertWeeklyCheckinEditWindow(weekStartDateKey, now);
  assertCommandInput({ expectedRevision, requestId });
  const normalizedReason = String(reason || "").trim();
  if (action === "correction" && normalizedReason.length < 3) {
    throw weeklyCheckinError(
      400,
      "Lý do cập nhật cần từ 3 đến 500 ký tự",
      "CORRECTION_REASON_REQUIRED",
    );
  }
  if (normalizedReason.length > 500) {
    throw weeklyCheckinError(400, "Lý do quá dài", "INVALID_REASON");
  }
  const patchFields =
    action === "submit" ? {} : normalizeWeeklyCheckinPatch(patch);
  const payloadFingerprint = weeklyCheckinFingerprint({
    action,
    weekStartDateKey,
    expectedRevision,
    patchFields,
    reason: normalizedReason,
  });
  await resolveWeeklyCommandAccess({ actor, action });
  const prior = await findWeeklyCheckinReplay({
    actorId: actor.id,
    requestId,
    action,
    payloadFingerprint,
  });
  if (prior) return replayResult(prior);

  const session = await mongoose.startSession();
  let result;
  let didSave = false;
  try {
    await withNotificationTransaction(session, async notify => {
      const replay = await findWeeklyCheckinReplay({
        actorId: actor.id,
        requestId,
        action,
        payloadFingerprint,
        session,
      });
      const assignment = await resolveWeeklyCommandAccess({
        actor,
        action,
        session,
      });
      if (replay) {
        result = replay;
        return;
      }
      const checkin = await WeeklyCheckin.findOne({
        clientId: actor.id,
        weekStartDateKey,
      }).session(session);
      if (!checkin && action !== "update") {
        throw weeklyCheckinError(404, "Chưa có báo cáo tuần", "CHECKIN_NOT_FOUND");
      }
      if ((checkin && checkin.revision !== expectedRevision) ||
          (!checkin && expectedRevision !== 0)) {
        incrementMetric("weekly_checkin.revision_conflicts");
        throw stale();
      }
      const convertsToSelfManaged =
        assignment.mode === "self_managed" && action === "update";
      if (
        checkin &&
        checkin.status !== "draft" &&
        action === "update" &&
        !convertsToSelfManaged
      ) {
        throw weeklyCheckinError(
          409,
          "Báo cáo tuần đã gửi, hãy dùng chức năng cập nhật có lý do",
          "WEEKLY_CHECKIN_SUBMITTED",
        );
      }
      if (action === "correction" && !["submitted", "reviewed"].includes(checkin.status)) {
        throw weeklyCheckinError(
          409,
          "Chỉ có thể cập nhật báo cáo tuần đã gửi",
          "WEEKLY_CHECKIN_NOT_SUBMITTED",
        );
      }
      if (action === "correction" && writeMode === "historical") {
        throw weeklyCheckinError(
          409,
          "Báo cáo của kỳ đã qua chỉ được gửi một lần và không thể cập nhật",
          "WEEKLY_CHECKIN_HISTORICAL_LOCKED",
        );
      }
      if (action === "correction" && (checkin.correctionCount || 0) >= 1) {
        throw weeklyCheckinError(
          409,
          "Báo cáo tuần này đã dùng lượt cập nhật sau khi gửi",
          "WEEKLY_CHECKIN_CORRECTION_LIMIT_REACHED",
        );
      }
      if (action === "submit" && checkin.status !== "draft") {
        throw weeklyCheckinError(
          409,
          "Báo cáo tuần đã được gửi",
          "WEEKLY_CHECKIN_ALREADY_SUBMITTED",
        );
      }
      const base =
        checkin ||
        new WeeklyCheckin({
          clientId: actor.id,
          trainerIdAtCreation: assignment.trainerId,
          weekStartDateKey,
        });
      if (
        action === "correction" &&
        buildWeeklyCheckinChanges(base, patchFields).length === 0
      ) {
        throw weeklyCheckinError(
          400,
          "Hãy thay đổi ít nhất một số đo trước khi gửi cập nhật",
          "EMPTY_WEEKLY_CHECKIN_CORRECTION",
        );
      }
      const setFields =
        action === "submit"
          ? { status: "submitted", submittedAt: now }
          : {
              ...patchFields,
              ...(convertsToSelfManaged && checkin?.status !== "draft"
                ? {
                    status: "draft",
                    submittedAt: null,
                    trainerReview: null,
                    correctionCount: 0,
                  }
                : {}),
              ...(action === "correction"
                ? { correctionCount: (checkin.correctionCount || 0) + 1 }
                : {}),
            };
      if (action === "correction" && checkin.status === "reviewed") {
        setFields.status = "submitted";
        setFields.trainerReview = null;
      }
      const changes = buildWeeklyCheckinChanges(base, setFields);
      const revisionChanges =
        !checkin && changes.length === 0
          ? [{ path: "status", before: null, after: "draft" }]
          : changes;
      if (checkin && revisionChanges.length === 0) {
        result = { checkin: base, idempotentReplay: false };
        return;
      }
      let updated;
      let revisionAction = action;
      if (!checkin) {
        for (const [path, value] of Object.entries(setFields)) base.set(path, value);
        base.revision = 1;
        updated = await base.save({ session });
        revisionAction = "create";
      } else {
        const updateFilter = { _id: checkin._id, revision: expectedRevision };
        if (action === "correction") {
          updateFilter.$or = [
            { correctionCount: { $exists: false } },
            { correctionCount: { $lt: 1 } },
          ];
        }
        updated = await WeeklyCheckin.findOneAndUpdate(
          updateFilter,
          { $set: setFields, $inc: { revision: 1 } },
          { returnDocument: "after", runValidators: true, session },
        );
        if (!updated) {
          incrementMetric("weekly_checkin.revision_conflicts");
          throw stale();
        }
      }
      await createWeeklyCheckinRevision({
        checkin: updated,
        actor,
        action: revisionAction,
        reason: normalizedReason,
        requestId,
        payloadFingerprint,
        changes: revisionChanges,
        session,
      });
      if (
        assignment.mode === "coaching" &&
        (action === "submit" || action === "correction")
      ) {
        await notify({
          recipientId: assignment.trainerId,
          actorId: actor.id,
          clientId: actor.id,
          type:
            action === "submit"
              ? "weekly_submitted"
              : "weekly_corrected",
          targetType: "weekly_checkin",
          targetId: updated._id,
          clientName: assignment.clientName,
          contextDateKey: weekStartDateKey,
          missingFields: getMissingWeeklyCheckinFieldKeys(updated),
          dedupeKey:
            "weekly-checkin:" +
            action +
            ":" +
            updated._id +
            ":" +
            updated.revision,
          session,
        });
      }
      didSave = true;
      result = { checkin: updated, idempotentReplay: false };
    });
  } catch (error) {
    if (error?.code === 11000) {
      await resolveWeeklyCommandAccess({ actor, action });
      const replay = await findWeeklyCheckinReplay({
        actorId: actor.id,
        requestId,
        action,
        payloadFingerprint,
      });
      if (replay) result = replay;
      else {
        incrementMetric("weekly_checkin.revision_conflicts");
        throw stale();
      }
    } else {
      throw error;
    }
  } finally {
    await session.endSession();
  }
  if (didSave) incrementMetric("weekly_checkin.saves");
  return replayResult(result);
};

export const saveWeeklyCheckin = (input) =>
  applyClientCommand({ ...input, action: "update" });
export const submitWeeklyCheckin = (input) =>
  applyClientCommand({ ...input, action: "submit" });
export const correctWeeklyCheckin = (input) =>
  applyClientCommand({ ...input, action: "correction" });
