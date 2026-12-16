import { coachCopy as text } from "../coach-copy.js";
import { icon } from "../ui/icons.js";
import { checkinList } from "./h01.js";

export function checkinDone(ctx) {
  const record = ctx.store.coach.last;
  if (!record) return checkinList(ctx);
  const message = text.success(record.client.name, record.left);
  const overlay = `<div class="scr-overlay hc-done" role="status" aria-live="polite">
    <div class="ht-toast">${icon.check}${message}
      <a class="ht-toast__action" href="#" data-action="hc-edit">${text.edit}</a>
    </div>
  </div>`;
  return checkinList(ctx, overlay);
}
