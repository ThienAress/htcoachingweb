// Mã của lần check-in đã gửi nhưng chưa nhận được trả lời. Giữ qua cả lúc tải lại trang, để gửi lại không trừ thêm một buổi.
// Chỉ lưu mã gói, ngày tập và mã gửi, không lưu tên hay ghi chú của khách.
const STORAGE_KEY = "htcoaching.checkin.pending.v1";
const KEEP_MS = 12 * 60 * 60 * 1000;

const read = () => {
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter((item) => Date.now() - item?.at < KEEP_MS) : [];
  } catch {
    return [];
  }
};

const write = (items) => {
  try {
    if (items.length) globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(items));
    else globalThis.localStorage?.removeItem(STORAGE_KEY);
  } catch {
    // Trình duyệt chặn lưu trữ: vẫn check-in được, chỉ không nhận ra lần gửi trước sau khi tải lại trang.
  }
};

const same = (orderId, day) => (item) => item.orderId === orderId && item.day === day;

/** Cùng gói, cùng ngày tập mà lần trước chưa rõ kết quả thì dùng lại mã cũ. */
export const pendingCheckinId = (orderId, day) => {
  const items = read();
  const saved = items.find(same(orderId, day));
  if (saved) return saved.id;
  const id = crypto.randomUUID();
  write([...items, { orderId, day, id, at: Date.now() }]);
  return id;
};

/** Máy chủ đã trả lời là lưu rồi thì buổi sau là buổi mới. */
export const forgetPendingCheckin = (id) => write(read().filter((item) => item.id !== id));
