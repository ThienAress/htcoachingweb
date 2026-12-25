import {
  coachContractEditRequest, coachContractRequest, coachContractSendRequest, contractSignRequest, workoutParams,
} from "@htcoaching/contracts";
import {
  cancel, coachPdf, create, download, edit, list, listMine, orders, read, readMine, send, sign, view,
} from "../../controllers/v1/contracts.v1.controller.js";
import { contractMutationLimiter, v1IpLimiter, v1ReadLimiter, v1WriteLimiter } from "../../middlewares/rateLimit.js";
import { coachInput } from "./coachClients.v1.routes.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

const reading = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1ReadLimiter };
const writing = { auth: "bearer", limiter: v1IpLimiter, userLimiter: [v1WriteLimiter, contractMutationLimiter] };
const params = workoutParams;
const mine = schemas => validateV1({
  params, ...schemas, paramsError: { success: false, code: "VALIDATION_FAILED", message: "Hãy chọn lại hợp đồng cần xem." },
});

/** HLV soạn, gửi, hủy và khách đọc, ký hợp đồng như trên web. Xóa hẳn hợp đồng vẫn thuộc quản trị viên trên web. */
export function registerContractRoutes(router) {
  defineRoute(router, {
    ...reading, method: "get", path: "/coach-contracts", operation: "coach_contract.list",
    validate: coachInput(), handler: list,
  });
  defineRoute(router, {
    ...writing, method: "post", path: "/coach-contracts", operation: "coach_contract.create",
    validate: coachInput({ body: coachContractRequest }), handler: create,
  });
  defineRoute(router, {
    ...reading, method: "get", path: "/coach-contracts/available-packages", operation: "coach_contract.available_packages",
    validate: coachInput(), handler: orders,
  });
  defineRoute(router, {
    ...reading, method: "get", path: "/coach-contracts/:id", operation: "coach_contract.read",
    validate: coachInput({ params }), handler: read,
  });
  defineRoute(router, {
    ...writing, method: "put", path: "/coach-contracts/:id", operation: "coach_contract.update",
    validate: coachInput({ params, body: coachContractEditRequest }), handler: edit,
  });
  defineRoute(router, {
    ...writing, method: "post", path: "/coach-contracts/:id/send", operation: "coach_contract.send",
    validate: coachInput({ params, body: coachContractSendRequest }), handler: send,
  });
  defineRoute(router, {
    ...writing, method: "post", path: "/coach-contracts/:id/cancel", operation: "coach_contract.cancel",
    validate: coachInput({ params }), handler: cancel,
  });
  defineRoute(router, {
    ...reading, method: "get", path: "/coach-contracts/:id/pdf", operation: "coach_contract.pdf",
    validate: coachInput({ params }), handler: coachPdf,
  });

  defineRoute(router, {
    ...reading, method: "get", path: "/me/contracts", operation: "contract.me",
    validate: validateV1(), handler: listMine,
  });
  defineRoute(router, {
    ...reading, method: "get", path: "/me/contracts/:id", operation: "contract.me_read",
    validate: mine(), handler: readMine,
  });
  defineRoute(router, {
    ...writing, method: "post", path: "/me/contracts/:id/view", operation: "contract.me_view",
    validate: mine(), handler: view,
  });
  defineRoute(router, {
    ...writing, method: "post", path: "/me/contracts/:id/sign", operation: "contract.me_sign",
    validate: mine({ body: contractSignRequest }), handler: sign,
  });
  defineRoute(router, {
    ...writing, method: "post", path: "/me/contracts/:id/download", operation: "contract.me_download",
    validate: mine(), handler: download,
  });
}
