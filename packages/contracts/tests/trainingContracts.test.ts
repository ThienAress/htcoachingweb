import { describe, expect, it } from "vitest";
import {
  coachContractEditRequest, coachContractsResponse, contractPdfResponse, contractSignature, contractSignRequest, maxSignatureBytes,
} from "../src/index.js";

const image = (bytes: number, type = "png") => `data:image/${type};base64,` + Buffer.alloc(bytes).toString("base64");
const coach = { name: "Hoàng Nam", birthYear: "1995", address: "12 đường Mẫu", phone: "0900000002", email: "hoang.nam@example.com" };
const terms = { sessions: 12, pricePerSession: 500000, totalAmount: 6000000, startDate: "2027-01-01", endDate: "2027-03-31" };

describe("Hợp đồng huấn luyện", () => {
  it("chữ ký là ảnh PNG hoặc JPEG tối đa 512 KB như web", () => {
    for (const value of [image(1), image(2), image(3), image(900, "jpeg"), image(maxSignatureBytes)]) expect(contractSignature.safeParse(value).success).toBe(true);
    for (const value of [
      "", "abc", image(maxSignatureBytes + 1), image(9, "webp"), "data:image/png;base64,", "data:image/png;base64,AAA", "data:image/png;base64,A===",
      "data:image/svg+xml;base64,AAAA", "https://example.com/a.png", image(3) + "\n",
    ]) expect(contractSignature.safeParse(value).success, value.slice(0, 40)).toBe(false);
  });

  it("lưu từng phần, cần bản đang xem và ít nhất một phần", () => {
    for (const part of [{ coach }, { client: { name: "Bảo Anh", phone: "0900000001", email: "a@example.com" } }, { terms }, { signature: image(9) }]) {
      expect(coachContractEditRequest.safeParse({ expectedRevision: 0, ...part }).success, JSON.stringify(part).slice(0, 60)).toBe(true);
      expect(coachContractEditRequest.safeParse(part).success).toBe(false);
    }
    for (const change of [
      {}, { terms: { ...terms, endDate: "2026-12-31" } }, { terms: { ...terms, startDate: "01/01/2027" } }, { terms: { ...terms, sessions: 1.5 } },
      { coach: { ...coach, phone: "0212345678" } }, { coach: { ...coach, email: "nam" } }, { sections: [] }, { status: "sent" },
      { sections: [{ title: " ", content: "Có chữ", items: [] }] }, { sections: [{ title: "Mục", content: " ", items: [] }] }, { packageName: "PT" },
    ]) expect(coachContractEditRequest.safeParse({ expectedRevision: 1, ...change }).success, JSON.stringify(change)).toBe(false);
    for (const expectedRevision of [-1, 1.5, "1", Number.MAX_SAFE_INTEGER]) {
      expect(coachContractEditRequest.safeParse({ expectedRevision, terms }).success).toBe(false);
    }
  });

  it("ký cần tích đồng ý", () => {
    expect(contractSignRequest.safeParse({ signature: image(9), acceptedTerms: true }).success).toBe(true);
    for (const input of [{ signature: image(9), acceptedTerms: false }, { signature: image(9) }, { acceptedTerms: true }]) {
      expect(contractSignRequest.safeParse(input).success).toBe(false);
    }
  });

  it("danh sách không mang số điện thoại, email hay chữ ký; tệp trả về phải là PDF", () => {
    const item = {
      id: "a".repeat(24), status: "draft", clientName: "Bảo Anh", packageName: "PT", sessions: 12, totalAmount: 0, missing: ["terms"],
      createdAt: "2026-12-25T10:00:00.000Z", expiresAt: "2027-01-01T10:00:00.000Z", signedAt: null,
    };
    expect(coachContractsResponse.safeParse({ success: true, data: [item] }).success).toBe(true);
    for (const extra of [{ phone: "0900000001" }, { email: "a@example.com" }, { coachSignature: image(9) }]) {
      expect(coachContractsResponse.safeParse({ success: true, data: [{ ...item, ...extra }] }).success).toBe(false);
    }
    const pdf = (text: string) => ({ success: true, data: { fileName: "a.pdf", base64: Buffer.from(text).toString("base64") } });
    expect(contractPdfResponse.safeParse(pdf("%PDF-1.7 abc")).success).toBe(true);
    expect(contractPdfResponse.safeParse(pdf("<html>")).success).toBe(false);
  });
});
