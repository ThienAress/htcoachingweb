import type { F1StagePhotos, F1StagePhotoView } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import Camera from "lucide-react-native/icons/camera";
import ImageIcon from "lucide-react-native/icons/image";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Sparkles from "lucide-react-native/icons/sparkles";
import { useRef, useState } from "react";
import { View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { useMealAccessError } from "../coach/mealAccess";
import { pickPhoto, removeTemporary } from "../meals/pickPhoto";
import { Lines } from "../selfAssessment/PlanSections";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { amount } from "../ui/Nutrition";
import { QueryContent } from "../ui/QueryContent";
import { BottomSheet, Header, Sheet } from "../ui/Surfaces";
import { sheetClosed } from "../ui/systemPicker";
import { Text } from "../ui/Text";
import { TimeWarning } from "../workouts/TimeWarning";
import { useF1Read } from "./queries";
import { Comparison, CurrentPhotos, Drawing, viewNames } from "./StagePictures";

const problems: Record<NonNullable<F1StagePhotos["projection"]["problem"]>, string> = {
  busy: "Dịch vụ tạo ảnh đang quá tải nên chưa vẽ được. Lượt này không bị tính, hãy thử lại sau ít phút.",
  rejected: "Dịch vụ tạo ảnh không nhận hai ảnh này. Lượt này không bị tính, hãy thử ảnh khác.",
  unavailable: "Phần tạo ảnh chưa sẵn sàng. Lượt này không bị tính, hãy báo quản trị viên.",
  photos: "Ảnh hiện tại không còn dùng được. Hãy thêm lại ảnh rồi tạo tiếp.",
  other: "Chưa tạo được ảnh dự đoán. Hãy thử lại sau ít phút.",
};

/** Ảnh đầu giai đoạn và ảnh AI vẽ thử vóc dáng cuối giai đoạn. Phần vẽ chạy ở server, app chỉ đọc lại trạng thái. */
export function StagePhotos({ id, stage, close }: { id: string; stage: number; close: () => void }) {
  const c = useTheme();
  const { profile, session: { f1Customers } } = useMember();
  const cache = useQueryClient();
  const key = [id, "stage-photos", String(stage)];
  const query = useF1Read(key, () => f1Customers.stagePhotos(id, stage), true, data => data?.projection.state === "working" && 8_000);
  const [picking, pick] = useState<F1StagePhotoView>();
  const [asking, ask] = useState<{ requestId: string; again: boolean }>();
  const [editing, edit] = useState(false);
  const [done, setDone] = useState("");
  const active = useRef(false);
  const store = (state: F1StagePhotos) => cache.setQueryData(["f1-customers", profile.id, ...key], state);
  const onSettled = () => { active.current = false; };
  const change = useMutation({
    networkMode: "always", onSettled,
    mutationFn: async ({ view, source }: { view: F1StagePhotoView; source: "camera" | "library" }) => {
      await sheetClosed();
      const uri = await pickPhoto(source);
      if (!uri) return undefined;
      try {
        return await f1Customers.saveStagePhoto(id, stage, view, uri);
      } finally {
        removeTemporary(uri);
      }
    },
    onSuccess: (state, { view }) => {
      if (!state) return;
      store(state);
      setDone("Đã lưu ảnh " + viewNames[view].toLowerCase() + ".");
    },
  });
  const draw = useMutation({
    networkMode: "always", onSettled,
    mutationFn: (input: { requestId: string; again: boolean }) => f1Customers.createProjection(id, stage, input),
    onSuccess: state => {
      store(state);
      ask(undefined);
      edit(false);
    },
  });
  useMealAccessError(change.error ?? draw.error);
  const busy = change.isPending || draw.isPending;
  function run(start: () => void) {
    if (active.current) return;
    active.current = true;
    setDone("");
    start();
  }
  const from = (source: "camera" | "library") => {
    const view = picking!;
    pick(undefined);
    run(() => change.mutate({ view, source }));
  };
  function prepare(again: boolean) {
    draw.reset();
    setDone("");
    ask({ requestId: randomUUID(), again });
  }
  return (
    <Page tab edge refreshing={query.isRefetching && query.data?.projection.state !== "working"} onRefresh={() => { if (!busy) void query.refetch(); }}>
      <Header title={"Ảnh giai đoạn " + stage} backLabel="Quay lại giai đoạn" onBack={() => { if (!busy) close(); }} />
      <Sheet one flat style={{ gap: 24 }}>
        <QueryContent query={query} loading="Đang tải ảnh của giai đoạn…">
          {state => {
            const { consented, photos, projection, weeks } = state;
            const working = projection.state === "working";
            const drawn = !!projection.front && !!projection.side;
            const left = Math.max(0, projection.limit - projection.used);
            const locked = busy || !consented;
            const ready = !!photos.front && !!photos.side && left > 0 && !locked;
            return (
              <>
                {!consented && <TimeWarning>Khách chưa đồng ý lưu ảnh. Hỏi khách rồi bật ở bước Đồng ý của khảo sát.</TimeWarning>}
                {!!done && <Notice success>{done}</Notice>}
                {change.error && <Notice>{userMessage(change.error, "Không đọc được ảnh. Hãy chọn lại ảnh khác.")}</Notice>}
                {projection.problem && <Notice>{problems[projection.problem]}</Notice>}
                {drawn && !working && !editing ? (
                  <>
                    <Comparison id={id} state={state} />
                    <View style={{ gap: 12 }}>
                      <Action big label="Tạo lại ảnh" disabled={!ready} icon={<RefreshCw size={18} color={ready ? c.text : c.secondary} />} onPress={() => prepare(true)} />
                      <Text style={[type.small, { textAlign: "center" }]}>{"Đã dùng " + projection.used + " trên " + projection.limit + " lượt"}</Text>
                      <Action tone="link" label="Đổi ảnh hiện tại" onPress={() => edit(true)} />
                    </View>
                  </>
                ) : (
                  <>
                    <CurrentPhotos id={id} state={state} busy={change.isPending ? change.variables.view : undefined} disabled={locked || working} change={pick} />
                    <View style={{ gap: 12 }}>
                      <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Ảnh dự đoán cuối giai đoạn</Text>
                      {working ? <Drawing /> : (
                        <>
                          <Text style={[type.body, { color: c.text }]}>
                            {"AI vẽ thử vóc dáng của khách sau " + amount(weeks) + " tuần, dựa trên ảnh hiện tại và số dự kiến."}
                          </Text>
                          <Action big tone="primary" label={drawn ? "Tạo lại ảnh dự đoán" : "Tạo ảnh dự đoán"} disabled={!ready}
                            icon={<Sparkles size={18} color={ready ? c.onPrimary : c.secondary} />} onPress={() => prepare(drawn)} />
                          <Text style={type.small}>
                            {left ? "Cần đủ ảnh mặt trước và mặt bên. Còn " + left + " trên " + projection.limit + " lượt."
                              : "Giai đoạn này đã dùng hết " + projection.limit + " lượt tạo ảnh."}
                          </Text>
                          {editing && <Action tone="link" label="Xem lại ảnh dự đoán" onPress={() => edit(false)} />}
                        </>
                      )}
                    </View>
                  </>
                )}
                <Text style={type.small}>Ảnh lưu riêng tư trong hồ sơ khách.</Text>
              </>
            );
          }}
        </QueryContent>
      </Sheet>
      {picking && (
        <BottomSheet label={"Ảnh " + viewNames[picking].toLowerCase()} close={() => pick(undefined)} backdropColor={c.shade}>
          <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>{"Ảnh " + viewNames[picking].toLowerCase()}</Text>
          <Text style={type.body}>Chụp toàn thân, đứng thẳng tự nhiên trước nền trống.</Text>
          <Action big tone="primary" label="Chụp ảnh" icon={<Camera size={20} color={c.onPrimary} />} onPress={() => from("camera")} />
          <Action big label="Chọn từ thư viện" icon={<ImageIcon size={20} color={c.text} />} onPress={() => from("library")} />
        </BottomSheet>
      )}
      {asking && (
        <ConfirmSheet title={asking.again ? "Tạo lại ảnh dự đoán?" : "Tạo ảnh dự đoán?"} confirm="Tạo ảnh" cancel="Để sau" busy={draw.isPending}
          text={"Hai ảnh hiện tại của khách sẽ được gửi tới dịch vụ tạo ảnh AI để vẽ ảnh cuối giai đoạn " + stage + "."}
          error={draw.error ? userMessage(draw.error) : undefined} close={() => ask(undefined)} onConfirm={() => run(() => draw.mutate(asking))}>
          <Lines items={[
            "Mỗi lần tạo có phát sinh chi phí", "Mỗi giai đoạn tạo được tối đa " + (query.data?.projection.limit ?? 3) + " lần",
            ...(asking.again ? ["Ảnh mới thay ảnh dự đoán đang có"] : []),
          ]} />
        </ConfirmSheet>
      )}
    </Page>
  );
}
