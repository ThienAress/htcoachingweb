import { f1SummaryResponse } from "@htcoaching/contracts";
import { findLatestF1Assessment } from "../../services/f1Assessment.service.js";
import { ownedF1Customer } from "../../services/f1Customers.service.js";
import { findLatestF1Intake } from "../../services/f1Intake.service.js";
import { readPhaseChain } from "../../services/f1PhaseReview.service.js";
import { savedForm } from "./f1Assessments.v1.controller.js";
import { surveySections } from "./f1Customers.v1.controller.js";
import { reviewDto } from "./f1PhaseReviews.v1.controller.js";
import { stageDto } from "./f1Predictions.v1.controller.js";
import { respond } from "./respond.js";

const measures = ["heightCm", "weightKg", "bmi", "bodyFatPercent", "waistCm", "hipCm", "restingHeartRate"];
const number = value => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);
const bodyOf = source => Object.fromEntries(measures.map(key => [key, number(source?.[key])]));

function firstStage({ prediction }, intake) {
  const plan = prediction?.phaseRoadmap?.find(item => item.phaseKey);
  const designed = prediction?.planSource === "trainer";
  const { baseline, phaseCheckpoints } = prediction?.outcomeTable ?? {};
  return {
    order: 1, designed, plan: plan ? stageDto(plan, 0, { designed, baseline, checkpoint: phaseCheckpoints?.[0] }) : null,
    body: bodyOf(intake?.bodyMetrics), profile: intake ? surveySections(intake) : null,
  };
}

export const readSummary = respond(f1SummaryResponse, async req => {
  const customer = await ownedF1Customer(req.params.id, req.coach.id);
  const [intake, assessment, chain] = await Promise.all([
    findLatestF1Intake(customer._id).lean(), findLatestF1Assessment(customer._id), readPhaseChain(customer),
  ]);
  const reviews = chain.reviews ?? [];
  const results = new Map(reviews.map(review => [review.stageOrder, reviewDto(review)]));
  // Giai đoạn kế tiếp chỉ mở khi HLV đã xác nhận mục tiêu, giống các thẻ giai đoạn trên web.
  const later = reviews.filter(({ profileConfirmedAt }) => profileConfirmedAt).map(({ stageOrder, actual, profile }) => {
    const { next } = results.get(stageOrder);
    return {
      order: stageOrder + 1, designed: next?.designed ?? false, plan: next?.stage ?? null,
      body: bodyOf({ heightCm: intake?.bodyMetrics?.heightCm, ...actual }), profile: profile ? surveySections(profile) : null,
    };
  });
  const info = intake?.customerInfo;
  return {
    customer: {
      code: customer.code, name: customer.fullName, age: info?.age || customer.age, gender: info?.gender || customer.gender,
      occupation: info?.occupation || customer.occupation || "",
    },
    stages: [firstStage(chain, intake), ...later].map(stage => {
      const { next: _next, ...result } = results.get(stage.order) ?? {};
      return { ...stage, result: result.order ? result : null };
    }),
    assessment: savedForm(assessment),
  };
});
