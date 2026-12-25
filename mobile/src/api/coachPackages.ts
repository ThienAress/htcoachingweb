import {
  coachPackageEditRequest, coachPackageRequest, coachPackageResponse, coachPackagesResponse, workoutParams,
  type CoachPackageEditRequest, type CoachPackageRequest,
} from "@htcoaching/contracts";
import { check, type Client } from "./client";

const root = "/coach-packages";
const itemPath = (id: string) => root + "/" + check(workoutParams.safeParse({ id })).id;

export function createCoachPackagesApi(request: Client) {
  return {
    list: () => request(root, coachPackagesResponse),
    read: async (id: string) => request(itemPath(id), coachPackageResponse),
    create: async (input: CoachPackageRequest) =>
      request(root, coachPackageResponse, { method: "POST", body: check(coachPackageRequest.safeParse(input)) }),
    edit: async (id: string, input: CoachPackageEditRequest) =>
      request(itemPath(id), coachPackageResponse, { method: "PUT", body: check(coachPackageEditRequest.safeParse(input)) }),
  };
}
