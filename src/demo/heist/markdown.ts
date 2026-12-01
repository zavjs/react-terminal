// Tiny markdown → ANSI renderer for the demo's `cat <slug>.md` output.
// Not a full CommonMark implementation — just enough to make the handful of
// shapes that appear in the author's posts render well in a terminal:
// headings, bold, italics, inline code, fenced code blocks, blockquotes
// and horizontal rules. Everything else passes through literally.

const H1 = /^# (.+)$/;
const H2 = /^## (.+)$/;
const H3 = /^### (.+)$/;
const HR = /^(?:---+|\*\*\*+)$/;
const BLOCKQUOTE = /^> ?(.*)$/;

const BOLD = /\*\*([^*]+?)\*\*/g;
const ITALIC_STAR = /(?<!\*)\*([^*\s][^*]*?)\*(?!\*)/g;
const ITALIC_UNDER = /(?<!\w)_([^_\s][^_]*?)_(?!\w)/g;
const INLINE_CODE = /`([^`]+)`/g;

const dim = (t: string) => `\x1b[2m\x1b[90m${t}\x1b[0m`;
const bold = (t: string) => `\x1b[1m${t}\x1b[0m`;
const italic = (t: string) => `\x1b[3m${t}\x1b[0m`;
const inlineCode = (t: string) => `\x1b[36m\`${t}\`\x1b[0m`;
// Code block body: bright cyan with a dim left bar so the block reads as a
// single unit without fading into the background.
const codeLine = (t: string) => `\x1b[2m\x1b[90m│\x1b[0m \x1b[96m${t}\x1b[0m`;
const codeFence = (t: string) => dim(t);

const styleInline = (text: string): string => text
  // Inline code first so its contents aren't mangled by the bold/italic
  // regexes (they ignore `*` and `_` inside the code span anyway, but doing
  // code first keeps the ANSI wrappers tidy).
  .replace(INLINE_CODE, (_m, inner: string) => inlineCode(inner))
  .replace(BOLD, (_m, inner: string) => bold(inner))
  .replace(ITALIC_STAR, (_m, inner: string) => italic(inner))
  .replace(ITALIC_UNDER, (_m, inner: string) => italic(inner));

/** Transform a markdown string into ANSI-styled lines. Fenced code blocks
 *  pass through as a dim gray block without further inline parsing. */
export const renderMarkdown = (md: string): string => {
  const lines = md.split('\n');
  const out: string[] = [];
  let inCode = false;
  for (const line of lines) {
    if (line.startsWith('```')) {
      inCode = !inCode;
      out.push(codeFence(line));
      continue;
    }
    if (inCode) { out.push(codeLine(line)); continue; }

    const h1 = line.match(H1);
    if (h1) { out.push(`\x1b[1m\x1b[44m\x1b[97m  ${h1[1]}  \x1b[0m`); continue; }
    const h2 = line.match(H2);
    if (h2) { out.push(`\x1b[1m\x1b[36m${h2[1]}\x1b[0m`); continue; }
    const h3 = line.match(H3);
    if (h3) { out.push(`\x1b[1m\x1b[33m${h3[1]}\x1b[0m`); continue; }
    if (HR.test(line.trim())) { out.push(dim(line)); continue; }

    const bq = line.match(BLOCKQUOTE);
    if (bq) { out.push(dim(`▍ ${bq[1]}`)); continue; }

    out.push(styleInline(line));
  }
  return out.join('\n');
};
