import type { JournalDay } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import Droplets from "lucide-react-native/icons/droplets";
import Footprints from "lucide-react-native/icons/footprints";
import Moon from "lucide-react-native/icons/moon";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { layout } from "../ui/QueryContent";
import { Text } from "../ui/Text";
import { TrackingResult } from "../ui/Tracking";
import { AmountRow } from "./AmountRow";
import { invalidNumber } from "./numbers";
import { RatingScale } from "./RatingScale";
import { ConfirmMissing, SaveFailure } from "./ReportFields";
import { StatusBanner } from "./StatusBanner";
import { useDayWrite } from "./useDayWrite";
import { goals, optionIndex, optionValue, ratings, wellnessPatch, wellnessValues, type Values } from "./wellness";

const icons = { sleepHours: Moon, waterMl: Droplets, steps: Footprints };

type Draft = { values: Values; base: JournalDay };

export function WellnessForm({ day, reload, children }: { day: JournalDay; reload: () => void; children: ReactNode }) {
  const { session, profile } = useMember();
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
  const target = useQuery({
    queryKey: ["journal", profile.id, day.dateKey, "target"],
    queryFn: () => session.journal.target(day.dateKey), enabled: !self,
  });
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
  const submitLabel = self ? "Lưu nhật ký" : locked ? "Gửi cập nhật" : "Gửi nhật ký ngày";
  const hint = used ? "Bạn đã dùng lượt cập nhật duy nhất cho ngày này."
    : !self && day.canEdit ? "Bạn còn một lượt cập nhật chung cho sức khỏe và thói quen." : undefined;

  return (
    <>
      {locked && (!self || !changed) && <StatusBanner title={self ? "Đã lưu" : "Đã gửi HLV"} hint={hint} />}
      {!day.canEdit && <Text style={type.small}>Ngày này hiện chỉ cho phép xem nhật ký.</Text>}
      <View style={{ marginVertical: -16 }}>
        {goals.map((spec, index) => {
          const goal = target.data?.targets[spec.key];
          return (
            <AmountRow key={spec.key} spec={spec} icon={icons[spec.key]} value={values[spec.key]} disabled={disabled}
              divider={index > 0} goal={goal && goal / spec.scale} change={value => change({ [spec.key]: value })} />
          );
        })}
      </View>
      {!self && !target.isPending && (
        <TrackingResult query={target} loading="Đang tải mục tiêu…">
          {goal => goal?.note || !goal
            ? <Text style={type.small}>{goal ? "HLV dặn: " + goal.note : "HLV chưa đặt mục tiêu cho ngày này."}</Text> : null}
        </TrackingResult>
      )}
      {ratings.map(({ key, label, choices }) => {
        const selected = optionIndex(values[key]);
        return (
          <RatingScale key={key} label={label} choices={choices} value={selected} disabled={disabled}
            onChange={index => change({ [key]: index === selected ? null : optionValue(key, index) })} />
        );
      })}
      {pain > 0 && <Input label="Vị trí đau" value={values.painArea} editable={!disabled} maxLength={120}
        placeholder="Ví dụ: vai trái" onChangeText={painArea => change({ painArea })} />}
      {pain === 2 && (
        <Notice>{self
          ? "Mức đau cao. Hãy dừng bài gây đau và liên hệ chuyên gia y tế phù hợp. Thông báo này không phải chẩn đoán."
          : "Mức đau cao. Hãy dừng bài gây đau và liên hệ HLV hoặc chuyên gia y tế phù hợp. Thông báo này không phải chẩn đoán."}</Notice>
      )}
      {children}
      {!self && (
        <View style={{ gap: 8 }}>
          <Text style={type.heading}>Ghi chú cho HLV</Text>
          <Input label="Ghi chú cho HLV" hideLabel value={values.sharedNote} editable={!disabled} multiline
            placeholder="Ví dụ: đau vai trái khi đẩy ngực" maxLength={2000}
            onChangeText={sharedNote => change({ sharedNote })} />
        </View>
      )}
      <View style={layout.stack}>
        {outdated && (
          <>
            <Notice>Sức khỏe đã thay đổi trên thiết bị khác. Tải bản mới sẽ thay thế phần bạn đang nhập.</Notice>
            <Action label="Tải bản mới" onPress={loadLatest} />
          </>
        )}
        {write.error && <SaveFailure error={write.error} retry={write.retry} reload={loadLatest} />}
        {write.success && <Notice success>{self ? "Đã lưu nhật ký." : "Đã gửi nhật ký ngày cho HLV."}</Notice>}
        {confirm && !disabled && !outdated && <ConfirmMissing labels={missing} send={send} cancel={() => setConfirm(false)} />}
        {locked && !editing ? (
          !used && <Action big label="Cập nhật" accessibilityLabel="Cập nhật sức khỏe" disabled={!day.canEdit || write.active}
            onPress={() => { write.reset(); setEditing(true); }} />
        ) : !confirm && (
          <Action big label={submitLabel} tone="primary" busy={write.pending}
            disabled={disabled || invalid || !!outdated || ((locked || self) && !changed)}
            onPress={() => !self && missing.length ? setConfirm(true) : send()} />
        )}
        {editing && <Action label="Hủy" accessibilityLabel="Hủy cập nhật sức khỏe" disabled={write.active}
          onPress={cancel} />}
      </View>
    </>
  );
}
