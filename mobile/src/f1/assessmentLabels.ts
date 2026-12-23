import type { F1AssessmentRequest, F1Metric, F1Rating, F1TestMode, F1Tier } from "@htcoaching/contracts";

type Posture = F1AssessmentRequest["posture"];
type Squat = F1AssessmentRequest["overheadSquat"];
type Options<T extends string> = readonly (readonly [T, string])[];

export const assessmentSteps = ["Tư thế tĩnh", "Overhead Squat", "Sức mạnh", "Sức bền", "Tim mạch", "Tổng kết"] as const;
export const ratings: Record<F1Rating, { label: string; tone: "pass" | "fail" | "draft" }> = {
  low: { label: "Yếu", tone: "fail" }, below_average: { label: "Dưới trung bình", tone: "fail" },
  average: { label: "Trung bình", tone: "draft" }, good: { label: "Tốt", tone: "pass" },
};
export const tiers: Options<F1Tier> = [["easy", "Mức dễ"], ["standard", "Tiêu chuẩn"], ["advanced", "Nâng cao"]];
export const tierLabels: Record<F1Tier, string> = { easy: "Mức dễ", standard: "Mức tiêu chuẩn", advanced: "Mức nâng cao" };
export const testModes: Options<F1TestMode> = [["reps", "Theo số lần"], ["time", "Theo thời gian"]];

export const metricLabels: Record<F1Metric, string> = {
  upperBodyPush: "Đẩy thân trên (Upper Push)", upperBodyPull: "Kéo thân trên (Upper Pull)",
  lowerBody: "Thân dưới (Lower Body)", coreStrength: "Cơ lõi (Core)",
  muscularEndurance: "Sức bền cơ bắp (Muscular Endurance)", coreEndurance: "Sức bền cơ lõi (Core Endurance)",
  cardioCapacity: "Năng lực tim mạch (Cardio Capacity)", recoveryHeartRate: "Hồi phục nhịp tim (Heart Rate Recovery)",
};

export const postures: { [K in keyof Posture]: readonly [string, Options<Posture[K]>] } = {
  feetAnkles: ["Bàn chân và cổ chân", [
    ["normal", "Bình thường"], ["pes_planus", "Bàn chân bẹt"], ["feet_turn_out", "Bàn chân xoay ra ngoài"], ["mild_heel_rise", "Gót chân nhấc nhẹ"],
  ]],
  knees: ["Đầu gối", [
    ["normal", "Bình thường"], ["knee_valgus", "Gối xoay vào trong"], ["knee_varus", "Gối đẩy ra ngoài"], ["knee_hyperextension", "Ưỡn gối quá mức"],
  ]],
  lphc: ["Hông, chậu và thắt lưng (LPHC)", [
    ["normal", "Bình thường"], ["anterior_pelvic_tilt", "Khung chậu nghiêng ra trước"], ["posterior_pelvic_tilt", "Khung chậu nghiêng ra sau"],
    ["pelvic_tilt_rotation", "Hông không cân bằng"],
  ]],
  shouldersThoracic: ["Vai và cột sống ngực", [
    ["normal", "Bình thường"], ["rounded_shoulders", "Vai cuộn ra trước"], ["elevated_shoulders", "Vai nhô cao"], ["thoracic_kyphosis", "Lưng gù"],
    ["asymmetrical_shoulders", "Vai lệch không đều"],
  ]],
  headNeck: ["Đầu và cổ", [
    ["normal", "Bình thường"], ["forward_head_posture", "Đầu đưa ra trước"], ["head_tilt_rotation", "Đầu nghiêng hoặc xoay"],
  ]],
};

export const squatViews: { [K in keyof Squat]: { title: string; hint: string; options: Options<Squat[K]["signs"][number]> } } = {
  anterior: {
    title: "Nhìn từ phía trước", hint: "Tập trung vào bàn chân, cổ chân và đầu gối.",
    options: [["feet_turn_out", "Bàn chân xoay ra ngoài"], ["knees_move_inward", "Gối chụm vào trong"], ["knees_move_outward", "Gối đẩy ra ngoài"]],
  },
  lateral: {
    title: "Nhìn từ bên cạnh", hint: "Góc cho nhiều thông tin nhất: hông, thắt lưng, vai và đầu có thẳng hàng không.",
    options: [
      ["excessive_forward_lean", "Đổ người về trước quá mức"], ["low_back_arch", "Võng thắt lưng"], ["low_back_round", "Tròn lưng dưới"],
      ["arms_fall_forward", "Tay rớt về phía trước"],
    ],
  },
  posterior: {
    title: "Nhìn từ phía sau", hint: "Xem lại bàn chân từ phía sau và độ cân bằng của hông.",
    options: [["heel_rise", "Gót chân nhấc lên"], ["pes_planus", "Bàn chân bẹt, sập vòm"], ["pelvic_shift", "Hông lệch sang bên"]],
  },
};
