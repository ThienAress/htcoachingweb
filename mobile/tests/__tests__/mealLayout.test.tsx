import { render, screen } from "@testing-library/react-native";
import { NutritionSummary } from "../../src/ui/Nutrition";
import { restoreViewport, screenWidths, setViewport } from "../viewports";
import { totals } from "../mealFixtures";

afterEach(restoreViewport);

it.each(screenWidths)("ngày không áp dụng thực đơn chỉ có số đã ăn ở %i", async width => {
  setViewport(width);
  await render(<NutritionSummary value={{ ...totals, calories: 1280 }} target={null} />);
  expect(screen.getByText("Đã ăn 1.280 kcal")).toBeVisible();
  expect(screen.queryByRole("image")).toBeNull();
  expect(screen.queryByText(/còn lại/)).toBeNull();
});

it("ăn vượt mục tiêu thì hiện rõ số vượt, không hiển thị số âm", async () => {
  setViewport(320, 2);
  await render(<NutritionSummary value={{ ...totals, calories: 395 }} target={totals} />);
  expect(screen.getByRole("image", { name: "Vượt 75 kcal" })).toBeVisible();
  expect(screen.getByText("Vượt 75 kcal")).toBeVisible();
  expect(screen.queryByText(/-75/)).toBeNull();
});
