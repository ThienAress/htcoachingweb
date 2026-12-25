import type { CoachContract, CoachLesson, CoachPackage, DailyHabit } from "@htcoaching/contracts";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode, type SetStateAction } from "react";
import type { PlanEntry } from "../workouts/planner";
import type { SelectedClient } from "./ClientProfile";
import type { PackageScreen } from "./CoachPackages";
import type { ContractFormPart } from "./contracts/drafts";
import type { OnlineExercise } from "./onlineWork";

/** Các bảng nhập của HLV và thông tin cần có để mở lại đúng bảng đó. */
type Forms = {
  lesson: { lesson?: CoachLesson; page: number };
  /** `day` bỏ trống khi đang xem hôm nay. */
  target: { client: SelectedClient; day?: string };
  habit: { client: SelectedClient; day?: string; habit?: DailyHabit; removing?: boolean };
  onlineExercise: { client: SelectedClient; day: string; exercise: OnlineExercise };
  planExercise: { entry: PlanEntry };
  /** `screen` là màn quay về khi thoát, bỏ trống khi mở từ Khách của tôi. */
  package: { item?: CoachPackage; again?: boolean; screen?: PackageScreen };
  /** `index` là mục nội quy đang sửa, bỏ trống khi thêm mục. */
  contract: { contract: CoachContract; part: ContractFormPart; index?: number };
};
type Name = keyof Forms;
type Kept<N extends Name = Name> = {
  name: N; opened: Forms[N]; values: Map<string, unknown>;
  /** Mã của lần gửi trước, để gửi lại sau khi mở app không tạo thêm một bản. */
  attempt: { current: unknown };
};
type Store = {
  form?: Kept; setForm: (change: (form?: Kept) => Kept | undefined) => void;
  /** Lời nhắn đang gõ dở, theo từng cuộc trao đổi. */
  drafts: Map<string, Map<string, unknown>>;
};
const FormWorkContext = createContext<Store | null>(null);
const Values = createContext<Map<string, unknown> | null>(null);

/**
 * Tab Khách tự đóng khi rời màn hoặc app xuống nền. Bảng đang nhập nằm ở đây, trong bộ nhớ của phiên đăng nhập như giáo án
 * đang soạn, nên khóa máy giữa chừng không mất. Mỗi lúc chỉ có một bảng mở.
 */
export function FormWorkProvider({ children }: { children: ReactNode }) {
  const [form, setForm] = useState<Kept>();
  const [drafts] = useState(() => new Map<string, Map<string, unknown>>());
  return <FormWorkContext.Provider value={{ form, setForm, drafts }}>{children}</FormWorkContext.Provider>;
}

function useStore() {
  const store = useContext(FormWorkContext);
  if (!store) throw new Error("Thiếu FormWorkProvider");
  return store;
}

/** Bảng đang mở dở của một khách, để mở lại đúng hồ sơ và mục. */
export function useClientForm() {
  const { form, setForm } = useStore();
  const drop = useCallback(() => setForm(() => undefined), [setForm]);
  const opened = form && "client" in form.opened ? form.opened : undefined;
  return { form: opened && { ...opened, name: form!.name }, drop };
}

export function useKeptForm<N extends Name>(name: N) {
  const { form, setForm } = useStore();
  const kept = form?.name === name ? form as Kept<N> : undefined;
  return {
    opened: kept?.opened, attempt: kept?.attempt,
    open: (opened: Forms[N]) => setForm(() => ({ name, opened, values: new Map(), attempt: { current: null } })),
    // Lệnh gửi từ trước khi app xuống nền chỉ đóng đúng bảng của nó.
    close: () => setForm(old => old === kept ? undefined : old),
  };
}

export function KeptForm({ name, children }: { name: Name; children: ReactNode }) {
  const { form } = useStore();
  return <Values.Provider value={form?.name === name ? form.values : null}>{children}</Values.Provider>;
}

/** Giữ lời nhắn đang gõ của một cuộc trao đổi, để đóng màn rồi mở lại vẫn còn. Đổi `id` thì đặt `key` theo. */
export function KeptDraft({ id, children }: { id: string; children: ReactNode }) {
  const { drafts } = useStore();
  const [values] = useState(() => drafts.get(id) ?? new Map<string, unknown>());
  useEffect(() => { drafts.set(id, values); }, [drafts, id, values]);
  return <Values.Provider value={values}>{children}</Values.Provider>;
}

/** Như `useState`, nhưng bên trong `KeptForm` hoặc `KeptDraft` thì giá trị còn nguyên khi mở lại. */
export function useKept<T>(key: string, initial: T | (() => T)) {
  const values = useContext(Values);
  const [value, setValue] = useState<T>(() => values?.has(key) ? values.get(key) as T : initial instanceof Function ? initial() : initial);
  useEffect(() => { values?.set(key, value); }, [values, key, value]);
  const change = useCallback((next: SetStateAction<T>) => {
    // Gửi xong khi màn đã đóng thì vẫn phải xóa phần đang giữ.
    if (!(next instanceof Function)) values?.set(key, next);
    setValue(next);
  }, [values, key]);
  return [value, change] as const;
}
