import Order from "../models/Order.js";
import Wallet from "../models/Wallet.js";
import WalletTransaction from "../models/WalletTransaction.js";

export const hasFinancialHistory = async (userId, session) => {
  // MongoDB không hỗ trợ chạy nhiều thao tác song song trong một transaction.
  if (await Wallet.exists({ userId, balance: { $ne: 0 } }).session(session)) return true;
  if (await WalletTransaction.exists({ userId }).session(session)) return true;
  return Boolean(await Order.exists({ userId }).session(session));
};

export const mayAutoLinkGoogle = async (user, { email, hostedDomain }, session) => {
  if (user.role !== "user") return false;
  const domain = email.split("@")[1];
  if (!["gmail.com", "googlemail.com"].includes(domain) && domain !== hostedDomain) return false;
  return !(await hasFinancialHistory(user._id, session));
};
