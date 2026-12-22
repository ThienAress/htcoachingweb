import AuditLog from "../models/AuditLog.js";
import DailyJournal from "../models/DailyJournal.js";
import InAppNotification from "../models/InAppNotification.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import { journalError } from "./dailyJournalAccess.service.js";
import { toNutritionDto } from "./dailyJournalDto.service.js";
import { assertEffectiveCoachAccess, effectiveCoachOrderFilter, isCoachAssignmentError } from "./effectiveCoach.service.js";
import { resolveEffectiveCoachRecipients } from "./effectiveCoachRecipients.service.js";
import { markNotificationRead } from "./inAppNotification.service.js";

const missing = () => journalError(404, "Không tìm thấy báo cáo bữa ăn.", "COACH_MEAL_NOT_FOUND");
const active = { status: "approved", sessions: { $gt: 0 } };
const submitted = { "nutrition.submittedAt": { $type: "date" }, "nutrition.entries.status": "eaten" };
const headerFields = "clientId dateKey nutrition.submittedAt nutrition.entries.status " +
  "nutrition.entries.mode nutrition.entries.mealName nutrition.entries.labelSnapshot";
const detailFields = headerFields + " nutrition.entries.description nutrition.entries.actualFoods " +
  "nutrition.entries.actualTotals nutrition.entries.photoId";

// Giới hạn như danh sách khách của web. Lấy lại tất cả đơn đang hiệu lực của từng
// khách theo lô để phát hiện cả đơn xung đột nằm ngoài trang hay thuộc HLV khác.
export async function clientNames(actor, clientId) {
  const admin = actor.role === "admin";
  const scope = admin ? {} : await effectiveCoachOrderFilter({ trainerId: actor.id });
  const orders = await Order.find({ ...active, ...scope, ...(clientId ? { userId: clientId } : {}) })
    .select("userId").sort({ updatedAt: -1, _id: -1 }).limit(1000).lean();
  const ids = orders.map(order => order.userId).filter(id => id && String(id) !== String(actor.id));
  let clients = ids;
  if (!admin) {
    const { eligibleRecipientIds } = await resolveEffectiveCoachRecipients({ recipientIds: ids, trainerId: actor.id });
    clients = [...eligibleRecipientIds];
  }
  const users = await User.find({ _id: { $in: clients } }).select("name").lean();
  return new Map(users.map(user => [String(user._id), user.name]));
}

async function notifications(actor, reports) {
  if (!reports.length) return new Map();
  const items = await InAppNotification.find({
    recipientId: actor.id, type: "nutrition_submitted", targetType: "daily_journal",
    $or: reports.map(({ _id, clientId }) => ({ targetId: _id, clientId })),
  }).select("targetId readAt").sort({ createdAt: 1, _id: 1 }).lean();
  return new Map(items.map(item => [String(item.targetId), item]));
}

async function auditAdmin(actor, reports) {
  if (actor.role !== "admin" || !reports.length) return;
  await AuditLog.insertMany(reports.map(report => ({
    actorId: actor.id, actorRole: "admin", action: "read_daily_journal",
    targetType: "daily_journal", targetId: report._id, metadata: {},
  })));
}

const nameOf = entry => entry.mealName || entry.labelSnapshot || "Bữa ăn";
const eaten = entry => entry.status === "eaten";

export function coachClientName(name) {
  const label = name?.trim();
  const hasContact = label && (label.includes("@") || label.replace(/\D/g, "").length >= 8);
  return label && !hasContact ? label : "Khách hàng";
}

function summary(report, name, notice, nutrition = toNutritionDto(report.nutrition)) {
  const clientName = coachClientName(name);
  return {
    id: String(report._id), clientId: String(report.clientId), clientName,
    dateKey: report.dateKey, submittedAt: report.nutrition.submittedAt.toISOString(),
    meals: nutrition.entries.filter(eaten).map(nameOf),
    isRead: notice ? Boolean(notice.readAt) : null,
  };
}

export async function listCoachMeals(actor, input) {
  const page = Number(input.page ?? 1);
  const limit = Number(input.limit ?? 20);
  const names = await clientNames(actor, input.clientId);
  if (!names.size) return { page, limit, total: 0, items: [] };
  const filter = {
    ...submitted, clientId: { $in: [...names.keys()] }, ...(input.dateKey ? { dateKey: input.dateKey } : {}),
  };
  const [reports, total] = await Promise.all([
    DailyJournal.find(filter).select(headerFields).sort({ dateKey: -1, "nutrition.submittedAt": -1, _id: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    DailyJournal.countDocuments(filter),
  ]);
  const notices = await notifications(actor, reports);
  await auditAdmin(actor, reports);
  const items = reports.map(report => summary(report, names.get(String(report.clientId)), notices.get(String(report._id))));
  return { page, limit, total, items };
}

// Lấy quyền hiện tại cho từng thao tác. Quyền đọc rộng của admin không cấp
// quyền tham gia luồng nhận xét của một HLV khác.
export async function requireCoachMeal(actor, journalId, { detail = false, comments = false } = {}) {
  const report = await DailyJournal.findOne({ _id: journalId, ...submitted, clientId: { $ne: actor.id } })
    .select(detail ? detailFields : "clientId").lean();
  if (!report) throw missing();
  try {
    await assertEffectiveCoachAccess({ actor, clientId: report.clientId });
    return { report, canReadComments: true };
  } catch (error) {
    if (!isCoachAssignmentError(error) && error.statusCode !== 403) throw error;
    if (actor.role !== "admin" || comments || error.codeName === "COACH_CLIENT_NOT_FOUND") throw missing();
    if (!await Order.exists({ ...active, userId: report.clientId })) throw missing();
    return { report, canReadComments: false };
  }
}

export async function getCoachMeal(actor, journalId) {
  const { report, canReadComments } = await requireCoachMeal(actor, journalId, { detail: true });
  const [client, notices] = await Promise.all([
    User.findById(report.clientId).select("name").lean(),
    notifications(actor, [report]),
  ]);
  if (!client) throw missing();
  await auditAdmin(actor, [report]);
  const nutrition = toNutritionDto(report.nutrition);
  return {
    ...summary(report, client.name, notices.get(String(report._id)), nutrition),
    canReadComments, ...coachNutrition(nutrition),
  };
}

export function coachNutrition(nutrition) {
  const entries = nutrition.entries.filter(eaten).map(entry => {
    const foods = entry.mode === "follow_plan" ? entry.actualFoods.map(food => ({
      label: food.labelSnapshot, amountGrams: food.actualAmountGrams, nutrition: food.nutrition,
    })) : [];
    return {
      name: nameOf(entry), foods, description: foods.length ? "" : entry.description || entry.labelSnapshot || "",
      ...(entry.photoId ? { photoId: entry.photoId } : {}),
    };
  });
  return { entries, dailyTotals: nutrition.dailyTotals };
}

export async function markCoachMealRead(actor, journalId) {
  const { report } = await requireCoachMeal(actor, journalId);
  const notice = (await notifications(actor, [report])).get(String(report._id));
  if (!notice) throw journalError(404, "Không tìm thấy thông báo.", "NOTIFICATION_NOT_FOUND");
  if (!notice.readAt) await markNotificationRead({ recipientId: actor.id, notificationId: notice._id });
  return { isRead: true };
}
