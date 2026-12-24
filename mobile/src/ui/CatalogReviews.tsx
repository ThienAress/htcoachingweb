import type { CatalogReview, CatalogReviewRequest } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Star from "lucide-react-native/icons/star";
import { useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { ReviewTarget } from "../api/catalogReviews";
import { userMessage } from "../api/client";
import { useMember } from "../auth/member";
import { Input } from "./Inputs";
import { size, space, type, useTheme } from "../theme";
import { readable, ReadStatus, sessionRead } from "./Catalog";
import { Action, Notice } from "./controls";
import { shortDate } from "./dates";
import { layout, Pager } from "./QueryContent";
import { Sheet } from "./Surfaces";
import { Text } from "./Text";
import { useOffline } from "./useOffline";

function Review({ review }: { review: CatalogReview }) {
  const c = useTheme();
  return (
    <View style={[styles.entry, { borderColor: c.border }]}>
      <View style={layout.row}>
        <Text style={[type.label, layout.fill]}>{review.isOwner ? "Bạn" : review.displayName}</Text>
        <Text style={layout.accent}>{review.rating}/5</Text>
      </View>
      {!!review.comment && <Text style={type.body}>{review.comment}</Text>}
      <Text style={type.small}>{shortDate.format(new Date(review.updatedAt))}</Text>
    </View>
  );
}

type Props = {
  target: ReviewTarget;
  id: string;
  children?: (summary: { total: number; averageRating: number } | undefined, loading: boolean) => ReactNode;
};

export function CatalogReviews({ target, id, children }: Props) {
  const c = useTheme();
  const { profile, session } = useMember();
  const cache = useQueryClient();
  const offline = useOffline();
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState<CatalogReviewRequest>();
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState("");
  const sending = useRef(false);
  const key = ["catalog-reviews", profile.id, target, id];
  const query = useQuery({
    ...sessionRead, queryKey: [...key, page],
    queryFn: () => session.reviews.list(target, id, page),
  });
  const data = readable(query);
  const own = data?.myReview;
  const rating = draft?.rating ?? own?.rating ?? 0;
  const comment = draft?.comment ?? own?.comment ?? "";
  const mutation = useMutation({
    networkMode: "always",
    mutationFn: async (value: CatalogReviewRequest | null) => {
      if (value) await session.reviews.save(target, id, value);
      else await session.reviews.remove(target, id);
    },
    onSuccess: async (_, value) => {
      setNotice(value ? "Đã lưu đánh giá." : "Đã gỡ đánh giá.");
      setDraft(undefined);
      setConfirm(false);
      setPage(1);
      await cache.resetQueries({ queryKey: key });
    },
    onSettled: () => { sending.current = false; },
  });
  const busy = mutation.isPending;
  const disabled = offline || query.isFetching || !!query.error;
  function change(next: CatalogReviewRequest) {
    setDraft(next);
    setNotice("");
    mutation.reset();
  }
  function submit(value: CatalogReviewRequest | null) {
    if (sending.current || disabled) return;
    sending.current = true;
    setNotice("");
    mutation.mutate(value);
  }
  const content = (
    <>
      <View>
        <Text style={type.title} accessibilityRole="header">Đánh giá cộng đồng</Text>
        {data && <Text style={[type.body, { color: c.secondary }]} accessibilityLiveRegion="polite">
          {data.total ? data.averageRating.toLocaleString("vi-VN") + "/5, " + data.total + " đánh giá"
            : "Chưa có đánh giá nào."}
        </Text>}
      </View>
      <ReadStatus part query={query} loading="Đang tải đánh giá…" />
      {!!notice && <Notice success>{notice}</Notice>}
      {data && (
        <>
          <Text style={type.label}>Đánh giá của bạn</Text>
          {offline && <Notice tone="offline">Kết nối mạng để gửi hoặc gỡ đánh giá.</Notice>}
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map(n => (
              <Pressable key={n} accessibilityRole="radio" accessibilityLabel={n + " sao"}
                accessibilityState={{ checked: n === rating, disabled: busy || confirm }}
                style={styles.star} disabled={busy || confirm}
                onPress={() => change({ rating: n, comment })}>
                <Star size={26} color={n <= rating ? c.primary : c.strongBorder}
                  fill={n <= rating ? c.primary : "transparent"} />
              </Pressable>
            ))}
          </View>
          <Input label="Nhận xét (không bắt buộc)" value={comment} multiline maxLength={1000}
            editable={!busy && !confirm} onChangeText={text => change({ rating, comment: text })} />
          {mutation.error && <Notice>{userMessage(mutation.error)}</Notice>}
          {confirm && own ? (
            <>
              <Text style={type.body}>Gỡ đánh giá của bạn khỏi cộng đồng?</Text>
              <Action label="Giữ đánh giá" disabled={busy} onPress={() => { setConfirm(false); mutation.reset(); }} />
              <Action label="Xác nhận gỡ đánh giá" tone="danger" busy={busy} disabled={disabled}
                onPress={() => submit(null)} />
            </>
          ) : (
            <>
              <Action label={own ? "Cập nhật đánh giá" : "Gửi đánh giá"} tone="primary"
                disabled={disabled || !rating || !draft} busy={busy}
                onPress={() => submit({ rating, comment: comment.trim() })} />
              {own && <Action label="Gỡ đánh giá" tone="danger" disabled={disabled || busy}
                onPress={() => { setConfirm(true); setNotice(""); mutation.reset(); }} />}
            </>
          )}
          {data.items.map(review => <Review key={review.id} review={review} />)}
          <Pager page={page} count={Math.max(1, Math.ceil(data.total / data.limit))}
            disabled={busy || query.isFetching || confirm} onPage={setPage} />
        </>
      )}
    </>
  );
  // Đánh giá luôn mở sẵn. Ở màn bài tập nền xám thì phần này là tấm trắng rộng hết màn hình.
  return (
    <>
      {children?.(data, query.isPending)}
      {children ? <Sheet one flat style={styles.sheet}>{content}</Sheet> : <View style={styles.list}>{content}</View>}
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  sheet: { gap: 12, marginHorizontal: -20 },
  entry: { borderTopWidth: 1, paddingTop: space.md, gap: space.xs },
  stars: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  star: { width: size.touch, height: size.touch, alignItems: "center", justifyContent: "center" },
});
