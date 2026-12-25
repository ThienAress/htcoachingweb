import { coachAssessmentReadResponse, coachAssessmentResponse } from "@htcoaching/contracts";
import { publishAssessment, readAssessment, saveAssessment } from "../../services/coachBodyAssessments.service.js";
import { respond } from "./respond.js";

export const read = respond(coachAssessmentReadResponse, req => readAssessment(req.coach, req.params.clientId, req.query));
export const save = respond(coachAssessmentResponse, req => saveAssessment(req.coach, req.params, req.body));
export const publish = respond(coachAssessmentResponse, req => publishAssessment(req.coach, req.params, req.body));
