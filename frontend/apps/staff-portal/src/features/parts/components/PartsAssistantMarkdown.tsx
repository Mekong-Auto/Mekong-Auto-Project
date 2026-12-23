import type { ReactNode } from 'react';

const INLINE_TOKEN_RE = /(\*\*[^*]+\*\*|`[^`]+`)/g;
const BULLET_LINE_RE = /^[-*•]\s+(.*)$/;
const ORDERED_LINE_RE = /^\d+\.\s+(.*)$/;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(INLINE_TOKEN_RE);
  return parts
    .filter((part) => part.length > 0)
    .map((part, index) => {
      const key = `${keyPrefix}-${index}`;
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={key} className="font-semibold text-ink">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return (
          <code
            key={key}
            className="rounded bg-black/[0.06] px-1 py-0.5 font-mono text-[12px] text-ink"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });
}

interface PartsAssistantMarkdownProps {
  content: string;
}

/**
 * Lightweight, XSS-safe Markdown subset renderer for assistant responses.
 * Supports bold (**text**), inline code (`SKU`), bullet lists, ordered lists, and paragraphs
 * without using dangerouslySetInnerHTML.
 */
export function PartsAssistantMarkdown({ content }: PartsAssistantMarkdownProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const trimmed = lines[index].trim();
    if (!trimmed) {
      index += 1;
      continue;
    }

    if (BULLET_LINE_RE.test(trimmed)) {
      const items: string[] = [];
      const startIndex = index;
      while (index < lines.length) {
        const match = lines[index].trim().match(BULLET_LINE_RE);
        if (!match) break;
        items.push(match[1]);
        index += 1;
      }
      blocks.push(
        <ul key={`ul-${startIndex}`} className="list-disc space-y-1 pl-4">
          {items.map((item, itemIdx) => (
            <li key={`ul-${startIndex}-${itemIdx}`}>
              {renderInline(item, `ul-${startIndex}-${itemIdx}`)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (ORDERED_LINE_RE.test(trimmed)) {
      const items: string[] = [];
      const startIndex = index;
      while (index < lines.length) {
        const match = lines[index].trim().match(ORDERED_LINE_RE);
        if (!match) break;
        items.push(match[1]);
        index += 1;
      }
      blocks.push(
        <ol key={`ol-${startIndex}`} className="list-decimal space-y-1 pl-4">
          {items.map((item, itemIdx) => (
            <li key={`ol-${startIndex}-${itemIdx}`}>
              {renderInline(item, `ol-${startIndex}-${itemIdx}`)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    const paragraphLines: string[] = [];
    const startIndex = index;
    while (index < lines.length) {
      const lineTrimmed = lines[index].trim();
      if (!lineTrimmed || BULLET_LINE_RE.test(lineTrimmed) || ORDERED_LINE_RE.test(lineTrimmed)) {
        break;
      }
      paragraphLines.push(lines[index]);
      index += 1;
    }
    blocks.push(
      <p key={`p-${startIndex}`}>
        {paragraphLines.map((line, lineIdx) => (
          <span key={`p-${startIndex}-${lineIdx}`}>
            {lineIdx > 0 ? <br /> : null}
            {renderInline(line, `p-${startIndex}-${lineIdx}`)}
          </span>
        ))}
      </p>,
    );
  }

  return <div className="space-y-1.5">{blocks}</div>;
}
