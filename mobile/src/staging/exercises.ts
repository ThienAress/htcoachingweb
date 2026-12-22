import {
  exerciseDetailResponse, exerciseListResponse, exerciseQuery, workoutParams,
  type ExerciseQuery,
} from "@htcoaching/contracts";
import type { QueryClient } from "@tanstack/react-query";
import { ApiError, check } from "../api/client";
import type { CatalogAccess } from "../ui/CatalogAccess";
import { muscleLabel } from "../workouts/labels";
import { getPublic, invalidData, pagination, record, result, rows } from "./publicApi";

const images = new Set(["static.exercisedb.dev", "res.cloudinary.com", "images.unsplash.com", "htcoachingweb.io.vn"]);
const videos = new Set(["res.cloudinary.com", "www.youtube.com", "youtube.com", "youtu.be"]);

function media(value: unknown, allowed: Set<string>) {
  if (typeof value !== "string" || !value.startsWith("https://")) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.port || !allowed.has(url.hostname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function summary(item: Record<string, unknown>) {
  return {
    id: item._id, name: item.name, imageUrl: media(item.imageUrl, images),
    muscleGroup: typeof item.muscleGroup === "string" ? muscleLabel(item.muscleGroup) : "",
    technicalDifficultyRating: item.technicalDifficultyRating ?? null,
  };
}

// API web chỉ tìm theo tên. Dùng cùng tiêu chí dụng cụ với exerciseCatalog.service.js.
const equipment = {
  dumbbell: /dumbbell|tạ đơn/i,
  barbell: /barbell|tạ đòn/i,
  kettlebell: /kettlebell|tạ ấm/i,
  band: /\bbands?\b|dây (kháng lực|đàn hồi)/i,
  cable: /\bcable\b|dây cáp|máy cáp/i,
  machine: /\bmachine\b|máy tập/i,
  bodyweight: /body ?weight|không (cần )?dụng cụ|trọng lượng cơ thể/i,
};

function fold(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

async function loadIndex() {
  const items = [];
  const groups = new Set<string>();
  const ids = new Set<string>();
  const exercise = exerciseDetailResponse.shape.data.omit({ videoUrl: true, instructions: true });
  for (let page = 1; page <= 20; page++) {
    const body = await getPublic("exercises", new URLSearchParams({ page: String(page), limit: "500" }));
    const info = pagination(body);
    if (info.page !== page || info.limit > 500) throw invalidData();
    const batch = rows(body.data);
    if (batch.length > info.limit) throw invalidData();
    for (const item of batch) {
      const parsed = exercise.safeParse({ ...summary(item), description: item.description ?? "" });
      if (!parsed.success) throw invalidData();
      const row = parsed.data;
      ids.add(row.id);
      if (row.muscleGroup) groups.add(row.muscleGroup);
      items.push(row);
    }
    if (page * info.limit >= info.total) {
      if (items.length !== info.total || ids.size !== info.total) {
        throw new ApiError("Thư viện vừa thay đổi. Vui lòng tải lại.", 409);
      }
      return { items, muscleGroups: [...groups].sort((a, b) => a.localeCompare(b, "vi")) };
    }
    if (batch.length !== info.limit) throw invalidData();
  }
  throw new ApiError("Danh sách quá lớn để tải trên thiết bị.", 413);
}

function select(index: Awaited<ReturnType<typeof loadIndex>>, page: number, filters: ExerciseQuery) {
  const search = fold(filters.search?.trim() ?? "");
  const rating = filters.technicalDifficultyRating;
  const pattern = filters.equipment && equipment[filters.equipment];
  const matches = index.items.filter(item => {
    if (filters.muscleGroup && filters.muscleGroup !== item.muscleGroup) return false;
    if (rating && String(item.technicalDifficultyRating ?? "unrated") !== rating) return false;
    const text = item.name + " " + item.description;
    if (pattern && !pattern.test(text)) return false;
    return !search || fold(text + " " + item.muscleGroup).includes(search);
  });
  const limit = 20;
  const items = matches.slice((page - 1) * limit, page * limit).map(({ description, ...item }) => ({
    ...item, preview: description.trim().slice(0, 240),
  }));
  return result(exerciseListResponse, { page, limit, total: matches.length, items, muscleGroups: index.muscleGroups });
}

export function publicWorkouts(cache: QueryClient): CatalogAccess["workouts"] {
  return {
    // Khi kéo để tải lại, các trang và bộ lọc cùng lấy dữ liệu từ một chỉ mục mới.
    refreshExercises: () => cache.invalidateQueries({ queryKey: ["exercises"] }),
    async exercises(page, filters) {
      const query = check(exerciseQuery.safeParse({ ...filters, page: String(page) }));
      const index = await cache.fetchQuery({
        queryKey: ["exercises", "staging-index"], queryFn: loadIndex, staleTime: 5 * 60_000,
      });
      return select(index, page, query);
    },
    async exercise(id) {
      check(workoutParams.safeParse({ id }));
      const item = record((await getPublic(`exercises/${id}`)).data);
      if (item._id !== id) throw new ApiError("Không tìm thấy bài tập.", 404);
      return result(exerciseDetailResponse, {
        ...summary(item), description: item.description ?? "", videoUrl: media(item.videoUrl, videos),
        instructions: rows(item.instructions ?? []).map(({ title, description }) => ({ title, description: description ?? "" })),
      });
    },
  };
}
