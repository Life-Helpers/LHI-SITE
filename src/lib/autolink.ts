/**
 * Turns bare web addresses in Markdown into links (e.g. a Kobo form link pasted into a vendor
 * request). Addresses already in a link, in <…> or in `code` are left alone. Trailing
 * punctuation such as a full stop stays outside the link.
 */
export function autolink(md: string): string {
  return md
    .split(/(`[^`]*`)/)
    .map((part, i) => (i % 2 ? part : part.replace(/(^|[^(<\w"'=\]/])(https?:\/\/[^\s<>()[\]]*[^\s<>()[\].,;:!?'"])/g, "$1<$2>")))
    .join("");
}
