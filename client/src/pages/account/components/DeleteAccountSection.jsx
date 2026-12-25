import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { useAuth } from "../../../context/AuthContext";
import { useConfirmDialog } from "../../../hooks/useConfirmDialog";
import { walletAccountKeys } from "../../../queries/queryKeys";
import { deleteMyAccount, getDeletionPreview } from "../../../services/account.service";
import { getUserErrorMessage } from "../../../utils/errorMessages";

const button = "inline-flex min-h-11 w-full scroll-mb-24 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 disabled:cursor-wait disabled:opacity-60 sm:w-auto";
const secondary = button + " border border-slate-500 text-slate-100 hover:bg-slate-700";
const danger = button + " bg-red-700 text-white hover:bg-red-800";

function Groups({ title, icon, items }) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:p-5">
      <h3 className="flex items-start gap-2 font-sans text-base font-bold normal-case text-white">
        {icon}
        {title}
      </h3>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-300 marker:text-slate-500">
        {items.map(item => <li key={item}>{item}</li>)}
      </ul>
    </div>
  );
}

function Consequences({ preview }) {
  const { t, i18n } = useTranslation("account");
  const { walletBalance, packages, fitnessPlus, deletedGroups, retainedGroups } = preview;
  const locale = i18n.language === "en" ? "en-US" : "vi-VN";
  const balance = new Intl.NumberFormat(locale, { style: "currency", currency: "VND" }).format(walletBalance);
  const date = new Intl.DateTimeFormat(locale, {
    day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh",
  });

  return (
    <>
      <div className="rounded-2xl border border-orange-300/25 bg-orange-400/5 p-4 sm:p-5">
        <h3 className="flex items-center gap-2 font-sans text-base font-bold normal-case text-orange-200">
          <AlertTriangle size={19} aria-hidden="true" />
          {t("deletion.benefits")}
        </h3>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-200">
          <li className="flex flex-wrap items-center justify-between gap-2">
            {t("deletion.wallet")}
            <strong className="text-base tabular-nums text-white">{balance}</strong>
          </li>
          {packages.length > 0 ? packages.map((entry, index) => (
            <li key={index}>{t("deletion.sessions", { package: entry.package, count: entry.sessions })}</li>
          )) : <li>{t("deletion.no_sessions")}</li>}
          <li>{fitnessPlus ? t("deletion.fitness", {
            title: fitnessPlus.planTitle, date: date.format(new Date(fitnessPlus.endDate)),
          }) : t("deletion.no_fitness")}</li>
        </ul>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Groups title={t("deletion.deleted")} items={deletedGroups}
          icon={<Trash2 aria-hidden="true" size={19} className="mt-0.5 shrink-0 text-red-300" />} />
        <Groups title={t("deletion.retained")} items={retainedGroups}
          icon={<ShieldCheck aria-hidden="true" size={19} className="mt-0.5 shrink-0 text-slate-300" />} />
      </div>
    </>
  );
}

export default function DeleteAccountSection({ userId }) {
  const { t } = useTranslation("account");
  const { logout } = useAuth();
  const { confirm, dialog } = useConfirmDialog();
  const client = useQueryClient();
  const heading = useRef(null);
  const [leaving, setLeaving] = useState(false);
  const queryKey = [...walletAccountKeys.account.all(), "deletion-preview", userId];
  const query = useQuery({
    queryKey,
    queryFn: getDeletionPreview,
    retry: false,
    gcTime: 0,
    staleTime: 0,
    enabled: Boolean(userId),
  });

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, []);

  const mutation = useMutation({
    mutationFn: ({ losses: acknowledged, preview: seen }) => deleteMyAccount(acknowledged, seen),
    retry: false,
    onSuccess: async () => {
      toast.success(t("deletion.success"));
      await logout();
    },
    onError: async error => {
      toast.error(getUserErrorMessage(error, t("deletion.error")));
      if (error.response?.data?.code === "DELETION_LOSS_NOT_ACKNOWLEDGED") {
        await query.refetch();
      }
    },
  });

  const preview = query.data;
  const reauth = preview?.requiresRecentLogin || mutation.error?.response?.data?.code === "REAUTH_REQUIRED";
  const losses = Boolean(preview && (preview.walletBalance > 0 || preview.packages.length || preview.fitnessPlus));
  const pending = mutation.isPending;

  async function askToDelete(event) {
    const trigger = event.currentTarget;
    const accepted = await confirm({
      title: t("deletion.confirm_title"),
      message: t("deletion.confirm_message"),
      confirmLabel: t("deletion.confirm"),
      cancelLabel: t("deletion.cancel"),
      tone: "danger",
    });
    if (!accepted) {
      trigger.focus();
      return;
    }
    if (!trigger.isConnected) return;
    // Bản xem trước có thể đổi khi quay lại thẻ trình duyệt đang mở hộp xác nhận.
    if (client.getQueryData(queryKey) !== preview || client.isFetching({ queryKey, exact: true })) {
      toast.error(t("deletion.changed"));
      heading.current?.focus();
      return;
    }
    mutation.mutate({ losses, preview });
  }

  return (
    <section aria-labelledby="deletion-title" className="min-w-0 space-y-5 break-words">
      <header className="space-y-2 border-b border-white/10 pb-4">
        <h2 id="deletion-title" tabIndex={-1} ref={heading}
          className="scroll-mt-32 text-xl font-bold uppercase text-white focus:outline-none">
          {t("sidebar.deletion")}
        </h2>
        <p className="max-w-prose text-sm leading-6 text-red-200">{t("deletion.warning")}</p>
      </header>
      {query.isPending ? (
        <div role="status" aria-busy="true" className="flex items-center gap-2 py-5 text-slate-300">
          <Loader2 aria-hidden="true" className="motion-safe:animate-spin" size={18} />
          {t("deletion.loading")}
        </div>
      ) : query.isError ? (
        <div role="alert" className="space-y-4 text-sm text-red-200">
          <p>{getUserErrorMessage(query.error, t("deletion.load_error"))}</p>
          <button type="button" className={secondary} disabled={query.isFetching} onClick={() => query.refetch()}>
            {t("deletion.retry")}
          </button>
        </div>
      ) : (
        <>
          <Consequences preview={preview} />
          {reauth ? (
            <div className="flex flex-col items-end gap-3">
              <p role="alert" className="text-sm leading-6 text-orange-200">{t("deletion.reauth")}</p>
              <button type="button" className={secondary} disabled={leaving} aria-busy={leaving}
                onClick={async () => {
                  setLeaving(true);
                  await logout();
                }}>
                {t("deletion.sign_out")}
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-end gap-3">
              {mutation.isError && (
                <p role="alert" className="text-sm leading-6 text-red-200">
                  {getUserErrorMessage(mutation.error, t("deletion.error"))}
                </p>
              )}
              <button type="button" className={danger} onClick={askToDelete}
                disabled={pending || query.isFetching} aria-busy={pending}>
                {pending && <Loader2 aria-hidden="true" size={18} className="motion-safe:animate-spin" />}
                {pending ? t("deletion.sending") : losses ? t("deletion.acknowledge") : t("deletion.continue")}
              </button>
            </div>
          )}
        </>
      )}
      {dialog}
    </section>
  );
}
