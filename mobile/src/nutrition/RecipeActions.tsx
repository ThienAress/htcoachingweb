import type { RecipeDetail } from "@htcoaching/contracts";
import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { setStringAsync } from "expo-clipboard";
import Copy from "lucide-react-native/icons/copy";
import Heart from "lucide-react-native/icons/heart";
import Share2 from "lucide-react-native/icons/share-2";
import { useRef, useState } from "react";
import { ActivityIndicator, Linking, Share, View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/member";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";

export function RecipeBookmark({ item, slug }: { item: RecipeDetail; slug: string }) {
  const c = useTheme();
  const { profile, session } = useMember();
  const offline = useOffline();
  const cache = useQueryClient();
  const mutationKey = ["recipe-bookmark", profile.id, item.id];
  const saving = useIsMutating({ mutationKey }) > 0;
  const sending = useRef(false);
  const bookmark = useMutation({
    mutationKey, networkMode: "always",
    mutationFn: (saved: boolean) => session.nutrition.bookmark(item.id, saved),
    onSuccess: async ({ saved }) => {
      const queryKey = ["recipe", profile.id, slug];
      await cache.cancelQueries({ queryKey });
      cache.setQueryData<RecipeDetail>(queryKey, current =>
        current?.id === item.id ? { ...current, saved } : current);
      await cache.invalidateQueries({ queryKey: ["recipe-bookmarks", profile.id] });
    },
    onSettled: () => { sending.current = false; },
  });
  function toggle() {
    if (offline || sending.current || saving || item.saved === undefined) return;
    sending.current = true;
    bookmark.mutate(!item.saved);
  }
  return (
    <View style={{ flex: 1, alignItems: "flex-end", gap: 12 }}>
      <IconButton label={item.saved ? "Bỏ lưu công thức" : "Lưu công thức"} onPress={toggle}
        selected={item.saved} disabled={offline} busy={saving || bookmark.isPending}>
        {saving || bookmark.isPending ? <ActivityIndicator color={c.primary} /> :
          <Heart size={22} color={item.saved ? c.primary : c.text} fill={item.saved ? c.primary : "none"} />}
      </IconButton>
      {offline && <Notice tone="offline">Kết nối mạng để thay đổi danh sách đã lưu.</Notice>}
      {bookmark.error && <Notice>{userMessage(bookmark.error)}</Notice>}
    </View>
  );
}

export function RecipeActions({ item }: { item: RecipeDetail }) {
  const c = useTheme();
  const link = "https://htcoachingweb.io.vn/cong-thuc-nau-an/" + item.slug + "/";
  const linkBusy = useRef(false);
  const [action, setAction] = useState<"share" | "copy">();
  const [feedback, setFeedback] = useState<"sharedError" | "copyError" | "copied">();
  async function sendLink(kind: "share" | "copy") {
    if (linkBusy.current) return;
    linkBusy.current = true;
    setAction(kind);
    setFeedback(undefined);
    try {
      if (kind === "copy") setFeedback(await setStringAsync(link) ? "copied" : "copyError");
      else await Share.share({ message: link });
    } catch {
      setFeedback(kind === "copy" ? "copyError" : "sharedError");
    } finally {
      linkBusy.current = false;
      setAction(undefined);
    }
  }
  return (
    <View style={layout.stack}>
      <View style={layout.row}>
        <View style={{ flexBasis: 160, flexGrow: 1 }}>
          <Action style={{ paddingHorizontal: 8 }} label="Sao chép" accessibilityLabel="Sao chép liên kết" busy={action === "copy"} disabled={!!action}
            onPress={() => { void sendLink("copy"); }} icon={<Copy color={c.primary} size={20} />} />
        </View>
        <View style={{ flexBasis: 160, flexGrow: 1 }}>
          <Action style={{ paddingHorizontal: 8 }} label={feedback === "sharedError" ? "Thử chia sẻ lại" : "Chia sẻ liên kết"}
            busy={action === "share"} disabled={!!action} onPress={() => { void sendLink("share"); }}
            icon={<Share2 color={c.primary} size={20} />} />
        </View>
      </View>
      {feedback === "copied" && <Notice success>Đã sao chép liên kết.</Notice>}
      {feedback === "copyError" && <Notice>Chưa sao chép được liên kết. Vui lòng thử lại.</Notice>}
      {feedback === "sharedError" && <Notice>Chưa thể mở bảng chia sẻ. Vui lòng thử lại.</Notice>}
    </View>
  );
}

export function RecipeSource({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const offline = useOffline();
  async function open() {
    if (busy || offline) return;
    setBusy(true);
    setFailed(false);
    try {
      await Linking.openURL(url);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={layout.stack}>
      <Text style={type.small}>Nếu bạn có dị ứng hoặc yêu cầu dinh dưỡng riêng, hãy kiểm tra công thức gốc trước khi nấu.</Text>
      <Action label={failed ? "Thử mở lại nguồn" : "Xem nguồn công thức"} busy={busy} disabled={offline} onPress={open} />
      {failed && <Notice>Chưa mở được nguồn công thức. Vui lòng thử lại.</Notice>}
    </View>
  );
}
