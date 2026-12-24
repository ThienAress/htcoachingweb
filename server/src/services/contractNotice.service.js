import { sendContractMail } from "../utils/sendMail.js";
import { dispatchContractPush } from "./pushNotification.service.js";

/** Báo cho khách khi HLV gửi hợp đồng, dùng chung cho web và app. Thư và thông báo lỗi thì tự ghi log, không chặn việc gửi. */
export async function notifyContractSent(contract) {
  const push = dispatchContractPush(contract);
  const { _id, clientInfo, trainerInfo, packageDetails } = contract;
  if (clientInfo?.email) {
    const clientUrl = process.env.CLIENT_URL || "https://htcoachingweb.io.vn";
    await sendContractMail(clientInfo.email, {
      clientName: clientInfo.name,
      trainerName: trainerInfo?.name || "HLV",
      packageName: packageDetails?.packageName || "",
      sessions: packageDetails?.sessions || 0,
      contractLink: `${clientUrl}/contracts/${_id}`,
    });
  }
  await push;
}
