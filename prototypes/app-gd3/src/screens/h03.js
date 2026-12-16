import { coachCopy as text } from "../coach-copy.js";
import { icon } from "../ui/icons.js";
import { checkinList } from "./h01.js";

export function checkinDone(ctx) {
  const { last, delivery } = ctx.store.coach;
  const message = delivery?.record === last ? delivery.message : text.success(last.client.name, last.left);
  const overlay = `<div class="scr-overlay hc-done" role="status" aria-live="polite">
    <div class="ht-toast">${icon.check}${message}
      <a class="ht-toast__action" href="#" data-action="hc-edit">${text.edit}</a>
    </div>
  </div>`;
  return checkinList(ctx, overlay);
}
