import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useModalScrollLock } from "../../hooks/useModalScrollLock";
import { getMealPhotoLink } from "../../services/mealPhoto.service";

export const PhotoContent = ({ state, label, large, onError, onRetry }) => {
  if (state.error === "removed") {
    return <span className="text-sm text-slate-300" role="status">Ảnh đã bị xoá hoặc bạn đã hết quyền xem.</span>;
  }
  if (state.error) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-200">
        <span role="status">Không tải được ảnh</span>
        <button
          type="button"
          className="min-h-11 rounded-lg px-2 font-semibold text-orange-300 hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-orange-300"
          onClick={onRetry}
        >
          Thử lại
        </button>
      </div>
    );
  }
  if (!state.url) return <span className="text-sm text-slate-300" role="status">Đang tải ảnh…</span>;
  return (
    <img
      src={state.url}
      alt={"Ảnh bữa ăn " + label}
      referrerPolicy="no-referrer"
      onError={onError}
      className={large ? "mx-auto max-h-[75dvh] max-w-full object-contain" : "size-20 rounded-lg object-cover"}
    />
  );
};

const PhotoViewer = ({ photoId, label }) => {
  const [state, setState] = useState({});
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const dialog = useRef(null);
  const trigger = useRef(null);
  const renewed = useRef(false);
  useModalScrollLock(open);

  useEffect(() => {
    const request = new AbortController();
    const started = Date.now();
    getMealPhotoLink(photoId, request.signal).then(({ url, expiresInSeconds }) => {
      if (!request.signal.aborted) setState({ url, expires: started + (expiresInSeconds - 5) * 1000 });
    }).catch(error => {
      if (!request.signal.aborted) setState({ error: error.response?.status === 404 ? "removed" : "failed" });
    });
    return () => request.abort();
  }, [photoId, attempt]);

  const refresh = () => {
    setState({});
    setAttempt(value => value + 1);
  };
  const onError = () => {
    if (renewed.current) {
      setState({ error: "failed" });
      return;
    }
    renewed.current = true;
    refresh();
  };
  const retry = () => {
    renewed.current = false;
    refresh();
  };
  const show = () => {
    if (state.expires <= Date.now()) retry();
    dialog.current.showModal();
    setOpen(true);
  };
  const props = { state, label, onError, onRetry: retry };

  return (
    <div className="mt-3">
      <button
        type="button"
        ref={trigger}
        hidden={!state.url}
        aria-label={"Xem ảnh bữa ăn " + label}
        aria-haspopup="dialog"
        onClick={show}
        className="rounded-lg hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
      >
        {state.url && <PhotoContent {...props} />}
      </button>
      {!state.url && !open && <PhotoContent {...props} />}
      <dialog
        ref={dialog}
        aria-label={"Ảnh bữa ăn " + label}
        className="m-auto w-fit max-w-[92vw] rounded-2xl bg-slate-950 p-3 text-white backdrop:bg-black/80"
        onClose={() => {
          setOpen(false);
          trigger.current?.focus();
        }}
      >
        <header className="mb-2 flex items-center justify-between gap-4">
          <h3 className="min-w-0 break-words text-base font-semibold normal-case">{label}</h3>
          <button
            type="button"
            aria-label="Đóng ảnh bữa ăn"
            className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-orange-300"
            onClick={() => dialog.current.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        {open && <PhotoContent {...props} large />}
      </dialog>
    </div>
  );
};

export const MealPhoto = ({ photoId, label }) =>
  photoId ? <PhotoViewer key={photoId} photoId={photoId} label={label || "đã ghi"} /> : null;
