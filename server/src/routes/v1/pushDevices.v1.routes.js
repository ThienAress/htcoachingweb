import { pushDeviceRequest, pushDeviceResponse } from "@htcoaching/contracts";
import { respond } from "../../controllers/v1/respond.js";
import { pushDeviceMutationLimiter } from "../../middlewares/rateLimit.js";
import { registerPushDevice, revokePushDevices } from "../../services/pushDevice.service.js";
import { sendApiError } from "../../utils/sendApiError.js";
import { defineRoute } from "./defineRoute.js";
import { validateV1 } from "./validate.js";

const validateDevice = validateV1({ body: pushDeviceRequest });

export const registerPushDeviceRoutes = router => {
  defineRoute(router, {
    method: "put", path: "/push-devices/current", auth: "bearer",
    operation: "push_device.register", userLimiter: pushDeviceMutationLimiter,
    validate: (req, res, next) => validateDevice(req, res, () => {
      if (req.body.platform !== req.authPlatform) {
        return sendApiError(res, { status: 400, code: "INVALID_DEVICE_PLATFORM" }, req.v1Operation);
      }
      return next();
    }),
    handler: respond(pushDeviceResponse, req => registerPushDevice({
      userId: req.user.id, authSessionId: req.authSessionId, platform: req.authPlatform,
      expoPushToken: req.body.expoPushToken,
    })),
  });
  defineRoute(router, {
    method: "delete", path: "/push-devices/current", auth: "bearer",
    operation: "push_device.unregister", userLimiter: pushDeviceMutationLimiter,
    validate: validateV1(),
    handler: respond(pushDeviceResponse, async req => {
      await revokePushDevices({ userId: req.user.id, authSessionId: req.authSessionId });
      return { enabled: false };
    }),
  });
};
