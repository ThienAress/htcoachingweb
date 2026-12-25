import { coachPackageContactRequest, coachPackageRequest, type CoachPackage } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import LockKeyhole from "lucide-react-native/icons/lock-keyhole";
import { useRef, useState, type ReactNode } from "react";
import { StyleSheet, View, type TextInputProps } from "react-native";
import { ApiError, keptMessage, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Choices, Problem } from "../selfAssessment/Fields";
import { Action, Notice, Page } from "../ui/controls";
import { Input, Segments } from "../ui/Inputs";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { TimeWarning } from "../workouts/TimeWarning";
import { ConfirmSheet } from "./ConfirmSheet";
import { useKept } from "./formWork";
import { useMealAccessError } from "./mealAccess";
import { PlaceField, SessionCount } from "./PackageFields";
import { kinds, levels, packageLabel, packageParts, packageValue, sessionsLeft, type Kind, type Level } from "./packageLabels";
import { PackageRows } from "./PackageRows";

type Values = {
  name: string; email: string; phone: string; kind: Kind; level: Level | null; sessions: string; gym: string; schedule: string; note: string;
};
const messages: Record<string, string> = {
  name: "Vui lòng nhập họ và tên của khách.", email: "Email chưa đúng, ví dụ ten@gmail.com.",
  phone: "Số điện thoại cần 10 chữ số, ví dụ 0912345678. Bạn cũng có thể bỏ trống.", package: "Vui lòng chọn mức hỗ trợ.",
  sessions: "Số buổi cần từ 1 đến 10000.", gym: "Vui lòng chọn nơi tập.", schedule: "Vui lòng nhập giờ tập.", note: "Ghi chú quá dài.",
};

/** Khách tập tiếp thì chỉ điền sẵn phần liên hệ, HLV tự chọn gói và số buổi. */
function start(item?: CoachPackage, again?: boolean): Values {
  const fresh = !item || again;
  const parts = fresh ? undefined : packageParts(item.package);
  return {
    name: item?.name ?? "", email: item?.email ?? "", phone: item?.phone ?? "", gym: item?.gym ?? "", schedule: item?.schedule ?? "",
    kind: parts?.kind ?? "1-1", level: parts?.level ?? null, sessions: fresh ? "12" : String(item.sessions ?? ""), note: fresh ? "" : item.note,
  };
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 20 }}>
      {!!title && <Text accessibilityRole="header" style={type.title}>{title}</Text>}
      {children}
    </View>
  );
}

/** `item` là gói đang sửa. Có thêm `again` thì tạo gói mới cho khách của gói đó. */
export function PackageForm({ item, again, close }: { item?: CoachPackage; again?: boolean; close: (saved?: { id: string; message: string }) => void }) {
  const c = useTheme();
  const cache = useQueryClient();
  const { profile, session: { coachPackages } } = useMember();
  const offline = useOffline();
  const [initial] = useState(() => start(item, again));
  const [values, setValues] = useKept<Values>("values", initial);
  const [checked, setChecked] = useKept("checked", false);
  const [asking, setAsking] = useState(false);
  const active = useRef(false);
  const editing = again ? undefined : item;
  const contactOnly = editing?.state === "active";

  const phone = values.phone.replace(/[\s.-]/g, "");
  const contact = { name: values.name, phone, gym: values.gym, schedule: values.schedule, note: values.note };
  const whole = {
    ...contact, email: values.email, package: packageValue(values.kind, values.level),
    sessions: /^\d+$/.test(values.sessions) ? Number(values.sessions) : 0,
  };
  const input = contactOnly ? coachPackageContactRequest.safeParse(contact) : coachPackageRequest.safeParse(whole);
  const problems: Record<string, string | undefined> = !checked || input.success ? {}
    : Object.fromEntries(input.error.issues.map(({ path }) => [path[0], messages[String(path[0])]]));
  const changed = JSON.stringify(values) !== JSON.stringify(initial);

  const save = useMutation({
    networkMode: "always",
    mutationFn: () => {
      if (editing) return coachPackages.edit(editing.id, { ...input.data!, updatedAt: editing.updatedAt });
      return coachPackages.create(coachPackageRequest.parse(whole));
    },
    onSuccess: ({ id, name }) => {
      // Tên trong danh sách check-in lấy từ gói tập.
      void cache.invalidateQueries({ queryKey: ["checkins", profile.id] });
      close({ id, message: editing ? "Đã lưu thay đổi." : "Đã gửi gói của " + name + ". HT Coaching sẽ kiểm tra và kích hoạt." });
    },
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(save.error);
  const disabled = save.isPending;
  const full = save.error instanceof ApiError && save.error.code === "TRAINER_CAPACITY_EXCEEDED";

  function change(part: Partial<Values>) {
    save.reset();
    setValues(old => ({ ...old, ...part }));
  }
  function submit() {
    if (active.current || offline) return;
    setChecked(true);
    if (!input.success) return;
    active.current = true;
    save.mutate();
  }
  const field = (key: "name" | "email" | "phone" | "schedule" | "note", label: string, props: TextInputProps = {}, hint?: string) => (
    <View style={{ gap: 4 }}>
      <Input label={label} value={values[key]} wrong={!!problems[key]} editable={!disabled} onChangeText={text => change({ [key]: text })} {...props} />
      {!!hint && !problems[key] && <Text style={type.small}>{hint}</Text>}
      <Problem>{problems[key]}</Problem>
    </View>
  );
  const name = field("name", "Họ và tên", { maxLength: 100, autoCapitalize: "words" });
  const telephone = field("phone", "Số điện thoại", { maxLength: 20, keyboardType: "phone-pad", placeholder: "Không bắt buộc" });
  const place = (
    <>
      <PlaceField value={values.gym} disabled={disabled} problem={problems.gym} onChange={gym => change({ gym })} />
      {field("schedule", "Giờ tập", { maxLength: 300, placeholder: "Ví dụ: Thứ 2, 4, 6 lúc 18:00" })}
      {field("note", "Ghi chú", { maxLength: 2000, multiline: true, placeholder: "Không bắt buộc" })}
    </>
  );
  const count = Object.keys(problems).length;
  return (
    <Page tab edge>
      <Header title={editing ? "Sửa thông tin" : "Thêm khách"} backLabel={editing ? "Quay lại gói tập" : "Quay lại"}
        onBack={() => { if (!disabled) { if (changed) setAsking(true); else close(); } }} />
      <Sheet one flat style={{ gap: contactOnly ? 24 : 32 }}>
        {contactOnly ? (
          <>
            <View style={[styles.locked, { backgroundColor: c.muted }]}>
              <View style={styles.lock}>
                <LockKeyhole size={18} color={c.secondary} />
                <Text style={[type.label, { flex: 1, color: c.text }]}>Muốn đổi phần này, hãy liên hệ HT Coaching</Text>
              </View>
              <PackageRows line={c.unlit} rows={[
                ["Email", editing.email], ["Gói tập", packageLabel(editing.package)], ["Số buổi", sessionsLeft(editing).replace("còn", "Còn")],
              ]} />
            </View>
            <Group>{name}{telephone}{place}</Group>
          </>
        ) : (
          <>
            <Group title="Khách">
              {name}
              {field("email", "Email", {
                maxLength: 254, keyboardType: "email-address", autoCapitalize: "none", autoCorrect: false, placeholder: "ten@gmail.com",
              }, "Khách dùng email này để đăng nhập app và web.")}
              {telephone}
            </Group>
            <Group title="Gói tập">
              <Segments label="Cách tập" options={kinds} value={values.kind} disabled={disabled} onChange={kind => change({ kind })} />
              {values.kind !== "trial" && (
                <Choices title="Mức hỗ trợ" options={levels} value={values.level} disabled={disabled} problem={problems.package}
                  onChange={level => change({ level })} />
              )}
              <SessionCount value={values.sessions} disabled={disabled} problem={problems.sessions} onChange={sessions => change({ sessions })} />
              {place}
            </Group>
          </>
        )}
        <View style={{ gap: 12 }}>
          {save.error && (full ? <TimeWarning>{userMessage(save.error)}</TimeWarning> : <Notice>{keptMessage(save.error, editing ? "lưu" : "gửi")}</Notice>)}
          {offline && <Notice tone="offline">Đang mất mạng. Bạn cứ nhập tiếp, có mạng lại thì gửi.</Notice>}
          {count > 0 && <TimeWarning>{"Còn " + count + " mục cần xem lại, đang báo đỏ ở trên."}</TimeWarning>}
          <Action big tone="primary" label={editing ? "Lưu thay đổi" : "Gửi để xác nhận"} busy={disabled}
            disabled={offline || (!!editing && !changed)} onPress={submit} />
          {!editing && <Text style={type.small}>HT Coaching kiểm tra rồi mới kích hoạt gói. Khi đó khách nhận email báo lịch tập.</Text>}
        </View>
      </Sheet>
      {asking && (
        <ConfirmSheet title="Bỏ thông tin đang nhập?" text={editing ? "Gói tập giữ nguyên như trước khi sửa." : "Gói này chưa được gửi."}
          confirm="Bỏ" cancel="Nhập tiếp" danger close={() => setAsking(false)} onConfirm={() => close()} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  locked: { borderRadius: 20, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4, gap: 4 },
  lock: { flexDirection: "row", alignItems: "center", gap: 8 },
});
