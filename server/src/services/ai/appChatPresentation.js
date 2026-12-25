import { assistantEvent } from "@htcoaching/contracts";

const supportedTools = new Set([
  "calculate_tdee", "search_exercises", "suggest_meal", "get_trainer_info", "search_knowledge",
  "get_workout_plan", "search_blog", "get_checkin_history", "get_training_schedule", "get_gym_info",
]);

// Lọc trên toàn câu trả lời trước khi chia khung SSE, kể cả khi mở lại lịch sử từ web.
const commercial = /(?:\b(?:buy|purchase|checkout|pricing|subscription|subscribe|upgrade|wallet|credits?|payment|top[ -]?up)\b|(?:mua(?:\s+[\p{L}\d]+){0,4}\s+(?:gói|lượt|điểm|buổi|dịch vụ|quyền|thẻ|tín dụng)|nạp(?!\s+(?:năng lượng|calo|đạm|carb|protein|nước|dinh dưỡng|tinh bột))|gia hạn|nâng cấp|thanh toán|bảng giá|số dư ví|đăng ký gói|gói trả phí|ví điện tử|ví của bạn)|\/#?wallet|\/#?pricing)/iu;
const url = /(?:[a-z][\w+.-]{0,20}:\/\/|(?:javascript|data|mailto|tel):|www\.|(?:^|[\s(<])\/[#a-z]|[\w-]{1,64}\.[a-z]{2,24}\b|@\w)/iu;
const hidden = "Nội dung này chưa hỗ trợ trên ứng dụng.";

export function appChatText(value, limit = 20000, keepMarks = false) {
  if (typeof value !== "string") return "";
  const source = value.slice(0, 30000).normalize("NFKC").replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, "");
  const text = source.split(/\r?\n/).map(line => {
    const marked = line.replace(/!?\[([^\]\n]{0,300})\]\([^)\n]{1,2048}\)/g, "$1").replace(/<[^>\n]{0,512}>/g, "");
    const plain = marked.replace(/\*\*|__|^\s*#{1,6}\s+/g, "");
    // App bỏ mọi dấu định dạng khi hiển thị, nên bộ lọc xét cả chữ đã bỏ hết dấu.
    if ([plain, plain.replace(/[*`]/g, "")].some(text => commercial.test(text) || url.test(text))) return "";
    return keepMarks ? marked : plain;
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return text.slice(0, limit);
}

// Câu trả lời giữ dấu tiêu đề, chữ đậm và danh sách để app dựng đầu mục. Tên thẻ và tiêu đề luôn là chữ thường.
const answerText = value => appChatText(value, 20000, true) || hidden;

const list = value => Array.isArray(value) ? value.slice(0, 16).filter(item => item && typeof item === "object") : [];
const row = (label, detail) => ({ label: appChatText(label, 120), detail: appChatText(detail, 500) });
const number = value => Number.isFinite(value) && value >= 0 ? String(Math.round(value)) : "";
const join = items => items.filter(Boolean).join(" · ");
const kcal = value => number(value) ? number(value) + " kcal" : "";
const shortDate = value => {
  if (typeof value !== "string" && !(value instanceof Date)) return "";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "";
};
const exercise = item => {
  const reps = typeof item.reps === "string" ? appChatText(item.reps, 32) : number(item.reps);
  const sets = number(item.sets);
  return join([appChatText(item.name, 80), sets && reps ? sets + " × " + reps : ""]);
};

function describeCard(kind, data) {
  switch (kind) {
    case "tdee": {
      const macros = data.macros?.["Moderate-carb"];
      const rows = [
        row("Tiêu hao mỗi ngày (TDEE)", kcal(data.tdee)), row("Mục tiêu", kcal(data.targetCalories)),
        row("Chuyển hoá cơ bản (BMR)", kcal(data.bmr)),
      ].filter(item => item.detail);
      if (macros && [macros.protein, macros.carb, macros.fat].every(number)) {
        rows.push(row("Gợi ý cân đối", number(macros.protein) + " g đạm · " + number(macros.carb) +
          " g tinh bột · " + number(macros.fat) + " g chất béo"));
      }
      return ["Nhu cầu năng lượng ước tính", rows];
    }
    case "tdeeForm":
      return ["Ước tính năng lượng", [
        row("Dữ liệu cần có", "Tuổi, giới tính, chiều cao, cân nặng, mục tiêu và mức vận động hằng ngày."),
      ]];
    case "exercise":
      return ["Bài tập", list(data.exercises).map(item => row(item.name, item.description))];
    case "meal":
      return ["Thực đơn gợi ý", list(data.meals).map((meal, index) => {
        const foods = list(meal.foods).map(food => join([
          appChatText(food.name, 80), number(food.amountGrams) && number(food.amountGrams) + " g",
        ]));
        return row(join([appChatText(meal.label, 72) || "Bữa " + (index + 1), kcal(meal.totals?.calories)]), foods.join("\n"));
      })];
    case "workoutPlan":
      return ["Giáo án", list(data.plans).map(plan => row(plan.title,
        list(plan.sections).flatMap(section => list(section.exercises).map(exercise)).join("\n")))];
    case "trainingSchedule":
      return ["Lịch tập", list(data.weekSchedule).map(item => row(
        join([shortDate(item.occurrenceDateKey) || appChatText(item.dayLabel), appChatText(item.exerciseType)]),
        [appChatText(item.startTime), appChatText(item.endTime)].filter(Boolean).join(" – "),
      ))];
    case "checkinHistory":
      return ["Lịch sử điểm danh", list(data.recentCheckins).map(item => row(shortDate(item.time), item.note))];
    case "trainer":
      return ["Huấn luyện viên", list(data.trainers).map(item => row(item.name, item.title))];
    case "gymInfo":
      return ["Phòng tập", list(data.gyms).map(item => row(item.name, item.address))];
    case "blogList":
      return ["Bài viết", list(data.posts).map(item => row(item.title, item.excerpt))];
    case "webSources":
      return ["Nguồn tham khảo", list(data.sources).map(item => row(item.title, ""))];
    default:
      return ["", []];
  }
}

export function appChatCard({ cardType, data }) {
  const [title, entries] = describeCard(cardType, data ?? {});
  const rows = entries.filter(item => item.label);
  if (rows.length) return { kind: cardType, title, rows };
  return { kind: "text", title: "HT Assistant", rows: [row(hidden, "Bạn có thể hỏi lại để nhận phần giải thích bằng chữ.")] };
}

export const conversationTitle = title => appChatText(title, 120) || "Cuộc trò chuyện";

export function appChatMessages(messages, { withFeedback = false } = {}) {
  const output = [];
  for (const message of messages.slice(-40)) {
    const { role, content, uiCard } = message;
    if (role === "user") {
      output.push({ role, text: appChatText(content) || (message.image ? "Tin nhắn hình ảnh" : hidden), card: null });
    } else if (role === "assistant" || role === "tool") {
      // Tin tool chỉ được chuyển thẻ hiển thị, không chuyển văn bản nội bộ hay đối số.
      const text = role === "assistant" && content ? answerText(content) : "";
      const card = uiCard ? appChatCard(uiCard) : null;
      if (text || card) {
        const feedback = role === "assistant" && message._id ? {
          messageId: String(message._id), reported: message.feedback === "down",
          ...(withFeedback && { feedback: message.feedback ?? null }),
        } : {};
        output.push({ role: "assistant", text, card, ...feedback });
      }
    }
  }
  return output;
}

function publicEvent(frame) {
  const { type } = frame;
  switch (type) {
    case "quota": {
      const { quota } = frame;
      const balances = list(quota?.windows).map(window => window.remaining);
      if (!balances.length) balances.push(quota?.remaining);
      if (!balances.every(Number.isSafeInteger)) return null;
      return { type, remaining: Math.max(0, Math.min(...balances)) };
    }
    case "conversation":
      return { type, conversationId: String(frame.conversationId) };
    case "tool_start":
    case "tool_result":
      return { type };
    case "ui_card":
      return { type, card: appChatCard(frame) };
    case "text":
      return { type, content: frame.content };
    case "done":
      return {
        type, conversationId: String(frame.conversationId), duplicate: frame.duplicate === true,
        ...(frame.messageId && { messageId: frame.messageId }),
      };
    case "error":
      return { type, conversationId: String(frame.conversationId), retryable: frame.retryable === true };
    default:
      return null;
  }
}

export const appChatPresentation = Object.freeze({
  allowTool: name => supportedTools.has(name),
  text: answerText,
  event: frame => {
    const result = assistantEvent.safeParse(publicEvent(frame));
    return result.success ? result.data : null;
  },
});
