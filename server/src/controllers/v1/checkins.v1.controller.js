import {
  coachCapabilitiesResponse, checkinOptionsResponse, checkinCreateResponse,
  checkinUpdateResponse, checkinDeleteResponse, checkinHistoryResponse,
} from "@htcoaching/contracts";
import { isAppCoachClientsEnabled } from "../../config/appCoachClients.js";
import { isAppCheckinEnabled } from "../../config/appCheckin.js";
import { isAppCoachMealFeedEnabled } from "../../config/appCoachMealFeed.js";
import { isTodayPlatformEnabled } from "../../config/todayPlatform.js";
import { canUseAppAssistant } from "../../config/appAiChat.js";
import { canScanMeals } from "../../config/appMealScan.js";
import { editCheckin, recordCheckin, removeCheckin } from "../../services/checkin.service.js";
import { listCheckinOrders, listCheckins } from "../../services/checkinQueries.service.js";
import { hasF1Entitlement } from "../../services/f1Access.service.js";
import { resolveTrainerAccess } from "../../services/trainerAccess.service.js";
import { respond } from "./respond.js";

export const capabilities = respond(coachCapabilitiesResponse, async req => {
  const { user } = req;
  const access = await resolveTrainerAccess(user);
  const clientsEnabled = isAppCoachClientsEnabled(user, access);
  return {
    coachMode: Boolean(access),
    customerMode: user.role === "user",
    checkinEnabled: Boolean(access) && isAppCheckinEnabled(user),
    // Các bản app trước kiểm DTO strict. Chỉ gửi trường mới khi app nhận được chúng.
    ...(req.get("X-App-Meal-Features") === "1" ? {
      mealScanEnabled: canScanMeals(user),
      mealFeedEnabled: Boolean(access) && isTodayPlatformEnabled() && isAppCoachMealFeedEnabled(user),
    } : {}),
    ...(req.get("X-App-Assistant") === "1" ? { assistantEnabled: canUseAppAssistant(user) } : {}),
    ...(req.get("X-App-Coach-Clients") === "1" ? { clientsEnabled } : {}),
    ...(req.get("X-App-F1-Customers") === "1" ? { f1Enabled: clientsEnabled && await hasF1Entitlement(user) } : {}),
    canDelete: access?.isAdmin === true,
  };
});

export const options = respond(checkinOptionsResponse, async req => {
  const orders = await listCheckinOrders(req.user, req.query, { forApp: true });
  return orders.map(order => ({
    id: String(order._id), name: order.name ?? "", package: order.package ?? "", sessions: order.sessions,
    checkedInTodayAt: order.checkedInTodayAt?.toISOString(),
  }));
});

const checkinDto = row => ({
  id: String(row._id),
  name: row.name,
  package: row.package,
  time: row.time.toISOString(),
  muscle: row.muscle,
  note: row.note ?? "",
  remainingSessions: row.remainingSessions,
});

export const create = respond(checkinCreateResponse, async (req, res) => {
  const { checkin, idempotentReplay } = await recordCheckin(req.user, req.body);
  if (!idempotentReplay) res.status(201);
  return { checkin: checkinDto(checkin), idempotentReplay };
});

export const edit = respond(checkinUpdateResponse, async req =>
  checkinDto(await editCheckin(req.user, req.params.id, req.body)));

export const history = respond(checkinHistoryResponse, async req => {
  const { checkins, pagination } = await listCheckins(req.user, req.query, { forApp: true });
  return { items: checkins.map(checkinDto), pagination };
});

export const remove = respond(checkinDeleteResponse, async req => {
  await removeCheckin(req.user, req.params.id, { platform: "app", requireRefund: true });
  return { refundedSessions: 1 };
});
