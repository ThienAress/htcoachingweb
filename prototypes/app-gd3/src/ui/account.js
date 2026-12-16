export function toggleButton(action, labelId, enabled) {
  return `<button class="ht-switch${enabled ? " is-on" : ""}" role="switch" data-action="${action}"
    aria-checked="${enabled}" aria-labelledby="${labelId}"></button>`;
}

export function dialog({ id, title, body, art, actions, sheet = false, danger = false }) {
  const style = danger ? " ht-dialog__icon--danger" : "";
  return `<div class="ht-scrim${sheet ? " ht-scrim--sheet" : ""}">
    <div class="${sheet ? "ht-sheet" : "ht-dialog"}" role="${danger ? "alertdialog" : "dialog"}"
      aria-modal="true" aria-labelledby="${id}" aria-describedby="${id}b">
      ${sheet ? '<div class="ht-sheet__grab"></div>' : ""}
      <div class="ht-dialog__icon${style}">${art}</div>
      <h2 class="ht-dialog__title" id="${id}">${title}</h2>
      <p class="ht-dialog__body" id="${id}b">${body}</p>
      <div class="ht-dialog__actions">${actions}</div>
    </div>
  </div>`;
}
