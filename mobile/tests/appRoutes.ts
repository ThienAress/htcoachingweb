// Nạp layout sau khi từng kịch bản đã cài fetch và các module native giả.
export function appRoutes() {
  return {
    _layout: jest.requireActual("../app/_layout").default,
    index: jest.requireActual("../app/index").default,
    meals: jest.requireActual("../app/meals").default,
    "meal-scan": jest.requireActual("../app/meal-scan").default,
    "workout-plans": jest.requireActual("../app/workout-plans").default,
    "workout-plan": jest.requireActual("../app/workout-plan").default,
    "exercises": jest.requireActual("../app/exercises").default,
    "exercise": jest.requireActual("../app/exercise").default,
    "training-schedule": jest.requireActual("../app/training-schedule").default,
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
