export type LegalBlock = { kind: "heading" | "text" | "list"; lines: string[] };

/** Reads the simple form of the legal texts: "## " is a heading, "- " a list item. */
export function parseLegalText(text: string): LegalBlock[] {
  const blocks: LegalBlock[] = [];
  let last: LegalBlock | null = null; // null after an empty line
  for (const line of text.split(/\r?\n/).map((l) => l.trim())) {
    if (!line) {
      last = null;
      continue;
    }
    const kind = line.startsWith("## ") ? "heading" : line.startsWith("- ") ? "list" : "text";
    const content = kind === "heading" ? line.slice(3) : kind === "list" ? line.slice(2) : line;
    if (last && last.kind === kind && kind !== "heading") last.lines.push(content);
    else blocks.push((last = { kind, lines: [content] }));
  }
  return blocks;
}

/** How many [[...]] marks still have to be filled in. */
export const openPoints = (text: string) => text.split("[[").length - 1;
