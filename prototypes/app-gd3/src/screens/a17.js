import { copy } from "../copy.js";
import { tabs } from "../ui/common.js";
import { today } from "./a03.js";
import { noticeList } from "./a10.js";

export function connectivity(ctx) {
  if (ctx.key === "online") return today(ctx);
  return `<div class="ht-largetitle"><div>
      <h1>${copy.notifications}</h1><p>${copy.updated}</p>
    </div></div>
    ${noticeList(ctx.store)}${tabs(ctx.labels, 3)}`;
}
