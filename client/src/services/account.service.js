import { z } from "zod";
import api from "../utils/api";

const groups = z.array(z.string().min(1)).min(1);
const previewResponse = z.object({
  success: z.literal(true),
  data: z.object({
    walletBalance: z.int().nonnegative(),
    packages: z.array(z.object({ package: z.string(), sessions: z.int().positive() })),
    fitnessPlus: z.object({ planTitle: z.string(), endDate: z.iso.datetime() }).nullable(),
    deletedGroups: groups,
    retainedGroups: groups,
    requiresRecentLogin: z.boolean(),
  }),
});

const deletionResponse = z.object({
  success: z.literal(true),
  data: z.object({ deleted: z.literal(true) }),
});

export async function getDeletionPreview({ signal } = {}) {
  const response = await api.get("/v1/me/deletion-preview", { signal });
  return previewResponse.parse(response.data).data;
}

export async function deleteMyAccount(acknowledgedLosses) {
  const response = await api.delete("/v1/me", {
    data: { confirm: true, acknowledgedLosses },
  });
  return deletionResponse.parse(response.data).data;
}
