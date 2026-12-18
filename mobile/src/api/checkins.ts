import {
  checkinCreateRequest, checkinCreateResponse, checkinDeleteResponse,
  checkinHistoryQuery, checkinHistoryResponse, checkinOptionsQuery, checkinOptionsResponse,
  checkinParams, checkinUpdateRequest, checkinUpdateResponse, coachCapabilitiesResponse,
  type CheckinCreateRequest, type CheckinUpdateRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

export type HistoryFilters = {
  page: number;
  limit: number;
  search?: string;
  month?: number;
  year?: number;
};

function checkinPath(id: string) {
  return "/check-ins/" + check(checkinParams.safeParse({ id })).id;
}

export function createCheckinsApi(request: Client) {
  return {
    capabilities: () => request("/coach-capabilities", coachCapabilitiesResponse),
    async options(search = "") {
      const params = check(checkinOptionsQuery.safeParse(search ? { search } : {}));
      const suffix = params.search ? "?" + new URLSearchParams({ search: params.search }) : "";
      return request("/orders/checkin-options" + suffix, checkinOptionsResponse);
    },
    async history({ page, limit, search, month, year }: HistoryFilters) {
      const query = {
        page: String(page), limit: String(limit),
        ...(search && { search }),
        ...(month !== undefined && { month: String(month) }),
        ...(year !== undefined && { year: String(year) }),
      };
      check(checkinHistoryQuery.safeParse(query));
      return request("/check-ins?" + new URLSearchParams(query), checkinHistoryResponse);
    },
    async create(input: CheckinCreateRequest) {
      return request("/check-ins", checkinCreateResponse, {
        method: "POST", body: check(checkinCreateRequest.safeParse(input)),
      });
    },
    async edit(id: string, input: CheckinUpdateRequest) {
      return request(checkinPath(id), checkinUpdateResponse, {
        method: "PUT", body: check(checkinUpdateRequest.safeParse(input)),
      });
    },
    async remove(id: string) {
      return request(checkinPath(id), checkinDeleteResponse, { method: "DELETE" });
    },
  };
}
