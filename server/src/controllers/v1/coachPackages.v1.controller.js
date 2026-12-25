import {
  coachPackageEditRequest, coachPackageRequest, coachPackageResponse, coachPackagesResponse,
} from "@htcoaching/contracts";
import {
  createCoachPackage, editCoachPackage, listCoachPackages, readCoachPackage,
} from "../../services/coachPackages.service.js";
import { respond } from "./respond.js";

// Lớp kiểm chỉ báo đúng sai. Đọc lại qua schema để email luôn là chữ thường, tránh tạo hai tài khoản cho một người.
export const list = respond(coachPackagesResponse, req => listCoachPackages(req.coach));
export const read = respond(coachPackageResponse, req => readCoachPackage(req.coach, req.params));
export const edit = respond(coachPackageResponse, req => editCoachPackage(req.coach, req.params, coachPackageEditRequest.parse(req.body)));
export const create = respond(coachPackageResponse, async (req, res) => {
  const { created, item } = await createCoachPackage(req.coach, coachPackageRequest.parse(req.body));
  if (created) res.status(201);
  return item;
});
