// Inline markdown: code, bold, italic, and links. It escapes the text first, then adds only its own tags.
import { esc } from '../lib/html.ts';

const emphasize = (html: string) =>
  html
    .replace(/\*\*(?!\s)([^*]+?)(?<!\s)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*(?!\s)([^*]+?)(?<!\s)\*(?!\*)/g, '<em>$1</em>')
    .replace(/(^|\W)_([^_]+?)_(\W|$)/g, '$1<em>$2</em>$3');

export function md(text: unknown) {
  // Finished tags wait here, so the next rules cannot change the text of a code span or an address.
  const tags: string[] = [];
  const keep = (tag: string) => `\0${tags.push(tag) - 1}\0`;
  const html = esc(text)
    .replaceAll('\0', '') // it marks the place of a tag, so the text must not contain it
    .replace(/`([^`\n]+?)`/g, (_, code) => keep(`<code>${code}</code>`))
    // Only complete http and https addresses: a relative link to /visual has no sandbox.
    .replace(/\[([^\]]+?)\]\((https?:\/\/[^\s"'<>)]+)\)/g, (_, label, url) =>
      keep(
        `<a href="${url}" target="_blank" rel="noopener noreferrer">${emphasize(label)}</a>`,
      ),
    );
  const restore = (part: string): string =>
    part.replace(/\0(\d+)\0/g, (_, i) => restore(tags[Number(i)]!));
  return restore(emphasize(html));
}
