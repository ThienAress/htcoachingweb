import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { syncMealPhotos } from "./mealPhoto.service.js";
import { processAccountDeletionMediaJobs } from "./accountDeletionMedia.service.js";
import { matchesStoredMeal, mergeSavedMeal } from "./dailyJournalMeal.service.js";
import DailyJournal from "../models/DailyJournal.js";
import { incrementMetric } from "../observability/metrics.js";
import {
  assertJournalEditWindow,
  assertJournalWritesEnabled,
  journalError,
  resolveJournalWriteAccess,
} from "./dailyJournalAccess.service.js";
import { toDailyJournalDto } from "./dailyJournalDto.service.js";
import {
  createJournalRevision,
  findJournalReplay,
  revisionAfterMeals,
} from "./dailyJournalCommand.service.js";
import {
  buildJournalChanges,
  journalFingerprint,
  normalizeJournalPatch,
} from "./dailyJournalPatch.service.js";
import {
  buildNutritionSubmissionFields,
  canonicalizeNutritionFields,
} from "./dailyJournalNutrition.service.js";
import {
  canonicalizeHabitCompletions,
} from "./dailyJournalHabit.service.js";
import { withNotificationTransaction } from "./inAppNotification.service.js";
import { getMissingDailyJournalFieldKeys } from "./coachingSubmissionCompleteness.service.js";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const assertCommandInput = ({ expectedRevision, requestId }) => {
  if (!Number.isInteger(expectedRevision) || expectedRevision < 0) {
    throw journalError(
      400,
      "expectedRevision không hợp lệ",
      "INVALID_REVISION",
    );
  }
  if (!UUID_PATTERN.test(String(requestId || ""))) {
    throw journalError(
      400,
      "requestId không hợp lệ",
      "INVALID_REQUEST_ID",
    );
  }
};

const resolveJournalCommandAccess = async ({ actor, action, session = null }) => {
  const assignment = await resolveJournalWriteAccess({
    clientId: actor.id,
    clientRole: actor.role,
    session,
  });
  if (assignment.mode === "self_managed" && action !== "update") {
    throw journalError(
      403,
      "HT Fitness+ tự quản lý chỉ lưu dữ liệu cá nhân, không gửi báo cáo cho HLV",
      "SELF_MANAGED_JOURNAL_ACTION_FORBIDDEN",
    );
  }
  return assignment;
};

const applyCommand = async ({
  actor,
  dateKey,
  expectedRevision,
  requestId,
  patch,
  singleEntry = false,
  partialJournal = false,
  photoId,
  action,
  reason = "",
  now = new Date(),
}) => {
  assertJournalWritesEnabled();
  if (!singleEntry) assertJournalEditWindow(dateKey, now);
  assertCommandInput({ expectedRevision, requestId });
  const providedReason = String(reason || "").trim();
  const normalizedReason =
    action === "correction" && !providedReason
      ? "Khách hàng cập nhật nhật ký"
      : providedReason;
  if (normalizedReason.length > 500) {
    throw journalError(400, "Lý do quá dài", "INVALID_REASON");
  }

  const patchFields =
    (action === "submit" || action === "nutrition_submit") &&
    patch === undefined
      ? {}
      : normalizeJournalPatch(patch);
  const payloadFingerprint = journalFingerprint({
    action,
    dateKey,
    expectedRevision,
    patchFields,
    ...(singleEntry ? { singleEntry, photoId } : {}),
    ...(partialJournal ? { partialJournal } : {}),
    reason: normalizedReason,
  });
  await resolveJournalCommandAccess({ actor, action });
  const prior = await findJournalReplay({
    actorId: actor.id,
    requestId,
    action,
    payloadFingerprint,
  });
  if (prior) {
    return {
      data: toDailyJournalDto(prior.journal),
      idempotentReplay: true,
    };
  }

  const session = await mongoose.startSession();
  let result;
  let didSave = false;
  let removedPhotos = 0;
  try {
    await withNotificationTransaction(session, async notify => {
      removedPhotos = 0;
      didSave = false;
      const replay = await findJournalReplay({
        actorId: actor.id,
        requestId,
        action,
        payloadFingerprint,
        session,
      });
      const assignment = await resolveJournalCommandAccess({
        actor,
        action,
        session,
      });
      if (replay) {
        result = replay;
        return;
      }
      const journal = await DailyJournal.findOne({
        clientId: actor.id,
        dateKey,
      }).session(session);
      if (
        !journal &&
        (action === "correction" ||
          action === "nutrition_submit" ||
          (action === "submit" && Object.keys(patchFields).length === 0))
      ) {
        throw journalError(
          404,
          "Chưa có nhật ký để thực hiện thao tác",
          "JOURNAL_NOT_FOUND",
        );
      }
      if (singleEntry) {
        const [incoming] = patchFields["nutrition.entries"];
        const existing = journal?.nutrition?.entries.find(item => item.entryId === incoming.entryId);
        if (matchesStoredMeal(existing, incoming, photoId)) {
          result = { journal, idempotentReplay: true };
          return;
        }
        assertJournalEditWindow(dateKey, now);
      }
      let revision = singleEntry ? journal?.revision ?? 0 : expectedRevision;
      if (partialJournal) revision = await revisionAfterMeals(journal, expectedRevision, session);
      if (journal && journal.revision !== revision) {
        incrementMetric("daily_journal.revision_conflicts");
        throw journalError(
          409,
          "Nhật ký đã thay đổi, vui lòng tải bản mới",
          "STALE_REVISION",
        );
      }
      if (!journal && revision !== 0) {
        incrementMetric("daily_journal.revision_conflicts");
        throw journalError(
          409,
          "Nhật ký chưa tồn tại ở revision yêu cầu",
          "STALE_REVISION",
        );
      }
      const nutritionPatch = Object.keys(patchFields).some((path) =>
        path.startsWith("nutrition."),
      );
      const nutritionOnlyPatch =
        Object.keys(patchFields).length > 0 &&
        Object.keys(patchFields).every((path) => path.startsWith("nutrition."));
      const convertsToSelfManaged =
        assignment.mode === "self_managed" && action === "update";
      if (
        journal?.nutrition?.submittedAt &&
        (nutritionPatch || action === "nutrition_submit") &&
        !convertsToSelfManaged
      ) {
        throw journalError(
          409,
          "Báo cáo dinh dưỡng đã gửi cho HLV và không thể chỉnh sửa",
          "NUTRITION_ALREADY_SUBMITTED",
        );
      }
      if (
        journal?.status === "submitted" &&
        action === "update" &&
        !nutritionOnlyPatch &&
        !convertsToSelfManaged
      ) {
        throw journalError(
          409,
          "Nhật ký đã submit, hãy dùng correction có lý do",
          "JOURNAL_SUBMITTED",
        );
      }
      if (action === "correction" && journal?.status !== "submitted") {
        throw journalError(
          409,
          "Chỉ có thể chỉnh sửa nhật ký đã gửi",
          "JOURNAL_NOT_SUBMITTED",
        );
      }
      if (action === "correction" && (journal?.correctionCount || 0) >= 1) {
        throw journalError(
          409,
          "Nhật ký này đã dùng lượt cập nhật sau khi gửi",
          "JOURNAL_CORRECTION_LIMIT_REACHED",
        );
      }
      if (action === "submit" && journal?.status === "submitted") {
        throw journalError(
          409,
          "Nhật ký đã được submit",
          "JOURNAL_ALREADY_SUBMITTED",
        );
      }

      const base =
        journal ||
        new DailyJournal({
          clientId: actor.id,
          trainerIdAtCreation: assignment.trainerId,
          dateKey,
        });
      const commandFields =
        action === "nutrition_submit"
          ? buildNutritionSubmissionFields({ journal, now })
          : {
              ...patchFields,
              ...(convertsToSelfManaged ? { "notes.shared": "" } : {}),
              ...(convertsToSelfManaged && journal?.status === "submitted"
                ? {
                    status: "draft",
                    submittedAt: null,
                    correctionCount: 0,
                  }
                : {}),
              ...(convertsToSelfManaged && journal?.nutrition?.submittedAt
                ? { "nutrition.submittedAt": null }
                : {}),
              ...(action === "submit"
                ? { status: "submitted", submittedAt: now }
                : {}),
            };
      const nutritionFields = await canonicalizeNutritionFields({
        clientId: actor.id,
        journal,
        setFields: commandFields,
        session,
        now,
      });
      if (singleEntry) {
        nutritionFields["nutrition.entries"] = mergeSavedMeal(
          journal?.nutrition?.entries || [],
          nutritionFields["nutrition.entries"][0],
          photoId,
        );
      }
      let setFields = await canonicalizeHabitCompletions({
        mergeFor: partialJournal ? assignment.mode : null,
        clientId: actor.id,
        dateKey,
        journal,
        setFields: nutritionFields,
        session,
        now,
      });
      if (
        action === "correction" &&
        buildJournalChanges(base, setFields).length === 0
      ) {
        throw journalError(
          400,
          "Hãy thay đổi ít nhất một mục trước khi gửi cập nhật",
          "EMPTY_DAILY_JOURNAL_CORRECTION",
        );
      }
      if (action === "correction") {
        setFields = {
          ...setFields,
          correctionCount: (journal.correctionCount || 0) + 1,
        };
      }
      const changes = buildJournalChanges(base, setFields);
      if (changes.length === 0) {
        result = { journal: base, idempotentReplay: false };
        return;
      }

      const entriesToSync = action === "nutrition_submit"
        ? journal.nutrition.entries
        : setFields["nutrition.entries"];
      if (entriesToSync) {
        removedPhotos = await syncMealPhotos({
          userId: actor.id, dateKey, before: journal?.nutrition?.entries || [],
          after: entriesToSync, session,
        });
      }
      let updated;
      let revisionAction = action;
      if (!journal) {
        for (const [path, value] of Object.entries(setFields)) {
          base.set(path, value);
        }
        base.revision = 1;
        updated = await base.save({ session });
        revisionAction = action === "update" ? "create" : action;
      } else {
        const updateFilter = { _id: journal._id, revision };
        if (action === "correction") {
          updateFilter.$or = [
            { correctionCount: { $exists: false } },
            { correctionCount: { $lt: 1 } },
          ];
        }
        updated = await DailyJournal.findOneAndUpdate(
          updateFilter,
          { $set: setFields, $inc: { revision: 1 } },
          {
            returnDocument: "after",
            runValidators: true,
            session,
          },
        );
        if (!updated) {
          incrementMetric("daily_journal.revision_conflicts");
          throw journalError(
            409,
            "Nhật ký đã thay đổi, vui lòng tải bản mới",
            "STALE_REVISION",
          );
        }
      }
      await createJournalRevision({
        journal: updated,
        actor,
        action: revisionAction,
        reason: normalizedReason,
        requestId,
        payloadFingerprint,
        changes,
        session,
      });
      if (
        assignment.mode === "coaching" &&
        (action === "submit" ||
          action === "correction" ||
          action === "nutrition_submit")
      ) {
        await notify({
          recipientId: assignment.trainerId,
          actorId: actor.id,
          clientId: actor.id,
          type:
            action === "submit"
              ? "journal_submitted"
              : action === "nutrition_submit"
                ? "nutrition_submitted"
                : "journal_corrected",
          targetType: "daily_journal",
          targetId: updated._id,
          clientName: assignment.clientName,
          contextDateKey: dateKey,
          missingFields:
            action === "nutrition_submit"
              ? []
              : getMissingDailyJournalFieldKeys(updated),
          dedupeKey:
            "daily-journal:" + action + ":" +
            updated._id +
            ":" +
            updated.revision,
          session,
        });
      }
      didSave = true;
      result = { journal: updated, idempotentReplay: false };
    });
  } catch (error) {
    if (error?.code === 11000) {
      await resolveJournalCommandAccess({ actor, action });
      const replay = await findJournalReplay({
        actorId: actor.id,
        requestId,
        action,
        payloadFingerprint,
      });
      if (replay) result = replay;
      else {
        incrementMetric("daily_journal.revision_conflicts");
        throw journalError(
          409,
          "Nhật ký đã thay đổi, vui lòng tải bản mới",
          "STALE_REVISION",
        );
      }
    } else {
      throw error;
    }
  } finally {
    await session.endSession();
  }
  if (removedPhotos && didSave) {
    // Đã ghi hàng đợi bền vững. Job định kỳ sẽ thử lại nếu tác vụ tức thời gặp lỗi.
    const cleanup = processAccountDeletionMediaJobs({
      targetUserId: actor.id, imagesOnly: true, batchSize: removedPhotos,
    }).catch(() => incrementMetric("daily_journal.media_cleanup_deferred"));
    let timer;
    try {
      await Promise.race([cleanup, new Promise(resolve => { timer = setTimeout(resolve, 750); })]);
    } finally {
      clearTimeout(timer);
    }
  }
  if (didSave) incrementMetric("daily_journal.saves");
  return {
    data: toDailyJournalDto(result.journal),
    idempotentReplay: Boolean(result.idempotentReplay),
  };
};

export const saveDailyJournal = (input) =>
  applyCommand({ ...input, action: "update" });

export const upsertDailyMeal = async ({ actor, dateKey, entryId, input }) => {
  const { actualTotals: _ignored, photoId, ...fields } = input;
  const command = {
    actor, dateKey, singleEntry: true, photoId, requestId: randomUUID(), expectedRevision: 0,
    patch: { nutrition: { entries: [{ ...fields, entryId }] } },
  };
  // Khi hai máy cùng tạo nhật ký đầu ngày, đọc lại bản vừa thắng chỉ mục duy nhất.
  for (let attempt = 0; ; attempt++) {
    try {
      return await saveDailyJournal(command);
    } catch (error) {
      if (error.codeName !== "STALE_REVISION" || attempt >= 2) throw error;
    }
  }
};

export const submitDailyJournal = (input) =>
  applyCommand({ ...input, action: "submit" });

export const correctDailyJournal = (input) =>
  applyCommand({ ...input, action: "correction" });

export const submitDailyJournalNutrition = (input) =>
  applyCommand({ ...input, action: "nutrition_submit" });
