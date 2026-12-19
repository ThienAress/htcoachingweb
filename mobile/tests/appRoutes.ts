// Nạp layout sau khi từng kịch bản đã cài fetch và các module native giả.
export function appRoutes() {
  return {
    _layout: jest.requireActual("../app/_layout").default,
    index: jest.requireActual("../app/index").default,
    meals: jest.requireActual("../app/meals").default,
    assistant: jest.requireActual("../app/assistant").default,
    "meal-scan": jest.requireActual("../app/meal-scan").default,
    "workout-plans": jest.requireActual("../app/workout-plans").default,
    "workout-plan": jest.requireActual("../app/workout-plan").default,
    "exercises": jest.requireActual("../app/exercises").default,
    "exercise": jest.requireActual("../app/exercise").default,
    "training-schedule": jest.requireActual("../app/training-schedule").default,
    "meal-plans": jest.requireActual("../app/meal-plans").default,
    "saved-plan": jest.requireActual("../app/saved-plan").default,
    "meal-builder": jest.requireActual("../app/meal-builder").default,
    "tdee": jest.requireActual("../app/tdee").default,
    "recipes": jest.requireActual("../app/recipes").default,
    "recipe": jest.requireActual("../app/recipe").default,
    training: jest.requireActual("../app/training").default,
    account: jest.requireActual("../app/account").default,
    coach: jest.requireActual("../app/coach").default,
    "coach-history": jest.requireActual("../app/coach-history").default,
    "coach-meals": jest.requireActual("../app/coach-meals").default,
    notifications: jest.requireActual("../app/notifications").default,
    journal: jest.requireActual("../app/journal").default,
    progress: jest.requireActual("../app/progress").default,
  };
}
