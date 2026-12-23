import type { WorkoutPlan } from "@htcoaching/contracts";
import { router } from "expo-router";
import { View } from "react-native";
import { ReportComments } from "../meals/MealComments";
import { type } from "../theme";
import { Action } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { displayDay, planStatus, sectionLabel } from "./labels";
import { Text } from "../ui/Text";

type Entry = WorkoutPlan["sections"][number]["exercises"][number];
const marks = { pass: "Đạt", fail: "Cần cải thiện", "": "" };

function PlanEntry({ item, customer }: { item: Entry; customer: boolean }) {
  const measures = [
    item.sets && item.sets + " sets", item.reps && item.reps + " reps",
    item.tempo && "Nhịp " + item.tempo, item.duration,
    item.rpe && "RPE " + item.rpe, item.rir && "RIR " + item.rir,
  ].filter(Boolean).join(" · ");
  const results = [
    marks[item.assessment], item.setsAssessment && "Sets – " + marks[item.setsAssessment],
    item.repsAssessment && "Reps – " + marks[item.repsAssessment],
    item.tempoAssessment && "Nhịp – " + marks[item.tempoAssessment],
  ].filter(Boolean).join(" · ");
  const exerciseId = item.exerciseId;
  return (
    <View style={layout.card}>
      <Text style={type.heading}>{item.name}</Text>
      {!!measures && <Text style={layout.accent}>{measures}</Text>}
      {!!item.coachingTips && <Text style={type.body}>{item.coachingTips}</Text>}
      {!!item.maxWeight && <Text style={type.body}>Mức tạ cao nhất · {item.maxWeight}</Text>}
      {!!results && <Text style={type.label}>{results}</Text>}
      {!!item.failReason && <Text style={type.small}>{item.failReason}</Text>}
      {customer && exerciseId && <Action label="Xem hướng dẫn" accessibilityLabel={"Xem hướng dẫn " + item.name}
        onPress={() => router.push({ pathname: "/exercise", params: { id: exerciseId } })} />}
    </View>
  );
}

export function WorkoutDetail({ plan, customer }: { plan: WorkoutPlan; customer: boolean }) {
  return (
    <>
      <View style={layout.stack}>
        <Text style={layout.accent}>{displayDay(plan.dateKey)} · {planStatus[plan.status]}</Text>
        <Text style={type.title} accessibilityRole="header">{plan.title}</Text>
        <Text style={type.label}>{plan.trainerName}</Text>
        {!!plan.trainerNote && <Text style={type.body}>Ghi chú của HLV · {plan.trainerNote}</Text>}
        {!!plan.overallAssessment && <Text style={type.label}>Đánh giá · {plan.overallAssessment}</Text>}
      </View>
      {!plan.exerciseCount && <Text style={type.body}>Buổi này chưa có bài tập.</Text>}
      {plan.sections.map((section, index) => section.exercises.length > 0 && (
        <View key={index} style={layout.stack}>
          <Text style={type.heading} accessibilityRole="header">{sectionLabel(section.name)}</Text>
          {section.exercises.map((item, row) => <PlanEntry key={row} item={item} customer={customer} />)}
        </View>
      ))}
      {customer && <ReportComments key={plan.id} targetId={plan.id} workout />}
    </>
  );
}
