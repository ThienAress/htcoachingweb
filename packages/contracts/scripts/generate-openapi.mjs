import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { z } from "zod";
import * as contracts from "../dist/index.js";

const bearer = [{ bearerAuth: [] }];
const shared = [...bearer, { cookieAuth: [] }];
const sharedWrite = [...bearer, { cookieAuth: [], csrfCookie: [], csrfHeader: [] }];
const schemas = {};
const paths = {};

function content(name) {
  const { $schema, ...definition } = z.toJSONSchema(contracts[name]);
  schemas[name] = definition;
  return { "application/json": { schema: { $ref: "#/components/schemas/" + name } } };
}

function operation(operationId, security, response, request, params, query) {
  const op = {
    operationId,
    security,
    responses: {
      200: { description: "Thành công", content: content(response) },
      default: { description: "Yêu cầu thất bại", content: content("errorEnvelope") },
    },
  };
  if (request) op.requestBody = { required: true, content: content(request) };
  if (params) {
    op.parameters = Object.entries(z.toJSONSchema(params).properties)
      .map(([name, schema]) => ({ name, in: "path", required: true, schema }));
  }
  if (query) {
    const definition = z.toJSONSchema(query);
    op.parameters = [...(op.parameters ?? []), ...Object.entries(definition.properties)
      .map(([name, schema]) => ({ name, in: "query", required: definition.required?.includes(name) ?? false, schema }))];
  }
  return op;
}

paths["/auth/google"] = { post: operation("auth.google", [], "authResponse", "googleLoginRequest") };
paths["/auth/apple"] = { post: operation("auth.apple", [], "authResponse", "appleLoginRequest") };
paths["/auth/browser"] = { post: operation("auth.browser", [], "authResponse", "browserLoginRequest") };
paths["/auth/identities/apple"] = {
  post: operation("auth.apple.link", bearer, "appleLinkResponse", "appleLinkRequest"),
};
paths["/auth/refresh"] = { post: operation("auth.refresh", [], "authResponse", "refreshRequest") };
paths["/auth/reauthentications"] = {
  post: operation("auth.reauthenticate", bearer, "authResponse", "reauthenticationRequest"),
};
paths["/auth/logout"] = { post: operation("auth.logout", bearer, "logoutResponse") };
paths["/auth/sessions"] = {
  get: operation("auth.sessions.list", shared, "sessionsResponse"),
  delete: operation("auth.sessions.revoke_others", sharedWrite, "revokeOthersResponse"),
};
paths["/auth/sessions/{id}"] = {
  delete: operation("auth.sessions.revoke", sharedWrite, "revokeSessionResponse", null, contracts.sessionParams),
};
paths["/me"] = {
  get: operation("me.read", shared, "meResponse"),
  delete: operation("me.delete", sharedWrite, "deleteAccountResponse", "deleteAccountRequest"),
};
paths["/me/deletion-preview"] = { get: operation("me.deletion_preview", shared, "deletionPreviewResponse") };
paths["/today/prompt-eligibility"] = {
  get: operation("today_dashboard.prompt_eligibility", bearer, "promptEligibilityResponse"),
};
paths["/today/{dateKey}"] = {
  get: operation("today_dashboard.day", bearer, "todayResponse", null, contracts.todayParams),
};
paths["/me/training"] = {
  get: operation("checkin.me", bearer, "trainingResponse", null, null, contracts.trainingQuery),
};
paths["/me/packages"] = {
  get: operation("package.me", bearer, "packagesResponse"),
};
paths["/notifications"] = {
  get: operation("notification.list", bearer, "notificationsResponse", null, null, contracts.notificationQuery),
};
paths["/notifications/{notificationId}/read"] = {
  post: operation("notification.read", bearer, "notificationReadResponse", null, contracts.notificationParams),
};
paths["/notifications/read-all"] = { post: operation("notification.read_all", bearer, "notificationsReadAllResponse") };
paths["/notifications/preferences"] = {
  get: operation("notification.preference_read", bearer, "notificationPreferencesResponse"),
  put: operation("notification.preference_update", bearer, "notificationPreferencesResponse", "notificationPreferencesRequest"),
};

paths["/daily-journals/{dateKey}/nutrition"] = {
  get: operation("daily_journal.read", bearer, "mealDayResponse", null, contracts.todayParams),
};
paths["/daily-journals/{dateKey}/meals/{entryId}"] = {
  put: operation("daily_journal.save", bearer, "mealDayResponse", "mealRequest", contracts.mealParams),
};
paths["/daily-journals/{dateKey}/nutrition/assignment"] = {
  put: operation("daily_journal.assign", bearer, "mealDayResponse", "mealAssignmentRequest", contracts.todayParams),
};
paths["/daily-journals/{dateKey}/nutrition/submit"] = {
  post: operation("daily_journal.nutrition_submit", bearer, "mealDayResponse", "nutritionSubmitRequest", contracts.todayParams),
};
paths["/saved-meal-plans"] = {
  get: operation("saved_meal_plan.list", bearer, "mealPlanListResponse", null, null, contracts.mealPageQuery),
};
paths["/foods"] = {
  get: operation("food.list", bearer, "mealFoodsResponse", null, null, contracts.foodCatalogQuery),
};
paths["/recipes"] = {
  get: operation("recipe.public.list", bearer, "mealRecipesResponse", null, null, contracts.recipeCatalogQuery),
};
paths["/coaching-comments/{targetType}/{targetId}"] = {
  get: operation("coaching_comment.list", bearer, "commentThreadResponse", null, contracts.commentTargetParams, contracts.mealPageQuery),
};
paths["/coaching-comments"] = {
  post: operation("coaching_comment.create", bearer, "commentResponse", "commentCreateRequest"),
};
paths["/coaching-comments/{commentId}"] = {
  patch: operation("coaching_comment.edit", bearer, "commentResponse", "commentEditRequest", contracts.commentParams),
  delete: operation("coaching_comment.remove", bearer, "commentResponse", "commentRemoveRequest", contracts.commentParams),
};

const createComment = paths["/coaching-comments"].post;
createComment.responses[201] = createComment.responses[200];

paths["/meal-photos"] = {
  post: operation("meal_photo.upload", bearer, "mealPhotoResponse"),
};
paths["/meal-photos/{photoId}/url"] = {
  get: operation("meal_photo.read", bearer, "mealPhotoUrlResponse", null, contracts.mealPhotoParams),
};

paths["/me/avatar"] = { put: operation("me.avatar", bearer, "avatarResponse") };
paths["/me/profile"] = {
  get: operation("me.contact", bearer, "contactResponse"),
  patch: operation("me.change_contact", bearer, "contactResponse", "contactRequest"),
};

const uploadPhoto = paths["/meal-photos"].post;
const { $schema: _meta, ...photoKey } = z.toJSONSchema(contracts.mealPhotoKey);
uploadPhoto.parameters = [{ name: "Idempotency-Key", in: "header", required: true, schema: photoKey }];
const onePhoto = {
  required: true,
  content: {
    "multipart/form-data": {
      schema: {
        type: "object", required: ["photo"], additionalProperties: false,
        properties: { photo: { type: "string", format: "binary", description: "Một ảnh, tối đa 5 MB." } },
      },
    },
  },
};
uploadPhoto.requestBody = onePhoto;
paths["/me/avatar"].put.requestBody = onePhoto;

paths["/meal-scan-quotas/me"] = {
  get: operation("meal_scan.quota", bearer, "mealScanQuotaResponse"),
};
const scan = operation("meal_scan", bearer, "mealScanResponse");
const { $schema: _scanKey, ...scanKey } = z.toJSONSchema(contracts.mealScanKey);
const { $schema: _scanMeta, ...scanFields } = z.toJSONSchema(contracts.mealScanRequest);
scan.parameters = [{ name: "Idempotency-Key", in: "header", required: true, schema: scanKey }];
scan.requestBody = {
  required: true,
  content: {
    "multipart/form-data": {
      schema: {
        ...scanFields,
        required: ["photo", ...scanFields.required],
        properties: {
          photo: { type: "string", format: "binary", description: "JPEG, PNG hoặc WebP, tối đa 300 KB." },
          ...scanFields.properties,
        },
      },
      encoding: { declaredIngredients: { contentType: "application/json" } },
    },
  },
};
content("mealScanLimitError");
for (const status of [409, 429]) {
  scan.responses[status] = {
    description: status === 409 ? "Yêu cầu đã xử lý" : "Đã chạm hạn mức",
    content: { "application/json": { schema: { oneOf: [
      { $ref: "#/components/schemas/errorEnvelope" }, { $ref: "#/components/schemas/mealScanLimitError" },
    ] } } },
  };
}
paths["/meal-scans"] = { post: scan };

paths["/push-devices/current"] = {
  put: operation("push_device.register", bearer, "pushDeviceResponse", "pushDeviceRequest"),
  delete: operation("push_device.unregister", bearer, "pushDeviceResponse"),
};

paths["/daily-journals/{dateKey}"] = {
  get: operation("daily_journal.day", bearer, "journalDayResponse", null, contracts.todayParams),
  put: operation("daily_journal.update", bearer, "journalDayResponse", "journalSaveRequest", contracts.todayParams),
};
paths["/daily-journals/{dateKey}/submit"] = {
  post: operation("daily_journal.submit", bearer, "journalDayResponse", "journalSubmitRequest", contracts.todayParams),
};
paths["/daily-journals/{dateKey}/corrections"] = {
  post: operation("daily_journal.correct", bearer, "journalDayResponse", "journalCorrectionRequest", contracts.todayParams),
};
paths["/daily-journals/{dateKey}/timeline"] = {
  get: operation("daily_journal.timeline", bearer, "journalTimelineResponse", null, contracts.todayParams),
};
paths["/wellness-targets/me"] = {
  get: operation("wellness_target.read", bearer, "wellnessTargetResponse", null, null, contracts.todayParams),
};
paths["/coaching-habits/me"] = {
  get: operation("coaching_habit.list", bearer, "habitListResponse", null, null, contracts.todayParams),
};
paths["/coaching-habits"] = {
  post: operation("coaching_habit.create", bearer, "habitResponse", "habitCreateRequest"),
};
paths["/coaching-habits/{id}"] = {
  put: operation("coaching_habit.update", bearer, "habitResponse", "habitUpdateRequest", contracts.habitParams),
};
paths["/coaching-habits/{id}/status"] = {
  post: operation("coaching_habit.status", bearer, "habitResponse", "habitStatusRequest", contracts.habitParams),
};

const createHabit = paths["/coaching-habits"].post;
createHabit.responses[201] = createHabit.responses[200];

paths["/weekly-checkins/me"] = {
  get: operation("weekly_checkin.periods", bearer, "weeklyPeriodsResponse"),
};
paths["/weekly-checkins/{weekStartDateKey}"] = {
  get: operation("weekly_checkin.read", bearer, "weeklyCheckinResponse", null, contracts.weeklyParams),
  put: operation("weekly_checkin.save", bearer, "weeklyCheckinResponse", "weeklySaveRequest", contracts.weeklyParams),
};
paths["/weekly-checkins/{weekStartDateKey}/submit"] = {
  post: operation("weekly_checkin.submit", bearer, "weeklyCheckinResponse", "weeklySubmitRequest", contracts.weeklyParams),
};
paths["/weekly-checkins/{weekStartDateKey}/corrections"] = {
  post: operation("weekly_checkin.correct", bearer, "weeklyCheckinResponse", "weeklyCorrectionRequest", contracts.weeklyParams),
};
paths["/weekly-checkins/{weekStartDateKey}/revisions"] = {
  get: operation("weekly_checkin.revisions", bearer, "weeklyHistoryResponse", null, contracts.weeklyParams, contracts.weeklyHistoryQuery),
};
paths["/progress"] = {
  get: operation("progress.read", bearer, "progressResponse", null, null, contracts.progressQuery),
};
paths["/body-assessments"] = {
  get: operation("body_assessment.list", bearer, "bodyAssessmentsResponse", null, null, contracts.assessmentQuery),
};

paths["/workout-plans/me"] = {
  get: operation("workout_plan.list", bearer, "workoutPlanListResponse", null, null, contracts.workoutPlanQuery),
};
paths["/workout-plans/{id}"] = {
  get: operation("workout_plan.detail", bearer, "workoutPlanResponse", null, contracts.workoutParams),
};
paths["/exercises"] = {
  get: operation("exercise.list", bearer, "exerciseListResponse", null, null, contracts.exerciseQuery),
};
paths["/exercises/{id}"] = {
  get: operation("exercise.detail", bearer, "exerciseDetailResponse", null, contracts.workoutParams),
};
paths["/training-bookings/me"] = {
  get: operation("training_booking.week", bearer, "trainingWeekResponse", null, null, contracts.trainingWeekQuery),
};
paths["/training-bookings/busy-times"] = {
  get: operation("training_booking.busy_times", bearer, "busyTimesResponse", null, null, contracts.busyTimesQuery),
};
paths["/training-bookings"] = {
  post: operation("training_booking.create", bearer, "bookingResponse", "bookingRequest"),
};
paths["/training-bookings/{id}"] = {
  put: operation("training_booking.update", bearer, "bookingResponse", "bookingEditRequest", contracts.workoutParams),
  delete: operation("training_booking.cancel", bearer, "bookingResponse", "bookingCancelRequest", contracts.workoutParams),
};
paths["/training-bookings"].post.responses[201] = { description: "Đã tạo", content: content("bookingResponse") };

paths["/meal-plan-preferences/me"] = {
  get: operation("meal_plan.settings", bearer, "mealSettingsResponse"),
  put: operation("meal_plan.preferences", bearer, "mealSettingsResponse", "mealPreferencesRequest"),
  delete: operation("meal_plan.clear_preferences", bearer, "mealSettingsResponse"),
};
paths["/meal-plan-suggestions"] = {
  post: operation("meal_plan.suggest", bearer, "mealSuggestionResponse", "mealSuggestionRequest"),
};
paths["/saved-meal-plans"].post = operation("saved_meal_plan.create", bearer, "savedPlanResponse", "savedPlanRequest");
paths["/saved-meal-plans/{id}"] = {
  get: operation("saved_meal_plan.detail", bearer, "savedPlanResponse", null, contracts.savedPlanParams),
  patch: operation("saved_meal_plan.rename", bearer, "savedPlanResponse", "savedPlanRenameRequest", contracts.savedPlanParams),
};
paths["/saved-meal-plans/{id}/revisions"] = {
  post: operation("saved_meal_plan.revise", bearer, "savedPlanResponse", "savedPlanReviseRequest", contracts.savedPlanParams),
};
paths["/saved-meal-plans/{id}/archive"] = {
  post: operation("saved_meal_plan.archive", bearer, "savedPlanArchiveResponse", "savedPlanArchiveRequest", contracts.savedPlanParams),
};
paths["/recipes/filters"] = {
  get: operation("recipe.public.filters", bearer, "recipeFiltersResponse"),
};
paths["/recipes/{slug}"] = {
  get: operation("recipe.public.detail", bearer, "recipeDetailResponse", null, contracts.recipeParams, contracts.recipeDetailQuery),
};
paths["/recipe-bookmarks"] = {
  get: operation("recipe_bookmark.list", bearer, "mealRecipesResponse", null, null, contracts.recipeCatalogQuery),
};
paths["/recipe-bookmarks/{id}"] = {
  put: operation("recipe_bookmark.save", bearer, "recipeBookmarkResponse", null, contracts.recipeBookmarkParams),
  delete: operation("recipe_bookmark.remove", bearer, "recipeBookmarkResponse", null, contracts.recipeBookmarkParams),
};
paths["/exercises/{exerciseId}/reviews"] = {
  get: operation("exercise_review.list", bearer, "catalogReviewsResponse", null, contracts.exerciseReviewParams, contracts.mealPageQuery),
};
paths["/exercises/{exerciseId}/reviews/me"] = {
  put: operation("exercise_review.save", bearer, "catalogReviewResponse", "catalogReviewRequest", contracts.exerciseReviewParams),
  delete: operation("exercise_review.remove", bearer, "catalogReviewRemovalResponse", null, contracts.exerciseReviewParams),
};
paths["/recipes/{recipeId}/reviews"] = {
  get: operation("recipe_review.list", bearer, "catalogReviewsResponse", null, contracts.recipeReviewParams, contracts.mealPageQuery),
};
paths["/recipes/{recipeId}/reviews/me"] = {
  put: operation("recipe_review.save", bearer, "catalogReviewResponse", "catalogReviewRequest", contracts.recipeReviewParams),
  delete: operation("recipe_review.remove", bearer, "catalogReviewRemovalResponse", null, contracts.recipeReviewParams),
};
paths["/exercise-suggestions"] = {
  post: operation("exercise_suggestion.create", bearer, "exerciseSuggestionResponse", "exerciseSuggestionRequest"),
};
paths["/exercise-suggestions"].post.responses[201] = { description: "Đã nhận góp ý", content: content("exerciseSuggestionResponse") };
for (const path of ["/saved-meal-plans", "/saved-meal-plans/{id}/revisions"]) {
  paths[path].post.responses[201] = { description: "Đã tạo", content: content("savedPlanResponse") };
}

paths["/ai-chat-capabilities"] = {
  get: operation("ai_chat.capabilities", bearer, "assistantCapabilitiesResponse"),
};
paths["/ai-conversations"] = {
  get: operation("ai_chat.list", bearer, "assistantListResponse"),
};
paths["/ai-conversations/{id}"] = {
  get: operation("ai_chat.detail", bearer, "assistantConversationResponse", null, contracts.assistantConversationParams),
};
paths["/ai-messages"] = {
  post: operation("ai_chat.send", bearer, "assistantEvent", "assistantRequest"),
};

const stream = paths["/ai-messages"].post.responses[200];
stream.description = "Luồng SSE. Mỗi dòng data chứa một đối tượng JSON theo schema assistantEvent.";
stream.content = { "text/event-stream": stream.content["application/json"] };

paths["/ai-conversations"].delete = operation("ai_chat.clear", bearer, "assistantRemovedResponse");
paths["/ai-conversations/{id}"].delete =
  operation("ai_chat.remove", bearer, "assistantRemovedResponse", null, contracts.assistantConversationParams);
paths["/ai-conversations/{id}/reports"] = {
  post: operation("ai_chat.report", bearer, "assistantReportResponse", "assistantReportRequest", contracts.assistantConversationParams),
};
paths["/ai-conversations/{id}/feedback"] = {
  post: operation("ai_chat.feedback", bearer, "assistantFeedbackResponse", "assistantFeedbackRequest", contracts.assistantConversationParams),
};

paths["/practice-center"] = {
  get: operation("practice_center.read", bearer, "practiceCenterResponse"),
};
paths["/practice-center/messages"] = {
  post: operation("practice_center.send", bearer, "practiceEmailResponse", "practiceEmailRequest"),
};

paths["/ai-memories/me"] = {
  get: operation("ai_memory.read", bearer, "aiMemoryResponse"),
  put: operation("ai_memory.consent", bearer, "aiMemoryResponse", "aiMemoryConsentRequest"),
  delete: operation("ai_memory.clear", bearer, "aiMemoryResponse"),
};
paths["/ai-memories/me/{kind}"] = {
  put: operation("ai_memory.save", bearer, "aiMemoryResponse", "aiMemoryRequest", contracts.aiMemoryParams),
  delete: operation("ai_memory.remove", bearer, "aiMemoryResponse", null, contracts.aiMemoryParams),
};

paths["/coach-capabilities"] = {
  get: operation("coach.capabilities", bearer, "coachCapabilitiesResponse"),
};
paths["/coach-capabilities"].get.parameters = [{
  name: "X-App-Meal-Features", in: "header", required: false, schema: { type: "string", const: "1" },
  description: "Nhận các trường quyền bữa ăn bổ sung trên app.",
}, {
  name: "X-App-Assistant", in: "header", required: false, schema: { type: "string", const: "1" },
  description: "Nhận quyền trò chuyện với HT Assistant.",
}, {
  name: "X-App-Coach-Clients", in: "header", required: false, schema: { type: "string", const: "1" },
  description: "Nhận quyền xem khách và lịch dạy trên app.",
}];
paths["/coach-clients"] = {
  get: operation("coach_client.list", bearer, "coachClientsResponse"),
};
paths["/coach-clients/{clientId}"] = {
  get: operation("coach_client.detail", bearer, "coachClientResponse", null, contracts.coachClientParams, contracts.coachClientQuery),
};
paths["/coach-clients/{clientId}/photos/{photoId}/url"] = {
  get: operation("coach_client.photo", bearer, "mealPhotoUrlResponse", null, contracts.coachClientPhotoParams, contracts.coachMealParams),
};
paths["/coach-clients/{clientId}/workout-plans"] = {
  get: operation("coach_client.workouts", bearer, "workoutPlanListResponse", null, contracts.coachClientParams, contracts.mealPageQuery),
};
paths["/coach-clients/{clientId}/workout-plans/{planId}"] = {
  get: operation("coach_client.workout", bearer, "workoutPlanResponse", null, contracts.coachClientWorkoutParams),
};
paths["/coach-clients/{clientId}/body-assessments"] = {
  get: operation("coach_client.assessments", bearer, "bodyAssessmentsResponse", null, contracts.coachClientParams, contracts.assessmentQuery),
};
paths["/coach-attention-items/{clientId}"] = {
  get: operation("coach_client.attention", bearer, "coachClientAttentionResponse", null, contracts.coachClientParams, contracts.coachClientAttentionQuery),
};
paths["/coach-schedules"] = {
  get: operation("coach_schedule.list", bearer, "coachSchedulesResponse", null, null, contracts.mealPageQuery),
  post: operation("coach_schedule.create", bearer, "bookingResponse", "coachScheduleRequest"),
};
paths["/coach-schedules"].post.responses[201] = { description: "Đã tạo", content: content("bookingResponse") };
paths["/coach-schedules/busy-times"] = {
  get: operation("coach_schedule.busy_times", bearer, "busyTimesResponse", null, null, contracts.busyTimesQuery),
};
paths["/coach-schedules/{id}"] = {
  put: operation("coach_schedule.update", bearer, "bookingResponse", "coachScheduleEditRequest", contracts.workoutParams),
  delete: operation("coach_schedule.cancel", bearer, "bookingResponse", "bookingCancelRequest", contracts.workoutParams),
};
paths["/coach-workout-plans"] = {
  get: operation("coach_plan.list", bearer, "coachPlansResponse", null, null, contracts.coachPlanQuery),
  post: operation("coach_plan.create", bearer, "coachPlanResponse", "coachPlanRequest"),
};
paths["/coach-workout-plans/{id}"] = {
  get: operation("coach_plan.detail", bearer, "coachPlanResponse", null, contracts.workoutParams),
  put: operation("coach_plan.update", bearer, "coachPlanResponse", "coachPlanEditRequest", contracts.workoutParams),
  delete: operation("coach_plan.delete", bearer, "coachPlanRemovedResponse", null, contracts.workoutParams),
};
paths["/coach-workout-plans/{id}/assessment"] = {
  put: operation("coach_plan.assess", bearer, "coachPlanResponse", "coachPlanAssessmentRequest", contracts.workoutParams),
};
paths["/coach-workout-plans/{id}/duplicate"] = {
  post: operation("coach_plan.duplicate", bearer, "coachPlanResponse", "coachPlanCopyRequest", contracts.workoutParams),
};
paths["/coach-workout-plans/{id}/comments"] = {
  get: operation("coach_plan.comments", bearer, "commentThreadResponse", null, contracts.workoutParams, contracts.mealPageQuery),
  post: operation("coach_plan.comment", bearer, "commentResponse", "coachMealCommentRequest", contracts.workoutParams),
};
for (const [path, name] of [["", "coachPlanResponse"], ["/{id}/duplicate", "coachPlanResponse"], ["/{id}/comments", "commentResponse"]]) {
  paths["/coach-workout-plans" + path].post.responses[201] = { description: "Đã tạo", content: content(name) };
}
paths["/f1-customers"] = {
  get: operation("f1_customer.list", bearer, "f1CustomersResponse"),
  post: operation("f1_customer.create", bearer, "f1CustomerResponse", "f1CustomerRequest"),
};
paths["/f1-customers"].post.responses[201] = { description: "Đã tạo", content: content("f1CustomerResponse") };
paths["/deleted-f1-customers"] = { get: operation("f1_customer.deleted", bearer, "deletedF1CustomersResponse") };
paths["/f1-customers/{id}"] = {
  get: operation("f1_customer.detail", bearer, "f1CustomerResponse", null, contracts.workoutParams),
  delete: operation("f1_customer.delete", bearer, "f1CustomerRemovedResponse", null, contracts.workoutParams),
};
paths["/f1-customers/{id}/restore"] = {
  post: operation("f1_customer.restore", bearer, "f1CustomerResponse", null, contracts.workoutParams),
};
paths["/f1-customers/{id}/intake"] = {
  get: operation("f1_customer.intake", bearer, "f1IntakeResponse", null, contracts.workoutParams),
  patch: operation("f1_customer.save_intake", bearer, "f1IntakeResponse", "f1IntakeDraftRequest", contracts.workoutParams),
};
paths["/f1-customers/{id}/intake/submit"] = {
  post: operation("f1_customer.submit_intake", bearer, "f1CustomerResponse", "f1IntakeRequest", contracts.workoutParams),
};
paths["/f1-customers/{id}/assessment"] = {
  get: operation("f1_customer.assessment", bearer, "f1AssessmentResponse", null, contracts.workoutParams),
  put: operation("f1_customer.save_assessment", bearer, "f1AssessmentResponse", "f1AssessmentRequest", contracts.workoutParams),
};
paths["/f1-customers/{id}/phase-reviews"] = {
  get: operation("f1_customer.phase_reviews", bearer, "f1PhaseReviewsResponse", null, contracts.workoutParams),
};
paths["/f1-customers/{id}/phase-reviews/{stage}"] = {
  put: operation("f1_customer.save_phase_review", bearer, "f1PhaseReviewsResponse", "f1PhaseReviewRequest", contracts.f1PhaseReviewParams),
  delete: operation("f1_customer.delete_phase_review", bearer, "f1PhaseReviewsResponse", null, contracts.f1PhaseReviewParams),
};
paths["/f1-customers/{id}/phase-reviews/{stage}/goals"] = {
  put: operation("f1_customer.save_stage_goals", bearer, "f1PhaseReviewsResponse", "f1StageGoalsRequest", contracts.f1PhaseReviewParams),
};
paths["/f1-customers/{id}/photos"] = {
  get: operation("f1_customer.photos", bearer, "f1PhotosResponse", null, contracts.workoutParams),
};
paths["/f1-customers/{id}/photos/{view}"] = {
  put: operation("f1_customer.save_photo", bearer, "f1PhotosResponse", null, contracts.f1PhotoParams),
  delete: operation("f1_customer.delete_photo", bearer, "f1PhotosResponse", null, contracts.f1PhotoParams),
};
paths["/f1-customers/{id}/photos/{view}"].put.requestBody = onePhoto;
paths["/f1-customers/{id}/photos/{view}/url"] = {
  get: operation("f1_customer.photo", bearer, "mealPhotoUrlResponse", null, contracts.f1PhotoParams),
};
paths["/f1-customers/{id}/prediction"] = {
  get: operation("f1_customer.prediction", bearer, "f1PredictionResponse", null, contracts.workoutParams),
  post: operation("f1_customer.create_prediction", bearer, "f1PredictionResponse", "f1PredictionRequest", contracts.workoutParams),
};
paths["/f1-customers/{id}/stage-photos/{stage}"] = {
  get: operation("f1_customer.stage_photos", bearer, "f1StagePhotosResponse", null, contracts.f1StagePhotosParams),
};
paths["/f1-customers/{id}/stage-photos/{stage}/{view}"] = {
  put: operation("f1_customer.save_stage_photo", bearer, "f1StagePhotosResponse", null, contracts.f1StagePhotoParams),
};
paths["/f1-customers/{id}/stage-photos/{stage}/{view}"].put.requestBody = onePhoto;
paths["/f1-customers/{id}/stage-photos/{stage}/{photo}/url"] = {
  get: operation("f1_customer.stage_photo", bearer, "mealPhotoUrlResponse", null, contracts.f1StagePhotoUrlParams),
};
paths["/f1-customers/{id}/stage-photos/{stage}/projections"] = {
  post: operation("f1_customer.create_stage_projection", bearer, "f1StagePhotosResponse", "f1StageProjectionRequest", contracts.f1StagePhotosParams),
};
paths["/f1-customers/{id}/stage-design"] = {
  get: operation("f1_customer.stage_design", bearer, "f1StageDesignResponse", null, contracts.workoutParams),
  put: operation("f1_customer.save_stage_design", bearer, "f1StageDesignResponse", "f1StageDesignRequest", contracts.workoutParams),
};
paths["/f1-customers/{id}/stage-design/suggestion"] = {
  get: operation("f1_customer.stage_suggestion", bearer, "f1StageSuggestionResponse", null, contracts.workoutParams, contracts.f1StageSuggestionQuery),
};
paths["/f1-customers/{id}/plan-mode"] = {
  put: operation("f1_customer.switch_plan_mode", bearer, "f1StageDesignResponse", "f1PlanModeRequest", contracts.workoutParams),
};
paths["/f1-customers/{id}/summary"] = {
  get: operation("f1_customer.summary", bearer, "f1SummaryResponse", null, contracts.workoutParams),
};
paths["/f1-customers/{id}/report"] = {
  get: operation("f1_customer.report", bearer, "f1ReportResponse", null, contracts.workoutParams),
  post: operation("f1_customer.create_report", bearer, "f1ReportResponse", "f1ReportRequest", contracts.workoutParams),
};
paths["/f1-customers/{id}/test-permission"] = {
  put: operation("f1_customer.test_permission", bearer, "f1CustomerResponse", "f1TestPermissionRequest", contracts.workoutParams),
};
paths["/coach-online-workouts"] = {
  get: operation("coach_online_workout.list", bearer, "coachOnlineWorkoutsResponse", null, undefined, contracts.coachOnlineWorkoutQuery),
};
paths["/coach-online-workouts/{clientId}/{dateKey}"] = {
  get: operation("coach_online_workout.read", bearer, "coachOnlineWorkoutResponse", null, contracts.coachOnlineWorkoutParams),
  put: operation("coach_online_workout.save", bearer, "coachOnlineWorkoutResponse", "coachOnlineWorkoutRequest", contracts.coachOnlineWorkoutParams),
  delete: operation("coach_online_workout.delete", bearer, "coachOnlineWorkoutRemovedResponse", null, contracts.coachOnlineWorkoutParams),
};
paths["/coach-online-workouts/{clientId}/{dateKey}"].put.responses[201] = { description: "Đã tạo", content: content("coachOnlineWorkoutResponse") };
paths["/coach-online-workouts/{clientId}/{dateKey}/comments"] = {
  get: operation("coach_online_workout.comments", bearer, "commentThreadResponse", null, contracts.coachOnlineWorkoutParams, contracts.mealPageQuery),
  post: operation("coach_online_workout.comment", bearer, "commentResponse", "coachMealCommentRequest", contracts.coachOnlineWorkoutParams),
};
paths["/coach-online-workouts/{clientId}/{dateKey}/comments"].post.responses[201] = { description: "Đã tạo", content: content("commentResponse") };
paths["/coach-packages"] = {
  get: operation("coach_package.list", bearer, "coachPackagesResponse"),
  post: operation("coach_package.create", bearer, "coachPackageResponse", "coachPackageRequest"),
};
paths["/coach-packages"].post.responses[201] = { description: "Đã tạo", content: content("coachPackageResponse") };
paths["/coach-packages/{id}"] = {
  get: operation("coach_package.read", bearer, "coachPackageResponse", null, contracts.workoutParams),
  put: operation("coach_package.update", bearer, "coachPackageResponse", "coachPackageEditRequest", contracts.workoutParams),
};
paths["/coach-contracts"] = {
  get: operation("coach_contract.list", bearer, "coachContractsResponse"),
  post: operation("coach_contract.create", bearer, "coachContractResponse", "coachContractRequest"),
};
paths["/coach-contracts"].post.responses[201] = { description: "Đã tạo", content: content("coachContractResponse") };
paths["/coach-contracts/available-packages"] = {
  get: operation("coach_contract.available_packages", bearer, "coachContractOrdersResponse"),
};
paths["/coach-contracts/{id}"] = {
  get: operation("coach_contract.read", bearer, "coachContractResponse", null, contracts.workoutParams),
  put: operation("coach_contract.update", bearer, "coachContractResponse", "coachContractEditRequest", contracts.workoutParams),
};
paths["/coach-contracts/{id}/send"] = {
  post: operation("coach_contract.send", bearer, "coachContractResponse", "coachContractSendRequest", contracts.workoutParams),
};
paths["/coach-contracts/{id}/cancel"] = {
  post: operation("coach_contract.cancel", bearer, "coachContractResponse", null, contracts.workoutParams),
};
paths["/coach-contracts/{id}/pdf"] = {
  get: operation("coach_contract.pdf", bearer, "contractPdfResponse", null, contracts.workoutParams),
};
paths["/me/contracts"] = { get: operation("contract.me", bearer, "myContractsResponse") };
paths["/me/contracts/{id}"] = {
  get: operation("contract.me_read", bearer, "myContractResponse", null, contracts.workoutParams),
};
paths["/me/contracts/{id}/view"] = {
  post: operation("contract.me_view", bearer, "myContractResponse", null, contracts.workoutParams),
};
paths["/me/contracts/{id}/sign"] = {
  post: operation("contract.me_sign", bearer, "myContractResponse", "contractSignRequest", contracts.workoutParams),
};
paths["/me/contracts/{id}/download"] = {
  post: operation("contract.me_download", bearer, "contractPdfResponse", null, contracts.workoutParams),
};
paths["/coach-demo-videos"] = {
  post: operation("coach_demo_video.create", bearer, "coachDemoVideoResponse"),
};
paths["/coach-demo-videos"].post.responses[201] = { description: "Đã tạo", content: content("coachDemoVideoResponse") };
paths["/self-assessments"] = {
  get: operation("self_assessment.list", bearer, "selfAssessmentsResponse", null, null, contracts.selfAssessmentQuery),
};
paths["/self-assessments/me"] = {
  get: operation("self_assessment.read", bearer, "selfAssessmentResponse"),
};
paths["/self-assessments/me/draft"] = {
  put: operation("self_assessment.draft", bearer, "selfAssessmentDraftResponse", "selfAssessmentDraftRequest"),
};
paths["/self-assessments/{id}/submit"] = {
  post: operation("self_assessment.submit", bearer, "selfAssessmentCompletedResponse", null, contracts.selfAssessmentParams),
};
paths["/online-workouts"] = {
  get: operation("online_workout.list", bearer, "onlineWorkoutsResponse", null, null, contracts.onlineWorkoutQuery),
};
paths["/online-workouts/{dateKey}"] = {
  get: operation("online_workout.read", bearer, "onlineWorkoutResponse", null, contracts.onlineWorkoutParams),
};
paths["/online-workouts/{dateKey}/exercises/{exerciseId}/note"] = {
  put: operation("online_workout.note", bearer, "onlineWorkoutSavedResponse", "onlineWorkoutNoteRequest", contracts.onlineWorkoutExerciseParams),
};
paths["/online-workouts/{dateKey}/exercises/{exerciseId}/video"] = {
  put: operation("online_workout.video", bearer, "onlineWorkoutSavedResponse", null, contracts.onlineWorkoutExerciseParams),
  delete: operation("online_workout.video_remove", bearer, "onlineWorkoutSavedResponse", null, contracts.onlineWorkoutExerciseParams),
};
paths["/coach-demo-videos"].post.requestBody = paths["/online-workouts/{dateKey}/exercises/{exerciseId}/video"].put.requestBody = {
  required: true,
  content: {
    "multipart/form-data": {
      schema: {
        type: "object", required: ["video"], additionalProperties: false,
        properties: { video: { type: "string", format: "binary", description: "Một video, tối đa 25 MB." } },
      },
    },
  },
};
paths["/coach-body-assessments/{clientId}"] = {
  get: operation("coach_assessment.read", bearer, "coachAssessmentReadResponse", null, contracts.coachAssessmentClientParams, contracts.coachAssessmentQuery),
};
paths["/coach-body-assessments/{clientId}/{weekStartDateKey}"] = {
  put: operation("coach_assessment.save", bearer, "coachAssessmentResponse", "coachAssessmentSaveRequest", contracts.coachAssessmentParams),
};
paths["/coach-body-assessments/{clientId}/{weekStartDateKey}/publish"] = {
  post: operation("coach_assessment.publish", bearer, "coachAssessmentResponse", "coachAssessmentPublishRequest", contracts.coachAssessmentParams),
};
paths["/coach-wellness-targets/{clientId}"] = {
  get: operation("coach_target.read", bearer, "coachTargetResponse", null, contracts.coachGoalParams),
  put: operation("coach_target.save", bearer, "coachTargetResponse", "coachTargetRequest", contracts.coachGoalParams),
};
paths["/coach-habits"] = {
  get: operation("coach_habit.list", bearer, "habitListResponse", null, null, contracts.coachHabitQuery),
  post: operation("coach_habit.create", bearer, "habitResponse", "coachHabitRequest"),
};
paths["/coach-habits"].post.responses[201] = { description: "Đã tạo", content: content("habitResponse") };
paths["/coach-habits/{id}"] = {
  put: operation("coach_habit.update", bearer, "habitResponse", "coachHabitEditRequest", contracts.habitParams),
};
paths["/coach-habits/{id}/archive"] = {
  post: operation("coach_habit.archive", bearer, "habitResponse", "coachHabitArchiveRequest", contracts.habitParams),
};
paths["/coach-meals"] = {
  get: operation("coach_meal.list", bearer, "coachMealFeedResponse", null, null, contracts.coachMealQuery),
};
paths["/coach-meals/{journalId}"] = {
  get: operation("coach_meal.detail", bearer, "coachMealResponse", null, contracts.coachMealParams),
};
paths["/coach-meals/{journalId}/photos/{photoId}/url"] = {
  get: operation("coach_meal.photo", bearer, "mealPhotoUrlResponse", null, contracts.coachMealPhotoParams),
};
paths["/coach-meals/{journalId}/read"] = {
  post: operation("coach_meal.read", bearer, "coachMealReadResponse", null, contracts.coachMealParams),
};
const coachComments = paths["/coach-meals/{journalId}/comments"] = {
  get: operation("coach_meal.comments", bearer, "commentThreadResponse", null, contracts.coachMealParams, contracts.mealPageQuery),
  post: operation("coach_meal.comment", bearer, "commentResponse", "coachMealCommentRequest", contracts.coachMealParams),
};
coachComments.post.responses[201] = coachComments.post.responses[200];
paths["/orders/checkin-options"] = {
  get: operation("order.checkin_options", bearer, "checkinOptionsResponse", null, null, contracts.checkinOptionsQuery),
};
paths["/check-ins"] = {
  get: operation("checkin.list", bearer, "checkinHistoryResponse", null, null, contracts.checkinHistoryQuery),
  post: operation("checkin.create", bearer, "checkinCreateResponse", "checkinCreateRequest"),
};
const createCheckin = paths["/check-ins"].post;
createCheckin.responses[201] = { ...createCheckin.responses[200], description: "Đã ghi nhận buổi tập" };
createCheckin.responses[200].description = "Buổi tập đã được ghi nhận trước đó";
paths["/check-ins/{id}"] = {
  put: operation("checkin.update", bearer, "checkinUpdateResponse", "checkinUpdateRequest", contracts.checkinParams),
  delete: operation("checkin.delete", bearer, "checkinDeleteResponse", null, contracts.checkinParams),
};

const api = {
  openapi: "3.1.0",
  info: { title: "HT Coaching", version: "1.1.0", description: "Chỉ nhận các tham số được khai báo cho từng thao tác." },
  servers: [{ url: "/api/v1" }],
  paths,
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      cookieAuth: { type: "apiKey", in: "cookie", name: "accessToken" },
      csrfCookie: { type: "apiKey", in: "cookie", name: "csrfToken" },
      csrfHeader: { type: "apiKey", in: "header", name: "x-csrf-token" },
    },
    schemas,
  },
};

// Giữ mỗi thao tác và schema trên một dòng để diff chỉ chạm phần có thay đổi.
function format(value, depth = 0) {
  if (!value || typeof value !== "object" || Array.isArray(value) || depth >= 3) return JSON.stringify(value);
  const indent = "  ".repeat(depth);
  const lines = Object.entries(value).map(([key, item]) =>
    indent + "  " + JSON.stringify(key) + ": " + format(item, depth + 1));
  return "{\n" + lines.join(",\n") + "\n" + indent + "}";
}

const directory = new URL("../openapi/", import.meta.url);
const output = new URL("v1.json", directory);
const rendered = format(api) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8").replaceAll("\r\n", "\n") !== rendered) {
    console.error("openapi/v1.json đã cũ. Hãy chạy npm run openapi trong packages/contracts.");
    process.exitCode = 1;
  }
} else {
  mkdirSync(directory, { recursive: true });
  writeFileSync(output, rendered);
}
