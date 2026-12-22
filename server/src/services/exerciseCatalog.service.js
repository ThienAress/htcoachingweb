import Exercise, { TECHNICAL_DIFFICULTY_CRITERIA } from "../models/Exercise.js";
import ExerciseSuggestion from "../models/ExerciseSuggestion.js";

const SUGGESTION_RETRY_WINDOW_MS = 10 * 60 * 1000;

export async function submitExerciseSuggestion({ name, muscleGroup, description }, userId) {
  if (userId) {
    // Tên đã lưu có thể chứa nhiều khoảng trắng, kể cả dấu cách không ngắt dòng.
    const pattern = escapeRegex(name.trim())
      .replaceAll("\0", "\\x00")
      .replace(/\s+/g, "[\\s\\p{Z}\uFEFF]+");
    const pending = await ExerciseSuggestion.findOne({
      suggestedBy: userId,
      status: "pending",
      createdAt: { $gte: new Date(Date.now() - SUGGESTION_RETRY_WINDOW_MS) },
      name: { $regex: "^" + pattern + "$", $options: "i" },
    }).select("-adminNote").lean();
    if (pending) return { ...pending, adminNote: "" };
  }

  return ExerciseSuggestion.create({
    name, muscleGroup: muscleGroup || "", description: description || "", suggestedBy: userId || null,
  });
}

const COMPLETE_TECHNICAL_DIFFICULTY_QUERY = {
  $and: TECHNICAL_DIFFICULTY_CRITERIA.map((criterion) => ({
    [`technicalDifficulty.${criterion}`]: { $in: [0, 1, 2] },
  })),
};

const escapeRegex = (value) =>
  String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const TECHNICAL_DIFFICULTY_RATING_RANGES = {
  1: [0, 1],
  2: [2, 3],
  3: [4, 5],
  4: [6, 7],
  5: [8, 10],
};

const buildTechnicalDifficultyQuery = (rating) => {
  if (!rating) return null;
  if (rating === "unrated") {
    return { $nor: [COMPLETE_TECHNICAL_DIFFICULTY_QUERY] };
  }

  const [minimum, maximum] = TECHNICAL_DIFFICULTY_RATING_RANGES[rating];
  const total = {
    $add: TECHNICAL_DIFFICULTY_CRITERIA.map(
      (criterion) => `$technicalDifficulty.${criterion}`,
    ),
  };
  return {
    ...COMPLETE_TECHNICAL_DIFFICULTY_QUERY,
    $expr: {
      $and: [{ $gte: [total, minimum] }, { $lte: [total, maximum] }],
    },
  };
};

// Danh mục hiện lưu dụng cụ trong tên và mô tả, chưa có cột riêng.
const equipmentPatterns = {
  dumbbell: /dumbbell|tạ đơn/i,
  barbell: /barbell|tạ đòn/i,
  kettlebell: /kettlebell|tạ ấm/i,
  band: /\bbands?\b|dây (kháng lực|đàn hồi)/i,
  cable: /\bcable\b|dây cáp|máy cáp/i,
  machine: /\bmachine\b|máy tập/i,
  bodyweight: /body ?weight|không (cần )?dụng cụ|trọng lượng cơ thể/i,
};

const accents = {
  a: "aáàảãạăắằẳẵặâấầẩẫậ", d: "dđ", e: "eéèẻẽẹêếềểễệ", i: "iíìỉĩị",
  o: "oóòỏõọôốồổỗộơớờởỡợ", u: "uúùủũụưứừửữự", y: "yýỳỷỹỵ",
};

function catalogSearch(text) {
  const folded = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replaceAll("đ", "d");
  const pattern = escapeRegex(folded).replace(/[adeiouy]/g, key => "[" + accents[key] + "]");
  return new RegExp(pattern, "i");
}

export async function listExercises({
  page = 1, limit = 50, search, muscleGroup, technicalDifficultyRating, equipment, library = false,
}) {
  const filters = [{}];
  if (search) {
    if (library) {
      const term = catalogSearch(search);
      filters.push({ $or: [{ name: term }, { muscleGroup: term }, { description: term }] });
    } else {
      filters.push({ name: { $regex: escapeRegex(search), $options: "i" } });
    }
  }
  if (muscleGroup) filters.push({ muscleGroup });
  if (equipment) {
    const pattern = equipmentPatterns[equipment];
    filters.push({ $or: [{ name: pattern }, { description: pattern }] });
  }
  const difficulty = buildTechnicalDifficultyQuery(technicalDifficultyRating);
  if (difficulty) filters.push(difficulty);
  const filter = { $and: filters };
  const query = Exercise.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit);
  if (library) query.select("name muscleGroup imageUrl technicalDifficulty description");
  const [items, total] = await Promise.all([query, Exercise.countDocuments(filter)]);
  return { items, total, page, limit };
}

export const findExercise = id => Exercise.findById(id);

export const exerciseMuscleGroups = async () => {
  const groups = await Exercise.aggregate([
    { $group: { _id: "$muscleGroup" } }, { $sort: { _id: 1 } }, { $limit: 100 },
  ]);
  return groups.map(group => group._id).filter(Boolean);
};
