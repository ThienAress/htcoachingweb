import type { WorkoutPlan } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { ReportComments } from "../meals/MealComments";
import { type, useTheme } from "../theme";
import { CatalogImage, readable, sessionRead } from "../ui/Catalog";
import { layout } from "../ui/QueryContent";
import { displayDay, planStatus, sectionLabel } from "./labels";
import { WorkoutTag } from "./WorkoutTag";
import { Text } from "../ui/Text";

type Entry = WorkoutPlan["sections"][number]["exercises"][number];
const marks = { pass: "Đạt", fail: "Cần cải thiện", "": "" };

function ExercisePhoto({ id }: { id?: string }) {
  const { profile, session } = useMember();
  const c = useTheme();
  const query = useQuery({
    ...sessionRead, queryKey: ["exercise", profile.id, id], enabled: !!id, staleTime: 5 * 60_000,
    queryFn: () => session.workouts.exercise(id!),
  });
  return (
    <View style={[styles.photo, { backgroundColor: c.surface, borderColor: c.border }]}>
      <CatalogImage uri={readable(query)?.imageUrl} contentFit="contain" style={StyleSheet.absoluteFill}
        fallback={<Dumbbell size={28} color={c.secondary} />} />
    </View>
  );
}

function EntryText({ item, customer }: { item: Entry; customer: boolean }) {
  const c = useTheme();
  const measures = [
    item.sets && item.sets + " sets", item.reps && item.reps + " reps",
    item.tempo && "Nhịp " + item.tempo, item.duration,
    item.rpe && "RPE " + item.rpe, item.rir && "RIR " + item.rir,
  ].filter(Boolean).join(customer ? "   " : ", ");
  const results = [
    !customer && marks[item.assessment], item.setsAssessment && "Sets: " + marks[item.setsAssessment],
    item.repsAssessment && "Reps: " + marks[item.repsAssessment],
    item.tempoAssessment && "Nhịp: " + marks[item.tempoAssessment],
  ].filter(Boolean).join(", ");
  return (
    <>
      <Text style={customer ? type.label : type.heading}>{item.name}</Text>
      {!!measures && (
        <Text style={customer ? [type.title, styles.measures, { color: c.primary }] : layout.accent}>{measures}</Text>
      )}
      {!!item.coachingTips && <Text style={customer ? type.small : type.body}>{item.coachingTips}</Text>}
      {!!item.maxWeight && <Text style={type.body}>Mức tạ cao nhất: {item.maxWeight}</Text>}
      {customer && !!item.assessment && (
        <WorkoutTag tone={item.assessment} check={item.assessment === "pass"}
          label={[marks[item.assessment], item.failReason].filter(Boolean).join(": ")} />
      )}
      {!!results && <Text style={type.label}>{results}</Text>}
      {(!customer || !item.assessment) && !!item.failReason && <Text style={type.small}>{item.failReason}</Text>}
    </>
  );
}

function PlanEntry({ item, limit }: { item: Entry; limit: number }) {
  const c = useTheme();
  const [top, setTop] = useState(Infinity);
  const id = item.exerciseId;
  const content = (
    <>
      <ExercisePhoto id={id && top < limit ? id : undefined} />
      <View style={{ flexGrow: 1, flexBasis: 170, gap: 4 }}>
        <EntryText item={item} customer />
      </View>
    </>
  );
  const style = [styles.row, { borderColor: c.border }];
  if (!id) return <View style={style}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={"Xem hướng dẫn " + item.name}
      onLayout={event => setTop(event.nativeEvent.layout.y)}
      onPress={() => router.push({ pathname: "/exercise", params: { id } })}
      style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}>
      {content}
    </Pressable>
  );
}

export function WorkoutDetail({ plan, customer, limit = 0 }: {
  plan: WorkoutPlan; customer: boolean; limit?: number;
}) {
  const c = useTheme();
  return (
    <>
      {!customer && (
        <View style={layout.stack}>
          <Text style={layout.accent}>{displayDay(plan.dateKey)}, {planStatus[plan.status]}</Text>
          <Text style={type.title} accessibilityRole="header">{plan.title}</Text>
          <Text style={type.label}>{plan.trainerName}</Text>
          {!!plan.trainerNote && <Text style={type.body}>Ghi chú của HLV: {plan.trainerNote}</Text>}
        </View>
      )}
      {!!plan.overallAssessment && (
        <Text style={[type.label, customer && { backgroundColor: c.surface, marginTop: 22, padding: 14, borderRadius: 14 }]}>
          Đánh giá: {plan.overallAssessment}
        </Text>
      )}
      {!plan.exerciseCount && <Text style={[type.body, { marginTop: 22 }]}>Buổi này chưa có bài tập.</Text>}
      {plan.sections.map((section, index) => section.exercises.length > 0 && (
        <Fragment key={index}>
          <Text style={customer ? [type.title, { color: c.text, marginTop: index ? 26 : 22, marginBottom: 10 }] : type.heading}
            accessibilityRole="header">{sectionLabel(section.name)}</Text>
          {section.exercises.map((item, row) => customer ? (
            <PlanEntry key={row} item={item} limit={limit} />
          ) : (
            <View style={[layout.card, { backgroundColor: c.surface }]} key={row}><EntryText item={item} customer={false} /></View>
          ))}
        </Fragment>
      ))}
      {customer && <ReportComments key={plan.id} targetId={plan.id} workout coachName={plan.trainerName} />}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 12, paddingVertical: 14, borderTopWidth: 1 },
  photo: { width: 76, height: 76, borderRadius: 14, borderWidth: 1, overflow: "hidden",
    alignItems: "center", justifyContent: "center" },
  measures: { fontSize: 17, lineHeight: 24 },
});
