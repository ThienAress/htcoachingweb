import type { CoachMeal } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { Text, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { ReportComments } from "../meals/MealComments";
import { Totals } from "../meals/MealList";
import { MealPhoto } from "../meals/MealPhoto";
import { type } from "../theme";
import { Action, Loading, Notice, Page } from "../ui/controls";
import { dateTime } from "../ui/dates";
import { layout } from "../ui/QueryContent";
import { useMealAccessError } from "./mealAccess";

type Props = { journalId: string; close: () => void; byClient: (id: string) => void };
const grams = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

type MealsProps = { detail: Pick<CoachMeal, "id" | "entries" | "dailyTotals">; clientId?: string };

export function Meals({ detail, clientId }: MealsProps) {
  return (
    <>
      {detail.entries.map((entry, index) => (
        <View key={index} style={layout.card}>
          <Text style={type.heading} accessibilityRole="header">{entry.name}</Text>
          {entry.photoId && <MealPhoto coachJournalId={detail.id} coachClientId={clientId} id={entry.photoId} label={entry.name} />}
          {entry.description && entry.description !== entry.name ? <Text style={type.body}>{entry.description}</Text> : null}
          {entry.foods.map((food, position) => (
            <View key={position}>
              <Text style={type.label}>{grams.format(food.amountGrams)} g {food.label}</Text>
              <Totals value={food.nutrition} />
            </View>
          ))}
        </View>
      ))}
      <View style={layout.stack}>
        <Text style={type.heading} accessibilityRole="header">Tổng dinh dưỡng trong ngày</Text>
        <Totals value={detail.dailyTotals} />
      </View>
    </>
  );
}

export function MealDetail({ journalId, close, byClient }: Props) {
  const { session, profile } = useMember();
  const cache = useQueryClient();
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
  async function refresh() {
    const result = await query.refetch();
    if (result.isSuccess) await cache.invalidateQueries({ queryKey: [...key, "comments"] });
  }
  return (
    <Page tab refreshing={query.isRefetching} onRefresh={refresh}>
      <Action label="Quay lại" accessibilityLabel="Quay lại danh sách bữa ăn" onPress={close} />
      {query.isPending && <Loading label="Đang tải báo cáo bữa ăn…" />}
      {query.isError && (
        <>
          <Notice>{userMessage(query.error)}</Notice>
          <Action label="Thử lại" busy={query.isFetching} onPress={refresh} />
        </>
      )}
      {detail && (
        <>
          <View style={layout.stack}>
            <Text style={type.screen} accessibilityRole="header">{detail.clientName}</Text>
            <Text style={layout.accent}>Bữa ăn ngày {detail.dateKey.split("-").reverse().join("/")}</Text>
            <Text style={type.small}>Đã gửi lúc {dateTime.format(new Date(detail.submittedAt))}</Text>
            {detail.isRead === true && <Text style={type.label} accessibilityLiveRegion="polite">Đã xem</Text>}
            {detail.isRead === false && (
              <Action label="Đánh dấu đã xem" busy={read.isPending} disabled={query.isFetching}
                onPress={() => {
                  if (locked.current) return;
                  locked.current = true;
                  read.mutate();
                }} />
            )}
            {read.error && <Notice>{userMessage(read.error)}</Notice>}
          </View>
          <Meals detail={detail} />
          {detail.canReadComments && <ReportComments coach targetId={journalId} />}
          <Action label="Chỉ xem bữa ăn của khách này" accessibilityLabel={"Chỉ xem bữa ăn của " + detail.clientName}
            onPress={() => byClient(detail.clientId)} />
        </>
      )}
    </Page>
  );
}
