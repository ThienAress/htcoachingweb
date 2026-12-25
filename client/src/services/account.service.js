import { deleteAccountRequest, deleteAccountResponse, deletionPreviewResponse } from "@htcoaching/contracts";
import api from "../utils/api";

export async function getDeletionPreview({ signal } = {}) {
  const response = await api.get("/v1/me/deletion-preview", { signal });
  return deletionPreviewResponse.parse(response.data).data;
}

export async function deleteMyAccount(acknowledgedLosses) {
  const response = await api.delete("/v1/me", {
    data: deleteAccountRequest.parse({ confirm: true, acknowledgedLosses }),
  });
  return deleteAccountResponse.parse(response.data).data;
}
