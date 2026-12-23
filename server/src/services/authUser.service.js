import User from "../models/User.js";

export const authUserDto = (user) => ({
  id: String(user._id),
  name: user.name ?? "",
  avatar: user.avatar ?? "",
  role: user.role,
});

const existing = user => {
  if (!user) {
    throw Object.assign(new Error("Tài khoản không tồn tại hoặc đã bị xóa. Vui lòng đăng nhập lại."), {
      status: 401, code: "ACCOUNT_NOT_FOUND", expose: true,
    });
  }
  return user;
};

export const readAuthProfile = async (userId) => {
  const user = existing(await User.findById(userId).select("_id name email avatar role").lean());
  return { ...authUserDto(user), email: user.email ?? null };
};

const contactFields = ["name", "phone", "address"];
const contactDto = user => Object.fromEntries(contactFields.map(field => [field, user[field] ?? ""]));

export const readContact = async userId =>
  contactDto(existing(await User.findById(userId).select(contactFields).lean()));

/** Chỉ ghi các mục có trong yêu cầu, đọc từ danh sách cố định nên không chạm được vai trò, email hay ví. */
export const changeContact = async (userId, input) => {
  const changes = Object.fromEntries(contactFields.filter(field => input[field] !== undefined)
    .map(field => [field, input[field].trim().replace(/\s+/g, " ")]));
  return contactDto(existing(await User.findByIdAndUpdate(userId, { $set: changes }, { returnDocument: "after" })
    .select(contactFields).lean()));
};
