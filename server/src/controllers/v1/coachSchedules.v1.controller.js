import { bookingResponse, busyTimesResponse } from "@htcoaching/contracts";
import { isCoachAssignmentError } from "../../services/effectiveCoach.service.js";
import { bookingDate, trainerBusyTimes } from "../../services/trainingBookingQueries.service.js";
import {
  cancelTrainingOccurrence, createTrainingOccurrence, rescheduleTrainingOccurrence,
} from "../../services/trainingScheduleCommand.service.js";
import { respond } from "./respond.js";

// Màu theo loại bài trên lịch tuần của web.
const colors = {
  Boxing: "#ff5500", Gym: "#3b82f6", Cardio: "#10b981", Yoga: "#8b5cf6", Stretching: "#ec4899",
};
const clientErrors = ["TRAINER_CLIENT_FORBIDDEN", "CLIENT_NOT_FOUND"];
const fail = (status, code) => Object.assign(new Error(), { status, code });

// Buổi của HLV khác và mã không tồn tại trả cùng một lỗi. Lỗi phân công nói theo phía HLV.
function coachError(error) {
  if (["SCHEDULE_FORBIDDEN", "SCHEDULE_NOT_FOUND"].includes(error.codeName)) return fail(404, "SCHEDULE_NOT_FOUND");
  if (clientErrors.includes(error.codeName) || isCoachAssignmentError(error)) return fail(404, "COACH_CLIENT_UNAVAILABLE");
  if (error.codeName === "SCHEDULE_CONFLICT") return fail(409, "COACH_SCHEDULE_CONFLICT");
  return error;
}

function changeSchedule(command, input) {
  return respond(bookingResponse, async (req, res) => {
    if (req.body.clientId?.toLowerCase() === String(req.coach.id)) throw fail(404, "COACH_CLIENT_UNAVAILABLE");
    let result;
    try {
      result = await command({
        actor: req.coach, source: "trainer", scheduleId: req.params.id,
        input: { ...input(req.body), requestId: req.body.clientRequestId.toLowerCase() },
        requestContext: { ipAddress: req.ip, userAgent: req.get("user-agent") },
      });
    } catch (error) {
      throw coachError(error);
    }
    const { schedule, idempotentReplay } = result;
    if (!schedule) throw fail(404, "SCHEDULE_NOT_FOUND");
    if (command === createTrainingOccurrence && !idempotentReplay) res.status(201);
    return { id: String(schedule._id), occurrenceDateKey: bookingDate(schedule), idempotentReplay };
  });
}

const lesson = ({ clientId, occurrenceDateKey, startTime, endTime, exerciseType, notes }) =>
  ({ clientId, occurrenceDateKey, startTime, endTime, exerciseType, notes });

export const busyTimes = respond(busyTimesResponse, async req => {
  const rows = await trainerBusyTimes(req.coach.id, req.query.occurrenceDateKey);
  return rows.map(({ startTime, endTime }) => ({ startTime, endTime }));
});
export const createSchedule = changeSchedule(createTrainingOccurrence, body =>
  ({ ...lesson(body), color: Object.hasOwn(colors, body.exerciseType) ? colors[body.exerciseType] : undefined }));
export const editSchedule = changeSchedule(rescheduleTrainingOccurrence, body =>
  ({ ...lesson(body), revision: body.revision }));
export const cancelSchedule = changeSchedule(cancelTrainingOccurrence, body =>
  ({ revision: body.revision, reason: "Huấn luyện viên hủy lịch" }));
