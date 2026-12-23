import type { SelfAssessment, SelfAssessmentDraft } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import ShieldAlert from "lucide-react-native/icons/shield-alert";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { lostAccess } from "../coach/mealAccess";
import { SaveFailure } from "../journal/ReportFields";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { TimeWarning } from "../workouts/TimeWarning";
import { accessKey, stateKey } from "./access";
import {
  findProblems, hasTest, lighter, profileValues, startWork, toRequest, type Problems, type Step, type Values,
} from "./form";
import { steps } from "./labels";
import { Profile, Screening, Tests } from "./Steps";
import { useAssessWork } from "./work";

function Progress({ step }: { step: Step }) {
  const c = useTheme();
  return (
    <View style={{ gap: 8, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 }}>
      <View style={{ flexDirection: "row", gap: 6 }} accessibilityRole="progressbar" accessibilityLabel="Các bước đánh giá"
        accessibilityValue={{ min: 0, max: steps.length, now: step }}>
        {steps.map((title, index) => (
          <View key={title} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: index < step ? c.brand : c.unlit }} />
        ))}
      </View>
      <Text style={[type.body, { color: c.text }]}>Bước {step} trên {steps.length}: {steps[step - 1]}</Text>
    </View>
  );
}

function Hold({ busy, disabled, finish, back }: { busy: boolean; disabled: boolean; finish: () => void; back: () => void }) {
  const c = useTheme();
  return (
    <View style={{ gap: 16 }}>
      <View style={[styles.shield, { backgroundColor: c.warningBg }]}><ShieldAlert size={30} color={c.warning} /></View>
      <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Chưa nên làm bài kiểm tra thể lực</Text>
      <Text style={type.body}>
        Theo phần sàng lọc, bạn nên hỏi ý kiến bác sĩ hoặc chuyên gia trước khi tự kiểm tra thể lực. Bạn vẫn nhận được lời khuyên an toàn.
      </Text>
      <Action big tone="primary" label="Xem lời khuyên an toàn" busy={busy} disabled={disabled} onPress={finish} />
      <Action big label="Xem lại phần sàng lọc" disabled={busy} onPress={back} />
    </View>
  );
}

type Props = { data: SelfAssessment; leave: () => void; showLatest: () => void; gone: (message: string) => void };

/** Mỗi bước lưu lên máy chủ khi bấm tiếp. Cờ an toàn và kết quả do máy chủ tính, app chỉ hiện đúng phần được phép làm. */
export function Wizard({ data, leave, showLatest, gone }: Props) {
  const { session: { selfAssessments }, profile } = useMember();
  const { work, setWork } = useAssessWork();
  const cache = useQueryClient();
  const offline = useOffline();
  const [problems, setProblems] = useState<Problems>({});
  const [empty, setEmpty] = useState(false);
  // Chưa gõ gì, hoặc vừa bỏ bản đang gõ để tải bản mới, thì luôn theo đúng bản trên máy chủ.
  const { step, values: typed } = work ?? startWork(data);
  const { draft } = data;
  const light = draft?.testPermission === "modified_test";
  const hold = step === 3 && draft?.testPermission === "hold_test";
  const values = lighter(typed, step === 3 && light);
  const queryKey = stateKey(profile.id);

  function go(next: Step, part?: Partial<Values>) {
    setProblems({});
    setEmpty(false);
    setWork({ step: next, values: { ...values, ...part } });
  }
  async function store(part: Partial<SelfAssessment>) {
    await cache.cancelQueries({ queryKey });
    cache.setQueryData<SelfAssessment>(queryKey, old => old && { ...old, ...part });
  }
  const active = useRef(false);
  const write = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      let saved: SelfAssessmentDraft | null = draft;
      if (!hold) {
        saved = await selfAssessments.saveDraft(toRequest(step, values));
        await store({ draft: saved, consented: saved.consented });
      }
      if (step < 3) return go(step + 1 as Step, draft ? undefined : profileValues(saved));
      const latest = await selfAssessments.submit(saved!.id);
      await store({ draft: null, latest, retestAt: null, retestEarly: true });
      setWork(undefined);
      void cache.invalidateQueries({ queryKey: ["self-assessment", profile.id] });
      void cache.invalidateQueries({ queryKey: accessKey(profile.id) });
    },
    onError: error => {
      const status = error instanceof ApiError ? error.status : 0;
      if (lostAccess(error)) {
        setWork(undefined);
        gone(userMessage(error));
      }
      // Kết quả sàng lọc vừa đổi ở nơi khác: tải lại để hiện đúng bài được phép làm.
      if (lostAccess(error) || status === 422) void cache.invalidateQueries({ queryKey });
    },
    onSettled: () => { active.current = false; },
  });
  const busy = write.isPending;

  function submit() {
    if (active.current || offline) return;
    const found = hold ? {} : findProblems(step, values);
    const nothing = step === 3 && !hold && !hasTest(values) && !Object.keys(found).length;
    write.reset();
    setProblems(found);
    setEmpty(nothing);
    if (nothing || Object.keys(found).length) return;
    active.current = true;
    write.mutate();
  }
  const count = Object.keys(problems).length;
  const form = {
    values, problems, disabled: busy,
    change(part: Partial<Values>) {
      write.reset();
      setEmpty(false);
      setProblems(old => Object.fromEntries(Object.entries(old).filter(([key]) => !(key in part))));
      setWork({ step, values: { ...values, ...part } });
    },
  };
  return (
    <Page tab edge key={step}>
      <Header title="Đánh giá bản thân" backLabel={step > 1 ? "Quay lại bước trước" : undefined}
        onBack={() => { if (!busy) { if (step > 1) go(step - 1 as Step); else leave(); } }} />
      <Progress step={step} />
      <Sheet one flat style={{ gap: 28 }}>
        {step === 1 ? <Screening form={form} /> : step === 2 ? <Profile form={form} />
          : hold ? <Hold busy={busy} disabled={offline} finish={submit} back={() => go(1)} /> : <Tests form={form} light={light} />}
        <View style={{ gap: 12 }}>
          {write.error && !lostAccess(write.error) && (
            <SaveFailure error={write.error} retry={submit} reload={() => {
              write.reset();
              setWork(undefined);
              void cache.invalidateQueries({ queryKey });
            }} />
          )}
          {offline && <Notice>Đang mất mạng. Bạn cứ nhập tiếp, có mạng lại thì lưu.</Notice>}
          {empty && <TimeWarning>Hãy nhập kết quả ít nhất một bài để có đánh giá.</TimeWarning>}
          {count > 0 && <TimeWarning>{count === 1 ? Object.values(problems)[0]! : "Còn " + count + " mục cần xem lại, đang báo đỏ ở trên."}</TimeWarning>}
          {!hold && <Action big tone="primary" label={step === 3 ? "Xem kết quả" : "Tiếp tục"} busy={busy} disabled={offline} onPress={submit} />}
          {data.latest && <Action small tone="link" label="Xem kết quả gần nhất" disabled={busy} onPress={showLatest} />}
        </View>
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  shield: { width: 60, height: 60, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
