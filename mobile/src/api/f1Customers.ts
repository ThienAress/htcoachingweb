import {
  deletedF1CustomersResponse, f1AssessmentRequest, f1AssessmentResponse, f1CustomerRemovedResponse, f1CustomerRequest, f1CustomerResponse,
  f1CustomersResponse, f1IntakeDraftRequest, f1IntakeRequest, f1IntakeResponse, f1PhaseReviewParams, f1PhaseReviewRequest, f1PhaseReviewsResponse, f1PhotoParams, f1PhotosResponse, f1PlanModeRequest, f1PredictionRequest,
  f1PredictionResponse, f1ReportRequest, f1ReportResponse, f1StageDesignRequest, f1StageDesignResponse, f1StageGoalsRequest, f1StagePhotoParams, f1StagePhotosParams, f1StagePhotosResponse, f1StagePhotoUrlParams,
  f1StageProjectionRequest, f1StageSuggestionQuery, f1SummaryResponse, f1StageSuggestionResponse, f1TestPermissionRequest, mealPhotoUrlResponse, workoutParams,
  type F1AssessmentRequest, type F1CustomerRequest, type F1IntakeDraftRequest, type F1IntakeRequest, type F1PhaseReviewRequest, type F1PhotoView, type F1ReportRequest,
  type F1PlanMode, type F1StageDesignRequest, type F1StageGoalsRequest, type F1StagePhotoKind, type F1StagePhotoView, type F1StageProjectionRequest, type F1StageSuggestion, type F1TestPermissionRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

const base = "/f1-customers";
const customerPath = (id: string) => base + "/" + check(workoutParams.safeParse({ id })).id;

const photoPath = (id: string, view: F1PhotoView) => {
  const params = check(f1PhotoParams.safeParse({ id, view }));
  return base + "/" + params.id + "/photos/" + params.view;
};

const stagePath = (id: string, order: number) => {
  const params = check(f1PhaseReviewParams.safeParse({ id, stage: String(order) }));
  return base + "/" + params.id + "/phase-reviews/" + params.stage;
};

const stagePhotosPath = (id: string, stage: number) => {
  const params = check(f1StagePhotosParams.safeParse({ id, stage: String(stage) }));
  return base + "/" + params.id + "/stage-photos/" + params.stage;
};

export function createF1CustomersApi(request: Client) {
  return {
    list: () => request(base, f1CustomersResponse),
    deleted: () => request("/deleted-f1-customers", deletedF1CustomersResponse),
    async create(input: F1CustomerRequest) {
      return request(base, f1CustomerResponse, { method: "POST", body: check(f1CustomerRequest.safeParse(input)) });
    },
    async read(id: string) {
      return request(customerPath(id), f1CustomerResponse);
    },
    async remove(id: string) {
      return request(customerPath(id), f1CustomerRemovedResponse, { method: "DELETE" });
    },
    async restore(id: string) {
      return request(customerPath(id) + "/restore", f1CustomerResponse, { method: "POST" });
    },
    async intake(id: string) {
      return request(customerPath(id) + "/intake", f1IntakeResponse);
    },
    async saveIntake(id: string, input: F1IntakeDraftRequest) {
      return request(customerPath(id) + "/intake", f1IntakeResponse,
        { method: "PATCH", body: check(f1IntakeDraftRequest.safeParse(input)) });
    },
    async submitIntake(id: string, input: F1IntakeRequest) {
      return request(customerPath(id) + "/intake/submit", f1CustomerResponse,
        { method: "POST", body: check(f1IntakeRequest.safeParse(input)) });
    },
    async assessment(id: string) {
      return request(customerPath(id) + "/assessment", f1AssessmentResponse);
    },
    async saveAssessment(id: string, input: F1AssessmentRequest) {
      return request(customerPath(id) + "/assessment", f1AssessmentResponse,
        { method: "PUT", body: check(f1AssessmentRequest.safeParse(input)) });
    },
    async photos(id: string) {
      return request(customerPath(id) + "/photos", f1PhotosResponse);
    },
    async savePhoto(id: string, view: F1PhotoView, uri: string) {
      return request(photoPath(id, view), f1PhotosResponse, { method: "PUT", photo: { uri, slow: true } });
    },
    async deletePhoto(id: string, view: F1PhotoView) {
      return request(photoPath(id, view), f1PhotosResponse, { method: "DELETE" });
    },
    async photo(id: string, view: F1PhotoView) {
      return request(photoPath(id, view) + "/url", mealPhotoUrlResponse);
    },
    async prediction(id: string) {
      return request(customerPath(id) + "/prediction", f1PredictionResponse);
    },
    async createPrediction(id: string, input: F1ReportRequest) {
      return request(customerPath(id) + "/prediction", f1PredictionResponse, { method: "POST", body: check(f1PredictionRequest.safeParse(input)) });
    },
    async phaseReviews(id: string) {
      return request(customerPath(id) + "/phase-reviews", f1PhaseReviewsResponse);
    },
    async savePhaseReview(id: string, order: number, input: F1PhaseReviewRequest) {
      return request(stagePath(id, order), f1PhaseReviewsResponse, { method: "PUT", body: check(f1PhaseReviewRequest.safeParse(input)) });
    },
    /** Xóa lần đánh giá `order` cùng giai đoạn nó đã mở ra. Gửi lại khi đã xóa thì chỉ đọc lại trạng thái. */
    async deletePhaseReview(id: string, order: number) {
      return request(stagePath(id, order), f1PhaseReviewsResponse, { method: "DELETE" });
    },
    async saveStageGoals(id: string, order: number, input: F1StageGoalsRequest) {
      return request(stagePath(id, order) + "/goals", f1PhaseReviewsResponse, { method: "PUT", body: check(f1StageGoalsRequest.safeParse(input)) });
    },
    async summary(id: string) {
      return request(base + "/" + check(workoutParams.safeParse({ id })).id + "/summary", f1SummaryResponse);
    },
    async stagePhotos(id: string, stage: number) {
      return request(stagePhotosPath(id, stage), f1StagePhotosResponse);
    },
    async saveStagePhoto(id: string, stage: number, view: F1StagePhotoView, uri: string) {
      const params = check(f1StagePhotoParams.safeParse({ id, stage: String(stage), view }));
      return request(stagePhotosPath(id, stage) + "/" + params.view, f1StagePhotosResponse, { method: "PUT", photo: { uri, slow: true } });
    },
    async stagePhoto(id: string, stage: number, photo: F1StagePhotoKind) {
      const params = check(f1StagePhotoUrlParams.safeParse({ id, stage: String(stage), photo }));
      return request(stagePhotosPath(id, stage) + "/" + params.photo + "/url", mealPhotoUrlResponse);
    },
    async createProjection(id: string, stage: number, input: F1StageProjectionRequest) {
      return request(stagePhotosPath(id, stage) + "/projections", f1StagePhotosResponse,
        { method: "POST", body: check(f1StageProjectionRequest.safeParse(input)) });
    },
    async stageDesign(id: string) {
      return request(customerPath(id) + "/stage-design", f1StageDesignResponse);
    },
    async stageSuggestion(id: string, { stage, phase, weeks, sessions }: { stage: number; phase: F1StageSuggestion["phase"]; weeks: number; sessions: number }) {
      const query = check(f1StageSuggestionQuery.safeParse({ stage: String(stage), phase, weeks: String(weeks), sessions: String(sessions) }));
      return request(customerPath(id) + "/stage-design/suggestion?" + new URLSearchParams(query), f1StageSuggestionResponse);
    },
    async saveStageDesign(id: string, input: F1StageDesignRequest) {
      return request(customerPath(id) + "/stage-design", f1StageDesignResponse, { method: "PUT", body: check(f1StageDesignRequest.safeParse(input)) });
    },
    async switchPlanMode(id: string, input: { mode: F1PlanMode }) {
      return request(customerPath(id) + "/plan-mode", f1StageDesignResponse, { method: "PUT", body: check(f1PlanModeRequest.safeParse(input)) });
    },
    async report(id: string) {
      return request(customerPath(id) + "/report", f1ReportResponse);
    },
    async createReport(id: string, input: F1ReportRequest) {
      return request(customerPath(id) + "/report", f1ReportResponse,
        { method: "POST", body: check(f1ReportRequest.safeParse(input)) });
    },
    async review(id: string, input: F1TestPermissionRequest) {
      return request(customerPath(id) + "/test-permission", f1CustomerResponse,
        { method: "PUT", body: check(f1TestPermissionRequest.safeParse(input)) });
    },
  };
}
