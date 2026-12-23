import { practiceCenterResponse, practiceEmailResponse } from "@htcoaching/contracts";
import { deliverPracticeCenterScenarioRequest, getPracticeCenterState } from "../../services/practiceCenter.service.js";
import { respond } from "./respond.js";

const actor = req => ({ id: req.user.id, role: req.user.role });
const allowance = ({ limit, remaining, resetAt }) => ({
  limit, remaining, resetAt: resetAt ? new Date(resetAt).toISOString() : null,
});

export const readPracticeCenter = respond(practiceCenterResponse, async req => {
  const { recipient, scenarios, quota } = await getPracticeCenterState({ actor: actor(req) });
  return { recipient, scenarios: scenarios.map(({ key, cost }) => ({ key, cost })), quota: allowance(quota) };
});

export const sendPracticeEmail = respond(practiceEmailResponse, async req => {
  try {
    const { scenario, quota } = await deliverPracticeCenterScenarioRequest({ actor: actor(req), ...req.body });
    return { scenario, quota: allowance(quota) };
  } catch (error) {
    // Dịch vụ email lỗi trả 502 trên web. v1 chỉ chuyển mã lỗi qua 503 để app biết còn thiếu email nào.
    if (error.statusCode === 502) throw Object.assign(new Error("Practice email failed"), { statusCode: 503, code: error.code });
    throw error;
  }
});
