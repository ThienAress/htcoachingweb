import { promptEligibilityResponse, todayParams } from "@htcoaching/contracts";
import api from "../utils/api";
import { validateResponse } from "./validateResponse";

export const getTodayDashboardDay = (dateKey) =>
  api.get("/today-dashboard/day/" + encodeURIComponent(todayParams.shape.dateKey.parse(dateKey)));

export const getTodayProgressPromptEligibility = () =>
  api.get("/today-dashboard/prompt-eligibility").then(validateResponse(promptEligibilityResponse));
