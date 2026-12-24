import type { WeeklyCheckin, WeeklyMeasurements } from "@htcoaching/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import MessageCircle from "lucide-react-native/icons/message-circle";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { layout } from "../ui/QueryContent";
import { MeasureCard } from "./MeasureCard";
import { invalidNumber, numberText } from "./numbers";
import { ConfirmMissing, SaveFailure } from "./ReportFields";
import { StatusBanner } from "./StatusBanner";
import { useReportWrite } from "./useReportWrite";
import { formValues, lockMessage, measurements, measures, waistHipRatio, type WeekValues } from "./weekly";
import { Text } from "../ui/Text";

type Change = {
  action: "save" | "submit" | "correct";
  expectedRevision: number; body: WeeklyMeasurements; reason: string;
};
type Props = {
  week: WeeklyCheckin; future: boolean; onDirty: (changed: boolean) => void; reload: () => void;
};

export function WeeklyForm({ week, future, onDirty, reload }: Props) {
  const c = useTheme();
  const { profile, session: { progress } } = useMember();
  const cache = useQueryClient();
  const key = week.weekStartDateKey;
  const weekKey = ["weekly", profile.id, key];
  // Số đo tuần trước để đối chiếu khi nhập. Không tải được thì chỉ bỏ dòng gợi ý.
  const past = useQuery({ queryKey: ["progress", profile.id, 180], queryFn: () => progress.summary(180) });
  const [editing, setEditing] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [sending, setSending] = useState<Change["action"]>();
  const [draft, setDraft] = useState<{ revision: number; values: WeekValues }>();
  const [reason, setReason] = useState("");
  const saved = useRef<{ requestId: string; week: WeeklyCheckin } | null>(null);
  const self = week.accessMode === "self_managed";
  const submitted = !self && week.status !== "draft";
  const locked = self ? !!week.revision : submitted;
  const historical = week.writeMode === "historical";
  const needsAck = historical && !submitted && !acknowledged;
  const canEdit = week.writeMode !== "closed" && !needsAck &&
    (!submitted || (!historical && week.correctionCount < 1));
  const values = draft?.values ?? formValues(week.body);
  const body = measurements(values);
  const invalid = measures.some(spec => invalidNumber(values[spec.key], spec));
  const changed = measures.some(({ key }) => body[key] !== week.body[key]);
  const missing = measures.filter(({ key }) => body[key] === null).map(field => field.label);
  const message = lockMessage(week, future);
  const ratio = waistHipRatio(body);

  function clear() {
    saved.current = null;
    setEditing(false);
    setConfirm(false);
    setDraft(undefined);
    setReason("");
    onDirty(false);
  }
  async function updateCache(result: WeeklyCheckin) {
    const queryKey = [...weekKey, "week"];
    await cache.cancelQueries({ queryKey });
    cache.setQueryData(queryKey, result);
    void cache.invalidateQueries({ queryKey: [...weekKey, "history"] });
  }
  const write = useReportWrite<Change, WeeklyCheckin>(weekKey, async ({ input, requestId, submitId }) => {
    const command = { requestId, expectedRevision: input.expectedRevision, patch: { body: input.body } };
    if (input.action === "correct") return progress.correct(key, { ...command, reason: input.reason });
    if (input.action === "save") return progress.save(key, command);
    // Tách hai bước để khi nộp lỗi có thể thử lại chính lệnh nộp, giữ nguyên bản nháp đã lưu.
    if (saved.current?.requestId !== requestId) {
      const next = await progress.save(key, command);
      if (next.status !== "draft") return next;
      if (next.revision < 1 || measures.some(field => next.body[field.key] !== input.body[field.key])) {
        throw new ApiError("Số đo vừa thay đổi. Hãy tải bản mới rồi thử lại.", 409);
      }
      saved.current = { requestId, week: next };
      await updateCache(next);
    }
    return progress.submit(key, { requestId: submitId, expectedRevision: saved.current.week.revision });
  }, async result => {
    await updateCache(result);
    clear();
    void cache.invalidateQueries({ queryKey: ["today", profile.id] });
    void cache.invalidateQueries({ queryKey: ["progress", profile.id] });
  });
  const disabled = write.active || !canEdit || (locked && !editing);
  const submitDisabled = invalid || disabled || confirm;

  function cancel() {
    write.reset();
    clear();
  }
  function change(next: WeekValues, note: string) {
    setConfirm(false);
    setReason(note);
    setDraft({ revision: saved.current?.week.revision ?? draft?.revision ?? week.revision, values: next });
    saved.current = null;
    write.reset();
    onDirty(!!note || measures.some(({ key }) => next[key] !== numberText(week.body[key])));
  }
  function send(action: Change["action"]) {
    setConfirm(false);
    setSending(action);
    write.run({ action, expectedRevision: draft?.revision ?? week.revision, body, reason: reason.trim() });
  }
  function submit() {
    if (missing.length > 0) setConfirm(true);
    else send(submitted ? "correct" : "submit");
  }
  function previous(field: keyof WeeklyMeasurements) {
    if (!past.data) return undefined;
    const point = past.data.bodyProgress[field].series.findLast(item => item.dateKey < key);
    return point ? "Lần trước " + numberText(point.value) : "Chưa có số cũ";
  }
  const savedText = self ? "Đã lưu số đo tuần." : write.success?.action === "save"
    ? "Đã lưu bản nháp." : "Báo cáo tuần đã được gửi cho HLV.";
  const status = self ? "Đã lưu" : { submitted: "Đã gửi HLV", reviewed: "HLV đã xem xét", draft: "Bản nháp" }[week.status];

  return (
    <>
      {week.revision > 0
        ? <StatusBanner title={status} hint={message} draft={!self && !submitted} />
        : !!message && <Text style={type.body}>{message}</Text>}
      {needsAck && (
        <View style={layout.stack}>
          <Text style={type.body}>{self
            ? "Đây là kỳ đã qua. Bạn có thể tự lưu số đo cho kỳ này."
            : "Đây là kỳ đã qua. Báo cáo sẽ khóa ngay sau khi gửi cho HLV."}</Text>
          <Action label="Tôi hiểu, bắt đầu nhập" onPress={() => setAcknowledged(true)} />
        </View>
      )}
      <View style={{ gap: 12 }}>
        <View style={styles.grid}>
          {measures.map(spec => (
            <MeasureCard key={spec.key} spec={spec} value={values[spec.key]} disabled={disabled}
              previous={previous(spec.key)} change={value => change({ ...values, [spec.key]: value }, reason)} />
          ))}
        </View>
        {ratio !== "—" && <Text style={type.body} accessibilityLiveRegion="polite">Tỷ lệ eo/hông: {ratio}</Text>}
      </View>
      {week.trainerReview && !self && (
        <View style={styles.review}>
          <View style={[styles.avatar, { backgroundColor: c.panel }]}><MessageCircle color={c.white} size={20} /></View>
          <View style={[styles.bubble, { backgroundColor: c.muted }]}>
            <Text style={[type.label, { fontSize: 14 }]} accessibilityRole="header">
              Nhận xét của HLV{week.trainerReview.rating !== null && `, ${week.trainerReview.rating}/10`}
            </Text>
            <Text style={type.body}>{week.trainerReview.message}</Text>
          </View>
        </View>
      )}
      {submitted && editing && (
        <View style={{ gap: 4 }}>
          <Input label="Lý do chỉnh sửa" value={reason} onChangeText={note => change(values, note)}
            editable={!disabled} maxLength={500} multiline />
          <Text style={type.small}>Nhập lý do từ 3 đến 500 ký tự.</Text>
        </View>
      )}
      <View style={layout.stack}>
        {write.error && <SaveFailure error={write.error} verb={sending === "save" ? "lưu" : "gửi"} retry={write.retry}
          reload={() => { cancel(); reload(); }} />}
        {write.success && <Notice success>{savedText}</Notice>}
        {confirm && !disabled && (
          <ConfirmMissing labels={missing} send={() => send(submitted ? "correct" : "submit")}
            cancel={() => setConfirm(false)} />
        )}
        {locked && !editing ? (
          canEdit && <Action big label="Cập nhật" accessibilityLabel="Cập nhật số đo" onPress={() => {
            write.reset();
            setEditing(true);
          }} disabled={write.active} />
        ) : !confirm && (
          <>
            {!self && <Action big label={submitted ? "Gửi cập nhật" : "Gửi báo cáo cho HLV"} tone="primary"
              onPress={submit} busy={write.pending && sending !== "save"}
              disabled={submitDisabled || (submitted && (!changed || reason.trim().length < 3))} />}
            <View style={styles.actions}>
              {!submitted && <Action big={self} style={!self && styles.action} label={self ? "Lưu số đo tuần" : "Lưu bản nháp"} onPress={() => send("save")}
                disabled={submitDisabled || (self && !changed)} busy={write.pending && sending === "save"}
                tone={self ? "primary" : "secondary"} />}
              {(draft || editing) && <Action label="Hủy" disabled={write.active} style={styles.action} onPress={cancel} />}
            </View>
          </>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  action: { flexGrow: 1 },
  review: { flexDirection: "row", gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  bubble: {
    flex: 1, gap: 2, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, borderTopLeftRadius: 6,
  },
});
