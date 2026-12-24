import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type } from "../theme";
import { Action } from "../ui/controls";
import { dateTime } from "../ui/dates";
import { layout, Pager, QueryContent } from "../ui/QueryContent";
import { measures } from "./weekly";
import { Text } from "../ui/Text";

const actions = {
  create: "Tạo bản nháp", update: "Lưu số đo", submit: "Gửi báo cáo",
  correction: "Cập nhật sau khi gửi", review: "HLV đã xem xét",
};
const format = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });
function measurement(value: number | null, unit: string) {
  return value === null ? "Chưa ghi" : format.format(value) + " " + unit;
}

export function WeeklyHistory({ dateKey }: { dateKey: string }) {
  const { session, profile } = useMember();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["weekly", profile.id, dateKey, "history", page],
    queryFn: () => session.progress.history(dateKey, page),
    enabled: open,
  });
  return (
    <View style={layout.stack}>
      <Action label={open ? "Ẩn lịch sử chỉnh sửa" : "Lịch sử chỉnh sửa"} onPress={() => setOpen(!open)} />
      {open && (
        <QueryContent part query={query} loading="Đang tải lịch sử…">
          {history => (
            <>
              {!history.items.length && <Text style={type.small}>Chưa có lần chỉnh sửa nào.</Text>}
              {history.items.map((entry, index) => (
                <View key={entry.changedAt + index}>
                  <Text style={type.label}>{actions[entry.action]}, {dateTime.format(new Date(entry.changedAt))}</Text>
                  {!!entry.reason && <Text style={type.body}>{entry.reason}</Text>}
                  {entry.changes.map(change => {
                    const item = measures.find(field => field.key === change.field);
                    if (!item) return null;
                    return (
                      <Text key={change.field} style={type.small}>
                        {item.label}: {measurement(change.before, item.unit)} → {measurement(change.after, item.unit)}
                      </Text>
                    );
                  })}
                </View>
              ))}
              <Pager page={page} count={Math.ceil(history.total / history.limit)} onPage={setPage} disabled={query.isFetching} />
            </>
          )}
        </QueryContent>
      )}
    </View>
  );
}
