export type Span = { text: string; bold: boolean };
export type Block = { kind: "title" | "label" | "text" | "bullet" | "step"; spans: Span[]; mark: string; deep: boolean };

const numbered = /^(\s*)(\d{1,2})[.)]\s+(.+)$/;
const bulleted = /^(\s*)[-*+•–]\s+(.+)$/;
const wholeBold = /^(\*{1,3}|__)([^*]+)\1(:?)$/;
const strong = /(\*{2,3}|__)(\S(?:.*?\S)?)\1|(^|[\s("“])\*(\S(?:[^*]*\S)?)\*(?![\p{L}\p{N}*])/gu;
const clean = (text: string) => text.replace(/\*{2,}|__|`|~~/g, "");

/** Tách chữ thường và chữ đậm. Dấu còn dở khi câu trả lời đang chạy thì bỏ. */
function readSpans(line: string): Span[] {
  const spans: Span[] = [];
  const add = (raw: string, bold: boolean) => {
    const text = clean(raw);
    if (text) spans.push({ text, bold });
  };
  let from = 0;
  for (const match of line.matchAll(strong)) {
    const [whole, , wide, before = "", narrow = ""] = match;
    add(line.slice(from, match.index) + before, false);
    add(wide ?? narrow, true);
    from = match.index + whole.length;
  }
  add(line.slice(from), false);
  return spans;
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map(cell => cell.trim());

/** Bảng thành từng dòng: ô đầu in đậm, các ô sau kèm tên cột. */
function readTable(rows: string[]): Block[] {
  const [head, ...body] = rows.filter(row => !/^[\s|:-]+$/.test(row)).map(cells);
  if (!head) return [];
  if (!body.length) return [{ kind: "text", spans: readSpans(head.join(", ")), mark: "", deep: false }];
  return body.map(([first = "", ...rest]) => {
    const detail = rest.map((cell, index) => cell && (head[index + 1] ? head[index + 1] + ": " + cell : cell));
    const text = detail.filter(Boolean).join(", ");
    return {
      kind: "bullet", mark: "", deep: false,
      spans: [{ text: clean(first), bold: true }, ...readSpans(text && ": " + text)].filter(span => span.text),
    };
  });
}

/** Đọc Markdown gọn của trợ lý thành các khối để hiện bằng Text. */
export function readAnswer(answer: string): Block[] {
  const lines = answer.split(/\r?\n/).filter(line => line.trim() && !/^\s*([-*_])(\s*\1){2,}\s*$/.test(line));
  const blocks: Block[] = [];
  const add = (kind: Block["kind"], text: string, mark = "", deep = false) => {
    const spans = kind === "title" || kind === "label"
      ? [{ text: clean(text).replace(/^\*|\*$/g, ""), bold: true }] : readSpans(text);
    if (spans.length) blocks.push({ kind, spans, mark, deep });
  };
  for (let index = 0; index < lines.length; index += 1) {
    const line = (lines[index] ?? "").trimEnd();
    if (line.trimStart().startsWith("|")) {
      const start = index;
      while (lines[index + 1]?.trimStart().startsWith("|")) index += 1;
      blocks.push(...readTable(lines.slice(start, index + 1)));
      continue;
    }
    const [heading, level = "", name = ""] = /^\s*(#{1,6})\s+(.+)$/.exec(line) ?? [];
    const [bold, , inner = "", colon = ""] = wholeBold.exec(line.trim()) ?? [];
    const [number, indent = "", order = "", item = ""] = numbered.exec(line) ?? [];
    const [bullet, inset = "", point = ""] = bulleted.exec(line) ?? [];
    if (heading) add(level.length > 3 ? "label" : "title", name);
    else if (bold) add(colon || inner.trimEnd().endsWith(":") ? "label" : "title", inner + colon);
    else if (number) {
      // Dòng đánh số đứng riêng, có nội dung bên dưới là đầu mục. Các dòng số liền nhau là danh sách.
      const next = lines[index + 1];
      const alone = next && !numbered.test(next) && !numbered.test(lines[index - 1] ?? "");
      const short = clean(item).length <= 80 && !/[.!?]$/.test(item);
      if (alone && short && !indent) add("title", order + ". " + item);
      else add("step", item, order + ".", indent.length > 1);
    } else if (bullet) add("bullet", point, "", inset.length > 1);
    else add("text", line.trim());
  }
  return blocks;
}
