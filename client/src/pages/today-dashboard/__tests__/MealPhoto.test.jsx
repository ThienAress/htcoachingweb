import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import api from "../../../utils/api";
import { getMealPhotoLink } from "../../../services/mealPhoto.service";
import { QuickMealHistory } from "../QuickMealHistory";
import { PlannedMealExecution } from "../PlannedMealExecution";
import { MealPhoto, PhotoContent } from "../MealPhoto";
import { TrainerNutritionReport } from "../../trainer/TrainerClientOverview";

vi.mock("../../../context/AuthContext", () => ({ useAuth: () => ({ user: { _id: "trainer" } }) }));
vi.mock("../../../utils/api", () => ({ default: { get: vi.fn() } }));

const entry = { entryId: "one", mealName: "Bữa sáng", mode: "manual", status: "eaten", photoId: "abc" };
const link = { url: "https://images.invalid/one", expiresInSeconds: 300 };

it("lấy đường dẫn riêng tư từ dịch vụ nhật ký, có thể huỷ khi người xem đổi ngày", async () => {
  const signal = new AbortController().signal;
  api.get.mockResolvedValueOnce({ data: { data: link } });
  expect(await getMealPhotoLink("a/b", signal)).toEqual(link);
  expect(api.get).toHaveBeenCalledWith("/daily-journals/meal-photos/a%2Fb/url", { signal });
});

it("bữa phát sinh, theo thực đơn và báo cáo đã gửi đều có ảnh khi có mã", () => {
  const planned = { ...entry, mode: "follow_plan", plannedMealKey: "am" };
  const nutrition = { entries: [entry], submittedAt: "2026-12-18" };
  const nodes = [
    <QuickMealHistory entries={[entry]} />,
    <PlannedMealExecution plan={{ meals: [{ key: "am", name: "Sáng", foods: [] }] }} entries={[planned]} />,
    <TrainerNutritionReport nutrition={nutrition} />,
  ];
  for (const node of nodes) expect(renderToStaticMarkup(node)).toContain("Đang tải ảnh");
  expect(renderToStaticMarkup(<MealPhoto />)).toBe("");
  expect(renderToStaticMarkup(<TrainerNutritionReport nutrition={{ entries: [entry] }} />)).not.toContain("Đang tải ảnh");
});

it("ảnh có nhãn tiếng Việt, trạng thái lỗi cho thử lại, ảnh đã xoá có thông báo riêng", () => {
  const display = state => renderToStaticMarkup(<PhotoContent label="Bữa sáng" state={state} />);
  expect(display(link)).toContain('alt="Ảnh bữa ăn Bữa sáng"');
  expect(display({ error: "failed" })).toContain("Không tải được ảnh");
  expect(display({ error: "failed" })).toContain("Thử lại");
  expect(display({ error: "removed" })).toContain("Ảnh đã bị xoá");
});
