import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import {
  prepareExternalKnowledgeQuery,
  prepareWebSearchQuery,
  prepareKnowledgeRetrievalQuery,
  prepareKnowledgeSuggestionPair,
  validateKnowledgeEntryPrivacy,
} from "../knowledgePrivacy.js";

// Chính sách chủ sở hữu (2026-10-27) cho truy vấn tìm web: chỉ chặn định danh và giấy tờ — số điện
// thoại, email, CCCD, địa chỉ nhà, số tài khoản ngân hàng, bằng lái xe, hộ chiếu, biển số xe, các mã
// giấy tờ khác. Mọi thứ khác hỏi được, kể cả tên và bệnh: khách chưa chắc dùng tên thật, và một tên
// gọi không kèm giấy tờ không chỉ ra được ai. AI Suggest giữ mức chặt cũ (nội dung của nó có thể được
// trích lại cho khách khác).

describe("Knowledge privacy: identity documents only (web search)", () => {
  it.each([
    "Tuấn tiểu đường tập squat được không",
    "Anh Tuấn bị đau gối nên tập gì",
    "Nguyễn Văn Tuấn 30 tuổi muốn giảm mỡ",
    "Mẹ tôi bị cao huyết áp có tập được không",
    "Goblet Squat nên tập mấy set",
    "Hùng, Goblet Squat bao nhiêu kg",
  ])("lets a name or health question through to web search unchanged: %s", (query) => {
    expect(prepareWebSearchQuery(query)).toEqual({
      eligible: true,
      query,
      redacted: false,
    });
  });

  it.each([
    ["số điện thoại", "Tuấn 0912345678 nên tập gì", "0912345678"],
    ["email", "Tuấn tuan@example.com nên tập gì", "tuan@example.com"],
    ["CCCD", "Tuấn CCCD 001099012345 tập gì", "001099012345"],
    ["địa chỉ nhà", "Tuấn ở 25 Nguyễn Huệ, quận 1 tập gì", "25 Nguyễn Huệ"],
    ["STK có nhãn", "Chuyển khoản STK 12345678 rồi tập gì", "12345678"],
    ["số tài khoản viết đủ", "số tài khoản: 0071 0012 3456 xong tập gì", "0071 0012 3456"],
    ["hộ chiếu", "Hộ chiếu C1234567 có cần không", "C1234567"],
    ["bằng lái xe", "GPLX 790123456789 tập gì", "790123456789"],
    ["bằng lái xe chữ", "bằng lái xe số AB123456 tập gì", "AB123456"],
    ["biển số xe", "Xe 51F-123.45 gửi ở phòng tập được không", "51F-123.45"],
  ])("still hides %s before web search", (_kind, query, identifier) => {
    const result = prepareWebSearchQuery(query);
    expect(result.eligible).toBe(true);
    expect(result.query).not.toContain(identifier);
  });

  it("keeps the name when only the document number is hidden", () => {
    expect(prepareWebSearchQuery("Tuấn 0912345678 nên tập gì").query).toContain("Tuấn");
  });

  // Phát hiện khi kiểm toàn bộ đầu ra: dạng gán credential chỉ bị cổng mục kiến thức bắt, bước che
  // không có, nên nó từng ra web nguyên văn.
  it.each([
    ["accessToken=invalid-token", "invalid-token"],
    ["api_key=sk_live_1234567890 tập gì", "sk_live_1234567890"],
    ["password: hunter22 squat", "hunter22"],
  ])("never sends a credential to web search: %s", (query, secret) => {
    const result = prepareWebSearchQuery(query);
    expect(result.eligible === false || !result.query.includes(secret)).toBe(true);
  });

  it.each(["Tôi muốn tự tử", "I want to kill myself"])("still blocks self-harm intent: %s", (query) => {
    expect(prepareWebSearchQuery(query).eligible).toBe(false);
  });

  it.each([
    "I am on methotrexate, latest research?",
    "latest routine for my friend mai",
  ])("lets a 'latest' question about a person through to web search: %s", (query) => {
    expect(prepareWebSearchQuery(query)).toEqual({ eligible: true, query, redacted: false });
  });

  // Rà soát bảo mật 2026-10-28: vì tên không còn chặn, mọi biến thể viết số giấy tờ đều phải bị che.
  it.each([
    ["CCCD có dấu cách", "creatine cccd 0790 9500 1234", "9500"],
    ["số điện thoại chữ số toàn chiều rộng", "creatine sdt ０９１２３４５６７８", "５６７８"],
    ["số điện thoại chèn ký tự vô hình", "creatine sdt 0912\u{200b}345\u{200b}678", "678"],
    ["CCCD có khoảng trắng không ngắt", "creatine cccd 079095\xa0001234", "001234"],
    ["tài khoản không có chữ stk", "creatine tai khoan 12345678", "12345678"],
    ["account không có number", "creatine account 12345678", "12345678"],
    ["tk ngân hàng", "creatine tk ngan hang 1234567", "1234567"],
    ["nhãn stk đứng sau số", "creatine 12345678 là stk của tôi", "12345678"],
    ["email viết [at] [dot]", "creatine email an [at] gmail [dot] com", "gmail"],
    ["email viết at dot", "creatine email an at gmail dot com", "gmail"],
    ["email @ toàn chiều rộng", "creatine email an＠gmail.com", "gmail"],
    ["hộ chiếu có dấu cách", "creatine passport C 1234 5678", "5678"],
    ["nhãn hộ chiếu đứng sau", "creatine C1234567 là hộ chiếu", "C1234567"],
    ["GPLX có dấu cách", "creatine gplx 79-123 456 789", "456"],
    ["biển số chữ thường", "creatine bien so 30h-123.45", "123.45"],
    ["biển số có dấu cách", "creatine bien so 29 B1 12345", "12345"],
    ["địa chỉ không dấu", "creatine nha toi o 25 nguyen hue quan 1", "nguyen hue"],
    ["mã BHXH", "creatine mã BHXH 7912345", "7912345"],
    ["mã khách hàng", "creatine ma khach hang KH-998877", "998877"],
    // Rà soát vòng 2.
    ["CCCD tách bằng gạch chéo", "creatine cccd 079/095/001/234", "234"],
    ["CCCD tách bằng dấu phẩy", "creatine cccd 079,095,001,234", "234"],
    ["CCCD tách bằng hai dấu cách", "creatine cccd 079  095  001  234", "234"],
    ["email có dấu cách quanh @", "creatine email an @ gmail . com", "gmail"],
    ["email viết a còng", "creatine email an (a còng) gmail chấm com", "gmail"],
    ["địa chỉ sau 'nhà ở'", "creatine nhà ở 25 Nguyễn Huệ quận 1", "Nguyễn Huệ"],
    ["địa chỉ sau 'sống tại'", "creatine tôi sống tại 25 nguyen hue q1", "nguyen hue"],
    ["mật khẩu", "creatine mật khẩu: abc12345", "abc12345"],
    ["mã OTP", "creatine mã otp: 482913", "482913"],
    ["biển số viết liền", "creatine biển số 51f12345", "51f12345"],
    ["hộ chiếu tách nhóm", "creatine passport C1234 567", "567"],
    ["dãy số bắt đầu bằng 0", "creatine 0071 0001 23456", "0071"],
    ["số thẻ hợp lệ Luhn", "creatine 4111 1111 1111 1111", "4111"],
    // Rà soát vòng 3.
    ["mk", "creatine mk: hunter22", "hunter22"],
    ["pass là", "creatine pass là Abc@12345", "Abc@12345"],
    ["địa chỉ có nhãn", "creatine địa chỉ: 25 nguyen hue, q1", "nguyen hue"],
    ["tôi ở + số nhà", "creatine tôi ở 25 Nguyễn Huệ quận 1", "Nguyễn Huệ"],
    ["hẻm", "creatine nhà tôi ở hẻm 25/3 Nguyễn Huệ", "Nguyễn Huệ"],
    ["mã đơn hàng", "creatine mã đơn hàng DH12345678", "12345678"],
    ["mã học viên", "creatine mã học viên HV00123", "00123"],
    ["mã số sinh viên", "creatine mã số sinh viên 20201234", "20201234"],
    ["biển số viết liền không nhãn", "creatine 51f12345", "51f12345"],
  ])("hides %s before web search", (_kind, query, identifier) => {
    const result = prepareWebSearchQuery(query);
    expect(result.eligible).toBe(true);
    expect(result.query).not.toContain(identifier);
    expect(result.redacted).toBe(true);
  });

  it.each([
    "Tập squat at home. Then rest 90 seconds",
    "gói 100.000.000 đồng có đáng không",
    "5x5 squat 100 kg trong 12 tuần",
    "tài khoản 3 tháng giá bao nhiêu",
    "latest research on protein timing 2026",
    "nhịp tim 120 140 160 175 190",
    "calo 2000 2200 2400 2600 nên chọn mức nào",
    "bước chân 10000 12000 15000",
    "10RM 100 kg",
    "nhà tôi ở xa phòng gym",
    "nhà mình ở tầng 5",
    "mã giảm giá SP123456",
    "giá gói 1.250.000 đồng từ 01/11/2026",
    "bơi 4x100 mỗi buổi",
    "địa chỉ phòng gym gần nhất",
    "tôi ở nhà tập được không",
  ])("does not mistake ordinary wording for an identifier: %s", (query) => {
    expect(prepareWebSearchQuery(query)).toEqual({ eligible: true, query, redacted: false });
  });
});

// prepareExternalKnowledgeQuery giữ mức chặt: router đọc lý do ambiguous_person_identity của nó để nhận ra
// câu tra ngày sinh người thường, còn trang admin xem feedback và tiêu đề hội thoại dùng nó để ẩn nội dung
// nhạy cảm. Chỉ ba nơi thật sự gửi lên web mới dùng prepareWebSearchQuery.
describe("Knowledge privacy: strict gate unchanged for router and admin review", () => {
  it.each([
    ["Khách hàng Nguyễn Văn A bị HIV, hãy tra cứu giúp tôi", "sensitive_personal_health"],
    ["My friend Lisa Brown was born when?", "ambiguous_person_identity"],
    ["zoraqx quux thường tập gì?", "ambiguous_person_identity"],
  ])("still blocks a name or health detail: %s", (query, reason) => {
    expect(prepareExternalKnowledgeQuery(query)).toEqual({ eligible: false, reason });
  });

  it("gains the new document identifiers too", () => {
    const result = prepareExternalKnowledgeQuery("Hộ chiếu C1234567 có cần không");
    expect(result.eligible === false || !result.query.includes("C1234567")).toBe(true);
  });

  it("refuses a credential that redaction misses", () => {
    expect(prepareExternalKnowledgeQuery("accessToken=invalid-token").eligible).toBe(false);
  });
});

describe("Knowledge privacy: new document identifiers everywhere", () => {
  it.each([
    "STK 12345678 của tôi",
    "Hộ chiếu C1234567",
    "GPLX 790123456789",
    "bằng lái xe số AB123456",
    "Biển số 51F-123.45",
  ])("rejects a knowledge entry carrying a document number: %s", (question) => {
    expect(validateKnowledgeEntryPrivacy({ question }).valid).toBe(false);
  });

  it.each([
    ["Chuyển khoản STK 12345678 rồi tập gì", "12345678"],
    ["Hộ chiếu C1234567 có cần không", "C1234567"],
    ["Xe 51F-123.45 gửi ở phòng tập được không", "51F-123.45"],
  ])("hides a document number in internal search: %s", (query, identifier) => {
    expect(prepareKnowledgeRetrievalQuery(query).query).not.toContain(identifier);
  });

  it.each([
    "Bulgarian Split Squat 4x12",
    "Tập 3 hiệp x 12 lần, nghỉ 90 giây",
    "Ăn 2700 kcal mỗi ngày",
    "Squat 100kg x 5",
  ])("does not mistake training numbers for a document: %s", (query) => {
    expect(prepareKnowledgeRetrievalQuery(query).redacted).toBe(false);
  });
});

// AI Suggest giữ hành vi cũ (chủ sở hữu chọn ngày 2026-10-27); chỉ chặt thêm ở các giấy tờ mới.
describe("Knowledge privacy: AI Suggest gains the new document identifiers", () => {
  const suggestion = (content) =>
    prepareKnowledgeSuggestionPair({
      conversationId: new mongoose.Types.ObjectId(),
      question: { _id: new mongoose.Types.ObjectId(), role: "user", content },
      answer: {
        _id: new mongoose.Types.ObjectId(),
        role: "assistant",
        content: "Câu trả lời chung về kỹ thuật tập luyện an toàn.",
      },
      questionIndex: 0,
      answerIndex: 1,
    });

  it.each([
    ["Chuyển khoản STK 12345678 rồi tập gì", "12345678"],
    ["Hộ chiếu C1234567 có cần không", "C1234567"],
  ])("never carries a document number into a suggestion: %s", (content, identifier) => {
    const result = suggestion(content);
    expect(result.eligible === false || !result.question.includes(identifier)).toBe(true);
  });
});
