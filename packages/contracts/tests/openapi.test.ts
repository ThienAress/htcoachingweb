import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { z } from "zod";
import * as schemas from "../src/index.js";

const api = JSON.parse(readFileSync(new URL("../openapi/v1.json", import.meta.url), "utf8"));
const schemasInFile = api.components.schemas;

it("OpenAPI 3.1 ghi đủ thao tác và trỏ tới đúng schema Zod", () => {
  expect(api.openapi).toBe("3.1.0");
  expect(api.servers).toEqual([{ url: "/api/v1" }]);
  const contracts: Record<string, (string | undefined)[]> = {};
  for (const [path, methods] of Object.entries<Record<string, any>>(api.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      const ref = (value: typeof operation) => (value?.content["application/json"] ?? value?.content["text/event-stream"])?.schema.$ref.split("/").pop();
      const multipart = !!operation.requestBody?.content["multipart/form-data"];
      contracts[method + " " + path] = [multipart ? undefined : ref(operation.requestBody), ref(operation.responses[200])];
      expect(ref(operation.responses.default)).toBe("errorEnvelope");
    }
  }
  expect(Object.keys(api.paths["/ai-messages"].post.responses[200].content)).toEqual(["text/event-stream"]);
  expect(contracts).toEqual({
    "get /coach-clients": [undefined, "coachClientsResponse"],
    "get /coach-clients/{clientId}": [undefined, "coachClientResponse"],
    "get /coach-clients/{clientId}/photos/{photoId}/url": [undefined, "mealPhotoUrlResponse"],
    "get /coach-clients/{clientId}/workout-plans": [undefined, "workoutPlanListResponse"],
    "get /coach-clients/{clientId}/workout-plans/{planId}": [undefined, "workoutPlanResponse"],
    "get /coach-clients/{clientId}/body-assessments": [undefined, "bodyAssessmentsResponse"],
    "get /coach-attention-items/{clientId}": [undefined, "coachClientAttentionResponse"],
    "get /coach-schedules": [undefined, "coachSchedulesResponse"],
    "post /coach-schedules": ["coachScheduleRequest", "bookingResponse"],
    "get /coach-schedules/busy-times": [undefined, "busyTimesResponse"],
    "put /coach-schedules/{id}": ["coachScheduleEditRequest", "bookingResponse"],
    "delete /coach-schedules/{id}": ["bookingCancelRequest", "bookingResponse"],
    "get /coach-workout-plans": [undefined, "coachPlansResponse"],
    "post /coach-workout-plans": ["coachPlanRequest", "coachPlanResponse"],
    "get /coach-workout-plans/{id}": [undefined, "coachPlanResponse"],
    "put /coach-workout-plans/{id}": ["coachPlanEditRequest", "coachPlanResponse"],
    "delete /coach-workout-plans/{id}": [undefined, "coachPlanRemovedResponse"],
    "put /coach-workout-plans/{id}/assessment": ["coachPlanAssessmentRequest", "coachPlanResponse"],
    "post /coach-workout-plans/{id}/duplicate": ["coachPlanCopyRequest", "coachPlanResponse"],
    "get /coach-workout-plans/{id}/comments": [undefined, "commentThreadResponse"],
    "post /coach-workout-plans/{id}/comments": ["coachMealCommentRequest", "commentResponse"],
    "get /f1-customers": [undefined, "f1CustomersResponse"],
    "post /f1-customers": ["f1CustomerRequest", "f1CustomerResponse"],
    "get /deleted-f1-customers": [undefined, "deletedF1CustomersResponse"],
    "get /f1-customers/{id}": [undefined, "f1CustomerResponse"],
    "delete /f1-customers/{id}": [undefined, "f1CustomerRemovedResponse"],
    "post /f1-customers/{id}/restore": [undefined, "f1CustomerResponse"],
    "get /f1-customers/{id}/intake": [undefined, "f1IntakeResponse"],
    "patch /f1-customers/{id}/intake": ["f1IntakeDraftRequest", "f1IntakeResponse"],
    "post /f1-customers/{id}/intake/submit": ["f1IntakeRequest", "f1CustomerResponse"],
    "get /f1-customers/{id}/assessment": [undefined, "f1AssessmentResponse"],
    "put /f1-customers/{id}/assessment": ["f1AssessmentRequest", "f1AssessmentResponse"],
    "get /f1-customers/{id}/phase-reviews": [undefined, "f1PhaseReviewsResponse"],
    "put /f1-customers/{id}/phase-reviews/{stage}": ["f1PhaseReviewRequest", "f1PhaseReviewsResponse"],
    "delete /f1-customers/{id}/phase-reviews/{stage}": [undefined, "f1PhaseReviewsResponse"],
    "put /f1-customers/{id}/phase-reviews/{stage}/goals": ["f1StageGoalsRequest", "f1PhaseReviewsResponse"],
    "get /f1-customers/{id}/photos": [undefined, "f1PhotosResponse"],
    "put /f1-customers/{id}/photos/{view}": [undefined, "f1PhotosResponse"],
    "delete /f1-customers/{id}/photos/{view}": [undefined, "f1PhotosResponse"],
    "get /f1-customers/{id}/photos/{view}/url": [undefined, "mealPhotoUrlResponse"],
    "get /f1-customers/{id}/prediction": [undefined, "f1PredictionResponse"],
    "post /f1-customers/{id}/prediction": ["f1PredictionRequest", "f1PredictionResponse"],
    "get /f1-customers/{id}/stage-photos/{stage}": [undefined, "f1StagePhotosResponse"],
    "put /f1-customers/{id}/stage-photos/{stage}/{view}": [undefined, "f1StagePhotosResponse"],
    "get /f1-customers/{id}/stage-photos/{stage}/{photo}/url": [undefined, "mealPhotoUrlResponse"],
    "post /f1-customers/{id}/stage-photos/{stage}/projections": ["f1StageProjectionRequest", "f1StagePhotosResponse"],
    "get /f1-customers/{id}/summary": [undefined, "f1SummaryResponse"],
    "get /f1-customers/{id}/stage-design": [undefined, "f1StageDesignResponse"],
    "put /f1-customers/{id}/stage-design": ["f1StageDesignRequest", "f1StageDesignResponse"],
    "get /f1-customers/{id}/stage-design/suggestion": [undefined, "f1StageSuggestionResponse"],
    "put /f1-customers/{id}/plan-mode": ["f1PlanModeRequest", "f1StageDesignResponse"],
    "get /f1-customers/{id}/report": [undefined, "f1ReportResponse"],
    "post /f1-customers/{id}/report": ["f1ReportRequest", "f1ReportResponse"],
    "put /f1-customers/{id}/test-permission": ["f1TestPermissionRequest", "f1CustomerResponse"],
    "get /coach-online-workouts": [undefined, "coachOnlineWorkoutsResponse"],
    "get /coach-online-workouts/{clientId}/{dateKey}": [undefined, "coachOnlineWorkoutResponse"],
    "put /coach-online-workouts/{clientId}/{dateKey}": ["coachOnlineWorkoutRequest", "coachOnlineWorkoutResponse"],
    "delete /coach-online-workouts/{clientId}/{dateKey}": [undefined, "coachOnlineWorkoutRemovedResponse"],
    "get /coach-online-workouts/{clientId}/{dateKey}/comments": [undefined, "commentThreadResponse"],
    "post /coach-online-workouts/{clientId}/{dateKey}/comments": ["coachMealCommentRequest", "commentResponse"],
    "get /self-assessments": [undefined, "selfAssessmentsResponse"],
    "get /self-assessments/me": [undefined, "selfAssessmentResponse"],
    "put /self-assessments/me/draft": ["selfAssessmentDraftRequest", "selfAssessmentDraftResponse"],
    "post /self-assessments/{id}/submit": [undefined, "selfAssessmentCompletedResponse"],
    "post /coach-demo-videos": [undefined, "coachDemoVideoResponse"],
    "get /coach-packages": [undefined, "coachPackagesResponse"],
    "post /coach-packages": ["coachPackageRequest", "coachPackageResponse"],
    "get /coach-packages/{id}": [undefined, "coachPackageResponse"],
    "put /coach-packages/{id}": ["coachPackageEditRequest", "coachPackageResponse"],
    "get /online-workouts": [undefined, "onlineWorkoutsResponse"],
    "get /online-workouts/{dateKey}": [undefined, "onlineWorkoutResponse"],
    "put /online-workouts/{dateKey}/exercises/{exerciseId}/note": ["onlineWorkoutNoteRequest", "onlineWorkoutSavedResponse"],
    "put /online-workouts/{dateKey}/exercises/{exerciseId}/video": [undefined, "onlineWorkoutSavedResponse"],
    "delete /online-workouts/{dateKey}/exercises/{exerciseId}/video": [undefined, "onlineWorkoutSavedResponse"],
    "get /coach-body-assessments/{clientId}": [undefined, "coachAssessmentReadResponse"],
    "put /coach-body-assessments/{clientId}/{weekStartDateKey}": ["coachAssessmentSaveRequest", "coachAssessmentResponse"],
    "post /coach-body-assessments/{clientId}/{weekStartDateKey}/publish": ["coachAssessmentPublishRequest", "coachAssessmentResponse"],
    "get /coach-wellness-targets/{clientId}": [undefined, "coachTargetResponse"],
    "put /coach-wellness-targets/{clientId}": ["coachTargetRequest", "coachTargetResponse"],
    "get /coach-habits": [undefined, "habitListResponse"],
    "post /coach-habits": ["coachHabitRequest", "habitResponse"],
    "put /coach-habits/{id}": ["coachHabitEditRequest", "habitResponse"],
    "post /coach-habits/{id}/archive": ["coachHabitArchiveRequest", "habitResponse"],
    "post /ai-conversations/{id}/reports": ["assistantReportRequest", "assistantReportResponse"],
    "post /ai-conversations/{id}/feedback": ["assistantFeedbackRequest", "assistantFeedbackResponse"],
    "get /practice-center": [undefined, "practiceCenterResponse"],
    "post /practice-center/messages": ["practiceEmailRequest", "practiceEmailResponse"],
    "get /ai-memories/me": [undefined, "aiMemoryResponse"],
    "put /ai-memories/me": ["aiMemoryConsentRequest", "aiMemoryResponse"],
    "delete /ai-memories/me": [undefined, "aiMemoryResponse"],
    "put /ai-memories/me/{kind}": ["aiMemoryRequest", "aiMemoryResponse"],
    "delete /ai-memories/me/{kind}": [undefined, "aiMemoryResponse"],
    "get /ai-chat-capabilities": [undefined, "assistantCapabilitiesResponse"],
    "get /ai-conversations": [undefined, "assistantListResponse"],
    "get /ai-conversations/{id}": [undefined, "assistantConversationResponse"],
    "delete /ai-conversations": [undefined, "assistantRemovedResponse"],
    "delete /ai-conversations/{id}": [undefined, "assistantRemovedResponse"],
    "post /ai-messages": ["assistantRequest", "assistantEvent"],
    "get /meal-plan-preferences/me": [undefined, "mealSettingsResponse"],
    "put /meal-plan-preferences/me": ["mealPreferencesRequest", "mealSettingsResponse"],
    "delete /meal-plan-preferences/me": [undefined, "mealSettingsResponse"],
    "post /meal-plan-suggestions": ["mealSuggestionRequest", "mealSuggestionResponse"],
    "post /saved-meal-plans": ["savedPlanRequest", "savedPlanResponse"],
    "get /saved-meal-plans/{id}": [undefined, "savedPlanResponse"],
    "patch /saved-meal-plans/{id}": ["savedPlanRenameRequest", "savedPlanResponse"],
    "post /saved-meal-plans/{id}/revisions": ["savedPlanReviseRequest", "savedPlanResponse"],
    "post /saved-meal-plans/{id}/archive": ["savedPlanArchiveRequest", "savedPlanArchiveResponse"],
    "get /me/profile": [undefined, "contactResponse"],
    "patch /me/profile": ["contactRequest", "contactResponse"],
    "get /recipes/filters": [undefined, "recipeFiltersResponse"],
    "get /recipes/{slug}": [undefined, "recipeDetailResponse"],
    "get /recipe-bookmarks": [undefined, "mealRecipesResponse"],
    "put /recipe-bookmarks/{id}": [undefined, "recipeBookmarkResponse"],
    "delete /recipe-bookmarks/{id}": [undefined, "recipeBookmarkResponse"],
    "get /exercises/{exerciseId}/reviews": [undefined, "catalogReviewsResponse"],
    "put /exercises/{exerciseId}/reviews/me": ["catalogReviewRequest", "catalogReviewResponse"],
    "delete /exercises/{exerciseId}/reviews/me": [undefined, "catalogReviewRemovalResponse"],
    "get /recipes/{recipeId}/reviews": [undefined, "catalogReviewsResponse"],
    "put /recipes/{recipeId}/reviews/me": ["catalogReviewRequest", "catalogReviewResponse"],
    "delete /recipes/{recipeId}/reviews/me": [undefined, "catalogReviewRemovalResponse"],
    "post /exercise-suggestions": ["exerciseSuggestionRequest", "exerciseSuggestionResponse"],
    "get /workout-plans/me": [undefined, "workoutPlanListResponse"],
    "get /workout-plans/{id}": [undefined, "workoutPlanResponse"],
    "get /exercises": [undefined, "exerciseListResponse"],
    "get /exercises/{id}": [undefined, "exerciseDetailResponse"],
    "get /training-bookings/me": [undefined, "trainingWeekResponse"],
    "get /training-bookings/busy-times": [undefined, "busyTimesResponse"],
    "post /training-bookings": ["bookingRequest", "bookingResponse"],
    "put /training-bookings/{id}": ["bookingEditRequest", "bookingResponse"],
    "delete /training-bookings/{id}": ["bookingCancelRequest", "bookingResponse"],
    "get /coach-capabilities": [undefined, "coachCapabilitiesResponse"],
    "get /coach-meals": [undefined, "coachMealFeedResponse"],
    "get /coach-meals/{journalId}": [undefined, "coachMealResponse"],
    "get /coach-meals/{journalId}/photos/{photoId}/url": [undefined, "mealPhotoUrlResponse"],
    "post /coach-meals/{journalId}/read": [undefined, "coachMealReadResponse"],
    "get /coach-meals/{journalId}/comments": [undefined, "commentThreadResponse"],
    "post /coach-meals/{journalId}/comments": ["coachMealCommentRequest", "commentResponse"],
    "get /orders/checkin-options": [undefined, "checkinOptionsResponse"],
    "get /check-ins": [undefined, "checkinHistoryResponse"],
    "post /check-ins": ["checkinCreateRequest", "checkinCreateResponse"],
    "put /check-ins/{id}": ["checkinUpdateRequest", "checkinUpdateResponse"],
    "delete /check-ins/{id}": [undefined, "checkinDeleteResponse"],
    "get /weekly-checkins/me": [undefined, "weeklyPeriodsResponse"],
    "get /weekly-checkins/{weekStartDateKey}": [undefined, "weeklyCheckinResponse"],
    "put /weekly-checkins/{weekStartDateKey}": ["weeklySaveRequest", "weeklyCheckinResponse"],
    "post /weekly-checkins/{weekStartDateKey}/submit": ["weeklySubmitRequest", "weeklyCheckinResponse"],
    "post /weekly-checkins/{weekStartDateKey}/corrections": ["weeklyCorrectionRequest", "weeklyCheckinResponse"],
    "get /weekly-checkins/{weekStartDateKey}/revisions": [undefined, "weeklyHistoryResponse"],
    "get /progress": [undefined, "progressResponse"],
    "get /body-assessments": [undefined, "bodyAssessmentsResponse"],
    "get /daily-journals/{dateKey}": [undefined, "journalDayResponse"],
    "put /daily-journals/{dateKey}": ["journalSaveRequest", "journalDayResponse"],
    "post /daily-journals/{dateKey}/submit": ["journalSubmitRequest", "journalDayResponse"],
    "post /daily-journals/{dateKey}/corrections": ["journalCorrectionRequest", "journalDayResponse"],
    "get /daily-journals/{dateKey}/timeline": [undefined, "journalTimelineResponse"],
    "get /wellness-targets/me": [undefined, "wellnessTargetResponse"],
    "get /coaching-habits/me": [undefined, "habitListResponse"],
    "post /coaching-habits": ["habitCreateRequest", "habitResponse"],
    "put /coaching-habits/{id}": ["habitUpdateRequest", "habitResponse"],
    "post /coaching-habits/{id}/status": ["habitStatusRequest", "habitResponse"],
    "put /push-devices/current": ["pushDeviceRequest", "pushDeviceResponse"],
    "delete /push-devices/current": [undefined, "pushDeviceResponse"],
    "post /meal-photos": [undefined, "mealPhotoResponse"],
    "put /me/avatar": [undefined, "avatarResponse"],
    "post /meal-scans": [undefined, "mealScanResponse"],
    "get /meal-scan-quotas/me": [undefined, "mealScanQuotaResponse"],
    "get /meal-photos/{photoId}/url": [undefined, "mealPhotoUrlResponse"],
    "get /daily-journals/{dateKey}/nutrition": [undefined, "mealDayResponse"],
    "put /daily-journals/{dateKey}/meals/{entryId}": ["mealRequest", "mealDayResponse"],
    "put /daily-journals/{dateKey}/nutrition/assignment": ["mealAssignmentRequest", "mealDayResponse"],
    "post /daily-journals/{dateKey}/nutrition/submit": ["nutritionSubmitRequest", "mealDayResponse"],
    "get /saved-meal-plans": [undefined, "mealPlanListResponse"],
    "get /foods": [undefined, "mealFoodsResponse"],
    "get /recipes": [undefined, "mealRecipesResponse"],
    "get /coaching-comments/{targetType}/{targetId}": [undefined, "commentThreadResponse"],
    "post /coaching-comments": ["commentCreateRequest", "commentResponse"],
    "patch /coaching-comments/{commentId}": ["commentEditRequest", "commentResponse"],
    "delete /coaching-comments/{commentId}": ["commentRemoveRequest", "commentResponse"],
    "post /auth/google": ["googleLoginRequest", "authResponse"],
    "post /auth/apple": ["appleLoginRequest", "authResponse"],
    "post /auth/browser": ["browserLoginRequest", "authResponse"],
    "post /auth/identities/apple": ["appleLinkRequest", "appleLinkResponse"],
    "post /auth/refresh": ["refreshRequest", "authResponse"],
    "post /auth/reauthentications": ["reauthenticationRequest", "authResponse"],
    "post /auth/logout": [undefined, "logoutResponse"],
    "get /auth/sessions": [undefined, "sessionsResponse"],
    "delete /auth/sessions/{id}": [undefined, "revokeSessionResponse"],
    "delete /auth/sessions": [undefined, "revokeOthersResponse"],
    "get /me": [undefined, "meResponse"],
    "get /today/{dateKey}": [undefined, "todayResponse"],
    "get /today/prompt-eligibility": [undefined, "promptEligibilityResponse"],
    "get /me/training": [undefined, "trainingResponse"],
    "get /me/packages": [undefined, "packagesResponse"],
    "get /notifications": [undefined, "notificationsResponse"],
    "post /notifications/{notificationId}/read": [undefined, "notificationReadResponse"],
    "post /notifications/read-all": [undefined, "notificationsReadAllResponse"],
    "get /notifications/preferences": [undefined, "notificationPreferencesResponse"],
    "put /notifications/preferences": ["notificationPreferencesRequest", "notificationPreferencesResponse"],
    "get /me/deletion-preview": [undefined, "deletionPreviewResponse"],
    "delete /me": ["deleteAccountRequest", "deleteAccountResponse"],
  });

  for (const [key, definition] of Object.entries(schemasInFile)) {
    const schema = schemas[key as keyof typeof schemas] as z.ZodType;
    const { $schema, ...expected } = z.toJSONSchema(schema);
    expect(definition).toEqual(expected);
  }
  const upload = api.paths["/meal-photos"].post;
  const scan = api.paths["/meal-scans"].post;
  expect(scan.security).toEqual([{ bearerAuth: [] }]);
  expect(scan.parameters[0]).toMatchObject({ name: "Idempotency-Key", in: "header", required: true });
  const form = scan.requestBody.content["multipart/form-data"].schema;
  expect(form.required).toEqual(["photo", "providerDataUseAccepted"]);
  expect(form.properties.photo.format).toBe("binary");
  expect(form.properties.declaredIngredients.maxItems).toBe(8);
  expect(form.properties.providerDataUseAccepted.const).toBe(true);
  expect(upload.requestBody.content["multipart/form-data"].schema.properties.photo.format).toBe("binary");
  expect(api.paths["/me/avatar"].put.requestBody).toEqual(upload.requestBody);
  expect(api.paths["/me/avatar"].put.security).toEqual([{ bearerAuth: [] }]);
  expect(upload.parameters[0]).toMatchObject({ name: "Idempotency-Key", in: "header", required: true });
  expect(schemasInFile.appleLoginRequest.properties.fullName.maxLength).toBe(150);
  expect(schemasInFile.googleLoginRequest.properties.idToken.maxLength).toBe(16384);
  expect(api.paths["/auth/sessions/{id}"].delete.parameters[0].schema)
    .toEqual(z.toJSONSchema(schemas.sessionParams).properties?.id);
  expect(api.paths["/me"].delete.security).toEqual(api.paths["/auth/sessions"].delete.security);
  expect(api.paths["/notifications"].get.parameters.map((p: { name: string }) => p.name).sort())
    .toEqual(["limit", "page", "status"]);
});
