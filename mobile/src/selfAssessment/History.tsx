import type { SelfAssessmentCompleted } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { readable, ReadStatus, sessionRead } from "../ui/Catalog";
import { shortDate } from "../ui/dates";
import { Pager } from "../ui/QueryContent";
import { ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { levelLabels } from "./labels";

/** Các lần trước chỉ để xem lại, không sửa hay xóa. */
export function History({ current, open }: { current: string; open: (item: SelfAssessmentCompleted) => void }) {
  const c = useTheme();
  const { profile, session } = useMember();
  const [page, setPage] = useState(1);
  const query = useQuery({
    ...sessionRead, queryKey: ["self-assessment", profile.id, "history", page], queryFn: () => session.selfAssessments.list(page),
  });
  const data = readable(query);
  const items = data?.items.filter(item => item.id !== current) ?? [];
  const count = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  if (!query.error && !items.length && count === 1) return null;
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Các lần đánh giá trước</Text>
      {!!query.error && <ReadStatus part query={query} loading="Đang tải các lần đánh giá trước…" />}
      {items.length > 0 && (
        <Sheet style={{ backgroundColor: c.muted }}>
          {items.map((item, index) => (
            <ListRow key={item.id} divider={index > 0} title={"Ngày " + shortDate.format(new Date(item.completedAt))}
              hint={!item.result.plan ? "Nên đi khám trước khi tập" : item.result.level ? "Mức " + levelLabels[item.result.level].toLowerCase()
                : "Chưa xếp mức"} onPress={() => open(item)} />
          ))}
        </Sheet>
      )}
      <Pager page={page} count={count} onPage={setPage} />
    </View>
  );
}
