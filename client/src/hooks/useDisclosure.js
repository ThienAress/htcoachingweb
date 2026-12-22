import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

// Hover previews the same disclosure that a tap, Enter or Space toggles.
// Keep the panel next to its trigger in tab order, including inside a dialog.
export function useDisclosure() {
  const id = useId();
  const root = useRef(null);
  const trigger = useRef(null);
  const pointerType = useRef(null);
  const leaveTimer = useRef(null);
  const [mode, setMode] = useState(null);
  const open = mode !== null;
  const close = () => setMode(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event) => {
      if (!root.current?.contains(event.target)) setMode(null);
    };
    const escape = (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setMode(null);
      trigger.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      window.clearTimeout(leaveTimer.current);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);

  return {
    open,
    close,
    rootProps: {
      ref: root,
      onPointerEnter(event) {
        if (event.pointerType !== "mouse") return;
        window.clearTimeout(leaveTimer.current);
        setMode((value) => value ?? "hover");
      },
      onPointerLeave(event) {
        if (event.pointerType !== "mouse") return;
        // Allow the pointer to cross the gap between the trigger and the panel.
        leaveTimer.current = window.setTimeout(() => {
          setMode((value) => value === "hover" ? null : value);
        }, 150);
      },
    },
    triggerProps: {
      ref: trigger,
      "aria-controls": id,
      "aria-expanded": open,
      onPointerDown(event) {
        pointerType.current = event.pointerType;
      },
      onClick(event) {
        // A keyboard click has zero detail, even if a mouse was used earlier.
        const mouse = event.detail > 0 && pointerType.current === "mouse";
        pointerType.current = null;
        if (mouse) setMode("hover");
        else setMode((value) => value === "press" ? null : "press");
      },
    },
    panelProps: { id },
  };
}

// Escape horizontal scrollers and transformed parents without moving the
// controls out of DOM order. Native top-layer panels use viewport coordinates.
export function useAnchoredPanel(open, trigger, align = "start", gap = 4) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const panel = ref.current;
    const button = trigger.current;
    if (!open || !panel || !button) return;
    panel.showPopover?.();

    const place = () => {
      const bounds = button.getBoundingClientRect();
      const margin = 8;
      const preferred = align === "end" ? bounds.right - panel.offsetWidth : bounds.left;
      const rightLimit = document.documentElement.clientWidth - panel.offsetWidth - margin;
      const below = window.innerHeight - bounds.bottom - gap - margin;
      const above = bounds.top - gap - margin;
      const upwards = below < panel.scrollHeight && above > below;
      panel.style.left = Math.max(margin, Math.min(preferred, rightLimit)) + "px";
      panel.style.maxHeight = Math.max(0, upwards ? above : below) + "px";
      panel.style.top = upwards ? "auto" : bounds.bottom + gap + "px";
      panel.style.bottom = upwards ? window.innerHeight - bounds.top + gap + "px" : "auto";
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      if (panel.isConnected) panel.hidePopover?.();
    };
  }, [open, trigger, align, gap]);

  return { ref, popover: "manual" };
}
