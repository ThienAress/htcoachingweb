import {
  contractClientRequest, contractCoachRequest, contractTermsRequest, type CoachContract, type CoachContractItem, type ContractPart,
} from "@htcoaching/contracts";
import { dayOf, money, shortDay } from "../../contracts/labels";
import { displayDay } from "../../workouts/labels";

export type ContractFormPart = "parties" | "terms" | "section" | "signature";

const fields: Record<string, string> = {
  name: "họ tên", birthYear: "năm sinh", address: "địa chỉ", phone: "số điện thoại", email: "email",
};
const partNames: Record<ContractPart, string> = {
  parties: "thông tin hai bên", terms: "giá", sections: "nội quy", signature: "chữ ký của bạn",
};

function missingFields(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return [...new Set((result.error?.issues ?? []).map(({ path }) => fields[String(path[0])]).filter(Boolean))].join(", ");
}

function partiesHint({ coach, client }: CoachContract) {
  const ours = missingFields(contractCoachRequest.safeParse(coach));
  const theirs = missingFields(contractClientRequest.safeParse(client));
  return "Còn thiếu " + [ours && ours + " của bạn", theirs && theirs + " của khách"].filter(Boolean).join(" và ");
}

export const termsInput = ({ packageName: _name, ...terms }: CoachContract["terms"]) => terms;

function termsHint({ terms }: CoachContract) {
  const missing = new Set((contractTermsRequest.safeParse(termsInput(terms)).error?.issues ?? []).map(({ path }) => String(path[0])));
  const names = [
    missing.has("sessions") && "số buổi", (missing.has("pricePerSession") || missing.has("totalAmount")) && "giá",
    (missing.has("startDate") || missing.has("endDate")) && "ngày tập",
  ].filter(Boolean);
  // Hai ngày đều có nhưng ngược nhau.
  return names.length ? "Còn thiếu " + names.join(" và ") : "Xem lại ngày bắt đầu và ngày kết thúc";
}

export type DraftRow = { part: ContractPart; title: string; hint: string; done: boolean };

/** Bốn phần của bản nháp. Thiếu gì thì ghi ngay ở dòng dưới. */
export function draftRows(contract: CoachContract): DraftRow[] {
  const { coach, client, terms, sections, missing } = contract;
  const done = (part: ContractPart) => !missing.includes(part);
  return [
    { part: "parties", title: "Thông tin hai bên", done: done("parties"), hint: done("parties") ? coach.name + " và " + client.name : partiesHint(contract) },
    { part: "terms", title: "Gói và giá", done: done("terms"), hint: done("terms")
      ? terms.sessions + " buổi, " + money(terms.totalAmount!) + ", đến " + displayDay(terms.endDate!) : termsHint(contract) },
    { part: "sections", title: "Nội quy", done: done("sections"), hint: done("sections") ? sections.length + " mục, soạn từ mẫu có sẵn" : "Còn mục chưa điền xong" },
    { part: "signature", title: "Chữ ký của bạn", done: done("signature"), hint: done("signature") ? "Đã ký" : "Chưa ký" },
  ];
}

/** Dòng phụ trong danh sách hợp đồng. */
export function contractHint({ status, missing, expiresAt, signedAt }: CoachContractItem) {
  if (status === "draft") return missing.length ? "Còn thiếu " + missing.map(part => partNames[part]).join(", ") : "Đã đủ, chưa gửi";
  if (status === "sent" || status === "viewed") return (status === "sent" ? "Chưa mở, ký trước " : "Đã xem, ký trước ") + shortDay(expiresAt);
  if (status === "signing") return "Khách vừa ký, đang hoàn tất";
  if (status === "signed") return signedAt ? "Ký ngày " + dayOf(signedAt) : "Đã ký";
  return status === "expired" ? "Hết hạn ký ngày " + dayOf(expiresAt) : "Đã hủy";
}
