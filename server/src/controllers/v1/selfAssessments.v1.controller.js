import {
  selfAssessmentCompletedResponse, selfAssessmentDraftResponse, selfAssessmentResponse, selfAssessmentsResponse,
} from "@htcoaching/contracts";
import {
  getLatestSelfAssessment, listSelfAssessmentHistory, saveSelfAssessmentDraft, submitSelfAssessment,
} from "../../services/fitnessSelfAssessment.service.js";
import { toCompletedDto, toDraftDto, toStateDto } from "../../services/selfAssessmentDto.service.js";
import { respond } from "./respond.js";

const actor = req => ({ id: req.user.id, role: req.user.role });

export const read = respond(selfAssessmentResponse, async req => toStateDto(await getLatestSelfAssessment(actor(req))));
export const list = respond(selfAssessmentsResponse, async req => {
  const history = await listSelfAssessmentHistory(actor(req), { page: req.query.page });
  return { ...history, items: history.items.map(toCompletedDto) };
});
export const saveDraft = respond(selfAssessmentDraftResponse, async req =>
  toDraftDto(await saveSelfAssessmentDraft(actor(req), req.body)));
export const submit = respond(selfAssessmentCompletedResponse, async req =>
  toCompletedDto(await submitSelfAssessment(actor(req), req.params.id)));
