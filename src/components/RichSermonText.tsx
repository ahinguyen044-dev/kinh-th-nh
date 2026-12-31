import { getCachedVersePreview } from '../utils/bibleApi';
import { splitTextIntoSegments } from '../utils/bibleParser';
import type { BibleTranslation, ParsedReference } from '../types/bible';

interface RichSermonTextProps {
  content: string;
  translation: BibleTranslation;
  onProjectReference: (ref: ParsedReference) => void;
  activeLabel?: string | null;
}

export function RichSermonText({
  content,
  translation,
  onProjectReference,
  activeLabel,
}: RichSermonTextProps) {
  const blocks = content.split(/\n{2,}/);

  return (
    <div className="space-y-6">
      {blocks.map((block, blockIdx) => {
        const trimmed = block.trim();
        if (!trimmed) return null;

        // Detect clean outline headings (e.g. "I. Tình yêu cứu chuộc...")
        const lines = trimmed.split('\n');
        const firstLine = lines[0].trim();
        const isSectionHeading =
          (/^(?:[IVX]+|\d+)\.\s+/.test(firstLine) || /^##\s+/.test(firstLine)) &&
          firstLine.length <= 120;

        if (isSectionHeading) {
          const cleanHeading = firstLine.replace(/^##\s+/, '');
          const rest = lines.slice(1).join('\n').trim();
          return (
            <section key={blockIdx} className="pt-2 space-y-2.5">
              <h3 className="font-serif text-lg md:text-[19px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] leading-snug">
                {renderInlineSegments(cleanHeading, translation, onProjectReference, activeLabel)}
              </h3>
              {rest && (
                <p className="text-[16px] leading-[1.82] text-[#3A3A3C] dark:text-[#D1D1D6] whitespace-pre-line">
                  {renderInlineSegments(rest, translation, onProjectReference, activeLabel)}
                </p>
              )}
            </section>
          );
        }

        return (
          <p
            key={blockIdx}
            className="text-[16px] leading-[1.82] text-[#3A3A3C] dark:text-[#D1D1D6] whitespace-pre-line"
          >
            {renderInlineSegments(trimmed, translation, onProjectReference, activeLabel)}
          </p>
        );
      })}
    </div>
  );
}

export function InlineLinkedText({
  text,
  translation,
  onProjectReference,
  activeLabel,
  linkColor,
}: {
  text: string;
  translation: BibleTranslation;
  onProjectReference: (ref: ParsedReference) => void;
  activeLabel?: string | null;
  linkColor?: string;
}) {
  return (
    <>
      {renderInlineSegments(
        text,
        translation,
        onProjectReference,
        activeLabel,
        linkColor
      )}
    </>
  );
}

function renderInlineSegments(
  text: string,
  translation: BibleTranslation,
  onProjectReference: (ref: ParsedReference) => void,
  activeLabel?: string | null,
  linkColor?: string
) {
  const segments = splitTextIntoSegments(text);
  return segments.map((seg, idx) => {
    if (seg.type === 'text') {
      return <span key={idx}>{seg.value}</span>;
    }

    const preview = getCachedVersePreview(seg.parsed, translation);
    const displayRef =
      translation === 'ede'
        ? seg.parsed.edeCanonicalLabel
        : seg.parsed.canonicalLabel;
    const isActive = activeLabel === seg.parsed.canonicalLabel;
    const tooltip = preview
      ? `${displayRef} — ${preview.slice(0, 120)}${preview.length > 120 ? '…' : ''}`
      : `Bấm để chiếu ${displayRef}`;

    const customStyle = linkColor
      ? { color: linkColor, textDecorationColor: linkColor }
      : undefined;

    return (
      <button
        key={idx}
        type="button"
        title={tooltip}
        aria-label={`Chiếu toàn màn hình ${displayRef}`}
        onClick={() => onProjectReference(seg.parsed)}
        style={customStyle}
        className={`inline font-medium underline underline-offset-4 decoration-[1.5px] rounded-[3px] px-1 -mx-0.5 py-0.5 transition-colors duration-150 cursor-pointer ${
          linkColor
            ? 'hover:opacity-85'
            : isActive
              ? 'text-[#0066D6] bg-[#007AFF]/[0.14] decoration-[#007AFF] dark:text-[#64D2FF] dark:bg-[#0A84FF]/[0.22] dark:decoration-[#0A84FF]'
              : 'text-[#007AFF] decoration-[#007AFF]/50 hover:bg-[#007AFF]/[0.10] hover:decoration-[#007AFF] dark:text-[#0A84FF] dark:decoration-[#0A84FF]/55 dark:hover:bg-[#0A84FF]/[0.18] dark:hover:decoration-[#0A84FF]'
        }`}
      >
        {seg.value}
      </button>
    );
  });
}
