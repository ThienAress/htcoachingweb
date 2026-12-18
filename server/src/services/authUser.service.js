import User from "../models/User.js";

export const authUserDto = (user) => ({
  id: String(user._id),
  name: user.name ?? "",
  avatar: user.avatar ?? "",
  role: user.role,
});

export const readAuthProfile = async (userId) => {
  const user = await User.findById(userId).select("_id name email avatar role").lean();
  if (!user) {
    throw Object.assign(new Error("Tài khoản không tồn tại hoặc đã bị xóa. Vui lòng đăng nhập lại."), {
      status: 401, code: "ACCOUNT_NOT_FOUND", expose: true,
    });
  }
  return { ...authUserDto(user), email: user.email ?? null };
};
