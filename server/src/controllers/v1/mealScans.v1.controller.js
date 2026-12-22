import { mealScanQuotaResponse, mealScanResponse } from "@htcoaching/contracts";
import { AI_CREDIT_COSTS } from "../../constants/serviceAccessPolicies.js";
import { AI_CREDIT_SERVICE_KEY, mealScanTrialCost } from "../../middlewares/aiCredits.js";
import { analyzeMealImage } from "../../services/mealScan.service.js";
import { resolveRequestServicePolicy } from "../../services/serviceAccessPolicy.service.js";
import { getServiceUsageQuota } from "../../services/serviceUsageLedger.service.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { safeLog } from "../../utils/safeLogger.js";
import { respond } from "./respond.js";

const available = quota => Math.min(...quota.windows.map(item => item.remaining));

function quotaData(credits, trial, trialCost) {
  const creditCost = AI_CREDIT_COSTS.meal_scan;
  const scans = Math.floor(available(credits) / creditCost);
  const remainingScans = trial ? Math.min(scans, Math.floor(available(trial) / trialCost)) : scans;
  return { credits, trial, creditCost, remainingScans };
}

export const readQuota = respond(mealScanQuotaResponse, async req => {
  const trial = await resolveRequestServicePolicy(req, "meal_scan");
  const pool = await resolveRequestServicePolicy(req, AI_CREDIT_SERVICE_KEY);
  const actor = req.mealScanActor;
  const [credits, trialQuota] = await Promise.all([
    getServiceUsageQuota({ ...pool, actor }),
    trial.policy.mode === "quota" ? getServiceUsageQuota({ ...trial, actor }) : null,
  ]);
  return quotaData(credits, trialQuota, mealScanTrialCost(trial.policy));
});

const macros = ({ calories, protein, carb, fat }) => ({ calories, protein, carb, fat });
const resultDto = result => ({
  mealName: result.mealName,
  imageAssessment: {
    scenario: result.imageAssessment.scenario,
    servingsVisible: result.imageAssessment.servingsVisible,
  },
  total: macros(result.total),
  items: result.items.map(item => ({
    id: item.id, label: item.label, note: item.note, portionGrams: item.portionGrams, ...macros(item),
  })),
  declaredIngredients: result.declaredIngredients.map(item => ({
    name: item.name, grams: item.grams, includedInTotal: item.includedInTotal,
    ...(item.includedInTotal ? macros(item) : {}),
  })),
  disclaimer: result.disclaimer,
  allergyDisclaimer: result.allergyDisclaimer,
});

const errors = {
  MEAL_SCAN_NO_FOOD: "Chưa nhận ra món ăn trong ảnh. Hãy thử chụp rõ phần ăn.",
  MEAL_SCAN_RETAKE_REQUIRED: "Ảnh chưa rõ. Hãy chụp lại ở nơi đủ sáng.",
  MEAL_SCAN_PROVIDER_NOT_CONFIGURED: "Tạm thời chưa thể phân tích ảnh. Vui lòng thử lại sau.",
  MEAL_SCAN_PROVIDER_BUSY: "Quét món ăn đang bận. Vui lòng thử lại sau ít phút.",
  MEAL_SCAN_TIMEOUT: "Phân tích ảnh mất quá nhiều thời gian. Vui lòng thử lại.",
  MEAL_SCAN_INVALID_OUTPUT: "Chưa nhận diện được món ăn. Vui lòng thử lại với ảnh khác.",
};

export const analyze = async (req, res) => {
  try {
    const result = resultDto(await analyzeMealImage(req.mealScanImage));
    const quota = quotaData(req.aiCreditQuota, req.serviceUsageQuota ?? null, req.mealScanTrialCost);
    return res.json(mealScanResponse.parse({ success: true, data: { result, quota } }));
  } catch (error) {
    const code = Object.hasOwn(errors, error?.code) ? error.code : "MEAL_SCAN_FAILED";
    const status = code === "MEAL_SCAN_FAILED" ? 500 : Number(error.status) || 500;
    // Như web, 422 là lượt đã phân tích. Lỗi dịch vụ phải trả lại cả credit lẫn lượt thử.
    if (status >= 500) {
      try {
        await req.refundServiceUsage();
      } catch {
        safeLog.error("meal_scan.quota_refund_failed", new Error("Refund failed"), { code });
      }
    }
    return sendApiError(res, { code, status }, req.v1Operation, {
      fallbackMessage: errors[code] ?? "Chưa thể phân tích ảnh. Vui lòng thử lại.",
    });
  } finally {
    delete req.mealScanImage;
  }
};
