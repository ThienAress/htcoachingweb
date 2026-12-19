import { useState } from "react";
import { toast } from "react-toastify";
import { generateMealPlan } from "../../../packages/contracts/src/mealGenerator.ts";
import { getUserErrorMessage } from "../utils/errorMessages";

export const useMealGenerator = ({
  selectedPlan,
  targetMacros: propsTargetMacros,
  foodDatabase,
  customFoods = null,
}) => {
  const [meals, setMeals] = useState([]);
  const [totalMacros, setTotalMacros] = useState({
    protein: 0,
    carb: 0,
    fat: 0,
  });
  const [totalCalories, setTotalCalories] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);

  const generateMeals = (forcedTarget = null) => {
    // Ưu tiên dùng forcedTarget, nếu không thì dùng propsTargetMacros
    const target = forcedTarget || propsTargetMacros;

    if (
      !target ||
      target.protein == null ||
      target.carb == null ||
      target.fat == null
    ) {
      toast.error("Vui lòng chọn hoặc tinh chỉnh macro trước");
      return false;
    }
    if (!foodDatabase || foodDatabase.length === 0) {
      toast.error("Chưa có dữ liệu thực phẩm");
      return false;
    }
    setIsGenerating(true);
    try {
      const generated = generateMealPlan({
        selectedPlan, target, foodDatabase, customFoods,
        onEmptySelection: () => toast.warning(
          "Danh sách thực phẩm đã chọn không có món nào. Hệ thống sẽ dùng toàn bộ thực phẩm.",
        ),
      });
      setMeals(generated.meals);
      setTotalMacros(generated.totalMacros);
      setTotalCalories(generated.totalCalories);
      toast.success("Tạo thực đơn thành công!");
      return true;
    } catch (err) {
      toast.error(getUserErrorMessage(err, "Không tạo được thực đơn. Vui lòng thử lại."));
      return false;
    } finally {
      setIsGenerating(false);
    }
  };

  return {
    generateMeals,
    meals,
    totalMacros,
    totalCalories,
    isGenerating,
  };
};
