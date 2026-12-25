import type { ContractPdf, MyContract } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import { isAvailableAsync } from "expo-sharing";
import Download from "lucide-react-native/icons/download";
import Eye from "lucide-react-native/icons/eye";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import { useRef, useState } from "react";
import { View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { PackageRows } from "../coach/PackageRows";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { Text } from "../ui/Text";
import { Signatures } from "./ContractText";
import { clock, dayOf, termRows } from "./labels";
import { sharePdf } from "./sharePdf";

/** Hợp đồng khách không còn phải ký: đã ký, đang hoàn tất, hết hạn hoặc HLV đã hủy. */
export function ContractSummary({ contract, read, refresh, checking }: {
  contract: MyContract; read: () => void; refresh: () => void; checking: boolean;
}) {
  const c = useTheme();
  const { session: { contracts } } = useMember();
  const active = useRef(false);
  // Chỉ có một lượt tải nên giữ bản vừa nhận: đóng nhầm bảng lưu thì bấm lại vẫn được.
  const [held, setHeld] = useState<ContractPdf>();
  const { status, coach, signedAt, downloadedAt } = contract;
  const pdf = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      if (!(await isAvailableAsync())) throw new ApiError("Máy này chưa hỗ trợ lưu tệp. Bạn nhắn HLV gửi bản PDF nhé.", 400);
      const file = held ?? await contracts.download(contract.id);
      if (!held) {
        setHeld(file);
        refresh();
      }
      await sharePdf(file);
    },
    // Lượt tải có thể đã dùng ở máy khác.
    onError: () => { if (!held) refresh(); },
    onSettled: () => { active.current = false; },
  });

  if (status === "signing") return (
    <>
      <Notice tone="warning">
        Đang hoàn tất hợp đồng. Chữ ký của bạn đã được gửi. Bạn đợi ít phút rồi bấm Kiểm tra lại, đừng ký thêm lần nữa.
      </Notice>
      <Signatures contract={contract} clientEmpty="Đang hoàn tất" />
      <Action big tone="primary" label="Kiểm tra lại" busy={checking} icon={<RefreshCw size={20} color={c.onPrimary} />} onPress={refresh} />
    </>
  );
  const again = <Action big label="Đọc lại hợp đồng" icon={<Eye size={20} color={c.text} />} onPress={read} />;
  if (status === "expired") return (
    <>
      <Notice tone="warning">{"Hợp đồng đã hết hạn ký. Bạn nhắn HLV " + (coach.name ? coach.name + " " : "") + "gửi lại bản mới nhé."}</Notice>
      <PackageRows rows={termRows(contract.terms)} />
      {again}
    </>
  );
  if (status === "cancelled") return (
    <>
      <Notice tone="warning">HLV đã hủy hợp đồng này. Nếu có bản mới, bạn sẽ thấy ở Hôm nay.</Notice>
      <PackageRows rows={termRows(contract.terms)} />
    </>
  );
  return (
    <>
      <Notice success>{"Bạn đã ký hợp đồng." + (signedAt ? " Hoàn tất lúc " + clock(signedAt) + "." : "")}</Notice>
      <Signatures contract={contract} clientEmpty="Đã ký" />
      <PackageRows rows={termRows(contract.terms)} />
      <View style={{ gap: 12 }}>
        {pdf.error && <Notice>{userMessage(pdf.error, "Chưa mở được bản PDF. Bạn thử lại nhé.")}</Notice>}
        {downloadedAt && !held && !pdf.isPending ? (
          <Text style={[type.body, { color: c.secondary }]}>
            Bạn đã tải bản PDF ngày {dayOf(downloadedAt)}. Cần thêm một bản thì nhắn HLV gửi lại.
          </Text>
        ) : (
          <>
            <Action big tone="primary" label="Tải bản PDF" busy={pdf.isPending} icon={<Download size={20} color={c.onPrimary} />} onPress={() => {
              if (active.current) return;
              active.current = true;
              pdf.mutate();
            }} />
            <Text style={[type.small, { textAlign: "center" }]}>Mỗi hợp đồng tải được 1 lần, bạn nhớ lưu lại.</Text>
          </>
        )}
        {again}
      </View>
    </>
  );
}
