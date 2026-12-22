import { shortDate } from "../ui/dates";
import { entryDetails, groupEntries, type PlanEntry } from "./planner";

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function exerciseRow(entry: PlanEntry) {
  const details = entryDetails(entry);
  return `<li>
    <strong>${escapeHtml(entry.name)}</strong>
    ${details ? `<div class="details">${escapeHtml(details)}</div>` : ""}
    ${entry.tips ? `<div class="tips">Lưu ý · ${escapeHtml(entry.tips)}</div>` : ""}
  </li>`;
}

export function workoutHtml(entries: PlanEntry[], created = new Date()) {
  const date = shortDate.format(created);
  const pages = groupEntries(entries).map(({ group, sections }) => `
    <article>
      <header><b>HT COACHING</b> <span>Ngày tạo · ${date}</span></header>
      <h1>Lịch tập · ${escapeHtml(group)}</h1>
      ${sections.map(({ label, name, exercises }) => `<section>
        <h2>${label} <small>(${name})</small></h2>
        <ol>${exercises.map(exerciseRow).join("")}</ol>
      </section>`).join("")}
    </article>`).join("");
  return `<!DOCTYPE html>
<html lang="vi"><head><meta charset="UTF-8"><title>Lịch tập HT Coaching</title>
<style>
  @page {
    size: A4;
    margin: 15mm;
    @bottom-left { content: "HT COACHING · Lịch tập"; font: 9pt Arial, sans-serif; color: #5c636a; }
    @bottom-right { content: "Trang " counter(page) " / " counter(pages); font: 9pt Arial, sans-serif; color: #5c636a; }
  }
  body { margin: 0; font: 11pt/1.45 Arial, sans-serif; color: #212529; overflow-wrap: anywhere; }
  article + article { break-before: page; page-break-before: always; }
  header { display: flex; justify-content: space-between; border-bottom: 2pt solid #c94300; padding-bottom: 8pt; }
  header b, h2 { color: #aa3900; }
  header, h1, h2 { page-break-after: avoid; break-after: avoid; }
  h1 { font-size: 22pt; margin: 14pt 0; }
  h2 { font-size: 14pt; margin: 16pt 0 0; }
  small { color: #5c636a; font-size: 9pt; font-weight: normal; }
  ol { margin: 0; padding-left: 24pt; }
  li { break-inside: avoid; page-break-inside: avoid; padding: 8pt 0; border-bottom: 1px solid #dee2e6; }
  li::marker { color: #aa3900; font-weight: bold; }
  strong { font-size: 12pt; }
  .details { font-variant-numeric: tabular-nums; margin-top: 2pt; }
  .tips { color: #495057; white-space: pre-wrap; }
</style></head><body>${pages}</body></html>`;
}
