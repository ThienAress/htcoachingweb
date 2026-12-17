import { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Monitor, Smartphone } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";

import { useConfirmDialog } from "../../../hooks/useConfirmDialog";
import { walletAccountKeys } from "../../../queries/queryKeys";
import {
  getMySessions,
  revokeOtherSessions,
  revokeSession,
} from "../../../services/authSession.service";
import { getUserErrorMessage } from "../../../utils/errorMessages";

const dateTime = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit", month: "2-digit", year: "numeric",
  hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh",
});

const displayTime = (value) => {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? dateTime.format(date) : "—";
};

const buttonStyle = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors hover:bg-orange-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 disabled:cursor-wait disabled:opacity-60";

function DeviceRow({ session, pending, busy, onLogout }) {
  const { t } = useTranslation("account");
  const { deviceLabel, clientType, lastUsedAt, createdAt, current } = session;
  const platform = ["web", "ios", "android"].includes(clientType) ? t("devices." + clientType) : null;
  const DeviceIcon = clientType === "web" ? Monitor : Smartphone;
  const label = deviceLabel || t("devices.unknown");
  const signedIn = displayTime(createdAt);

  return (
    <li className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-6">
      <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-500/15 text-orange-300 sm:size-11">
          <DeviceIcon size={21} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="min-w-0 break-words font-sans text-base font-bold normal-case text-white">{label}</h3>
            {current && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                <Check size={14} aria-hidden="true" />
                {t("devices.current")}
              </span>
            )}
          </div>
          {platform && <p className="mt-1 text-sm text-gray-300">{platform}</p>}
          <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <div>
              <dt className="text-xs text-gray-400">{t("devices.last_used")}</dt>
              <dd className="mt-0.5 tabular-nums text-gray-200">{displayTime(lastUsedAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400">{t("devices.created")}</dt>
              <dd className="mt-0.5 tabular-nums text-gray-200">{signedIn}</dd>
            </div>
          </dl>
        </div>
      </div>
      {!current && (
        <button
          type="button"
          className={buttonStyle + " shrink-0 border-white/15 text-orange-200 hover:border-orange-300/60"}
          disabled={pending}
          aria-busy={busy}
          aria-label={t("devices.logout_label", { device: label, date: signedIn })}
          onClick={() => onLogout(session.id)}
        >
          {busy && <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" />}
          {t("devices.logout")}
        </button>
      )}
    </li>
  );
}

function DevicesTab({ userId }) {
  const { t } = useTranslation("account");
  const { confirm, dialog } = useConfirmDialog();
  const queryClient = useQueryClient();
  const title = useRef(null);
  const queryKey = [...walletAccountKeys.account.all(), "sessions", userId];
  const query = useQuery({
    queryKey,
    queryFn: getMySessions,
    staleTime: 0,
    retry: false,
  });
  const logout = useMutation({
    mutationFn: (id) => id === null ? revokeOtherSessions() : revokeSession(id),
    onSuccess: async (result, id) => {
      toast.success(t("devices.success", { count: id === null ? result.revokedCount : 1 }));
      await queryClient.invalidateQueries({ queryKey, exact: true });
      title.current?.focus({ preventScroll: true });
    },
    onError: (error) => {
      toast.error(getUserErrorMessage(error, t("devices.logout_error")));
    },
  });

  const logoutOthers = async (event) => {
    const trigger = event.currentTarget;
    const accepted = await confirm({
      title: t("devices.confirm_title"),
      message: t("devices.confirm_message"),
      confirmLabel: t("devices.logout"),
      cancelLabel: t("devices.cancel"),
    });
    if (accepted) logout.mutate(null);
    else trigger.focus();
  };

  const sessions = query.data ?? [];
  const showOthers = !query.isError && sessions.some((session) => !session.current);
  const pending = logout.isPending;
  const revokingOthers = pending && logout.variables === null;

  return (
    <section aria-labelledby="devices-title" className="min-w-0">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <h2 id="devices-title" tabIndex={-1} ref={title} className="text-xl font-bold uppercase text-white">
          {t("sidebar.devices")}
        </h2>
        {showOthers && (
          <button
            type="button"
            className={buttonStyle + " w-full border-orange-300/40 text-orange-200 hover:border-orange-300 sm:w-auto"}
            onClick={logoutOthers}
            disabled={pending}
            aria-busy={revokingOthers}
          >
            {revokingOthers && <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" />}
            {t("devices.logout_others")}
          </button>
        )}
      </header>

      {query.isPending ? (
        <div role="status" aria-busy="true" className="space-y-4 motion-safe:animate-pulse">
          <span className="sr-only">{t("devices.loading")}</span>
          <div className="h-32 rounded-2xl bg-white/5" />
          <div className="h-32 rounded-2xl bg-white/5" />
        </div>
      ) : query.isError ? (
        <div role="alert" className="py-8 text-center">
          <p className="text-red-200">{getUserErrorMessage(query.error, t("devices.load_error"))}</p>
          <button
            type="button"
            className={buttonStyle + " mt-4 border-orange-300/40 text-orange-200 hover:border-orange-300"}
            disabled={query.isFetching}
            aria-busy={query.isFetching}
            onClick={() => query.refetch()}
          >
            {t("devices.retry")}
          </button>
        </div>
      ) : sessions.length === 0 ? (
        <p className="py-8 text-center text-gray-300">{t("devices.empty")}</p>
      ) : (
        <ul className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-gray-800/30 shadow-xl">
          {sessions.map((session) => (
            <DeviceRow
              key={session.id}
              session={session}
              pending={pending}
              busy={pending && logout.variables === session.id}
              onLogout={logout.mutate}
            />
          ))}
        </ul>
      )}
      {dialog}
    </section>
  );
}

export default DevicesTab;
