import { z } from "zod";
import { successEnvelope } from "./common.js";
import { workoutParams } from "./workouts.js";

const { id } = workoutParams.shape;
const time = z.iso.datetime();
const day = z.iso.date();
const money = z.number().min(0).max(1_000_000_000_000);
const revision = z.int().min(0).max(Number.MAX_SAFE_INTEGER - 1);

export const maxSignatureBytes = 512 * 1024;
const signaturePattern = /^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/;
/** Cùng giới hạn với web: ảnh PNG hoặc JPEG, tối đa 512 KB sau khi giải mã. */
export const contractSignature = z.string().max(720_000).refine(value => {
  const image = signaturePattern.exec(value)?.[1];
  if (!image || image.length % 4) return false;
  return image.length * 3 / 4 - (image.endsWith("==") ? 2 : image.endsWith("=") ? 1 : 0) <= maxSignatureBytes;
});

const text = (max: number) => z.string().trim().min(1).max(max);
const phone = z.string().trim().regex(/^0[35789]\d{8}$/);
const email = z.string().trim().max(254).pipe(z.email());

export const contractCoachRequest = z.strictObject({
  name: text(100), birthYear: z.string().trim().regex(/^(19|20)\d{2}$/), address: text(300), phone, email,
});
export const contractClientRequest = z.strictObject({ name: text(100), phone, email });
export const contractTermsRequest = z.strictObject({
  sessions: z.int().min(1).max(10000), pricePerSession: money.min(1), totalAmount: money.min(1), startDate: day, endDate: day,
}).refine(({ startDate, endDate }) => endDate >= startDate);
export const contractSectionsRequest = z.array(z.strictObject({
  title: text(300), content: z.string().trim().max(10000), items: z.array(text(5000)).max(60),
}).refine(({ content, items }) => content !== "" || items.length > 0)).min(1).max(40);

/** Mỗi phần lưu riêng nên HLV soạn dở rồi quay lại được. `expectedRevision` là bản HLV đang xem. */
export const coachContractEditRequest = z.strictObject({
  expectedRevision: revision,
  coach: contractCoachRequest.optional(), client: contractClientRequest.optional(), terms: contractTermsRequest.optional(),
  sections: contractSectionsRequest.optional(), signature: contractSignature.optional(),
}).refine(({ coach, client, terms, sections, signature }) => [coach, client, terms, sections, signature].some(part => part !== undefined));
export const coachContractSendRequest = z.strictObject({ expectedRevision: revision });
export const coachContractRequest = z.strictObject({ orderId: id });
export const contractSignRequest = z.strictObject({ signature: contractSignature, acceptedTerms: z.literal(true) });

export const contractStatus = z.enum(["draft", "sent", "viewed", "signing", "signed", "expired", "cancelled"]);
export const contractPart = z.enum(["parties", "terms", "sections", "signature"]);
const item = z.strictObject({
  id, status: contractStatus, packageName: z.string(), sessions: z.number().nullable(), totalAmount: z.number().nullable(),
  createdAt: time, expiresAt: time, signedAt: time.nullable(),
});
export const coachContractItem = item.extend({ clientName: z.string(), missing: z.array(contractPart).max(4) });
/** `missing` chỉ có ở bản nháp. Bản đã đóng chỉ trả 100 bản gần nhất. */
export const coachContractsResponse = successEnvelope(z.array(coachContractItem).max(1100));
export const coachContractOrdersResponse = successEnvelope(z.array(z.strictObject({
  id, name: z.string(), package: z.string(), sessions: z.number().nullable(), hasAccount: z.boolean(), approvedAt: time.nullable(),
})).max(1000));

const content = z.strictObject({
  coach: z.strictObject({ name: z.string(), birthYear: z.string(), address: z.string(), phone: z.string(), email: z.string() }),
  client: z.strictObject({ name: z.string(), phone: z.string(), email: z.string() }),
  terms: z.strictObject({
    packageName: z.string(), sessions: z.number().nullable(), pricePerSession: z.number().nullable(), totalAmount: z.number().nullable(),
    startDate: day.nullable(), endDate: day.nullable(),
  }),
  sections: z.array(z.strictObject({ title: z.string(), content: z.string(), items: z.array(z.string()) })),
  coachSignature: z.string().nullable(), clientSignature: z.string().nullable(),
});
const detail = z.strictObject({
  id, status: contractStatus, createdAt: time, expiresAt: time,
  sentAt: time.nullable(), viewedAt: time.nullable(), signedAt: time.nullable(), ...content.shape,
});
export const coachContractResponse = successEnvelope(detail.extend({
  orderId: id, revision, missing: z.array(contractPart).max(4),
}));

export const myContractsResponse = successEnvelope(z.array(item.extend({ coachName: z.string() })).max(200));
/** Khách chỉ tải bản PDF được một lần, giống web: `downloadedAt` khác null là đã dùng lượt. */
export const myContractResponse = successEnvelope(detail.extend({ downloadedAt: time.nullable() }));
/** Gửi PDF trong JSON để đi chung đường gia hạn phiên và báo lỗi với các yêu cầu khác. `JVBER` là "%PDF" sau khi mã hóa. */
export const contractPdfResponse = successEnvelope(z.strictObject({ fileName: z.string(), base64: z.string().startsWith("JVBER") }));

export type ContractStatus = z.infer<typeof contractStatus>;
export type ContractPart = z.infer<typeof contractPart>;
export type CoachContractItem = z.infer<typeof coachContractItem>;
export type CoachContractOrder = z.infer<typeof coachContractOrdersResponse>["data"][number];
export type CoachContract = z.infer<typeof coachContractResponse>["data"];
export type CoachContractEditRequest = z.infer<typeof coachContractEditRequest>;
export type MyContractItem = z.infer<typeof myContractsResponse>["data"][number];
export type MyContract = z.infer<typeof myContractResponse>["data"];
export type ContractSignRequest = z.infer<typeof contractSignRequest>;
export type ContractPdf = z.infer<typeof contractPdfResponse>["data"];
