import { coachPackageEditRequest, coachPackageRequest, workoutParams } from "@htcoaching/contracts";
import { create, edit, list, read } from "../../controllers/v1/coachPackages.v1.controller.js";
import { orderMutationLimiter, v1IpLimiter, v1ReadLimiter, v1WriteLimiter } from "../../middlewares/rateLimit.js";
import { coachInput } from "./coachClients.v1.routes.js";
import { defineRoute } from "./defineRoute.js";

const reading = { auth: "bearer", limiter: v1IpLimiter, userLimiter: v1ReadLimiter };
// Thêm khách có thể tạo tài khoản mới, nên có thêm giới hạn riêng dù web chưa có.
const writing = { auth: "bearer", limiter: v1IpLimiter, userLimiter: [v1WriteLimiter, orderMutationLimiter] };

/** HLV thêm khách và sửa gói tập như trang đơn hàng trên web. Duyệt, hủy và xóa vẫn thuộc quản trị viên. */
export function registerCoachPackageRoutes(router) {
  defineRoute(router, {
    ...reading, method: "get", path: "/coach-packages", operation: "coach_package.list",
    validate: coachInput(), handler: list,
  });
  defineRoute(router, {
    ...writing, method: "post", path: "/coach-packages", operation: "coach_package.create",
    validate: coachInput({ body: coachPackageRequest }), handler: create,
  });
  defineRoute(router, {
    ...reading, method: "get", path: "/coach-packages/:id", operation: "coach_package.read",
    validate: coachInput({ params: workoutParams }), handler: read,
  });
  defineRoute(router, {
    ...writing, method: "put", path: "/coach-packages/:id", operation: "coach_package.update",
    validate: coachInput({ params: workoutParams, body: coachPackageEditRequest }), handler: edit,
  });
}
