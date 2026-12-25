import { buffer } from "node:stream/consumers";
import { isDeepStrictEqual } from "node:util";
import {
  contractClientRequest, contractCoachRequest, contractSectionsRequest, contractTermsRequest,
} from "@htcoaching/contracts";
import Contract from "../models/Contract.js";
import Order from "../models/Order.js";
import {
  cancelContract, createContract, getSignedPdfStream, markAsViewed, sendToClient, signContract, trackClientDownload,
  updateContractDetails,
} from "./contract.service.js";
import { notifyContractSent } from "./contractNotice.service.js";
import { effectiveCoachOrderFilter } from "./effectiveCoach.service.js";

const fail = (status, code) => Object.assign(new Error(code), { status, code });
const iso = date => date?.toISOString() ?? null;
const day = date => iso(date)?.slice(0, 10) ?? null;
/** Cùng mốc 7 ngày kể từ lúc tạo mà `expireOldContracts` dùng để đóng hợp đồng chưa ký. */
const signingWindow = 7 * 24 * 60 * 60 * 1000;
const newest = { createdAt: -1, _id: -1 };
const itemFields = "status packageDetails clientInfo trainerInfo createdAt signedAt";
const detailFields = itemFields + " orderId revision customSections trainerSignature signatureImage clientDownloadedAt" +
  " signedPdfFileId auditTrail.action auditTrail.timestamp";
/** Khách chỉ thấy hợp đồng HLV đã gửi. Bản nháp, kể cả bản nháp đã hủy, là việc riêng của HLV. */
const sentTo = userId => ({ clientId: userId, status: { $ne: "draft" }, "auditTrail.action": "sent" });

function content(contract) {
  const { trainerInfo: coach, clientInfo: client, packageDetails: terms, customSections, trainerSignature, signatureImage } = contract;
  return {
    coach: {
      name: coach?.name ?? "", birthYear: coach?.birthYear ?? "", address: coach?.address ?? "", phone: coach?.phone ?? "", email: coach?.email ?? "",
    },
    client: { name: client?.name ?? "", phone: client?.phone ?? "", email: client?.email ?? "" },
    terms: {
      packageName: terms?.packageName ?? "", sessions: terms?.sessions ?? null, pricePerSession: terms?.pricePerSession ?? null,
      totalAmount: terms?.totalAmount ?? null, startDate: day(terms?.startDate), endDate: day(terms?.endDate),
    },
    sections: (customSections ?? []).map(({ title, content: text, items }) => ({ title: title ?? "", content: text ?? "", items: items ?? [] })),
    coachSignature: trainerSignature || null, clientSignature: signatureImage || null,
  };
}

/** Kiểm đúng bằng schema của form, nên phần nào máy chủ báo thiếu thì mở form đó ra sẽ thấy ô cần sửa. */
function missingParts({ coach, client, terms: { packageName: _name, ...terms }, sections, coachSignature }) {
  const ready = {
    parties: contractCoachRequest.safeParse(coach).success && contractClientRequest.safeParse(client).success,
    terms: contractTermsRequest.safeParse(terms).success,
    sections: contractSectionsRequest.safeParse(sections).success,
    signature: !!coachSignature,
  };
  return Object.keys(ready).filter(part => !ready[part]);
}

const itemView = ({ _id, status, packageDetails, createdAt, signedAt }) => ({
  id: String(_id), status, packageName: packageDetails?.packageName ?? "", sessions: packageDetails?.sessions ?? null,
  totalAmount: packageDetails?.totalAmount ?? null, createdAt: iso(createdAt),
  expiresAt: iso(new Date(+createdAt + signingWindow)), signedAt: iso(signedAt),
});

function detailView(contract) {
  const { id, status, createdAt, expiresAt, signedAt } = itemView(contract);
  const at = action => iso(contract.auditTrail?.findLast(entry => entry.action === action)?.timestamp);
  return { id, status, createdAt, expiresAt, sentAt: at("sent"), viewedAt: at("viewed"), signedAt, ...content(contract) };
}

const coachView = contract => ({
  ...detailView(contract), orderId: String(contract.orderId), revision: contract.revision ?? 0, missing: missingParts(content(contract)),
});
const clientView = contract => ({ ...detailView(contract), downloadedAt: iso(contract.clientDownloadedAt) });

async function one(filter) {
  const contract = await Contract.findOne(filter).select(detailFields).lean();
  if (!contract) throw fail(404, "CONTRACT_NOT_FOUND");
  return contract;
}
const own = (actor, id) => one({ _id: id, trainerId: actor.id });
const mine = (userId, id) => one({ ...sentTo(userId), _id: id });

async function pdfOf(contract) {
  if (contract.status !== "signed") throw fail(409, "CONTRACT_NOT_SIGNED");
  if (!contract.signedPdfFileId) throw fail(404, "CONTRACT_PDF_MISSING");
  const bytes = await buffer(getSignedPdfStream(contract)).catch(error => {
    throw error.code === "ENOENT" ? fail(404, "CONTRACT_PDF_MISSING") : error;
  });
  return { fileName: "hop-dong-" + String(contract._id).slice(-6).toUpperCase() + ".pdf", base64: bytes.toString("base64") };
}

export async function listCoachContracts(actor) {
  const find = (status, fields, limit) =>
    Contract.find({ trainerId: actor.id, status: { $in: status } }).select(fields).sort(newest).limit(limit).lean();
  const [drafts, live, closed] = await Promise.all([
    find(["draft"], itemFields + " customSections trainerSignature", 200),
    find(["sent", "viewed", "signing", "signed"], itemFields, 800),
    find(["expired", "cancelled"], itemFields, 100),
  ]);
  return [...drafts, ...live, ...closed].map(contract => ({
    ...itemView(contract), clientName: contract.clientInfo?.name ?? "",
    missing: contract.status === "draft" ? missingParts(content(contract)) : [],
  }));
}

export const readCoachContract = async (actor, { id }) => coachView(await own(actor, id));

/** Gói đã kích hoạt mà chưa có hợp đồng còn hiệu lực. */
export async function listContractOrders(actor) {
  const scope = await effectiveCoachOrderFilter({ trainerId: actor.id });
  const orders = await Order.find({ $and: [scope, { status: "approved" }] })
    .select("name package sessions totalSessions userId approvedAt").sort({ approvedAt: -1, _id: -1 }).limit(1000).lean();
  const taken = new Set((await Contract.distinct("orderId", {
    isActive: true, orderId: { $in: orders.map(({ _id }) => _id) },
  })).map(String));
  return orders.filter(({ _id }) => !taken.has(String(_id))).map(order => ({
    id: String(order._id), name: order.name ?? "", package: order.package ?? "", sessions: order.sessions || order.totalSessions || null,
    hasAccount: !!order.userId, approvedAt: iso(order.approvedAt),
  }));
}

/** Web chỉ nhận số bắt đầu bằng 0, còn gói tập có thể lưu dạng +84. */
const localPhone = phone => (phone ?? "").replace(/^\+?84(?=\d{9}$)/, "0");

/** Điền sẵn phần HLV đã ghi ở hợp đồng gần nhất để không phải nhập lại năm sinh và địa chỉ. */
async function prefill(actor, contract) {
  const { trainerInfo: coach, clientInfo: client } = contract;
  const last = await Contract.findOne({
    _id: { $ne: contract._id }, trainerId: actor.id, "trainerInfo.birthYear": { $nin: [null, ""] },
  }).select("trainerInfo").sort(newest).lean();
  const pick = field => coach?.[field] || last?.trainerInfo?.[field] || "";
  await updateContractDetails(contract._id, {
    expectedRevision: contract.revision ?? 0,
    trainerInfo: { birthYear: pick("birthYear"), address: pick("address"), phone: localPhone(pick("phone")) },
    clientInfo: { phone: localPhone(client?.phone) },
  }, { trainerId: actor.id });
}

/** Gửi lại sau khi mất trả lời thì nhận lại bản nháp vừa tạo, không báo lỗi trùng. */
export async function createCoachContract(actor, { orderId }, { ip, userAgent }) {
  const scope = await effectiveCoachOrderFilter({ trainerId: actor.id });
  const order = await Order.findOne({ $and: [{ _id: orderId }, scope] }).select("status userId").lean();
  if (!order) throw fail(404, "CONTRACT_ORDER_NOT_FOUND");
  if (order.status !== "approved") throw fail(409, "CONTRACT_ORDER_NOT_APPROVED");
  if (!order.userId) throw fail(409, "CONTRACT_ACCOUNT_REQUIRED");
  const existing = async () => {
    const active = await Contract.findOne({ orderId, isActive: true }).select("trainerId status").lean();
    if (!active) return null;
    if (active.status !== "draft" || String(active.trainerId) !== String(actor.id)) throw fail(409, "CONTRACT_EXISTS");
    return { created: false, item: await readCoachContract(actor, { id: active._id }) };
  };
  const found = await existing();
  if (found) return found;
  let contract;
  try {
    contract = await createContract(orderId, actor.id, ip, userAgent);
  } catch (error) {
    // Hai lần bấm cùng lúc: chỉ mục trong cơ sở dữ liệu giữ một bản, lần sau nhận lại bản đó.
    const raced = await existing();
    if (raced) return raced;
    throw error;
  }
  await prefill(actor, contract);
  return { created: true, item: await readCoachContract(actor, { id: contract._id }) };
}

export async function editCoachContract(actor, { id }, { expectedRevision, signature, ...parts }) {
  const { coach, client, terms, sections } = parts;
  try {
    await updateContractDetails(id, {
      expectedRevision, trainerInfo: coach, clientInfo: client, packageDetails: terms, customSections: sections, trainerSignature: signature,
    }, { trainerId: actor.id });
  } catch (error) {
    if (error.code !== "CONTRACT_REVISION_CONFLICT") throw error;
    // Lần lưu trước đã xong nhưng app chưa nhận được trả lời.
    const current = await readCoachContract(actor, { id });
    const { packageName: _name, ...savedTerms } = current.terms;
    const saved = { coach: current.coach, client: current.client, terms: savedTerms, sections: current.sections };
    const same = current.status === "draft" && (signature === undefined || signature === current.coachSignature) &&
      Object.entries(parts).every(([part, value]) => value === undefined || isDeepStrictEqual(saved[part], value));
    if (!same) throw error;
    return current;
  }
  return readCoachContract(actor, { id });
}

export async function sendCoachContract(actor, { id }, { expectedRevision }, { ip, userAgent }) {
  const contract = coachView(await own(actor, id));
  // Lần gửi trước đã xong nhưng app chưa nhận được trả lời: không gửi thư thêm lần nữa.
  if (["sent", "viewed"].includes(contract.status) && contract.revision === expectedRevision + 1) return contract;
  if (contract.status === "draft" && contract.missing.length) throw fail(409, "CONTRACT_INCOMPLETE");
  const sent = await sendToClient(id, ip, userAgent, { trainerId: actor.id, expectedRevision });
  void notifyContractSent(sent);
  return readCoachContract(actor, { id });
}

export async function cancelCoachContract(actor, { id }, { ip, userAgent }) {
  try {
    await cancelContract(id, ip, userAgent, { trainerId: actor.id });
  } catch (error) {
    const { status } = await own(actor, id);
    if (status === "signed") throw fail(409, "CONTRACT_ALREADY_SIGNED");
    if (status === "expired") throw fail(409, "CONTRACT_EXPIRED");
    throw error;
  }
  return readCoachContract(actor, { id });
}

export const readCoachContractPdf = async (actor, { id }) => pdfOf(await own(actor, id));

export async function listMyContracts(userId) {
  const contracts = await Contract.find(sentTo(userId)).select(itemFields).sort(newest).limit(200).lean();
  return contracts.map(contract => ({ ...itemView(contract), coachName: contract.trainerInfo?.name ?? "" }));
}

export const readMyContract = async (userId, { id }) => clientView(await mine(userId, id));

export async function viewMyContract(userId, { id }, { ip, userAgent }) {
  await mine(userId, id);
  await markAsViewed(id, userId, ip, userAgent);
  return readMyContract(userId, { id });
}

export async function signMyContract(userId, { id }, { signature, acceptedTerms }, { ip, userAgent }) {
  await mine(userId, id);
  await signContract({ contractId: id, clientId: userId, signatureImage: signature, acceptedTerms, ipAddress: ip, userAgent });
  return readMyContract(userId, { id });
}

/** Khách tải được một lần như trên web. Đọc xong tệp mới tính lượt, và trả lại lượt nếu mạng đứt giữa chừng. */
export async function downloadMyContract(userId, { id }) {
  const contract = await mine(userId, id);
  if (contract.clientDownloadedAt) throw fail(409, "CONTRACT_ALREADY_DOWNLOADED");
  const file = await pdfOf(contract);
  let tracked;
  try {
    tracked = await trackClientDownload(id);
  } catch (error) {
    if ((await mine(userId, id)).clientDownloadedAt) throw fail(409, "CONTRACT_ALREADY_DOWNLOADED");
    throw error;
  }
  return {
    file,
    release: () => Contract.updateOne({ _id: id, clientDownloadedAt: tracked.clientDownloadedAt }, { $unset: { clientDownloadedAt: 1 } }),
  };
}
