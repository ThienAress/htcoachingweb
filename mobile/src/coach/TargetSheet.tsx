import type { CoachTarget } from "@htcoaching/contracts";
import { useQueryClient } from "@tanstack/react-query";
import Droplets from "lucide-react-native/icons/droplets";
import Footprints from "lucide-react-native/icons/footprints";
import Moon from "lucide-react-native/icons/moon";
import { useEffect } from "react";
import { View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { AmountRow } from "../journal/AmountRow";
import { invalidNumber, numberText, numberValue } from "../journal/numbers";
import { SaveFailure } from "../journal/ReportFields";
import { useReportWrite } from "../journal/useReportWrite";
import { goals } from "../journal/wellness";
import { type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { QueryContent } from "../ui/QueryContent";
import { BottomSheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import type { SelectedClient } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { useKept, useKeptForm } from "./formWork";
import { useMealAccessError } from "./mealAccess";
import { SheetTitle } from "./SheetTitle";

const icons = { sleepHours: Moon, waterMl: Droplets, steps: Footprints };
/** Giới hạn của thẻ Chỉ số mục tiêu trên web. Bấm cộng khi còn trống thì bắt đầu từ giá trị gợi ý. */
const limits = { sleepHours: { min: 1, first: 8 }, waterMl: { min: 0.25, first: 2.5 }, steps: { min: 100, first: 8000 } };
const specs = goals.map(goal => ({ ...goal, ...limits[goal.key], integer: "integer" in goal }));

function formValues(target: CoachTarget) {
  const value = (key: keyof typeof icons, scale: number) => numberText(target ? target.targets[key] / scale : null);
  return { sleepHours: value("sleepHours", 1), waterMl: value("waterMl", 1000), steps: value("steps", 1), note: target?.note ?? "" };
}
type Values = ReturnType<typeof formValues>;

function TargetForm({ target, pending, offline, save, change }: {
  target: CoachTarget; pending: boolean; offline: boolean; change: () => void; save: (values: Values) => void;
}) {
  // Mục tiêu đã đổi ở nơi khác thì nhập lại từ bản mới.
  const version = target?.version ?? 0;
  const [initial] = useKept("initial" + version, () => formValues(target));
  const [values, setValues] = useKept("values" + version, initial);
  const same = JSON.stringify(values) === JSON.stringify(initial);
  const missing = specs.some(({ key }) => !values[key].trim());
  const wrong = specs.some(spec => invalidNumber(values[spec.key], spec));
  function set(fields: Partial<Values>) {
    change();
    setValues({ ...values, ...fields });
  }
  return (
    <>
      <View style={{ marginVertical: -12 }}>
        {specs.map((spec, index) => (
          <AmountRow key={spec.key} spec={spec} icon={icons[spec.key]} value={values[spec.key]} divider={index > 0}
            disabled={pending} change={value => set({ [spec.key]: value })} />
        ))}
      </View>
      <Input label="Ghi chú cho khách" value={values.note} maxLength={500} multiline editable={!pending}
        placeholder="Ví dụ: uống nước đều trong ngày" onChangeText={note => set({ note })} />
      {missing && <Text style={type.small}>Nhập đủ giấc ngủ, nước uống và số bước để lưu.</Text>}
      {offline && <Notice tone="offline">Đang mất mạng. Hãy kết nối lại để lưu mục tiêu.</Notice>}
      <Action big tone="primary" label={target ? "Cập nhật mục tiêu" : "Lưu mục tiêu"} busy={pending}
        disabled={offline || missing || wrong || same} onPress={() => save(values)} />
    </>
  );
}

type Props = { client: SelectedClient; close: (message?: string) => void; onEdit: (editing: boolean) => void };

/** Mục tiêu giấc ngủ, nước và số bước mỗi ngày. Khách thấy ngay trong nhật ký của họ. */
export function TargetSheet({ client, close, onEdit }: Props) {
  const { session: { coachGoals }, profile } = useMember();
  const cache = useQueryClient();
  const offline = useOffline();
  const [touched, setTouched] = useKept("touched", false);
  const key = ["coach-clients", profile.id, client.id];
  const query = useClientRead([client.id, "target"], () => coachGoals.target(client.id));
  useEffect(() => {
    onEdit(true);
    return () => onEdit(false);
  }, [onEdit]);
  const write = useReportWrite([...key, "target"], ({ input: values, requestId }: { input: Values; requestId: string }) =>
    coachGoals.saveTarget(client.id, {
      requestId, expectedVersion: query.data?.version ?? 0, note: values.note.trim(),
      targets: {
        sleepHours: numberValue(values.sleepHours)!, waterMl: Math.round(numberValue(values.waterMl)! * 1000),
        steps: numberValue(values.steps, true)!,
      },
    }), () => {
    void cache.invalidateQueries({ queryKey: [...key, "overview"] });
    close(query.data ? "Đã cập nhật mục tiêu cho khách." : "Đã đặt mục tiêu cho khách.");
  }, useKeptForm("target").attempt);
  useMealAccessError(write.error, undefined, client.id);
  const leave = () => { if (!write.pending) close(); };
  function reload() {
    write.reset();
    setTouched(false);
    void query.refetch();
  }
  return (
    // Chạm nhầm ra ngoài không làm mất phần đã nhập.
    <BottomSheet label="Mục tiêu mỗi ngày" close={() => { if (!touched) leave(); }}>
      <SheetTitle title="Mục tiêu mỗi ngày" hint={client.name} closeLabel="Đóng mục tiêu" onClose={leave} disabled={write.pending} />
      <QueryContent query={query} loading="Đang tải mục tiêu…">
        {target => (
          <TargetForm key={target?.version ?? 0} target={target} pending={write.pending} offline={offline} save={write.run}
            change={() => { write.reset(); setTouched(true); }} />
        )}
      </QueryContent>
      {write.error && <SaveFailure error={write.error} retry={write.retry} reload={reload} />}
    </BottomSheet>
  );
}
