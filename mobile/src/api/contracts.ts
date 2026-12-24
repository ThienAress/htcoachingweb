import {
  coachContractEditRequest, coachContractOrdersResponse, coachContractRequest, coachContractResponse, coachContractSendRequest,
  coachContractsResponse, contractPdfResponse, contractSignRequest, myContractResponse, myContractsResponse, workoutParams,
  type CoachContractEditRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

const coachRoot = "/coach-contracts";
const myRoot = "/me/contracts";
const itemPath = (root: string, id: string) => root + "/" + check(workoutParams.safeParse({ id })).id;

export function createCoachContractsApi(request: Client) {
  const path = (id: string) => itemPath(coachRoot, id);
  return {
    list: () => request(coachRoot, coachContractsResponse),
    /** Gói đã kích hoạt mà chưa có hợp đồng. */
    orders: () => request(coachRoot + "/available-packages", coachContractOrdersResponse),
    read: async (id: string) => request(path(id), coachContractResponse),
    create: async (orderId: string) =>
      request(coachRoot, coachContractResponse, { method: "POST", body: check(coachContractRequest.safeParse({ orderId })) }),
    edit: async (id: string, input: CoachContractEditRequest) =>
      request(path(id), coachContractResponse, { method: "PUT", body: check(coachContractEditRequest.safeParse(input)), slow: true }),
    send: async (id: string, expectedRevision: number) => request(path(id) + "/send", coachContractResponse, {
      method: "POST", body: check(coachContractSendRequest.safeParse({ expectedRevision })),
    }),
    cancel: async (id: string) => request(path(id) + "/cancel", coachContractResponse, { method: "POST" }),
    pdf: async (id: string) => request(path(id) + "/pdf", contractPdfResponse, { slow: true }),
  };
}

export function createMyContractsApi(request: Client) {
  const path = (id: string) => itemPath(myRoot, id);
  return {
    list: () => request(myRoot, myContractsResponse),
    read: async (id: string) => request(path(id), myContractResponse),
    /** Khách đã đọc tới cuối. */
    view: async (id: string) => request(path(id) + "/view", myContractResponse, { method: "POST" }),
    // Máy chủ dựng bản PDF ngay lúc ký nên cần chờ lâu hơn.
    sign: async (id: string, signature: string) => request(path(id) + "/sign", myContractResponse, {
      method: "POST", body: check(contractSignRequest.safeParse({ signature, acceptedTerms: true })), slow: true,
    }),
    download: async (id: string) => request(path(id) + "/download", contractPdfResponse, { method: "POST", slow: true }),
  };
}
