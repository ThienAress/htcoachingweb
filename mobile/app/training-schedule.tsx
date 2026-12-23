import { todayParams, type TrainingBooking } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useIsFocused, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import { ApiError, userMessage } from "../src/api/client";
import { useMember } from "../src/auth/AuthGate";
import { type } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Action, Notice, Page } from "../src/ui/controls";
import { dateTime, shiftDateKey } from "../src/ui/dates";
import { layout } from "../src/ui/QueryContent";
import { Text } from "../src/ui/Text";
import { TrackingHeader } from "../src/ui/Tracking";
import { useOffline } from "../src/ui/useOffline";
import { useVietnamToday } from "../src/ui/useVietnamToday";
import { BookingForm, type Slot } from "../src/workouts/BookingForm";
import { displayDay, exerciseType } from "../src/workouts/labels";

type Selection = { type: "create" } | { type: "edit" | "cancel"; item: TrainingBooking };
const weekdays = ["Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy", "Chủ nhật"];
const monday = (day: string) => shiftDateKey(day, -((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7));

export default function TrainingSchedule() {
  const focused = useIsFocused();
  const params = useLocalSearchParams<{ dateKey?: string }>();
  const preset = todayParams.safeParse({ dateKey: params.dateKey });
  const dateKey = preset.success ? preset.data.dateKey : undefined;
  // Tab ẩn vẫn được giữ khi rời lịch. Mỗi lần mở phải bắt đầu từ ngày được chọn.
  return focused ? <ScheduleWeek key={dateKey ?? "today"} dateKey={dateKey} /> : null;
}

function ScheduleWeek({ dateKey }: { dateKey?: string }) {
  const { profile, session: { workouts } } = useMember();
  const today = useVietnamToday();
  const [selected, setSelected] = useState<string>();
  const start = monday(selected ?? dateKey ?? today);
  const [choice, setChoice] = useState<Selection>();
  const [message, setMessage] = useState("");
  const offline = useOffline();
  const cache = useQueryClient();
  const query = useQuery({
    ...sessionRead, queryKey: ["schedule", profile.id, start], queryFn: () => workouts.week(start),
  });
  const data = readable(query);
  const active = useRef(false);
  const key = useRef<{ body: string; id: string } | null>(null);
  const mutation = useMutation({
    networkMode: "always",
    mutationFn: async (slot?: Slot) => {
      if (!choice) throw new ApiError();
      const body = JSON.stringify([choice, slot]);
      if (key.current?.body !== body) key.current = { body, id: randomUUID() };
      const clientRequestId = key.current.id;
      if (choice.type === "cancel") return workouts.cancel(choice.item.id, { revision: choice.item.revision, clientRequestId });
      if (!slot) throw new ApiError();
      if (choice.type === "edit") return workouts.edit(choice.item.id, { ...slot, revision: choice.item.revision, clientRequestId });
      return workouts.book({ ...slot, clientRequestId });
    },
    onSuccess: async result => {
      key.current = null;
      setMessage(choice?.type === "cancel" ? "Đã hủy lịch tập." : choice?.type === "edit" ? "Đã đổi lịch tập." : "Đã đặt lịch tập.");
      setSelected(result.occurrenceDateKey);
      setChoice(undefined);
      await Promise.all(["today", "schedule", "booking-times"].map(group =>
        cache.invalidateQueries({ queryKey: [group, profile.id] })));
    },
    onError: error => {
      if (error instanceof ApiError && [403, 404, 409, 429].includes(error.status)) {
        void cache.invalidateQueries({ queryKey: ["schedule", profile.id] });
        void cache.invalidateQueries({ queryKey: ["booking-times", profile.id] });
      }
    },
    onSettled: () => { active.current = false; },
  });
  function choose(next?: Selection) {
    key.current = null;
    setMessage("");
    setChoice(next);
    mutation.reset();
  }
  const blocked = offline || query.isError || query.isFetching || mutation.isPending;
  function save(slot?: Slot) {
    if (active.current || blocked) return;
    active.current = true;
    mutation.mutate(slot);
  }
  const end = shiftDateKey(start, 6);
  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <TrackingHeader title="Lịch tập" />
      <Text style={type.label}>{displayDay(start)} – {displayDay(end)}</Text>
      {!choice && (
        <View style={layout.row}>
          <Action label="Tuần trước" onPress={() => setSelected(shiftDateKey(start, -7))} />
          <Action label="Tuần này" onPress={() => setSelected(today)} disabled={start === monday(today)} />
          <Action label="Tuần sau" onPress={() => setSelected(shiftDateKey(start, 7))} />
        </View>
      )}
      <ReadStatus query={query} loading="Đang tải lịch tập…" />
      {offline && <Notice>Đang mất mạng. Hãy kết nối lại để thay đổi lịch.</Notice>}
      {!!message && <Notice success>{message}</Notice>}
      {data && (
        <>
          <Text style={type.body}>{data.trainerName ? "HLV phụ trách · " + data.trainerName :
            "Bạn cần gói còn buổi và HLV phụ trách để đặt lịch."}</Text>
          {choice?.type === "cancel" ? (
            <View style={layout.card}>
              <Text style={type.heading}>Hủy buổi {displayDay(choice.item.occurrenceDateKey)} lúc {choice.item.startTime}?</Text>
              <Text style={type.body}>Khung giờ sẽ được giải phóng.</Text>
              <Action label="Xác nhận hủy lịch" tone="danger" disabled={blocked} busy={mutation.isPending} onPress={() => save()} />
              <Action label="Giữ lịch" disabled={mutation.isPending} onPress={() => choose()} />
            </View>
          ) : choice ? (
            <BookingForm booking={choice.type === "edit" ? choice.item : undefined}
              defaultDay={start > today && start <= shiftDateKey(today, 56) ? start : shiftDateKey(today, 1)}
              disabled={blocked || !data.trainerName} busy={mutation.isPending} onSave={save} onClose={() => choose()} />
          ) : (
            <Action label="Đặt lịch tập" tone="primary" disabled={!data.trainerName || blocked}
              onPress={() => choose({ type: "create" })} />
          )}
          {!!mutation.error && <Notice>{userMessage(mutation.error)}</Notice>}
          {!data.items.length && <Text style={type.body}>Tuần này chưa có lịch tập.</Text>}
          {weekdays.map((label, index) => {
            const day = shiftDateKey(start, index);
            const rows = data.items.filter(row => row.occurrenceDateKey === day);
            return (
              <View key={day} style={layout.card}>
                <Text style={day === today ? layout.accent : type.label}>{label} · {displayDay(day)}</Text>
                {!rows.length && <Text style={type.small}>Chưa có buổi tập</Text>}
                {rows.map(row => (
                  <View style={layout.stack} key={row.id}>
                    <Text style={type.heading}>{row.startTime}–{row.endTime} · {exerciseType(row.exerciseType)}</Text>
                    <Text style={type.body}>{row.trainerName}{row.status === "completed" && " · Đã hoàn thành"}</Text>
                    {!!row.notes && <Text style={type.body}>{row.notes}</Text>}
                    {row.lastEditAt && <Text style={type.small}>Lần đổi gần nhất · {dateTime.format(new Date(row.lastEditAt))}</Text>}
                    {!choice && row.canCancel && (
                      <View style={layout.row}>
                        <Action label="Đổi lịch" disabled={!row.canEdit || blocked} onPress={() => choose({ type: "edit", item: row })} />
                        <Action label="Hủy lịch" tone="danger" disabled={blocked} onPress={() => choose({ type: "cancel", item: row })} />
                      </View>
                    )}
                  </View>
                ))}
              </View>
            );
          })}
        </>
      )}
    </Page>
  );
}
