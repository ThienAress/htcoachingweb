import User from "../models/User.js";
import { errorHandler } from "../middlewares/errorHandler.js";
import { recordCheckin, editCheckin, removeCheckin } from "../services/checkin.service.js";
import { listCheckins } from "../services/checkinQueries.service.js";
import { getCustomerTraining } from "../services/customerTraining.service.js";
import { safeLog } from "../utils/safeLogger.js";
import { publicErrorMessage } from "../utils/errorMessages.js";
import { sendApiError } from "../utils/sendApiError.js";

export const createCheckin = async (req, res) => {
  try {
    const { checkin, idempotentReplay } = await recordCheckin(req.user, req.body);
    if (idempotentReplay) {
      return res.json({
        success: true,
        data: checkin,
        idempotentReplay: true,
        message: "Check-in đã được xử lý trước đó",
      });
    }
    res.json({ success: true, data: checkin, message: "Check-in thành công" });
  } catch (err) {
    if (err.code === "CHECKIN_TIME_INVALID") return sendApiError(res, err, "checkin.request_failed");
    // Web dùng chung một thông báo khi sai phân công, chưa duyệt hoặc hết buổi.
    if (err.code === "CHECKIN_ORDER_FORBIDDEN" || err.code === "CHECKIN_ORDER_UNAVAILABLE") {
      return res.status(400).json({
        success: false,
        message: "Đơn hàng chưa được xác nhận hoặc đã hết buổi tập vui lòng liên hệ Admin",
      });
    }
    safeLog.error("checkin.create_failed", new Error("Check-in failed"));
    res.status(500).json({ success: false, message: "Lỗi checkin" });
  }
};

export const updateCheckin = async (req, res) => {
  try {
    const checkin = await editCheckin(req.user, req.params.id, req.body);
    res.json({ success: true, data: checkin, message: "Cập nhật check-in thành công" });
  } catch (err) {
    if (err.code === "CHECKIN_TIME_INVALID") return sendApiError(res, err, "checkin.request_failed");
    if (err.expose && [403, 404].includes(err.status)) {
      return res.status(err.status).json({ success: false, message: publicErrorMessage(err, "Lỗi update") });
    }
    safeLog.error("checkin.update_failed", new Error("Check-in update failed"));
    res.status(500).json({ success: false, message: "Lỗi update" });
  }
};

export const deleteCheckin = async (req, res) => {
  try {
    const { refunded } = await removeCheckin(req.user, req.params.id, { platform: "web" });
    res.json({
      success: true,
      ...(refunded ? {} : { refunded: false }),
      message: refunded
        ? "Đã xóa và hoàn lại buổi tập"
        : "Đã xóa check-in. Gói đang đủ số buổi nên không cộng thêm.",
    });
  } catch (err) {
    if (err.expose && err.status === 404) return res.status(404).json({ message: "Không tìm thấy checkin" });
    safeLog.error("checkin.delete_failed", new Error("Check-in deletion failed"));
    res.status(500).json({ message: "Lỗi xóa checkin" });
  }
};

export const getCheckins = async (req, res) => {
  try {
    const { checkins, pagination } = await listCheckins(req.user, req.query);
    res.json({ success: true, data: checkins, pagination });
  } catch (err) {
    return errorHandler(err, req, res);
  }
};

// GET MY
export const getMyCheckins = async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select("_id name email avatar")
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const { orders, checkins } = await getCustomerTraining(req.user.id);
    res.json({
      success: true,
      data: {
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          avatar: user.avatar,
        },
        checkins,
        orders,
      },
    });
  } catch (err) {
    res.status(500).json({ message: "Lỗi lấy dữ liệu" });
  }
};
