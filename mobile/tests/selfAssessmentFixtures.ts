import type { SelfAssessment, SelfAssessmentCompleted, SelfAssessmentDraft } from "@htcoaching/contracts";

/** Ba kết quả do chính bộ tính điểm của máy chủ sinh ra: đủ mức, chưa xếp mức và nên đi khám. */
export const rated: SelfAssessmentCompleted = {
  "id": "aaaaaaaaaaaaaaaaaaaaaaaa",
  "completedAt": "2026-12-23T09:00:00.000Z",
  "result": {
    "level": "good",
    "metrics": [
      {
        "metric": "upperBodyPush",
        "exercise": "Push-Up",
        "variant": "standard",
        "value": 24,
        "vo2max": null,
        "level": "very_good",
        "note": ""
      },
      {
        "metric": "lowerBody",
        "exercise": "30-Second Chair Stand",
        "variant": "standard",
        "value": 18,
        "vo2max": null,
        "level": null,
        "note": "Bài này chỉ có bảng chuẩn công bố cho người từ 60 tuổi; kết quả được lưu làm mốc so sánh lần sau."
      },
      {
        "metric": "coreEndurance",
        "exercise": "Plank",
        "variant": "full",
        "value": 75,
        "vo2max": null,
        "level": "good",
        "note": "Mốc tham khảo thực dụng từ nghiên cứu trên vận động viên trẻ, chưa phải bảng chuẩn quần thể."
      },
      {
        "metric": "cardio",
        "exercise": "Rockport 1-Mile Walk",
        "variant": "standard",
        "value": 15.5,
        "vo2max": 41.1,
        "level": "fair",
        "note": ""
      }
    ],
    "insights": [
      {
        "key": "bmi",
        "label": "Chỉ số khối cơ thể (BMI)",
        "value": 26.1,
        "status": "obese_1",
        "message": "BMI ở mức béo phì độ 1 theo chuẩn khu vực Châu Á - Thái Bình Dương. BMI không phân biệt cơ và mỡ nên người nhiều cơ có thể cao hơn thực tế."
      },
      {
        "key": "waist",
        "label": "Vòng eo",
        "value": 92,
        "status": "normal",
        "message": "Vòng eo dưới ngưỡng nguy cơ theo khuyến cáo của WHO."
      },
      {
        "key": "waistHip",
        "label": "Tỷ lệ eo/hông",
        "value": 0.92,
        "status": "elevated",
        "message": "Tỷ lệ eo/hông ở mức nguy cơ tăng theo khuyến cáo của WHO."
      },
      {
        "key": "restingHeartRate",
        "label": "Nhịp tim nghỉ",
        "value": 60,
        "status": "normal",
        "message": "Nhịp tim nghỉ trong khoảng bình thường (60-100 lần/phút)."
      }
    ],
    "cautions": [
      "Đầu gối: Giảm độ sâu và tải ở bài squat/lunge, ưu tiên Glute Bridge và Sit-to-Stand."
    ],
    "references": [
      "WHO (2020). Guidelines on physical activity and sedentary behaviour.",
      "U.S. Department of Health and Human Services (2018). Physical Activity Guidelines for Americans, 2nd edition."
    ],
    "plan": {
      "phase": "Cấp độ 2, Giai đoạn 2: Sức mạnh bền (Strength Endurance)",
      "reasons": [
        "Bạn có kinh nghiệm và kết quả tự kiểm tra ổn định nên bắt đầu ở giai đoạn sức mạnh bền."
      ],
      "trainingStatus": "intermediate",
      "daysPerWeek": 4,
      "daysRange": {
        "min": 3,
        "max": 4
      },
      "split": "Thân trên / Thân dưới (Upper/Lower)",
      "sessionTips": [
        "Mỗi bài đẩy nên đi cùng một bài kéo (ví dụ Seated Cable Row, Lat Pulldown).",
        "Khởi động 5-10 phút và dừng khi đau nhói hoặc mất kiểm soát động tác."
      ],
      "sets": {
        "min": 2,
        "max": 4
      },
      "reps": {
        "min": 8,
        "max": 12
      },
      "rir": {
        "min": 2,
        "max": 3
      },
      "restSeconds": {
        "min": 60,
        "max": 90
      },
      "weeklySets": {
        "min": 8,
        "max": 12
      },
      "cardioMinutes": {
        "min": 90,
        "max": 150
      },
      "cardioIntensity": "moderate_with_intervals",
      "cardioNote": "Phần lớn ở cường độ vừa; có thể thêm 1 buổi ngắt quãng nhẹ mỗi tuần.",
      "heartRate": {
        "moderate": {
          "min": 111,
          "max": 135
        },
        "vigorous": {
          "min": 136,
          "max": 173
        }
      },
      "proteinPerKg": {
        "min": 1.6,
        "max": 2.2
      },
      "energy": "Dư khoảng 5-10% so với TDEE, tăng cân chậm để hạn chế tăng mỡ.",
      "proteinPerDay": {
        "min": 128,
        "max": 176
      },
      "nutritionCautions": [
        "BMI đang cao: nên cân nhắc giảm mỡ trước hoặc tái cấu trúc cơ thể (giữ cân, tăng cơ)."
      ],
      "sleepHours": {
        "min": 7,
        "max": 9
      },
      "recoveryNotes": [
        "Bạn đang ngủ dưới 7 giờ; hãy ưu tiên ngủ 7-9 giờ vì thiếu ngủ làm giảm hồi phục và hiệu quả tập.",
        "Mức căng thẳng cao: giảm khối lượng tập một chút và thêm ngày nghỉ chủ động."
      ],
      "steps": {
        "min": 8000,
        "max": 10000
      },
      "focus": [
        {
          "metric": "cardio",
          "level": "fair",
          "exercises": [
            "Brisk Walk",
            "Easy Cycling"
          ]
        },
        {
          "metric": "lowerBody",
          "level": null,
          "exercises": [
            "Goblet Squat",
            "Reverse Lunge",
            "Romanian Deadlift"
          ]
        }
      ]
    }
  }
};
export const unrated: SelfAssessmentCompleted = {
  "id": "bbbbbbbbbbbbbbbbbbbbbbbb",
  "completedAt": "2026-11-20T09:00:00.000Z",
  "result": {
    "level": null,
    "metrics": [
      {
        "metric": "upperBodyPush",
        "exercise": "Push-Up",
        "variant": "wall",
        "value": 20,
        "vo2max": null,
        "level": null,
        "note": "Biến thể này chưa có bảng chuẩn công bố cho giới tính và độ tuổi của bạn, nên chỉ lưu làm mốc so sánh lần sau."
      }
    ],
    "insights": [
      {
        "key": "bmi",
        "label": "Chỉ số khối cơ thể (BMI)",
        "value": 26.1,
        "status": "obese_1",
        "message": "BMI ở mức béo phì độ 1 theo chuẩn khu vực Châu Á - Thái Bình Dương. BMI không phân biệt cơ và mỡ nên người nhiều cơ có thể cao hơn thực tế."
      },
      {
        "key": "waist",
        "label": "Vòng eo",
        "value": 92,
        "status": "normal",
        "message": "Vòng eo dưới ngưỡng nguy cơ theo khuyến cáo của WHO."
      },
      {
        "key": "waistHip",
        "label": "Tỷ lệ eo/hông",
        "value": 0.92,
        "status": "elevated",
        "message": "Tỷ lệ eo/hông ở mức nguy cơ tăng theo khuyến cáo của WHO."
      },
      {
        "key": "restingHeartRate",
        "label": "Nhịp tim nghỉ",
        "value": 60,
        "status": "normal",
        "message": "Nhịp tim nghỉ trong khoảng bình thường (60-100 lần/phút)."
      }
    ],
    "cautions": [
      "Bệnh lý hiện tại",
      "Đã lâu không tập hoặc kinh nghiệm thấp"
    ],
    "references": [
      "WHO (2020). Guidelines on physical activity and sedentary behaviour.",
      "U.S. Department of Health and Human Services (2018). Physical Activity Guidelines for Americans, 2nd edition."
    ],
    "plan": {
      "phase": "Cấp độ 1, Giai đoạn 1: Ổn định và sức bền nền (Stabilization Endurance)",
      "reasons": [
        "Bạn mới tập hoặc quay lại tập sau thời gian nghỉ nên cần xây nền ổn định trước."
      ],
      "trainingStatus": "novice",
      "daysPerWeek": 4,
      "daysRange": {
        "min": 2,
        "max": 3
      },
      "split": "Thân trên / Thân dưới (Upper/Lower)",
      "sessionTips": [
        "Mỗi bài đẩy nên đi cùng một bài kéo (ví dụ Seated Cable Row, Lat Pulldown).",
        "Khởi động 5-10 phút và dừng khi đau nhói hoặc mất kiểm soát động tác."
      ],
      "sets": {
        "min": 1,
        "max": 3
      },
      "reps": {
        "min": 12,
        "max": 20
      },
      "rir": {
        "min": 3,
        "max": 4
      },
      "restSeconds": {
        "min": 30,
        "max": 90
      },
      "weeklySets": {
        "min": 6,
        "max": 8
      },
      "cardioMinutes": {
        "min": 90,
        "max": 150
      },
      "cardioIntensity": "moderate",
      "cardioNote": "Giữ cường độ vừa (nói chuyện được thành câu); tăng thời lượng tối đa khoảng 10% mỗi tuần.",
      "heartRate": {
        "moderate": {
          "min": 111,
          "max": 135
        },
        "vigorous": {
          "min": 136,
          "max": 173
        }
      },
      "proteinPerKg": {
        "min": 1.6,
        "max": 2.2
      },
      "energy": "Dư khoảng 5-10% so với TDEE, tăng cân chậm để hạn chế tăng mỡ.",
      "proteinPerDay": {
        "min": 128,
        "max": 176
      },
      "nutritionCautions": [
        "BMI đang cao: nên cân nhắc giảm mỡ trước hoặc tái cấu trúc cơ thể (giữ cân, tăng cơ)."
      ],
      "sleepHours": {
        "min": 7,
        "max": 9
      },
      "recoveryNotes": [
        "Mức căng thẳng cao: giảm khối lượng tập một chút và thêm ngày nghỉ chủ động."
      ],
      "steps": {
        "min": 8000,
        "max": 10000
      },
      "focus": [
        {
          "metric": "upperBodyPush",
          "level": null,
          "exercises": [
            "Wall Push-Up",
            "Incline Push-Up",
            "Knee Push-Up"
          ]
        },
        {
          "metric": "lowerBody",
          "level": null,
          "exercises": [
            "Sit-to-Stand",
            "Glute Bridge",
            "Bodyweight Squat"
          ]
        },
        {
          "metric": "coreEndurance",
          "level": null,
          "exercises": [
            "Dead Bug",
            "Bird Dog",
            "Incline Plank"
          ]
        },
        {
          "metric": "cardio",
          "level": null,
          "exercises": [
            "Brisk Walk",
            "Easy Cycling"
          ]
        }
      ]
    }
  }
};
export const held: SelfAssessmentCompleted = {
  "id": "cccccccccccccccccccccccc",
  "completedAt": "2026-10-15T09:00:00.000Z",
  "result": {
    "level": null,
    "metrics": [],
    "insights": [
      {
        "key": "bmi",
        "label": "Chỉ số khối cơ thể (BMI)",
        "value": 26.1,
        "status": "obese_1",
        "message": "BMI ở mức béo phì độ 1 theo chuẩn khu vực Châu Á - Thái Bình Dương. BMI không phân biệt cơ và mỡ nên người nhiều cơ có thể cao hơn thực tế."
      },
      {
        "key": "waist",
        "label": "Vòng eo",
        "value": 92,
        "status": "normal",
        "message": "Vòng eo dưới ngưỡng nguy cơ theo khuyến cáo của WHO."
      },
      {
        "key": "waistHip",
        "label": "Tỷ lệ eo/hông",
        "value": 0.92,
        "status": "elevated",
        "message": "Tỷ lệ eo/hông ở mức nguy cơ tăng theo khuyến cáo của WHO."
      },
      {
        "key": "restingHeartRate",
        "label": "Nhịp tim nghỉ",
        "value": 60,
        "status": "normal",
        "message": "Nhịp tim nghỉ trong khoảng bình thường (60-100 lần/phút)."
      }
    ],
    "cautions": [
      "Sàng lọc cho thấy bạn nên được bác sĩ hoặc chuyên gia y tế đánh giá trước khi tập luyện cường độ cao.",
      "Trong lúc chờ, bạn chỉ nên đi bộ nhẹ nhàng và dừng ngay khi có triệu chứng bất thường."
    ],
    "references": [
      "WHO (2020). Guidelines on physical activity and sedentary behaviour.",
      "U.S. Department of Health and Human Services (2018). Physical Activity Guidelines for Americans, 2nd edition."
    ],
    "plan": null
  }
};

export const emptyState: SelfAssessment = {
  canWrite: true, consented: false, draft: null, latest: null, retestDays: 28, retestAt: null, retestEarly: false,
};
export const draft: SelfAssessmentDraft = {
  id: "e".repeat(24), step: 1, consented: true, testPermission: "full_test",
  screening: {
    hasPainNow: false, painLevel: 0, painLocation: [], warningSigns: [], injuries: "", currentConditions: "",
    surgeries: "", medications: "", doctorRestrictions: "",
  },
  profile: {
    age: null, gender: "", heightCm: null, weightKg: null, waistCm: null, hipCm: null, restingHeartRate: null,
    sleepHours: null, stressLevel: "", workActivityLevel: "",
  },
  training: {
    currentlyTraining: false, trainingExperience: "", trainingDaysPerWeek: null, sessionDurationMinutes: null,
    breakDuration: "", primaryGoal: "", equipment: "",
  },
  tests: {
    upperBodyPush: { variant: "", reps: null }, lowerBody: { variant: "", reps: null },
    coreEndurance: { variant: "", seconds: null }, cardio: { variant: "", minutes: null, endHeartRate: null },
  },
};
export const filled: SelfAssessmentDraft = {
  ...draft, step: 2,
  profile: { ...draft.profile, age: 30, gender: "male", heightCm: 175, weightKg: 80.5 },
  training: { ...draft.training, currentlyTraining: true, trainingExperience: "intermediate", primaryGoal: "muscle_gain" },
};
