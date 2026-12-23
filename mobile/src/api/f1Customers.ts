import {
  deletedF1CustomersResponse, f1AssessmentRequest, f1AssessmentResponse, f1ReportRequest, f1ReportResponse, f1CustomerRemovedResponse, f1CustomerRequest, f1CustomerResponse, f1CustomersResponse,
  f1IntakeDraftRequest, f1IntakeRequest, f1IntakeResponse, f1TestPermissionRequest, workoutParams,
  type F1AssessmentRequest, type F1CustomerRequest, type F1ReportRequest, type F1IntakeDraftRequest, type F1IntakeRequest, type F1TestPermissionRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

const base = "/f1-customers";
const customerPath = (id: string) => base + "/" + check(workoutParams.safeParse({ id })).id;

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
