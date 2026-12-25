import type { WorkoutPlan } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { ReportComments } from "../meals/MealComments";
import { type, useTheme } from "../theme";
import { readable, sessionRead } from "../ui/Catalog";
import { ExerciseThumbnail } from "./ExerciseMedia";
import { sectionLabel } from "./labels";
import { WorkoutTag } from "./WorkoutTag";
import { Text } from "../ui/Text";

type Entry = WorkoutPlan["sections"][number]["exercises"][number];
const marks = { pass: "Đạt", fail: "Cần cải thiện", "": "" };

function ExercisePhoto({ id }: { id?: string }) {
  const { profile, session } = useMember();
  const query = useQuery({
    ...sessionRead, queryKey: ["exercise", profile.id, id], enabled: !!id, staleTime: 5 * 60_000,
    queryFn: () => session.workouts.exercise(id!),
  });
  return <ExerciseThumbnail uri={readable(query)?.imageUrl} size={76} />;
}

function EntryText({ item }: { item: Entry }) {
  const c = useTheme();
  const measures = [
    item.sets && item.sets + "\u00a0sets", item.reps && item.reps + "\u00a0reps",
    item.tempo && "Nhịp\u00a0" + item.tempo, item.duration,
    item.rpe && "RPE\u00a0" + item.rpe, item.rir && "RIR\u00a0" + item.rir,
  ].filter(Boolean).join("   ");
  const results = [
    item.setsAssessment && "Sets: " + marks[item.setsAssessment],
    item.repsAssessment && "Reps: " + marks[item.repsAssessment],
    item.tempoAssessment && "Nhịp: " + marks[item.tempoAssessment],
  ].filter(Boolean).join(", ");
  return (
    <>
      <Text style={type.label}>{item.name}</Text>
      {!!measures && <Text style={[type.title, styles.measures, { color: c.pressed }]}>{measures}</Text>}
      {!!item.coachingTips && <Text style={type.small}>{item.coachingTips}</Text>}
      {!!item.maxWeight && <Text style={type.body}>Mức tạ cao nhất: {item.maxWeight}</Text>}
      {!!item.assessment && (
        <WorkoutTag tone={item.assessment} check={item.assessment === "pass"}
          label={[marks[item.assessment], item.failReason].filter(Boolean).join(": ")} />
      )}
      {!!results && <Text style={type.label}>{results}</Text>}
      {!item.assessment && !!item.failReason && <Text style={type.small}>{item.failReason}</Text>}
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
        <EntryText item={item} />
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

export function WorkoutDetail({ plan, limit }: { plan: WorkoutPlan; limit: number }) {
  const c = useTheme();
  return (
    <>
      {!!plan.overallAssessment && (
        <Text style={[type.label, { backgroundColor: c.surface, marginTop: 22, padding: 14, borderRadius: 14 }]}>
          Đánh giá: {plan.overallAssessment}
        </Text>
      )}
      {!plan.exerciseCount && <Text style={[type.body, { marginTop: 22 }]}>Buổi này chưa có bài tập.</Text>}
      {plan.sections.map((section, index) => section.exercises.length > 0 && (
        <Fragment key={index}>
          <Text style={[type.title, { color: c.text, marginTop: index ? 26 : 22, marginBottom: 10 }]}
            accessibilityRole="header">{sectionLabel(section.name)}</Text>
          {section.exercises.map((item, row) => <PlanEntry key={row} item={item} limit={limit} />)}
        </Fragment>
      ))}
      <ReportComments key={plan.id} targetId={plan.id} workout coachName={plan.trainerName} />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 12, paddingVertical: 14, borderTopWidth: 1 },
  measures: { fontSize: 17, lineHeight: 24 },
});
