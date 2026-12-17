import { readAuthProfile } from "../../services/authUser.service.js";

export const getMe = async (req, res) => {
  const data = await readAuthProfile(req.user.id);
  return res.json({ success: true, data });
};
