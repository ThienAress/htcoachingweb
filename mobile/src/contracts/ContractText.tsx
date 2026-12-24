import { Image } from "expo-image";
import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { PackageRows } from "../coach/PackageRows";
import { type, useTheme } from "../theme";
import { Text } from "../ui/Text";
import { clientRows, coachRows, contractCode, termRows, type ContractContent } from "./labels";

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={type.heading}>{title}</Text>
      {children}
    </View>
  );
}

function SignatureBox({ side, name, image, empty }: { side: string; name: string; image: string | null; empty: string }) {
  const c = useTheme();
  return (
    <View style={styles.side}>
      <Text style={type.small}>{side}</Text>
      <View accessible accessibilityRole="image" accessibilityLabel={side + (image ? ", đã ký" : ", " + empty.toLowerCase())}
        style={[styles.box, { backgroundColor: c.white, borderColor: c.border }, !image && { borderColor: c.strongBorder, borderStyle: "dashed" }]}>
        {image ? <Image source={{ uri: image }} contentFit="contain" style={styles.image} />
          : <Text style={[type.small, { textAlign: "center", color: c.onPaper }]}>{empty}</Text>}
      </View>
      <Text style={[type.label, { fontSize: 15 }]}>{name}</Text>
    </View>
  );
}

/** `clientEmpty` là câu trong ô chữ ký của khách khi chưa ký. */
export function Signatures({ contract, clientEmpty }: { contract: ContractContent; clientEmpty: string }) {
  const { width, fontScale } = useWindowDimensions();
  return (
    <View style={[styles.sides, width / fontScale < 270 && { flexDirection: "column" }]}>
      <SignatureBox side="Bên A" name={contract.coach.name} image={contract.coachSignature} empty="Chưa ký" />
      <SignatureBox side="Bên B" name={contract.client.name} image={contract.clientSignature} empty={clientEmpty} />
    </View>
  );
}

/** Toàn văn hợp đồng, cùng thứ tự với trang ký trên web và bản PDF. */
export function ContractText({ contract, clientEmpty }: { contract: ContractContent; clientEmpty: string }) {
  const c = useTheme();
  const { id, coach, client, terms, sections } = contract;
  return (
    <>
      <View style={styles.top}>
        <Text style={[type.small, styles.center]}>Cộng hòa xã hội chủ nghĩa Việt Nam{"\n"}Độc lập, Tự do, Hạnh phúc</Text>
        <Text accessibilityRole="header" style={[type.title, styles.center, { marginTop: 8 }]}>Hợp đồng dịch vụ huấn luyện cá nhân</Text>
        <Text style={[type.small, styles.center]}>Mã hợp đồng {contractCode(id)}</Text>
      </View>
      <Part title="Bên A, huấn luyện viên"><PackageRows rows={coachRows(coach)} /></Part>
      <Part title="Bên B, khách hàng"><PackageRows rows={clientRows(client)} /></Part>
      <Part title="Gói tập"><PackageRows rows={termRows(terms)} /></Part>
      <View style={{ gap: 20 }}>
        <Text accessibilityRole="header" style={type.title}>Nội quy</Text>
        {sections.map(({ title, content, items }, index) => (
          <Part key={index} title={title}>
            {!!content && <Text style={type.body}>{content}</Text>}
            {items.map((item, row) => (
              <View key={row} style={styles.item}>
                <Text style={[type.body, styles.number, { color: c.secondary }]}>{row + 1}.</Text>
                <Text style={[type.body, { flex: 1 }]}>{item}</Text>
              </View>
            ))}
          </Part>
        ))}
      </View>
      <Signatures contract={contract} clientEmpty={clientEmpty} />
    </>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: "center", gap: 4 },
  center: { textAlign: "center" },
  item: { flexDirection: "row", gap: 10 },
  number: { minWidth: 20 },
  sides: { flexDirection: "row", gap: 12 },
  side: { flex: 1, gap: 8 },
  box: { minHeight: 84, borderRadius: 14, borderWidth: 1.5, padding: 6, justifyContent: "center" },
  image: { height: 70, width: "100%" },
});
