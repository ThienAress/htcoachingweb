import type { CoachAssessment, CoachAssessmentRead } from "@htcoaching/contracts";
import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { PeriodPicker } from "../journal/PeriodPicker";
import { SaveFailure } from "../journal/ReportFields";
import { StatusBanner } from "../journal/StatusBanner";
import { periodText } from "../journal/weekly";
import { dayLabel } from "../progress/chart";
import { regions } from "../progress/BodyRegions";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { dayTitle } from "../ui/dates";
import { Chip, Input, Segments } from "../ui/Inputs";
import { QueryContent } from "../ui/QueryContent";
import { Header, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { TimeWarning } from "../workouts/TimeWarning";
import type { SelectedClient } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { ConfirmSheet } from "./ConfirmSheet";
import { lostAccess, useMealAccessError } from "./mealAccess";
import { MeasuredDay } from "./MeasuredDay";
import {
  measureFields, measureSheet, measureValues, missingMass, sameMeasures, useMeasureWork, wrongMeasure,
  type Kind, type MeasureValues,
} from "./measureWork";
import { RegionInputs } from "./RegionInputs";

const references = [
  ["unspecified", "Chưa xác định"], ["ideal_weight", "Theo cân nặng tham chiếu"], ["current_weight", "Theo cân nặng hiện tại"],
] as const;
type Send = "save" | "publish";
type Panel = "week" | "day" | "partial";
const writeKey = (clientId: string) => ["coach-measure", clientId];

function SavedState({ draft, published }: CoachAssessment) {
  if (draft) return (
    <StatusBanner draft title="Bản nháp chưa gửi" hint={published
      ? "Khách đang xem kết quả đo ngày " + dayLabel(published.measuredDateKey!) + "." : "Khách chưa thấy số đo này."} />
  );
  if (published) return <StatusBanner title="Đã gửi cho khách" hint="Sửa rồi gửi lại thì khách mới thấy bản mới." />;
  return null;
}

type FormProps = {
  client: SelectedClient; data: CoachAssessmentRead; openWeek: (week: string) => void;
  store: (saved: CoachAssessment) => void; reload: () => void; sent: () => void; lost: () => void;
};

function MeasureForm({ client, data, openWeek, store, reload, sent, lost }: FormProps) {
  const c = useTheme();
  const { session: { coachAssessments } } = useMember();
  const { work, setWork, requestId } = useMeasureWork();
  const offline = useOffline();
  const [kind, setKind] = useState<Kind>("lean");
  const [panel, setPanel] = useState<Panel>();
  const [problem, setProblem] = useState<string>();
  const { weekStartDateKey: week, draft, published, today, periods } = data;
  const period = periods.find(item => item.startDateKey === week);
  const initial = measureValues(draft ?? published);
  const kept = work?.client.id === client.id && work.week === week ? work : undefined;
  const values = kept?.values ?? initial;
  const changed = !sameMeasures(values, initial);
  const missing = missingMass(values);
  const count = missing.lean.length + missing.fat.length;

  const active = useRef(false);
  const write = useMutation({
    mutationKey: writeKey(client.id), networkMode: "always",
    mutationFn: async (action: Send) => {
      let revision = data.revision;
      // Gửi khi còn sửa dở thì lưu nháp trước, như hai bước trên web. Bước gửi lỗi thì bản nháp vẫn còn.
      if (changed) {
        const body = { expectedRevision: kept?.revision ?? data.revision, draft: measureSheet(values), reason: values.reason.trim() };
        const saved = await coachAssessments.save(client.id, week, { ...body, requestId: requestId(JSON.stringify([client.id, week, body])) });
        store(saved);
        revision = saved.revision;
      }
      if (action === "save") return;
      const body = { expectedRevision: revision, confirmPartial: count > 0 };
      await coachAssessments.publish(client.id, week, { ...body, requestId: requestId(JSON.stringify([client.id, week, body])) });
    },
    onSuccess: (_result, action) => { if (action === "publish") sent(); },
    onError: error => { if (lostAccess(error)) lost(); },
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(write.error, undefined, client.id);
  const saving = write.isPending;

  function change(part: Partial<MeasureValues>) {
    write.reset();
    setProblem(undefined);
    setWork({ client, week, revision: kept?.revision ?? data.revision, values: { ...values, ...part } });
  }
  function submit(action: Send) {
    setPanel(undefined);
    if (active.current || offline) return;
    active.current = true;
    write.mutate(action);
  }
  function missingText(action: Send) {
    const wrong = (["lean", "fat"] as const).find(item => regions.some(([region]) => wrongMeasure(values, region, item)));
    if (wrong) {
      setKind(wrong);
      return "Có ô " + measureFields[wrong].name.toLowerCase() + " chưa đúng. Hãy sửa ô đang báo đỏ.";
    }
    if (changed && published && !values.reason.trim()) return "Hãy ghi lý do cập nhật, vì khách đã nhận kết quả của kỳ này.";
    if (action === "save") return;
    if (!values.measuredDateKey) return "Hãy chọn ngày đo.";
    if (!values.deviceLabel.trim()) return "Hãy nhập thiết bị hoặc nguồn đo.";
    if (count === 2 * regions.length) return "Hãy nhập ít nhất một số đo khối lượng (kg).";
  }
  function start(action: Send) {
    const reason = missingText(action);
    write.reset();
    setProblem(reason);
    if (reason) return;
    if (action === "publish" && count) setPanel("partial");
    else submit(action);
  }
  const lines = (["lean", "fat"] as const).filter(item => missing[item].length)
    .map(item => measureFields[item].name + ": " + missing[item].join(", ") + ".");

  return (
    <Sheet one flat style={{ gap: 24 }}>
      <View style={{ gap: 12 }}>
        <SavedState {...data} />
        <View style={[styles.rows, { backgroundColor: c.muted }]}>
          <ListRow title="Kỳ theo dõi" hint={period && periodText(period) + (week.slice(0, 4) === today.slice(0, 4) ? "" : " năm " + week.slice(0, 4))}
            label="Đổi kỳ theo dõi" disabled={saving} onPress={() => setPanel("week")} />
          <ListRow divider title="Ngày đo" label="Chọn ngày đo" disabled={saving} onPress={() => setPanel("day")}
            hint={values.measuredDateKey ? dayTitle.format(new Date(values.measuredDateKey + "T12:00:00+07:00")) : "Chưa chọn"} />
        </View>
      </View>
      <Input label="Thiết bị hoặc nguồn đo" value={values.deviceLabel} maxLength={120} editable={!saving} autoCorrect={false}
        placeholder="Ví dụ: tên máy trên phiếu" onChangeText={deviceLabel => change({ deviceLabel })} />
      <View style={{ gap: 12 }}>
        <Text style={type.heading} accessibilityRole="header">Số đo từng vùng</Text>
        <Segments label="Loại số đo" options={[["lean", "Khối nạc"], ["fat", "Khối mỡ"]]} value={kind} onChange={setKind} />
        <RegionInputs key={kind} kind={kind} segments={values.segments} disabled={saving} change={segments => change({ segments })} />
        <Text style={type.small}>
          Ô % là so với mức tham chiếu trên phiếu, có thể trên 100. Trái và phải ghi theo nhãn của phiếu. Khối nạc không chỉ là cơ xương.
        </Text>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={type.heading} accessibilityRole="header">Mức tham chiếu trên phiếu</Text>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Mức tham chiếu trên phiếu">
          {references.map(([key, label]) => (
            <Chip key={key} soft label={label} selected={values.referenceBasis === key} disabled={saving}
              onPress={() => change({ referenceBasis: key })} />
          ))}
        </View>
      </View>
      <Input label="Ghi chú cho khách" value={values.note} maxLength={2000} multiline editable={!saving}
        placeholder="Không bắt buộc" onChangeText={note => change({ note })} />
      {published && changed && (
        <Input label="Lý do cập nhật" value={values.reason} maxLength={500} multiline editable={!saving}
          placeholder="Ví dụ: nhập nhầm số khối mỡ" onChangeText={reason => change({ reason })} />
      )}
      <View style={{ gap: 12 }}>
        {write.error && <SaveFailure error={write.error} retry={() => submit(write.variables!)} reload={reload} />}
        {write.isSuccess && !changed && <Notice success>Đã lưu nháp. Khách chỉ thấy sau khi bạn gửi.</Notice>}
        {offline && <Notice tone="offline">Đang mất mạng. Bạn cứ nhập tiếp, có mạng lại thì lưu.</Notice>}
        {!!problem && <TimeWarning>{problem}</TimeWarning>}
        <Action big tone="primary" label="Gửi cho khách" busy={saving && write.variables === "publish"}
          disabled={offline || saving || (!!published && !draft && !changed)} onPress={() => start("publish")} />
        <Action big label="Lưu nháp" busy={saving && write.variables === "save"} disabled={offline || saving || !changed}
          onPress={() => start("save")} />
      </View>
      {panel === "week" && <PeriodPicker periods={periods} value={week} close={() => setPanel(undefined)} onChange={openWeek} />}
      {panel === "day" && (
        <MeasuredDay today={today} close={() => setPanel(undefined)}
          initial={values.measuredDateKey ?? (period && period.endDateKey < today ? period.endDateKey : today)}
          pick={measuredDateKey => { change({ measuredDateKey }); setPanel(undefined); }} />
      )}
      {panel === "partial" && (
        <ConfirmSheet title="Phiếu còn thiếu khối lượng" text={lines.join("\n") + "\nKhách sẽ thấy các vùng này là chưa có số đo."}
          confirm="Vẫn gửi" cancel="Nhập thêm" disabled={offline} close={() => setPanel(undefined)} onConfirm={() => submit("publish")} />
      )}
    </Sheet>
  );
}

/** HLV nhập phiếu đo thành phần cơ thể theo kỳ. Phần đang nhập nằm ở MeasureWorkProvider nên rời màn vẫn còn. */
export function AssessmentForm({ client, close }: { client: SelectedClient; close: (message?: string) => void }) {
  const { session: { coachAssessments }, profile } = useMember();
  const { work, setWork } = useMeasureWork();
  const cache = useQueryClient();
  const [week, setWeek] = useState(work?.week);
  /** Đang hỏi trước khi bỏ phần đang nhập: đổi sang kỳ khác, hoặc rời màn khi không có kỳ. */
  const [leaving, setLeaving] = useState<{ week?: string }>();
  const key = [client.id, "measure", week ?? "current"];
  const query = useClientRead(key, () => coachAssessments.read(client.id, week));
  const saving = useIsMutating({ mutationKey: writeKey(client.id) }) > 0;
  const saved = query.data;
  const hidden = lostAccess(query.error);
  const dirty = !hidden && !!work && (!saved || !sameMeasures(work.values, measureValues(saved.draft ?? saved.published)));

  function go({ week: next }: { week?: string }) {
    setLeaving(undefined);
    setWork(undefined);
    if (next) setWeek(next);
    else close();
  }
  function leave(target: { week?: string }) {
    if (saving || (target.week && target.week === saved?.weekStartDateKey)) return;
    if (dirty) setLeaving(target);
    else go(target);
  }
  function store(result: CoachAssessment) {
    setWork(undefined);
    cache.setQueryData<CoachAssessmentRead>(["coach-clients", profile.id, ...key], old => old && { ...old, ...result });
  }
  return (
    <Page tab edge>
      <Header title="Nhập số đo" backLabel="Quay lại thành phần cơ thể" onBack={() => leave({})} />
      {!hidden && <Text style={[type.body, styles.name]}>{client.name}</Text>}
      <View style={{ flexGrow: 1, paddingHorizontal: saved ? 0 : 16 }}>
        <QueryContent query={query} loading="Đang tải phiếu đo…">
          {data => (
            <MeasureForm key={data.weekStartDateKey} client={client} data={data} openWeek={next => leave({ week: next })} store={store} lost={() => go({})}
              reload={() => { setWork(undefined); void query.refetch(); }} sent={() => {
                setWork(undefined);
                close("Đã gửi kết quả đo cho " + client.name + ".");
              }} />
          )}
        </QueryContent>
      </View>
      {leaving && (
        <ConfirmSheet title="Bỏ phần đang nhập?" text="Những số đo chưa lưu sẽ mất." confirm="Bỏ thay đổi" cancel="Nhập tiếp" danger
          close={() => setLeaving(undefined)} onConfirm={() => go(leaving)} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  name: { paddingHorizontal: 20, paddingBottom: 12 },
  rows: { borderRadius: 18 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
