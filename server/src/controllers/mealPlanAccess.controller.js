import { safeLog } from "../utils/safeLogger.js";
import { mealPlanUsage } from "../services/mealPlanUsage.service.js";
import { DEFAULT_ERROR_MESSAGE } from "../utils/errorMessages.js";

// Kiểm tra quyền dùng Meal Plan (miễn phí có giới hạn lượt hay không giới hạn).
export const checkMealPlanAccess = async (req, res) => {
  try {
    const { access, generationCount, maxGenerations, tier } = await mealPlanUsage(req.user);
    return res.json({ success: true, data: { access, generationCount, maxGenerations, tier } });
  } catch (err) {
    safeLog.error("mealplan.access_check_failed", err);
    res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: DEFAULT_ERROR_MESSAGE });
  }
};

// Ghi nhận một lượt tạo thực đơn; chỉ cộng lượt khi còn hạn mức.
export const recordMealPlanGeneration = async (req, res) => {
  try {
    const { access, generationCount, maxGenerations, tier, denied } = await mealPlanUsage(req.user, { spend: true });
    const data = { generationCount, maxGenerations };
    if (denied) return res.status(403).json({ success: false, message: "Đã hết lượt gợi ý miễn phí", data });
    return res.json({ success: true, data: access === "unlimited" ? { ...data, access, tier } : data });
  } catch (err) {
    if (err.code === "USER_NOT_FOUND") return res.status(404).json({ success: false, message: "User không tồn tại" });
    safeLog.error("mealplan.generation_record_failed", err);
    res.status(500).json({ success: false, code: "INTERNAL_ERROR", message: DEFAULT_ERROR_MESSAGE });
  }
};
