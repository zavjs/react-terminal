/** Wrap `text` in an OSC 8 hyperlink pointing at `url`.
 *
 * Example: `hyperlink('https://example.com', 'example')`
 *   → `'\x1b]8;;https://example.com\x07example\x1b]8;;\x07'`
 *
 * Call-sites should prefer this over hand-writing escape codes. The terminal
 * only renders `http:`, `https:` and `mailto:` URLs as anchors; other schemes
 * fall through as plain text. */
export const hyperlink = (url: string, text: string = url): string =>
  `\x1b]8;;${url}\x07${text}\x1b]8;;\x07`;
