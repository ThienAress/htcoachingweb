import mongoose from "mongoose";
import AuditLog from "../models/AuditLog.js";
import DailyJournal from "../models/DailyJournal.js";
import InAppNotification from "../models/InAppNotification.js";
import MealPhoto from "../models/MealPhoto.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import { journalError } from "./dailyJournalAccess.service.js";
import { toNutritionDto } from "./dailyJournalDto.service.js";
import { assertEffectiveCoachAccess, effectiveCoachOrderFilter, isCoachAssignmentError } from "./effectiveCoach.service.js";
import { resolveEffectiveCoachRecipients } from "./effectiveCoachRecipients.service.js";
import { signMealImage } from "./imageMedia.service.js";
import { markNotificationRead } from "./inAppNotification.service.js";
import { safeLog } from "../utils/safeLogger.js";

const missing = () => journalError(404, "Không tìm thấy báo cáo bữa ăn.", "COACH_MEAL_NOT_FOUND");
const active = { status: "approved", sessions: { $gt: 0 } };
const submitted = { "nutrition.submittedAt": { $type: "date" }, "nutrition.entries.status": "eaten" };
const headerFields = "clientId dateKey nutrition.submittedAt nutrition.entries.status " +
  "nutrition.entries.mode nutrition.entries.mealName nutrition.entries.labelSnapshot " +
  "nutrition.entries.entryId nutrition.entries.photoId nutrition.entries.actualTotals";
const detailFields = headerFields + " nutrition.entries.description nutrition.entries.actualFoods " +
  "nutrition.entries.recordedAt nutrition.assignment.totalsSnapshot";

// Giới hạn như danh sách khách của web. Lấy lại tất cả đơn đang hiệu lực của từng
// khách theo lô để phát hiện cả đơn xung đột nằm ngoài trang hay thuộc HLV khác.
export async function coachRoster(actor, clientId) {
  const admin = actor.role === "admin";
  const scope = admin ? {} : await effectiveCoachOrderFilter({ trainerId: actor.id });
  const orders = await Order.find({ ...active, ...scope, ...(clientId ? { userId: clientId } : {}) })
    .select("userId sessions").sort({ updatedAt: -1, _id: -1 }).limit(1000).lean();
  const ids = orders.map(order => order.userId).filter(id => id && String(id) !== String(actor.id));
  let clients = ids;
  if (!admin) {
    const { eligibleRecipientIds } = await resolveEffectiveCoachRecipients({ recipientIds: ids, trainerId: actor.id });
    clients = [...eligibleRecipientIds];
  }
  const users = await User.find({ _id: { $in: clients } }).select("name").lean();
  const sessions = new Map();
  for (const order of orders) {
    const id = String(order.userId);
    sessions.set(id, (sessions.get(id) ?? 0) + order.sessions);
  }
  return users.map(user => ({ id: String(user._id), name: user.name, sessions: sessions.get(String(user._id)) }));
}

export async function clientNames(actor, clientId) {
  return new Map((await coachRoster(actor, clientId)).map(({ id, name }) => [id, name]));
}

const mealNotice = { type: "nutrition_submitted", targetType: "daily_journal" };

async function notifications(actor, reports) {
  if (!reports.length) return new Map();
  const items = await InAppNotification.find({
    recipientId: actor.id, ...mealNotice,
    $or: reports.map(({ _id, clientId }) => ({ targetId: _id, clientId })),
  }).select("targetId readAt").sort({ createdAt: 1, _id: 1 }).lean();
  return new Map(items.map(item => [String(item.targetId), item]));
}

// Khách gửi lại thì có thêm thông báo. Chỉ thông báo mới nhất của mỗi ngày cho biết đã xem hay chưa.
async function unreadReportIds(actor) {
  const latest = await InAppNotification.aggregate([
    { $match: { recipientId: new mongoose.Types.ObjectId(String(actor.id)), ...mealNotice } },
    { $sort: { createdAt: 1, _id: 1 } },
    { $group: { _id: "$targetId", readAt: { $last: "$readAt" } } },
    { $match: { readAt: null } },
  ]);
  return latest.map(item => item._id);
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

// Báo cáo đã qua bước kiểm quyền của danh sách. Ảnh vẫn phải khớp đúng khách, ngày và bữa đã gắn.
async function feedPhotos(reports) {
  const wanted = new Map(reports.map(report => [report, report.nutrition.entries.filter(entry => eaten(entry) && entry.photoId).slice(0, 3)]));
  const ids = [...wanted.values()].flat().map(entry => entry.photoId);
  if (!ids.length) return new Map();
  const photos = await MealPhoto.find({ _id: { $in: ids }, status: "attached", readyAt: { $ne: null } })
    .select("+storageKey").lean();
  const byId = new Map(photos.map(photo => [String(photo._id), photo]));
  const signed = async (report, entry) => {
    const photo = byId.get(String(entry.photoId));
    if (!photo || String(photo.userId) !== String(report.clientId) || photo.dateKey !== report.dateKey ||
      photo.entryId !== entry.entryId) return null;
    const { url } = await signMealImage(photo.storageKey);
    return { id: String(photo._id), name: nameOf(entry), url };
  };
  try {
    return new Map(await Promise.all([...wanted].map(async ([report, entries]) =>
      [report, (await Promise.all(entries.map(entry => signed(report, entry)))).filter(Boolean)])));
  } catch {
    safeLog.warn("coach_meal_photos_unavailable", "Chưa ký được ảnh trong danh sách bữa ăn khách.", { count: ids.length });
    return new Map();
  }
}

function summary(report, name, notice, nutrition) {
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
  if (!names.size) return { page, limit, total: 0, unread: 0, items: [] };
  const all = {
    ...submitted, clientId: { $in: [...names.keys()] }, ...(input.dateKey ? { dateKey: input.dateKey } : {}),
  };
  const unseen = { ...all, _id: { $in: await unreadReportIds(actor) } };
  const filter = input.unread ? unseen : all;
  const [reports, total, unread] = await Promise.all([
    DailyJournal.find(filter).select(headerFields).sort({ dateKey: -1, "nutrition.submittedAt": -1, _id: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    DailyJournal.countDocuments(filter),
    DailyJournal.countDocuments(unseen),
  ]);
  const [notices, photos] = await Promise.all([notifications(actor, reports), feedPhotos(reports)]);
  await auditAdmin(actor, reports);
  const items = reports.map(report => {
    const nutrition = toNutritionDto(report.nutrition);
    return {
      ...summary(report, names.get(String(report.clientId)), notices.get(String(report._id)), nutrition),
      photos: photos.get(report) ?? [], dailyTotals: nutrition.dailyTotals,
    };
  });
  return { page, limit, total, unread, items };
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
      recordedAt: entry.recordedAt, calories: entry.actualTotals?.calories ?? null,
    };
  });
  return { entries, dailyTotals: nutrition.dailyTotals, target: nutrition.assignment?.totalsSnapshot ?? null };
}

export async function markCoachMealRead(actor, journalId) {
  const { report } = await requireCoachMeal(actor, journalId);
  const notice = (await notifications(actor, [report])).get(String(report._id));
  if (!notice) throw journalError(404, "Không tìm thấy thông báo.", "NOTIFICATION_NOT_FOUND");
  if (!notice.readAt) await markNotificationRead({ recipientId: actor.id, notificationId: notice._id });
  return { isRead: true };
}
