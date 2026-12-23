import type { MealTotals } from "@htcoaching/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import Plus from "lucide-react-native/icons/plus";
import Utensils from "lucide-react-native/icons/utensils";
import { useRef, useState, type ComponentRef } from "react";
import { Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { PlanMeals } from "../src/nutrition/PlanMeals";
import { targetKey } from "../src/nutrition/targets";
import { type, useTheme } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Action, Page } from "../src/ui/controls";
import { EnergyCard } from "../src/ui/Nutrition";
import { Pager } from "../src/ui/QueryContent";
import { Header, ListRow, Sheet } from "../src/ui/Surfaces";
import { useReducedMotion } from "../src/ui/useAccessibility";
import { useVietnamToday } from "../src/ui/useVietnamToday";

const createPlan = () => router.push("/meal-builder");
const calculate = () => router.push("/tdee");

function SavedPlans({ close }: { close?: () => void }) {
  const { profile, session } = useMember();
  const c = useTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(1);
  const query = useQuery({
    ...sessionRead, queryKey: ["meal-options", profile.id, "plans", "catalog", page],
    queryFn: () => session.meals.plans(page),
  });
  const data = readable(query);
  return (
    <Page tab={!close} edge scrollRef={scroll} refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <Header title="Thực đơn đã lưu" onBack={close} />
      <View style={styles.list}>
        <ReadStatus query={query} loading="Đang tải danh sách…" />
        {data && (
          <>
            {!data.items.length ? <Text style={type.body}>Bạn chưa lưu thực đơn nào.</Text> : (
              <Sheet>
                {data.items.map((plan, index) => (
                  <ListRow key={plan.id} title={plan.title} label={"Xem thực đơn " + plan.title}
                    divider={index > 0} leading={<Utensils size={22} color={c.primary} />}
                    style={{ minHeight: 68 }} onPress={() => {
                      close?.();
                      router.push({ pathname: "/saved-plan", params: { id: plan.id } });
                    }} />
                ))}
              </Sheet>
            )}
            <Pager page={page} count={Math.ceil(data.total / data.limit)} disabled={query.isFetching}
              onPage={next => { scroll.current?.scrollTo({ y: 0, animated: false }); setPage(next); }} />
          </>
        )}
        <Action label="Soạn thực đơn mới" big tone="primary" icon={<Plus size={20} color={c.onPrimary} />}
          onPress={() => { close?.(); createPlan(); }} />
        {!close && <Action label="Tính TDEE" onPress={calculate} />}
      </View>
    </Page>
  );
}

function TodayPlans() {
  const { session, profile } = useMember();
  const c = useTheme();
  const reduced = useReducedMotion();
  const today = useVietnamToday();
  const [saved, setSaved] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const row = width / fontScale >= 380;
  const target = useQuery<MealTotals>({ queryKey: targetKey(profile.id), queryFn: skipToken });
  const query = useQuery({
    queryKey: ["meals", profile.id, today], queryFn: () => session.meals.day(today), networkMode: "always",
  });
  const day = readable(query);
  const plan = day?.assignment;
  const goal = target.data && target.data.calories > 0 ? target.data : undefined;
  const energy = goal ?? (plan && plan.totals.calories > 0 ? plan.totals : undefined);
  return (
    <>
      <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
        <Header title="Thực đơn" />
        <View style={styles.body}>
          <ReadStatus query={query} loading="Đang tải thực đơn…" />
          {(!query.isPending || energy) && (
            <EnergyCard large value={energy}
              label={energy && !goal ? "Tổng thực đơn hôm nay" : "Năng lượng cần mỗi ngày (TDEE)"}>
              <Action label={goal ? "Tính lại TDEE" : "Tính TDEE"} small tone="ink"
                style={{ backgroundColor: c.ink3 }} onPress={calculate} />
            </EnergyCard>
          )}
          {day && (
            <View style={{ gap: 12 }}>
              <Text style={type.title} accessibilityRole="header">Hôm nay ăn gì</Text>
              {plan?.meals.length ? (
                <View style={{ marginVertical: -16 }}><PlanMeals meals={plan.meals} /></View>
              ) : <Text style={type.body}>Hôm nay chưa có thực đơn.</Text>}
            </View>
          )}
          <View style={[{ gap: 12 }, row && { flexDirection: "row" }]}>
            <Action label="Thực đơn đã lưu" style={[styles.choice, row && { flex: 1 }]} onPress={() => setSaved(true)} />
            <Action label="Tự soạn" style={[styles.choice, row && { flex: 1 }]} onPress={createPlan} />
          </View>
          <Action label="Công thức nấu ăn" tone="link" onPress={() => router.push("/recipes")} />
        </View>
      </Page>
      {saved && (
        <Modal animationType={reduced ? "none" : "slide"} onRequestClose={() => setSaved(false)}>
          <SavedPlans close={() => setSaved(false)} />
        </Modal>
      )}
    </>
  );
}

export default function MealPlans() {
  const { session } = useMember();
  // Vẫn xem được danh sách đã lưu nếu thiết bị chưa có kho bữa ăn trong ngày.
  return session.device ? <TodayPlans /> : <SavedPlans />;
}

const styles = StyleSheet.create({
  body: { paddingTop: 4, paddingHorizontal: 20, gap: 24 },
  list: { paddingTop: 4, paddingHorizontal: 16, paddingBottom: 24, gap: 16 },
  choice: { paddingHorizontal: 12 },
});
