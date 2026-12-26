import type { CSSProperties } from 'react';
import type { ParsedReference } from '../types/bible';
import { splitTextIntoSegments } from '../utils/bibleParser';
import { parseRichTextLines, resolveRunFontStack } from '../utils/richText';

interface RichSlideTextProps {
  text: string;
  linkColor?: string;
  isLight?: boolean;
  formatRefDisplay: (ref: ParsedReference) => string;
  onProjectReference: (ref: ParsedReference) => void;
}

/**
 * Renders rich inline-formatted text (color, font size, font family, bold,
 * italic, underline) strictly via React elements (zero dangerouslySetInnerHTML),
 * while keeping inline Bible references underlined and clickable.
 */
export function RichSlideText({
  text,
  linkColor,
  isLight = false,
  formatRefDisplay,
  onProjectReference,
}: RichSlideTextProps) {
  const lines = parseRichTextLines(text);

  return (
    <>
      {lines.map((line, lineIdx) => (
        <span key={lineIdx}>
          {lineIdx > 0 && <br />}
          {line.runs.map((run, runIdx) => {
            const runStyle: CSSProperties = {};
            if (run.style.color) runStyle.color = run.style.color;
            if (run.style.fontSizePx) runStyle.fontSize = `${run.style.fontSizePx}px`;
            if (run.style.fontFamily) {
              runStyle.fontFamily = resolveRunFontStack(run.style.fontFamily);
            }
            if (run.style.bold === true) runStyle.fontWeight = 700;
            if (run.style.bold === false) runStyle.fontWeight = 400;
            if (run.style.italic === true) runStyle.fontStyle = 'italic';
            if (run.style.italic === false) runStyle.fontStyle = 'normal';
            if (run.style.underline === true) runStyle.textDecorationLine = 'underline';
            if (run.style.underline === false) runStyle.textDecorationLine = 'none';

            const segments = splitTextIntoSegments(run.text);
            const hasStyle = Object.keys(runStyle).length > 0;

            const content = segments.map((seg, segIdx) => {
              if (seg.type === 'text') {
                return <span key={segIdx}>{seg.value}</span>;
              }
              const parsed = seg.parsed;
              return (
                <button
                  key={`${parsed.canonicalLabel}-${segIdx}`}
                  type="button"
                  onClick={() => onProjectReference(parsed)}
                  title={`Bấm để chiếu đầy đủ ${formatRefDisplay(parsed)}`}
                  style={
                    linkColor
                      ? { color: linkColor, textDecorationColor: linkColor }
                      : undefined
                  }
                  className={`inline font-inherit underline underline-offset-4 decoration-2 transition-colors cursor-pointer ${
                    linkColor
                      ? 'hover:opacity-85'
                      : isLight
                        ? 'text-[#846114] decoration-[#846114]/70 hover:text-[#664A0E]'
                        : 'text-[#E3C170] decoration-[#E3C170]/75 hover:text-[#F2D893]'
                  }`}
                >
                  {seg.value}
                </button>
              );
            });

            if (!hasStyle) return <span key={runIdx}>{content}</span>;
            return (
              <span key={runIdx} style={runStyle}>
                {content}
              </span>
            );
          })}
        </span>
      ))}
    </>
  );
}
