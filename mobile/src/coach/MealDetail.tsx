import type { CoachMeal, CoachMealSummary } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Check from "lucide-react-native/icons/check";
import { useRef } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { ReportComments } from "../meals/MealComments";
import { MealPhoto } from "../meals/MealPhoto";
import { MealRow } from "../meals/MealRow";
import { type, useTheme } from "../theme";
import { Action, Loading, Notice, Page } from "../ui/controls";
import { hour } from "../ui/dates";
import { amount } from "../ui/Nutrition";
import { Text } from "../ui/Text";
import { useVietnamToday } from "../ui/useVietnamToday";
import { displayDay } from "../workouts/labels";
import { LoadFailure } from "../ui/LoadFailure";
import { ClientHero } from "./ClientHero";
import { DayEnergy } from "./DayEnergy";
import { lostAccess, useMealAccessError } from "./mealAccess";
import { checkinTime, dayHeading } from "./time";

type MealsProps = { detail: Pick<CoachMeal, "id" | "entries" | "dailyTotals" | "target">; clientId?: string };

export function Meals({ detail, clientId }: MealsProps) {
  const c = useTheme();
  return (
    <>
      <DayEnergy value={detail.dailyTotals} target={detail.target} />
      {detail.entries.map((entry, index) => (
        <MealRow key={index} photo={entry.photoId &&
          <MealPhoto tile coachJournalId={detail.id} coachClientId={clientId} id={entry.photoId} label={entry.name} />}>
          <View style={styles.name}>
            <Text style={[type.label, styles.title, { color: c.text }]} accessibilityRole="header">{entry.name}</Text>
            {entry.recordedAt && <Text style={type.small}>{hour.format(new Date(entry.recordedAt))}</Text>}
          </View>
          {entry.description && entry.description !== entry.name
            ? <Text style={[type.body, { color: c.secondary }]}>{entry.description}</Text> : null}
          {entry.foods.map((food, position) => (
            <Text key={position} style={[type.body, { color: c.secondary }]}>{amount(food.amountGrams)} g {food.label}</Text>
          ))}
          {entry.calories !== null && <Text style={[type.label, { color: c.text }]}>{amount(entry.calories)} kcal</Text>}
        </MealRow>
      ))}
    </>
  );
}

type Props = {
  report: Pick<CoachMealSummary, "id" | "clientName" | "dateKey" | "submittedAt">;
  close: () => void; byClient: (id: string) => void;
};

export function MealDetail({ report, close, byClient }: Props) {
  const { session, profile } = useMember();
  const c = useTheme();
  const today = useVietnamToday();
  const cache = useQueryClient();
  const journalId = report.id;
  const key = ["coach-meals", profile.id, journalId];
  const query = useQuery({
    queryKey: key, queryFn: () => session.coachMeals.detail(journalId), networkMode: "always",
  });
  const locked = useRef(false);
  const read = useMutation({
    networkMode: "always",
    mutationFn: () => session.coachMeals.markRead(journalId),
    onSuccess: () => {
      cache.setQueryData<CoachMeal>(key, data => data && { ...data, isRead: true });
    },
    onSettled: () => { locked.current = false; },
  });
  useMealAccessError(query.error);
  useMealAccessError(read.error, journalId);
  const temporary = query.error instanceof ApiError && (query.error.status === 0 ||
    query.error.status === 429 || (query.error.status >= 500 && query.error.code !== "TODAY_PLATFORM_DISABLED"));
  const detail = !query.error || temporary ? query.data : undefined;
  const { clientName, dateKey, submittedAt } = detail ?? report;
  const sent = checkinTime(submittedAt);
  const day = displayDay(dateKey);
  async function refresh() {
    const result = await query.refetch();
    if (result.isSuccess) await cache.invalidateQueries({ queryKey: [...key, "comments"] });
  }
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={refresh} contentStyle={styles.body} hero={(
      <ClientHero name={lostAccess(query.error) ? undefined : clientName} fallback="Bữa ăn khách"
        hint={dayHeading(day, today) + ", gửi lúc " + sent.hour + (sent.day === day ? "" : " ngày " + sent.day)}
        backLabel="Quay lại danh sách bữa ăn" onBack={close} />
    )}>
      {query.isPending && <Loading label="Đang tải báo cáo bữa ăn…" />}
      {query.isError && (
        <LoadFailure error={query.error} loading="Đang tải bữa ăn của khách…" loadedAt={detail ? query.dataUpdatedAt : undefined}
          busy={query.isFetching} retry={refresh} />
      )}
      {detail && (
        <>
          <Meals detail={detail} />
          {detail.canReadComments && <ReportComments coach targetId={journalId} />}
          {read.error && <Notice>{userMessage(read.error)}</Notice>}
          {detail.isRead === true && (
            <View style={styles.seen} accessibilityLiveRegion="polite">
              <Check size={18} color={c.secondary} />
              <Text style={[type.body, { color: c.secondary }]}>Bạn đã xem ngày này</Text>
            </View>
          )}
          {detail.isRead === false && (
            <Action label="Đánh dấu đã xem" busy={read.isPending} disabled={query.isFetching}
              onPress={() => {
                if (locked.current) return;
                locked.current = true;
                read.mutate();
              }} />
          )}
          <Action tone="link" label="Chỉ xem bữa ăn của khách này" accessibilityLabel={"Chỉ xem bữa ăn của " + detail.clientName}
            onPress={() => byClient(detail.clientId)} />
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 20, paddingTop: 20 },
  name: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 8 },
  title: { fontSize: 17, lineHeight: 24, flexShrink: 1 },
  seen: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48 },
});
