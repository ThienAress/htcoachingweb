import { coachCopy as text } from "../coach-copy.js";
import { copy, profileCopy } from "../copy.js";
import { tabs } from "../ui/common.js";
import { icon } from "../ui/icons.js";
import { logoutRow, row } from "./a11.js";

export function coachProfile({ store, labels }) {
  const admin = store.account === "admin";
  return `<div class="ht-largetitle"><div><h1>${profileCopy.title}</h1></div></div>
    <div class="scr scr-pad profile-list">
      <div class="ht-card profile">
        <span class="ht-avatar" aria-hidden="true">${admin ? text.adminAvatar : copy.avatar}</span>
        <div><b>${admin ? text.admin : text.trainer}</b>
          <p class="scr-small">${admin ? text.adminProfile : text.coachProfile}</p></div>
      </div>
      <div class="ht-list">
        ${admin ? row("hc-admin", icon.shield, text.manage, text.website) : ""}
        ${row("later", icon.phone, profileCopy.devices, profileCopy.count(2))}
        ${row("later", icon.help, profileCopy.help)}
      </div>
      <div class="ht-list">${logoutRow()}</div>
      <p class="scr-small ver">${profileCopy.version}</p>
    </div>${tabs(labels, 2)}`;
}
