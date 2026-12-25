import { isDeepStrictEqual } from "node:util";
import AuditLog from "../models/AuditLog.js";
import AuthIdentity from "../models/AuthIdentity.js";
import AuthSession from "../models/AuthSession.js";
import Order from "../models/Order.js";
import Wallet from "../models/Wallet.js";
import { safeLog } from "../utils/safeLogger.js";
import { ACCOUNT_DELETION_RETAINED_COLLECTIONS, deleteAccountData } from "./accountDeletion.service.js";
import { revokeAppleToken } from "./appleToken.service.js";
import { activeSessions } from "./authSessionDevices.service.js";
import { getActiveFitnessPlusSubscription } from "./fitnessPlusSubscription.service.js";

const RECENT_LOGIN_MS = 10 * 60 * 1000;
const retainedLabels = {
  orders: "Đơn hàng",
  contracts: "Hợp đồng",
  depositRequests: "Yêu cầu nạp tiền",
  wallets: "Hồ sơ ví",
  walletTransactions: "Giao dịch ví",
  incomingBankTransactions: "Giao dịch ngân hàng",
  fitnessSubscriptions: "Hồ sơ gói HT Fitness+",
  trainerSubscriptions: "Hồ sơ gói dành cho huấn luyện viên",
  auditLogs: "Nhật ký kiểm tra",
  trainerTransfers: "Lịch sử chuyển huấn luyện viên",
};

const reject = (status, code, message) => {
  throw Object.assign(new Error(message), { status, code, expose: true });
};

const checkRole = role => {
  if (role !== "user") {
    reject(403, "ACCOUNT_DELETION_NOT_SELF_SERVICE", "Vui lòng liên hệ quản trị viên để xóa tài khoản này.");
  }
};

const recentLogin = async (userId, sessionId, session) => {
  if (!sessionId) return false;
  const now = new Date();
  const active = await AuthSession.exists({
    _id: sessionId, ...activeSessions(userId, now),
    authenticatedAt: { $gte: new Date(now.getTime() - RECENT_LOGIN_MS), $lte: now },
  }).session(session);
  return Boolean(active);
};

const readLosses = async (userId, session = null) => {
  const wallet = await Wallet.findOne({ userId }).select("balance").session(session).lean();
  const orders = await Order.find({ userId, status: "approved", sessions: { $gt: 0 } })
    .select("-_id package sessions").sort({ createdAt: -1, _id: -1 }).session(session).lean();
  const subscription = await getActiveFitnessPlusSubscription(userId, new Date(), session);
  return {
    walletBalance: wallet?.balance ?? 0,
    packages: orders.map(order => ({ package: order.package ?? "Gói tập", sessions: order.sessions })),
    fitnessPlus: subscription ? { planTitle: subscription.planTitle, endDate: subscription.endDate.toISOString() } : null,
  };
};

export const previewAccountDeletion = async ({ user, sessionId }) => {
  checkRole(user.role);
  const losses = await readLosses(user.id);
  return {
    ...losses,
    deletedGroups: [
      "Hồ sơ cá nhân, liên kết đăng nhập và phiên trên mọi thiết bị",
      "Lịch tập, điểm danh, giáo án, dữ liệu sức khoẻ và dinh dưỡng",
      "Hồ sơ đánh giá đã liên kết và ảnh, video huấn luyện thuộc diện xóa",
      "Hội thoại, ghi nhớ của trợ lý, thông báo và tuỳ chọn nhận tin",
    ],
    retainedGroups: ACCOUNT_DELETION_RETAINED_COLLECTIONS.map(key => retainedLabels[key]),
    requiresRecentLogin: !(await recentLogin(user.id, sessionId, null)),
  };
};

const revokeAfterCommit = async (identity, options) => {
  try {
    if (await revokeAppleToken(identity, options)) return;
  } catch {
    // Không ghi ngoại lệ, nội dung phản hồi hay thông tin định danh của Apple.
  }
  safeLog.warn("apple_revocation_failed", "Chưa thu hồi được liên kết Apple sau khi xoá tài khoản.");
  try {
    await AuditLog.create({
      actorId: identity.userId, actorRole: "user", targetType: "user", targetId: identity.userId,
      action: "apple_revocation_failed", outcome: "failed",
    });
  } catch {
    safeLog.warn("account_deletion.audit_failed", "Chưa lưu được kết quả thu hồi.");
  }
};

export const deleteOwnAccount = async ({ user, sessionId, acknowledgedLosses, seenLosses }, options) => {
  checkRole(user.role);
  const userId = user.id;
  let apple;
  const result = await deleteAccountData({
    userId, actorId: userId, actorRole: "user",
    beforeDelete: async ({ role, session }) => {
      checkRole(role);
      if (!(await recentLogin(userId, sessionId, session))) {
        reject(403, "REAUTH_REQUIRED", "Vui lòng đăng nhập lại rồi xác nhận xóa tài khoản trong vòng 10 phút.");
      }
      const losses = await readLosses(userId, session);
      const { walletBalance, packages, fitnessPlus } = losses;
      if (seenLosses && !isDeepStrictEqual(losses, seenLosses)) {
        reject(409, "DELETION_LOSS_NOT_ACKNOWLEDGED", "Số dư, buổi tập hoặc gói của bạn vừa thay đổi. Hãy xem lại rồi xác nhận.");
      }
      if ((walletBalance > 0 || packages.length || fitnessPlus) && acknowledgedLosses !== true) {
        reject(409, "DELETION_LOSS_NOT_ACKNOWLEDGED", "Hãy xem lại và xác nhận mất quyền sử dụng số dư, buổi tập và gói còn hạn.");
      }
      // Đọc bản mã trong cùng ảnh chụp dữ liệu với bước xoá. Không gọi nhà cung cấp
      // trong callback mà MongoDB có thể thử lại khi xung đột ghi.
      apple = await AuthIdentity.findOne({
        userId, provider: "apple", status: "active", appleRefreshToken: { $ne: null },
      }).select("userId provider subject +appleRefreshToken").session(session).lean();
    },
  });
  if (!result) reject(401, "SESSION_INVALID", "Phiên đã kết thúc. Vui lòng đăng nhập lại.");
  if (apple) await revokeAfterCommit(apple, options);
  return { deleted: true };
};
