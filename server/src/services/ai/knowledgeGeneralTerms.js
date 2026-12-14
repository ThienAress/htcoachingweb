// Thuật ngữ thể hình, dinh dưỡng, tổ chức và địa danh phổ biến viết hoa trong nội dung kiến thức.
// Bộ lọc quyền riêng tư coi cụm viết hoa là tên người; các cụm dưới đây là khái niệm chung nên được
// hạ về chữ thường trước khi dò tên. Đây không phải danh sách người hay ID; không thêm tên riêng của
// một người cụ thể (kể cả vận động viên) vào đây.
const GENERAL_TERMS = [
  // Phương pháp, khái niệm tập luyện
  "Body Recomposition", "Progressive Overload", "Mind-Muscle Connection", "Resistance Training",
  "Fasted Training", "Circuit Training", "Corrective Exercise Training", "Personal Fitness Training",
  "Optimum Performance Training", "Self-Myofascial Release", "Dynamic Warm-up", "Rest Day",
  "Posterior Chain", "Overhead Squat Assessment", "Overhead Press", "Barbell Row", "Leg Press",
  "Lat Pulldown", "Bench Press", "Decline Bench Press", "Front Squat", "High-bar Squat", "Low-bar Squat",
  "Foam Roller", "Knee Sleeves", "Knee Wraps", "Inversion Table", "Weightlifting Shoes",
  "Upper Crossed Syndrome", "Diastasis Recti", "Pelvic Floor", "Pelvic Tilts", "Bird-Dog",
  "Diaphragmatic Breathing", "Transversus Abdominis",
  // Dinh dưỡng, thực phẩm chức năng
  "Mass Gainer", "Fat Burner", "Whey Protein", "Pre-workout", "Post-workout", "L-Carnitine",
  "Creatine Monohydrate", "Conjugated Linoleic Acid", "Fish Oil", "Caloric Deficit", "Energy Balance",
  "Calories In", "Calories Out", "Anabolic Window", "Muscle Protein Synthesis", "Nutrient Timing",
  "Total Daily Energy Expenditure", "If It Fits Your Macros", "Eat Clean", "Real Food", "Dietary Supplements",
  "Sports Nutrition", "Sports Medicine", "Public Health", "Heat Shock Proteins", "Cold Water Immersion",
  "Ice Bath", "Deep Sleep", "Online Coaching", "Offline Coaching",
  // Chất dinh dưỡng, hormone, thuật ngữ cơ thể và bài tập (từ đơn rõ ràng không phải tên người)
  "Keto", "Kẽm", "Magiê", "Magnesium", "Serotonin", "Melatonin", "Fructose", "Glucose", "Cortisol", "Adenosine",
  "Sodium", "Glycogen", "Caffeine", "Creatine", "Testosterone", "Insulin", "Tribulus", "Maca", "BCAA", "EAA", "ZMA",
  "Deadlift", "Deload", "Crunch", "Sit-up", "Butt wink", "Neutral Spine", "Test Booster", "Linea Alba", "Overtraining",
  "DOMS", "Delayed Onset Muscle Soreness", "Resting Heart Rate", "Hormone Tăng Trưởng", "Red Flag", "Hypertension",
  "Hypothyroidism", "Lipolysis",
  // Thương hiệu và chức danh của chính hệ thống
  "HTCOACHING", "HLV", "Gói PT",
  // Hạng mục thi đấu, danh hiệu
  "Classic Physique", "Men's Physique", "Women's Physique", "Bikini Open", "Pro Card", "Pro League", "Pro Show",
  "Golden Era", "Mr Olympia", "Mr. Olympia", "Head Coach",
  // Tổ chức, chứng chỉ (viết đầy đủ)
  "National Academy of Sports Medicine", "American College of Sports Medicine", "American College of Obstetricians and Gynecologists",
  "International Society of Sports Nutrition", "Harvard Medical School", "Harvard T.H. Chan School of Public Health",
  "Office of Dietary Supplements", "Sleep Foundation", "Corrective Exercise Specialist", "Women's Fitness Specialist",
  "Certified Personal Trainer", "Code of Professional Conduct", "Professional Conduct",
  // Quốc gia, địa danh, tổ chức tiếng Việt
  "Việt Nam", "Hoa Kỳ", "Nhật Bản", "Hàn Quốc", "Hà Nội", "Bắc Giang", "Thanh Hóa", "An Giang", "Viện Y tế Quốc gia Hoa Kỳ",
  "Viện Dinh dưỡng Quốc gia", "Cục Thể dục Thể thao", "Hiệp hội Dinh dưỡng Thể thao Quốc tế",
  "Hiệp hội Tuyến giáp Hoa Kỳ", "Hiệp hội Thể lực và Thể thao Hoa Kỳ", "Trường Cao đẳng Sản phụ khoa Hoa Kỳ",
  "Trung tâm Kiểm soát và Phòng ngừa Dịch bệnh", "Viện Dinh dưỡng Thể thao Quốc tế",
  "Tạp chí Quốc tế về Dinh dưỡng Thể thao và Chuyển hóa Tập thể dục",
  "Journal of Strength and Conditioning Research", "Journal of Clinical Medicine",
  "Báo Người Đưa Tin", "Báo Thể Thao Văn Hóa", "Báo Thanh Niên", "Báo Phụ Nữ Hiện Đại", "Báo Đời Sống",
];

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const GENERAL_TERM_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:${[...GENERAL_TERMS]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|")})(?![\\p{L}\\p{N}_])`,
  "giu",
);

// Từ xưng hô đứng ngay trước một cụm viết hoa cho thấy đó có thể là tên người ("Chị Thanh Hóa"), nên không hạ chữ thường.
const ADDRESS_TERM_BEFORE_PATTERN =
  /(?:^|[^\p{L}])(?:chi|anh|em|ong|ba|co|cau|bac|di|chu|ms|mr|mrs|miss|hoc vien|khach hang|khach|member|client)\.?\s+$/u;

// Một từ viết hoa đứng liền trước (không dấu câu) cho thấy cụm có thể là họ tên ("Hùng Deadlift").
const CAPITALIZED_WORD_RIGHT_BEFORE_PATTERN = /\p{Lu}[\p{L}\p{M}'’-]*[ \t]+$/u;

const foldForCue = (value) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

// "an toàn" (chữ thường) là tính từ, không phải tên "An" ("cho an toàn"). Không dùng cờ i: "An Toàn" viết hoa vẫn là tên.
const SAFE_ADJECTIVE_PATTERN = /(?<![\p{L}\p{N}_])an toàn(?![\p{L}\p{N}_])/gu;

// Tên bài tập giữ tiếng Anh theo luật dự án nên rất nhiều và luôn có tên mới; liệt kê từng tên trong
// GENERAL_TERMS sẽ luôn sót ("Goblet Squat" từng bị che thành "[đã ẩn tên]"). Thay vào đó nhận theo cấu
// trúc: một đến ba từ bổ nghĩa rồi một danh từ động tác. Cả hai vế đều là danh sách đóng, không nhận một
// từ viết hoa bất kỳ: nếu nhận thì "Hùng Goblet Squat" bị nuốt trọn thành tên bài tập và tên người lọt ra
// ngoài. Cố ý không có từ vốn là họ hoặc địa danh (Arnold, Pendlay, Zercher, Copenhagen).
const EXERCISE_MODIFIERS = [
  "Goblet", "Bulgarian", "Split", "Romanian", "Front", "Back", "Overhead", "Incline", "Decline", "Flat",
  "Sumo", "Hack", "Box", "Jump", "Pistol", "Single-Leg", "Single-Arm", "Stiff-Leg", "Bent-Over", "Seated",
  "Standing", "Lying", "Walking", "Reverse", "Lateral", "Rear", "Face", "Hip", "Glute", "Leg", "Calf",
  "Cable", "Dumbbell", "Barbell", "Kettlebell", "Machine", "Close-Grip", "Wide-Grip", "Hammer", "Preacher",
  "Concentration", "Skull", "Tricep", "Triceps", "Bicep", "Biceps", "Chest", "Shoulder", "Military",
  "Landmine", "T-Bar", "Trap-Bar", "Nordic", "Side", "Push", "Pull", "Upright", "Pec",
];
const EXERCISE_MOVEMENTS = [
  "Squat", "Squats", "Deadlift", "Deadlifts", "Press", "Row", "Rows", "Lunge", "Lunges", "Curl", "Curls",
  "Raise", "Raises", "Fly", "Flys", "Flyes", "Thrust", "Thrusts", "Bridge", "Bridges", "Pull", "Pulldown",
  "Pushdown", "Extension", "Extensions", "Swing", "Swings", "Dip", "Dips", "Plank", "Push-Up", "Push-Ups",
  "Pull-Up", "Pull-Ups", "Chin-Up", "Chin-Ups", "Shrug", "Shrugs", "Crunch", "Step-Up", "Step-Ups",
  "Kickback", "Kickbacks", "Twist", "Carry", "Walk",
];
const termAlternation = (terms) =>
  [...terms].sort((a, b) => b.length - a.length).map(escapeRegExp).join("|");
const EXERCISE_NAME_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:(?:${termAlternation(EXERCISE_MODIFIERS)})[ \\t-]+){1,3}` +
    `(?:${termAlternation(EXERCISE_MOVEMENTS)})(?![\\p{L}\\p{N}_])`,
  "giu",
);

// Cụm chung chỉ được hạ chữ thường khi không có dấu hiệu là họ tên ngay trước nó.
const lowerUnlessNameCue = (match, offset, whole) => {
  const before = whole.slice(Math.max(0, offset - 24), offset);
  return ADDRESS_TERM_BEFORE_PATTERN.test(foldForCue(before)) ||
    CAPITALIZED_WORD_RIGHT_BEFORE_PATTERN.test(before)
    ? match
    : match.toLocaleLowerCase("vi");
};

// Tên bài tập cần guard chặt hơn cụm chung vì người dùng hay viết tên mình liền kề:
// - phía trước: một từ viết hoa cách bởi dấu câu, ngoặc, gạch, NBSP hay ký tự rộng bằng 0 vẫn là
//   dấu hiệu họ tên ("Hùng, Goblet Squat", "Hùng (Goblet Squat)");
// - phía sau: một từ viết hoa ngay sau cụm có thể là tên ("Goblet Squat Mai 0912345678").
const NAME_SEPARATED_BEFORE_PATTERN = /\p{Lu}[\p{L}\p{M}'’-]*[^\p{L}\p{N}\n]+$/u;
const CAPITALIZED_WORD_RIGHT_AFTER_PATTERN = /^[^\p{L}\p{N}\n.!?]*\p{Lu}/u;
// Không dùng cửa sổ độ dài cố định: chèn nhiều khoảng trắng ("Goblet Squat    Mai") từng đẩy tên ra
// khỏi cửa sổ. Phần trước được gộp mọi chuỗi dấu phân cách thành một khoảng trắng rồi mới xét; phần
// sau xét tới hết chuỗi bằng pattern có neo, nên vẫn tuyến tính.
const SEPARATOR_RUN_PATTERN = /[^\p{L}\p{N}\n]+/gu;
const lowerExerciseUnlessNameCue = (match, offset, whole) => {
  const before = whole.slice(0, offset).replace(SEPARATOR_RUN_PATTERN, " ").slice(-24);
  const after = whole.slice(offset + match.length);
  return ADDRESS_TERM_BEFORE_PATTERN.test(foldForCue(before)) ||
    NAME_SEPARATED_BEFORE_PATTERN.test(before) ||
    CAPITALIZED_WORD_RIGHT_AFTER_PATTERN.test(after)
    ? match
    : match.toLocaleLowerCase("vi");
};

/**
 * Hạ chữ thường các cụm chung để bộ dò tên không coi chúng là họ tên.
 * Giữ nguyên độ dài chuỗi để vị trí khớp của các bước sau không bị lệch.
 *
 * `exerciseNames` chỉ bật cho tìm kiếm Knowledge Base nội bộ. Truy vấn gửi ra ngoài và AI Suggest
 * phải giữ mức chặt (Plan 112): ở đó tên bài tập viết hoa từng vô tình chặn luôn tên người đứng
 * cạnh, và nới nó ra làm lộ những lỗ có sẵn của bộ dò tên ("Tuấn tiểu đường tập Goblet Squat").
 */
export const maskGeneralKnowledgeTerms = (value, { exerciseNames = false } = {}) => {
  const text = String(value || "");
  return (exerciseNames ? text.replace(EXERCISE_NAME_PATTERN, lowerExerciseUnlessNameCue) : text)
    .replace(GENERAL_TERM_PATTERN, lowerUnlessNameCue)
    .replace(SAFE_ADJECTIVE_PATTERN, "an_toan");
};

// Tên tổ chức và tiêu đề tài liệu có chứa từ y khoa ("Sports Medicine", "Clients with Hypertension").
// Thay bằng cụm trung tính trước khi dò dữ liệu sức khỏe cá nhân để dòng dẫn nguồn không bị coi là hồ sơ bệnh.
const REFERENCE_TITLES = [
  "National Academy of Sports Medicine", "American College of Sports Medicine", "Sports Medicine",
  "Journal of Clinical Medicine", "Journal of Sports Medicine", "British Journal of Sports Medicine",
  "NASM Guidelines for Clients with Hypertension", "Guidelines for Clients with Hypertension",
  "Hiệp hội Tim mạch Hoa Kỳ", "Trung tâm Kiểm soát và Phòng ngừa Dịch bệnh", "Healthy Weight Loss",
  "Viện Y tế Quốc gia Hoa Kỳ", "Viện Y tế Quốc gia", "Viện Dinh dưỡng Thể thao Quốc tế",
  "Harvard Medical School", "Office of Dietary Supplements", "Dietary Supplements",
];

const REFERENCE_TITLE_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:${[...REFERENCE_TITLES]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|")})(?![\\p{L}\\p{N}_])`,
  "giu",
);

export const neutralizeReferenceTitles = (value) =>
  String(value || "").replace(REFERENCE_TITLE_PATTERN, "neutral_reference_title");
