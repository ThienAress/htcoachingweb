import { aiMemoryResponse } from "@htcoaching/contracts";
import {
  deleteAiMemoryKind, deleteAllAiMemory, getAiMemoryState, setAiMemoryConsent, upsertAiMemory,
} from "../../services/aiMemory.service.js";
import { respond } from "./respond.js";

const state = async req => {
  const { enabled, entries } = await getAiMemoryState(req.user.id);
  return {
    enabled,
    entries: entries.map(({ kind, value, expiresAt }) => ({ kind, value, expiresAt: expiresAt.toISOString() })),
  };
};
// Mọi thao tác ghi trả lại trạng thái mới, app không phải đọc thêm lần nữa.
const write = run => respond(aiMemoryResponse, async req => {
  await run(req);
  return state(req);
});

export const readMemory = respond(aiMemoryResponse, state);
export const setMemoryConsent = write(req => setAiMemoryConsent(req.user.id, req.body.enabled));
export const saveMemory = write(req => upsertAiMemory(req.user.id, req.params.kind, req.body.value));
export const removeMemory = write(req => deleteAiMemoryKind(req.user.id, req.params.kind));
export const clearMemory = write(req => deleteAllAiMemory(req.user.id));
