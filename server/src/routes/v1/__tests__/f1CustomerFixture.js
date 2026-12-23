import F1Assessment from "../../../models/F1Assessment.js";
import F1Customer from "../../../models/F1Customer.js";
import F1Intake from "../../../models/F1Intake.js";
import TrainerSubscription from "../../../models/TrainerSubscription.js";

const metric = (score, level) => ({ score, level, exercises: [{ name: "Wall Push-Up", source: "system", tier: "easy", score, level, sets: 3, reps: 10 }] });
export const subscribe = user => TrainerSubscription.create({
  userId: user.id, planCode: "professional", planTitle: "Chuyên nghiệp", billingCycle: "month", source: "admin_grant", amount: 0,
  startDate: new Date(Date.now() - 60_000), endDate: new Date(Date.now() + 86_400_000), status: "active", isActive: true,
});

/** Khách F1 đã khảo sát và đánh giá, chưa phân tích. */
export async function customerOf(trainer, number) {
  const customer = await F1Customer.create({
    code: "F1-000" + number, fullName: "Trần Bảo Anh", age: 30, gender: "female", status: "assessment_completed", readinessStatus: "caution",
    assignedTrainerId: trainer.id, createdBy: trainer.id,
  });
  const intake = await F1Intake.create({
    customerId: customer._id, version: 1, isLatest: true, isDraft: false, createdBy: trainer.id, bodyMetrics: { restingHeartRate: 88 },
    customerInfo: { fullName: "Trần Bảo Anh", age: 30, gender: "female" },
    healthScreening: { warningSigns: ["chest_pain", "radiating_pain"], injuries: "Trật vai cũ" },
    lifestyleNutrition: { sleepHours: 5, stressLevel: "high", workActivityLevel: "sedentary" },
    trainingProfileGoal: { primaryGoal: "fat_loss", trainingExperience: "beginner" },
    consent: { allowDataStorage: true, allowAiAnalysis: true, version: "f1-v1", consentedAt: new Date() },
    systemFlags: { testPermission: "modified_test", painFlag: "none" },
  });
  const assessment = await F1Assessment.create({
    customerId: customer._id, intakeId: intake._id, createdBy: trainer.id, overallPhysicalLevel: "below_average",
    postureAssessment: { feetAnkles: "normal", knees: "knee_valgus" },
    movementAssessment: { overheadSquat: { anterior: ["knees_move_inward"], lateralNormal: true } },
    strengthAssessment: { upperBodyPush: metric(4.5, "below_average"), upperBodyPull: metric(7, "average"), lowerBody: metric(3, "low"), coreStrength: metric(5, "below_average") },
    enduranceAssessment: { muscularEndurance: metric(5, "below_average"), coreEndurance: metric(6.5, "average") },
    cardioAssessment: { restingHeartRate: 88, cardioCapacity: { score: 5, level: "below_average" }, recoveryHeartRate: { score: 6, level: "average" } },
  });
  const root = "/f1-customers/" + customer.id;
  return { customer, intake, assessment, report: root + "/report", prediction: root + "/prediction" };
}
