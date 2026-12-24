import type { CoachContract, CoachContractItem, MyContract } from "@htcoaching/contracts";
import { fireEvent, screen } from "@testing-library/react-native";

export const signature = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg==";
export const orderId = "d".repeat(24);

/** Hợp đồng đã soạn đủ, chờ gửi. */
export const readyContract: CoachContract = {
  id: "a".repeat(24), status: "draft", createdAt: "2026-12-25T03:00:00.000Z", expiresAt: "2027-01-01T03:00:00.000Z",
  sentAt: null, viewedAt: null, signedAt: null, orderId, revision: 3, missing: [],
  coach: { name: "Hoàng Nam", birthYear: "1995", address: "12 Nguyễn Trãi, Quận 1", phone: "0912345678", email: "nam@example.com" },
  client: { name: "Bảo Anh", phone: "0987654321", email: "baoanh@example.com" },
  terms: { packageName: "Cá nhân 12 buổi", sessions: 12, pricePerSession: 500000, totalAmount: 6000000, startDate: "2027-01-01", endDate: "2027-03-31" },
  sections: [
    { title: "1. THỜI GIAN BUỔI TẬP", content: "Mỗi buổi 1 giờ 30 phút.", items: [] },
    { title: "2. TRÁCH NHIỆM CỦA HUẤN LUYỆN VIÊN", content: "", items: ["Cung cấp đủ số buổi.", "Theo dõi kỹ thuật."] },
  ],
  coachSignature: signature, clientSignature: null,
};
export const emptyContract: CoachContract = {
  ...readyContract, missing: ["parties", "terms", "signature"], coach: { ...readyContract.coach, birthYear: "", address: "" }, coachSignature: null,
  terms: { ...readyContract.terms, pricePerSession: null, totalAmount: null, startDate: null, endDate: null },
};

export function listedContract({ id, status, terms, createdAt, expiresAt, signedAt, client, missing }: CoachContract): CoachContractItem {
  const { packageName, sessions, totalAmount } = terms;
  return { id, status, packageName, sessions, totalAmount, createdAt, expiresAt, signedAt, clientName: client.name, missing };
}

const { orderId: _order, revision: _revision, missing: _missing, ...shared } = readyContract;
export const sentToMe: MyContract = { ...shared, status: "sent", sentAt: "2026-12-25T04:00:00.000Z", downloadedAt: null };

/** Kéo một nét dài trong ô ký, như ngón tay trên máy thật. */
export async function drawSignature(width = 300) {
  const pad = screen.getByLabelText(/^Ô ký tên/);
  await fireEvent(pad, "layout", { nativeEvent: { layout: { width, height: 200 } } });
  const at = (x: number, y: number) => ({ nativeEvent: { locationX: x, locationY: y, pageX: x + 20, pageY: y + 300, touches: [{}] } });
  await fireEvent(pad, "responderGrant", at(20, 60));
  for (const [x, y] of [[60, 100], [110, 50], [160, 110], [230, 70]] as const) await fireEvent(pad, "responderMove", at(x, y));
  await fireEvent(pad, "responderRelease", at(230, 70));
}
