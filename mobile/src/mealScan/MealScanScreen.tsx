import type { MealScanQuota, MealScanRequest, MealScanResult } from "@htcoaching/contracts";
import NetInfo from "@react-native-community/netinfo";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { Image } from "expo-image";
import { router } from "expo-router";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { useMealLaunch } from "../meals/MealLaunch";
import { Choice, Field } from "../meals/fields";
import { pickPhoto, removeTemporary } from "../meals/pickPhoto";
import { radius, space, type, useTheme } from "../theme";
import { Action, Loading, Notice, Page } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import { Header, IconButton, Sheet } from "../ui/Surfaces";
import { preparePhoto } from "./preparePhoto";
import { ScanResult } from "./ScanResult";
import { Text } from "../ui/Text";

type Analysis = { result: MealScanResult; preview?: string };
type Row = { id: string; name: string; grams: string };
type Photo = Awaited<ReturnType<typeof preparePhoto>>;
const denied = (error: unknown) => error instanceof ApiError && error.status === 403;

function ingredients(rows: Row[]) {
  const prepared = [];
  for (const row of rows) {
    const name = row.name.trim().replace(/\s+/g, " ");
    const raw = row.grams.trim().replace(",", ".");
    if (!name && !raw) continue;
    const grams = Number(raw);
    if (!name || !/^\d+(?:\.\d+)?$/.test(raw) || grams < 1 || grams > 3000) return null;
    prepared.push({ name, grams: Math.round(grams * 10) / 10 });
  }
  return prepared;
}

function Quota({ quota }: { quota: MealScanQuota }) {
  const c = useTheme();
  const available = Math.min(quota.credits.remaining, ...quota.credits.windows.map(w => w.remaining));
  return (
    <View style={[styles.quota, { backgroundColor: c.tint }]}>
      <Text style={layout.accent} accessibilityLiveRegion="polite">Còn {available} credit AI</Text>
      <Text style={type.small}>{quota.remainingScans} lượt quét khả dụng</Text>
    </View>
  );
}

function Capture({ quota, refresh, onResult, onFailure }: {
  quota: MealScanQuota; refresh: () => Promise<unknown>; onResult: (data: Analysis) => void;
  onFailure: (message: string) => void;
}) {
  const { session, profile } = useMember();
  const c = useTheme();
  const client = useQueryClient();
  const [photo, setPhoto] = useState<Photo>();
  const [rows, setRows] = useState<Row[]>([]);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"photo" | "scan">();
  const [offline, setOffline] = useState(false);
  const active = useRef(false);
  const mounted = useRef(true);
  const requestKey = useRef<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    const unsubscribe = NetInfo.addEventListener(state => {
      setOffline(state.isConnected === false || state.isInternetReachable === false);
    });
    return () => { mounted.current = false; unsubscribe(); };
  }, []);
  useEffect(() => () => removeTemporary(photo?.uri), [photo]);

  const launch = useMealLaunch();
  const openCamera = useEffectEvent(() => {
    launch?.clear();
    void choose("camera");
  });
  useEffect(() => {
    if (launch?.request?.kind === "scan") openCamera();
  }, [launch?.request]);

  function clearPhoto() {
    setPhoto(undefined);
    setConsent(false);
    setError("");
    onFailure("");
    requestKey.current = null;
  }

  async function choose(source: "camera" | "library") {
    if (active.current) return;
    active.current = true;
    setError("");
    setBusy("photo");
    let picked;
    try {
      picked = await pickPhoto(source);
      if (!picked || !mounted.current) return;
      const prepared = await preparePhoto(picked);
      if (picked === prepared.uri) picked = undefined;
      if (!mounted.current) return removeTemporary(prepared.uri);
      clearPhoto();
      setPhoto(prepared);
    } catch (reason) {
      if (mounted.current) setError(userMessage(reason, "Không đọc được ảnh. Hãy chọn ảnh khác."));
    } finally {
      removeTemporary(picked);
      active.current = false;
      if (mounted.current) setBusy(undefined);
    }
  }

  function edit(next: Row[]) {
    setRows(next);
    setConsent(false);
    setError("");
    requestKey.current = null;
  }

  async function analyze() {
    if (active.current || !consent || !photo || offline) return;
    const declaredIngredients = ingredients(rows);
    if (!declaredIngredients) return setError("Nhập tên và khối lượng từ 1 đến 3.000 g cho từng thành phần.");
    const data: MealScanRequest = { declaredIngredients, providerDataUseAccepted: true };
    active.current = true;
    setBusy("scan");
    setError("");
    onFailure("");
    try {
      requestKey.current ??= randomUUID();
      const response = await session.mealScans.analyze(photo.uri, requestKey.current, data);
      if (!mounted.current) return;
      onResult({ result: response.result, preview: photo.preview });
      client.setQueryData(["meal-scan-quota", profile.id], response.quota);
    } catch (reason) {
      if (!mounted.current) return;
      if (reason instanceof ApiError && [409, 422].includes(reason.status)) clearPhoto();
      onFailure(userMessage(reason, "Chưa thể quét ảnh. Vui lòng thử lại."));
      if (denied(reason)) void client.invalidateQueries({ queryKey: ["coach-capabilities", profile.id] });
      await refresh();
    } finally {
      active.current = false;
      if (mounted.current) setBusy(undefined);
    }
  }

  const locked = !!busy;
  return (
    <View style={layout.stack}>
      <View style={[layout.card, { backgroundColor: c.surface }]}>
        <Text style={type.heading}>Ảnh món ăn</Text>
        {photo ? <Image source={{ uri: photo.uri }} contentFit="contain" cachePolicy="none"
          accessible accessibilityLabel="Ảnh món ăn đã chọn" style={[styles.preview, { backgroundColor: c.muted }]} />
          : <Text style={type.body}>Chụp trọn phần ăn, đủ sáng và rõ nét. Tránh để người hoặc thông tin cá nhân trong ảnh.</Text>}
        <View style={layout.row}>
          <Action label="Chụp ảnh" onPress={() => choose("camera")} disabled={locked} />
          <Action label="Thư viện" accessibilityLabel="Chọn ảnh từ thư viện"
            onPress={() => choose("library")} disabled={locked} />
          {photo && <Action label="Bỏ ảnh" onPress={clearPhoto} disabled={locked} />}
        </View>
        {busy === "photo" && <Loading label="Đang kiểm tra ảnh…" />}
        {!!photo?.warnings.length && <Text style={type.small}>{photo.warnings.join(" ")} Bạn có thể chụp lại.</Text>}
      </View>
      {error && <Notice>{error}</Notice>}
      {offline && <Notice>Đang mất mạng. Hãy kết nối lại trước khi quét.</Notice>}
      {photo && (
        <>
          <View style={[layout.card, { backgroundColor: c.surface }]}>
            <Text style={type.heading}>Thành phần bổ sung</Text>
            <Text style={type.small}>Bạn có thể thêm tối đa 8 nguyên liệu khó nhìn thấy, như dầu ăn hoặc nước sốt.</Text>
            {rows.map((row, index) => {
              const change = (fields: Partial<Row>) => edit(rows.map(item => item === row ? { ...item, ...fields } : item));
              return (
                <View key={row.id} style={layout.stack}>
                  <Field label={"Tên thành phần " + (index + 1)} maxLength={80} editable={!locked}
                    value={row.name} onChangeText={name => change({ name })} />
                  <Field label={"Khối lượng " + (index + 1) + " (g)"} maxLength={8} editable={!locked}
                    value={row.grams} keyboardType="decimal-pad" onChangeText={grams => change({ grams })} />
                  <Action label={"Bỏ thành phần " + (index + 1)} disabled={locked}
                    onPress={() => edit(rows.filter(item => item !== row))} />
                </View>
              );
            })}
            {rows.length < 8 && <Action label="Thêm thành phần" disabled={locked}
              onPress={() => edit([...rows, { id: randomUUID(), name: "", grams: "" }])} />}
          </View>
          <Text style={type.small}>HT Coaching gửi ảnh và thành phần tới Google Gemini để phân tích. Ảnh không được lưu vào hồ sơ.</Text>
          <Text style={type.label}>Lượt này sẽ trừ {quota.creditCost} credit AI.</Text>
          <Choice label="Đồng ý xử lý ảnh và thành phần" multiple selected={consent}
            disabled={locked} onPress={() => setConsent(!consent)} />
          <Action label={busy === "scan" ? "Đang phân tích…" : "Phân tích ảnh"} accessibilityLabel="Phân tích ảnh"
            tone="primary" disabled={!consent || offline || locked} busy={busy === "scan"} onPress={() => { void analyze(); }} />
        </>
      )}
    </View>
  );
}

export function MealScanScreen() {
  const { session, profile, mealScanEnabled } = useMember();
  const c = useTheme();
  const launch = useMealLaunch();
  const [dateKey] = useState(launch?.request?.kind === "scan" ? launch.request.dateKey : undefined);
  const [analysis, setAnalysis] = useState<Analysis>();
  const [failure, setFailure] = useState("");
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["meal-scan-quota", profile.id], queryFn: session.mealScans.quota,
    networkMode: "always", enabled: mealScanEnabled,
  });
  const { data, error, refetch } = query;
  useEffect(() => {
    if (denied(error)) void client.invalidateQueries({ queryKey: ["coach-capabilities", profile.id] });
  }, [client, error, profile.id]);
  const allowed = mealScanEnabled && !denied(error);

  if (allowed && data && analysis) {
    return (
      <Page tab edge key="result">
        <View style={[styles.cover, { backgroundColor: c.muted }, !!analysis.preview && { minHeight: 300 }]}>
          {!!analysis.preview && <Image source={{ uri: analysis.preview }} cachePolicy="none" contentFit="cover"
            accessible accessibilityLabel="Ảnh món đã chụp" style={StyleSheet.absoluteFill} />}
          <IconButton label="Quay lại" onPress={() => router.canGoBack() ? router.back() : router.replace("/meals")}>
            <ArrowLeft size={24} color={c.text} />
          </IconButton>
          <Text style={[type.caption, styles.count, { color: c.text, backgroundColor: c.surface }]}>
            Còn {data.remainingScans} lượt
          </Text>
        </View>
        <Sheet one style={{ gap: 20 }}>
          <ScanResult result={analysis.result} repeat={() => setAnalysis(undefined)} canScan={data.remainingScans > 0}
            record={description => launch?.start({ kind: "text", draft: { description } }, dateKey)} />
          <Quota quota={data} />
          {!!error && <>
            <Notice>{userMessage(error)}</Notice>
            <Action label="Thử lại" busy={query.isFetching} onPress={() => { void refetch(); }} />
          </>}
        </Sheet>
      </Page>
    );
  }

  return (
    <Page tab edge key="scan">
      <Header title="Quét món ăn" />
      <Sheet one flat style={{ gap: 20 }}>
        {!mealScanEnabled && <Notice>Quét món ăn chưa bật cho tài khoản của bạn.</Notice>}
        {mealScanEnabled && query.isPending && <Loading label="Đang kiểm tra hạn mức…" />}
        {!!error && (
          <View style={layout.stack}>
            <Notice>{userMessage(error)}</Notice>
            {allowed && <Action label="Thử lại" busy={query.isFetching} onPress={() => { void refetch(); }} />}
          </View>
        )}
        {allowed && data && (
          <>
            <Quota quota={data} />
            {!!failure && <Notice>{failure}</Notice>}
            {data.remainingScans === 0 ? (
              <>
                <Notice>{data.trial?.remaining === 0 ? "Bạn đã dùng hết lượt quét thử."
                  : "Bạn chưa đủ credit AI. Hãy thử lại khi hạn mức được làm mới."}</Notice>
                <Action label="Kiểm tra lại hạn mức" busy={query.isFetching} onPress={() => {
                  setFailure("");
                  void refetch();
                }} />
              </>
            ) : <Capture quota={data} refresh={refetch} onResult={setAnalysis} onFailure={setFailure} />}
          </>
        )}
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  cover: {
    flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start",
    gap: 8, paddingTop: 20, paddingBottom: 44, paddingLeft: 12, paddingRight: 16,
  },
  count: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, marginTop: 10 },
  quota: { borderRadius: radius.md, padding: space.md, gap: space.xs },
  preview: { aspectRatio: 4 / 3, width: "100%", borderRadius: radius.md },
});
