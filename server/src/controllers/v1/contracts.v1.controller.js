import {
  coachContractEditRequest, coachContractOrdersResponse, coachContractResponse, coachContractsResponse, contractPdfResponse,
  myContractResponse, myContractsResponse,
} from "@htcoaching/contracts";
import {
  cancelCoachContract, createCoachContract, downloadMyContract, editCoachContract, listCoachContracts, listContractOrders,
  listMyContracts, readCoachContract, readCoachContractPdf, readMyContract, sendCoachContract, signMyContract, viewMyContract,
} from "../../services/appContracts.service.js";
import { safeLog } from "../../utils/safeLogger.js";
import { respond } from "./respond.js";

/** Nhật ký hợp đồng cần địa chỉ mạng và thiết bị của người thao tác, giống web. */
const trace = req => ({ ip: req.ip, userAgent: req.get("user-agent") });

export const list = respond(coachContractsResponse, req => listCoachContracts(req.coach));
export const orders = respond(coachContractOrdersResponse, req => listContractOrders(req.coach));
export const read = respond(coachContractResponse, req => readCoachContract(req.coach, req.params));
export const create = respond(coachContractResponse, async (req, res) => {
  const { created, item } = await createCoachContract(req.coach, req.body, trace(req));
  if (created) res.status(201);
  return item;
});
// Lớp kiểm chỉ báo đúng sai. Đọc lại qua schema để chữ đã bỏ khoảng trắng thừa.
export const edit = respond(coachContractResponse, req => editCoachContract(req.coach, req.params, coachContractEditRequest.parse(req.body)));
export const send = respond(coachContractResponse, req => sendCoachContract(req.coach, req.params, req.body, trace(req)));
export const cancel = respond(coachContractResponse, req => cancelCoachContract(req.coach, req.params, trace(req)));
export const coachPdf = respond(contractPdfResponse, req => readCoachContractPdf(req.coach, req.params));

export const listMine = respond(myContractsResponse, req => listMyContracts(req.user.id));
export const readMine = respond(myContractResponse, req => readMyContract(req.user.id, req.params));
export const view = respond(myContractResponse, req => viewMyContract(req.user.id, req.params, trace(req)));
export const sign = respond(myContractResponse, req => signMyContract(req.user.id, req.params, req.body, trace(req)));
export const download = respond(contractPdfResponse, async (req, res) => {
  let release;
  let lost = false;
  const giveBack = () => release().catch(() => safeLog.warn("contract.download_release_failed", "Chưa trả lại được lượt tải."));
  // Theo dõi từ trước khi đọc tệp: mạng có thể đứt ngay trong lúc máy chủ còn đang đọc.
  res.once("close", () => {
    lost = !res.writableFinished;
    if (lost && release) giveBack();
  });
  const download = await downloadMyContract(req.user.id, req.params);
  release = download.release;
  if (lost) await giveBack();
  return download.file;
});
