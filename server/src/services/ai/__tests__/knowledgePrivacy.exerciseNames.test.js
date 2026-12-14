import { describe, expect, it } from "vitest";
import {
  prepareExternalKnowledgeQuery,
  prepareWebSearchQuery,
  prepareKnowledgeRetrievalQuery,
  validateKnowledgeEntryPrivacy,
} from "../knowledgePrivacy.js";

// Tên bài tập giữ tiếng Anh theo luật dự án. Cụm viết hoa nhiều từ của chúng từng bị bộ dò tên coi là
// họ tên người và bị che trước khi tìm kiếm ("Goblet Squat" -> "[đã ẩn tên]"), nên tên bài tập không
// bao giờ tới được kênh vector lẫn kênh từ khóa (Plan 113, Step 5 và 7).
const EXERCISE_QUESTIONS = [
  "Goblet Squat nên tập mấy set",
  "Bulgarian Split Squat có thay được Lunge không",
  "Romanian Deadlift với tạ đơn tập mấy rep",
  "Hip Thrust và Glute Bridge khác nhau thế nào",
  "Single-Leg Romanian Deadlift giữ thăng bằng sao",
  "Lateral Raise với Face Pull tập chung buổi được không",
];

describe("Knowledge privacy: English exercise names", () => {
  it.each(EXERCISE_QUESTIONS)("keeps the exercise name in internal search: %s", (query) => {
    expect(prepareKnowledgeRetrievalQuery(query)).toEqual({
      eligible: true,
      query,
      redacted: false,
    });
  });

  it.each(EXERCISE_QUESTIONS)("accepts the exercise name in a knowledge entry: %s", (question) => {
    expect(validateKnowledgeEntryPrivacy({ question }).valid).toBe(true);
  });

  // Tìm web theo chính sách chỉ che giấy tờ (chủ sở hữu, 2026-10-27): tên bài tập, tên người và bệnh
  // đều được hỏi, nên câu hỏi web có tên bài tập viết hoa không còn bị chặn nhầm.
  // Cổng chặt (router, trang admin) không đổi: quy tắc tên bài tập chỉ bật cho tìm kiếm nội bộ.
  it.each(EXERCISE_QUESTIONS)("keeps the strict gate as before: %s", (query) => {
    expect(prepareExternalKnowledgeQuery(query).eligible).toBe(false);
  });

  it.each(EXERCISE_QUESTIONS)("lets an exercise question through to web search: %s", (query) => {
    expect(prepareWebSearchQuery(query)).toEqual({ eligible: true, query, redacted: false });
  });

  // Các input rà soát bảo mật vòng 1 tìm ra (tên kèm bệnh, tên đứng sau hoặc cách bởi dấu câu). Theo
  // chính sách mới tên và bệnh được hỏi; chỉ số điện thoại đi kèm phải bị che.
  it.each([
    "Tuấn tiểu đường tập Goblet Squat được không",
    "Goblet Squat Tuấn tiểu đường type 2",
    "Tuấn, tiểu đường, Goblet Squat được không",
    "Bulgarian Split Squat Hùng",
    "Hip Thrust Linh",
    "Seated Cable Row Phương",
    "Goblet Squat Hùng?",
    "Hùng, Goblet Squat bao nhiêu kg",
    "Hùng: Goblet Squat 3 sets 12 reps",
    "Hùng (Goblet Squat)",
    "Hùng – Goblet Squat",
    "Hùng/Goblet Squat",
    "Hùng Goblet Squat",
  ])("lets a name next to an exercise through to web search: %s", (query) => {
    // Khoảng trắng không ngắt (NBSP) được chuẩn hoá thành dấu cách thường trước khi gửi.
    expect(prepareWebSearchQuery(query)).toEqual({
      eligible: true,
      query: query.replace(/\xa0/gu, " "),
      redacted: false,
    });
  });

  it("still hides a phone number next to a name and an exercise in web search", () => {
    const result = prepareWebSearchQuery("Goblet Squat Mai 0912345678");
    expect(result.eligible).toBe(true);
    expect(result.query).not.toContain("0912345678");
  });

  it.each([
    ["Goblet Squat Mai 0912345678", "Mai"],
    ["Bulgarian Split Squat Hùng", "Hùng"],
    ["Hip Thrust Linh", "Linh"],
    // Rà soát vòng 2: nhiều khoảng trắng hoặc tab từng đẩy tên ra khỏi cửa sổ guard cố định.
    ["Goblet Squat    Mai", "Mai"],
    [`Hùng${" ".repeat(25)}Goblet Squat`, "Hùng"],
    [`Hùng${"\t".repeat(30)}Goblet Squat 0912345678`, "Hùng"],
    // Không có "Goblet Squat (Hùng)": tên một từ đứng riêng không kèm ngữ cảnh chưa bao giờ được bộ
    // dò tên bắt, kể cả trước thay đổi này. Đó là giới hạn có sẵn, ghi trong Plan 112.
  ])("still hides a name written right after the exercise in internal search: %s", (query, name) => {
    expect(prepareKnowledgeRetrievalQuery(query).query).not.toContain(name);
  });

  // Tên người đứng cạnh tên bài tập: được hỏi ở tìm web theo chính sách mới.
  it.each([
    "Hùng Goblet Squat 100kg",
    "Anh Tuấn tập Goblet Squat",
    "Chị Lan Romanian Deadlift nặng bao nhiêu",
    "Trường Minh Bulgarian Split Squat",
  ])("lets a person's name with an exercise through to web search: %s", (query) => {
    expect(prepareWebSearchQuery(query)).toEqual({ eligible: true, query, redacted: false });
  });

  it("still redacts a phone number next to an exercise name", () => {
    const result = prepareKnowledgeRetrievalQuery("Goblet Squat, gọi mình 0912345678");
    expect(result.eligible).toBe(true);
    expect(result.query).toContain("Goblet Squat");
    expect(result.query).not.toContain("0912345678");
  });

  it("still redacts a home address next to an exercise name", () => {
    const result = prepareKnowledgeRetrievalQuery("Tập Goblet Squat ở 25 Nguyễn Huệ, quận 1");
    expect(result.query).not.toContain("25 Nguyễn Huệ");
  });

  it("never sends a home address next to an exercise name to web search", () => {
    const result = prepareWebSearchQuery("Tập Goblet Squat ở 25 Nguyễn Huệ, quận 1");
    expect(result.eligible === false || !result.query.includes("25 Nguyễn Huệ")).toBe(true);
  });

  it("still redacts an email next to an exercise name", () => {
    const result = prepareKnowledgeRetrievalQuery("Gửi giáo án Romanian Deadlift qua jane@example.com");
    expect(result.query).toContain("Romanian Deadlift");
    expect(result.query).not.toContain("jane@example.com");
  });
});
