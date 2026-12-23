import { z } from "zod";
import { authUser } from "./auth.js";
import { successEnvelope } from "./common.js";

export const me = authUser.extend({ email: z.string().nullable() });
export const meResponse = successEnvelope(me);
export const avatarResponse = successEnvelope(authUser.pick({ avatar: true }));

/** Thông tin liên hệ của chính người đăng nhập. Chỉ gửi mục vừa sửa nên mục cũ sai định dạng không chặn mục khác. */
const line = z.string().regex(/^[^\p{Cc}<>]*$/u);
export const contactResponse = successEnvelope(z.strictObject({ name: z.string(), phone: z.string(), address: z.string() }));
export const contactRequest = z.strictObject({
  name: line.max(80).regex(/\S/), phone: z.string().regex(/^(?:\+?\d(?:[ .-]?\d){7,14})?$/), address: line.max(200),
}).partial().refine(value => Object.values(value).some(item => item !== undefined));

export type Contact = z.infer<typeof contactResponse>["data"];
export type ContactRequest = z.infer<typeof contactRequest>;
export type Me = z.infer<typeof me>;
