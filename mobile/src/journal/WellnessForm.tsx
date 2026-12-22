import type { JournalDay } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Text, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { Choice, Field } from "../meals/fields";
import { type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { Meter, TrackingResult } from "../ui/Tracking";
import { invalidNumber, numberValue } from "./numbers";
import { ConfirmMissing, NumberField, SaveFailure } from "./ReportFields";
import { useDayWrite } from "./useDayWrite";
import { goals, optionIndex, optionValue, ratings, wellnessPatch, wellnessValues, type Values } from "./wellness";

const display = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

function Targets({ dateKey, values }: { dateKey: string; values: Values }) {
  const { session, profile } = useMember();
  const query = useQuery({
    queryKey: ["journal", profile.id, dateKey, "target"],
    queryFn: () => session.journal.target(dateKey),
  });
  return (
    <View style={layout.card}>
      <Text style={type.heading} accessibilityRole="header">Mục tiêu sức khỏe</Text>
      <TrackingResult query={query} loading="Đang tải mục tiêu…">
        {target => !target ? <Text style={type.small}>HLV chưa đặt mục tiêu cho ngày này.</Text> : (
          <>
            {goals.map(({ key, title, unit }) => {
              const raw = numberValue(values[key]);
              const value = raw !== null && Number.isFinite(raw) ? raw : null;
              const goal = target.targets[key];
              const percent = value === null || !goal ? null : Math.min(100, Math.round(value / goal * 100));
              const scale = key === "waterMl" ? 1000 : 1;
              const actual = value === null ? "Chưa ghi" : display.format(value / scale);
              return (
                <View key={key}>
                  <View style={layout.row}>
                    <Text style={type.label}>{title}</Text>
                    <Text style={type.small}>{actual} / {display.format(goal / scale)} {unit}</Text>
                  </View>
                  <Meter label={"Mục tiêu " + title.toLowerCase()} percent={percent} />
                </View>
              );
            })}
            {!!target.note && <Text style={type.body}>{target.note}</Text>}
          </>
        )}
      </TrackingResult>
    </View>
  );
}

type Draft = { values: Values; base: JournalDay };

export function WellnessForm({ day, reload }: { day: JournalDay; reload: () => void }) {
  const [draft, setDraft] = useState<Draft>();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const reset = () => {
    setDraft(undefined);
    setEditing(false);
    setConfirm(false);
  };
  const write = useDayWrite(day.dateKey, reset);
  const self = day.accessMode === "self_managed";
  // Phiên bản của cả ngày cũng tăng khi chỉ ghi bữa ăn hoặc đánh dấu thói quen.
  const locked = self
    ? Object.values(day.wellness).some(value => value !== null && value !== "")
    : day.status === "submitted";
  const used = !self && locked && day.correctionCount > 0;
  const disabled = !day.canEdit || write.active || used || (locked && !editing);
  const initial = wellnessValues(day);
  const values = draft?.values ?? initial;
  const changed = JSON.stringify(initial) !== JSON.stringify(values);
  const invalid = goals.some(spec => invalidNumber(values[spec.key], spec));
  const missing = ratings.filter(({ key }) => values[key] === null).map(item => item.label);
  const pain = optionIndex(values.pain);
  const outdated = draft && draft.base.revision !== day.revision &&
    JSON.stringify(wellnessValues(draft.base)) !== JSON.stringify(initial);
  const change = (fields: Partial<Values>) => {
    setDraft({ base: draft?.base ?? day, values: { ...values, ...fields } });
    setConfirm(false);
    write.reset();
  };
  function send() {
    setConfirm(false);
    write.run({
      action: self ? "save" : locked ? "correct" : "submit",
      expectedRevision: day.revision, patch: wellnessPatch(values, self),
    });
  }
  function cancel() {
    write.reset();
    reset();
  }
  function loadLatest() {
    cancel();
    reload();
  }
  const submitLabel = self ? "Lưu sức khỏe" : locked ? "Gửi cập nhật" : "Gửi nhật ký ngày";

  return (
    <>
      {!self && <Targets dateKey={day.dateKey} values={values} />}
      <View style={layout.card}>
        <View style={layout.row}>
          <Text style={type.heading} accessibilityRole="header">Sức khỏe trong ngày</Text>
          {locked && (!self || !changed) && <Text style={layout.accent}>{self ? "Đã lưu" : "Đã gửi HLV"}</Text>}
        </View>
        {!day.canEdit && <Text style={type.small}>Ngày này hiện chỉ cho phép xem nhật ký.</Text>}
        {used && <Text style={type.small}>Bạn đã dùng lượt cập nhật duy nhất cho ngày này.</Text>}
        {!used && !self && locked && day.canEdit && (
          <Text style={type.small}>Bạn còn một lượt cập nhật chung cho sức khỏe và thói quen.</Text>
        )}
        {goals.map(spec => (
          <NumberField key={spec.key} spec={spec} value={values[spec.key]} disabled={disabled}
            change={value => change({ [spec.key]: value })} />
        ))}
        <Text style={type.small}>Chọn mô tả gần nhất với cảm nhận của bạn. Chạm lại để bỏ chọn.</Text>
        {ratings.map(({ key, label, choices }) => (
          <View key={key} style={layout.stack}>
            <Text style={type.label}>{label}</Text>
            <View style={layout.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
              {choices.map((choice, index) => {
                const selected = optionIndex(values[key]) === index;
                return (
                  <Choice key={choice} label={choice} disabled={disabled} selected={selected}
                    onPress={() => change({ [key]: selected ? null : optionValue(key, index) })} />
                );
              })}
            </View>
          </View>
        ))}
        {pain > 0 && <Field label="Vị trí đau" value={values.painArea} editable={!disabled} maxLength={120}
          onChangeText={painArea => change({ painArea })} />}
        {pain === 2 && (
          <Notice>{self
            ? "Mức đau cao. Hãy dừng bài gây đau và liên hệ chuyên gia y tế phù hợp. Thông báo này không phải chẩn đoán."
            : "Mức đau cao. Hãy dừng bài gây đau và liên hệ HLV hoặc chuyên gia y tế phù hợp. Thông báo này không phải chẩn đoán."}</Notice>
        )}
        {!self && <Field label="Ghi chú cho HLV" value={values.sharedNote} editable={!disabled} multiline
          maxLength={2000} onChangeText={sharedNote => change({ sharedNote })} />}
        {outdated && (
          <>
            <Notice>Sức khỏe đã thay đổi trên thiết bị khác. Tải bản mới sẽ thay thế phần bạn đang nhập.</Notice>
            <Action label="Tải bản mới" onPress={loadLatest} />
          </>
        )}
        {write.error && <SaveFailure error={write.error} retry={write.retry} reload={loadLatest} />}
        {write.success && <Notice success>{self ? "Đã lưu sức khỏe." : "Đã gửi nhật ký ngày cho HLV."}</Notice>}
        {confirm && !disabled && !outdated && <ConfirmMissing labels={missing} send={send} cancel={() => setConfirm(false)} />}
        {locked && !editing ? (
          !used && <Action label="Cập nhật" accessibilityLabel="Cập nhật sức khỏe" disabled={!day.canEdit || write.active}
            onPress={() => { write.reset(); setEditing(true); }} />
        ) : (
          <>
            <Action label={submitLabel} tone="primary" busy={write.pending}
              disabled={disabled || invalid || !!outdated || confirm || ((locked || self) && !changed)}
              onPress={() => !self && missing.length ? setConfirm(true) : send()} />
            {editing && <Action label="Hủy" accessibilityLabel="Hủy cập nhật sức khỏe" disabled={write.active}
              onPress={cancel} />}
          </>
        )}
      </View>
    </>
  );
}
