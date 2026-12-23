import { z } from "zod";
import { authUser } from "./auth.js";
import { successEnvelope } from "./common.js";

export const me = authUser.extend({ email: z.string().nullable() });
export const meResponse = successEnvelope(me);
export const avatarResponse = successEnvelope(authUser.pick({ avatar: true }));

export type Me = z.infer<typeof me>;
