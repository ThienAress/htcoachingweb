import type { WeeklyCheckin, WeeklyMeasurements } from "@htcoaching/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { ApiError } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { Field } from "../meals/fields";
import { type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { invalidNumber } from "./numbers";
import { ConfirmMissing, NumberField, SaveFailure } from "./ReportFields";
import { useReportWrite } from "./useReportWrite";
import { formValues, lockMessage, measurements, measures, waistHipRatio, type WeekValues } from "./weekly";

type Change = {
  action: "save" | "submit" | "correct";
  expectedRevision: number; body: WeeklyMeasurements; reason: string;
};
type Props = {
  week: WeeklyCheckin; future: boolean; onDirty: (changed: boolean) => void; reload: () => void;
};

export function WeeklyForm({ week, future, onDirty, reload }: Props) {
  const { profile, session: { progress } } = useMember();
  const cache = useQueryClient();
  const key = week.weekStartDateKey;
  const weekKey = ["weekly", profile.id, key];
  const [editing, setEditing] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [confirm, setConfirm] = useState(false);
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
    onDirty(!!note || measures.some(({ key }) => next[key] !== String(week.body[key] ?? "")));
  }
  function send(action: Change["action"]) {
    setConfirm(false);
    write.run({ action, expectedRevision: draft?.revision ?? week.revision, body, reason: reason.trim() });
  }
  function submit() {
    if (missing.length > 0) setConfirm(true);
    else send(submitted ? "correct" : "submit");
  }
  const savedText = self ? "Đã lưu số đo tuần." : write.success?.action === "save"
    ? "Đã lưu bản nháp." : "Báo cáo tuần đã được gửi cho HLV.";
  const status = self ? "Đã lưu" : { submitted: "Đã gửi HLV", reviewed: "HLV đã xem xét", draft: "Bản nháp" }[week.status];

  return (
    <View style={layout.card}>
      <View style={layout.row}>
        <Text style={type.heading} accessibilityRole="header">Kết quả tuần</Text>
        {!!week.revision && <Text style={layout.accent}>{status}</Text>}
      </View>
      {!week.revision && <Text style={type.small}>Chưa có số đo tuần này.</Text>}
      {!!message && <Text style={type.body}>{message}</Text>}
      {needsAck && (
        <>
          <Text style={type.body}>{self
            ? "Đây là kỳ đã qua. Bạn có thể tự lưu số đo cho kỳ này."
            : "Đây là kỳ đã qua. Báo cáo sẽ khóa ngay sau khi gửi cho HLV."}</Text>
          <Action label="Tôi hiểu, bắt đầu nhập" onPress={() => setAcknowledged(true)} />
        </>
      )}
      {measures.map(spec => (
        <NumberField key={spec.key} value={values[spec.key]} disabled={disabled}
          spec={{ ...spec, label: spec.label + " (" + spec.unit + ")" }}
          change={value => change({ ...values, [spec.key]: value }, reason)} />
      ))}
      <Text style={type.label} accessibilityLiveRegion="polite">Tỷ lệ eo/hông: {waistHipRatio(body)}</Text>
      {week.trainerReview && !self && (
        <View style={layout.stack}>
          <Text style={type.heading} accessibilityRole="header">Nhận xét của HLV</Text>
          <Text style={type.body}>{week.trainerReview.message}</Text>
          {week.trainerReview.rating !== null && <Text style={layout.accent}>{week.trainerReview.rating}/10</Text>}
        </View>
      )}
      {submitted && editing && (
        <>
          <Field label="Lý do chỉnh sửa" value={reason} onChangeText={note => change(values, note)}
            editable={!disabled} maxLength={500} multiline />
          <Text style={type.small}>Nhập lý do từ 3 đến 500 ký tự.</Text>
        </>
      )}
      {write.error && <SaveFailure error={write.error} retry={write.retry} reload={() => { cancel(); reload(); }} />}
      {write.success && <Notice success>{savedText}</Notice>}
      {confirm && !disabled && (
        <ConfirmMissing labels={missing} send={() => send(submitted ? "correct" : "submit")}
          cancel={() => setConfirm(false)} />
      )}
      {locked && !editing ? (
        canEdit && <Action label="Cập nhật" accessibilityLabel="Cập nhật số đo" onPress={() => {
          write.reset();
          setEditing(true);
        }} disabled={write.active} />
      ) : (
        <>
          {!submitted && <Action label={self ? "Lưu số đo tuần" : "Lưu bản nháp"} onPress={() => send("save")}
            disabled={submitDisabled || (self && !changed)} busy={write.pending} tone={self ? "primary" : "secondary"} />}
          {!self && <Action label={submitted ? "Gửi cập nhật" : "Gửi cho HLV"} tone="primary" onPress={submit}
            disabled={submitDisabled || (submitted && (!changed || reason.trim().length < 3))} busy={write.pending} />}
          {(draft || editing) && <Action label="Hủy" disabled={write.active} onPress={cancel} />}
        </>
      )}
    </View>
  );
}
