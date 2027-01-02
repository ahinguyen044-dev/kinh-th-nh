import { useEffect, useRef, useState } from 'react';
import type {
  ParsedReference,
  SlideLayout,
  SlideLayoutElement,
  SlideLayoutImageElement,
  SlideLayoutParagraph,
  SlideLayoutShapeElement,
  SlideLayoutTableElement,
} from '../types/bible';
import { splitTextIntoSegments } from '../utils/bibleParser';
import { hexWithOpacity } from '../utils/pptxLayout';
import {
  resolveSlideFontStack,
  sanitizeGradientCss,
  sanitizeHexColor,
} from '../utils/slideStyles';

interface SlideLayoutCanvasProps {
  layout: SlideLayout;
  mediaUrls: Record<string, string>;
  onProjectReference?: (parsed: ParsedReference) => void;
  formatRefDisplay?: (parsed: ParsedReference) => string;
  interactiveRefs?: boolean;
  className?: string;
}

function verticalAlignToJustify(va?: string): string {
  if (va === 'middle') return 'center';
  if (va === 'bottom') return 'flex-end';
  return 'flex-start';
}

function buildBoxTransform(el: SlideLayoutElement): string | undefined {
  const parts: string[] = [];
  if (el.rotationDeg) parts.push(`rotate(${el.rotationDeg}deg)`);
  if (el.flipH) parts.push('scaleX(-1)');
  if (el.flipV) parts.push('scaleY(-1)');
  return parts.length > 0 ? parts.join(' ') : undefined;
}

function renderLinkedRunText(
  text: string,
  colorCss: string | undefined,
  interactiveRefs: boolean,
  onProjectReference?: (parsed: ParsedReference) => void,
  formatRefDisplay?: (parsed: ParsedReference) => string
) {
  if (!interactiveRefs || !onProjectReference) {
    return text;
  }
  const segments = splitTextIntoSegments(text);
  if (segments.length === 1 && segments[0].type === 'text') {
    return text;
  }
  return segments.map((seg, idx) => {
    if (seg.type === 'text') return <span key={idx}>{seg.value}</span>;
    const label = formatRefDisplay ? formatRefDisplay(seg.parsed) : seg.parsed.canonicalLabel;
    return (
      <button
        key={`${seg.parsed.canonicalLabel}-${idx}`}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onProjectReference(seg.parsed);
        }}
        title={`Bấm để chiếu đầy đủ ${label}`}
        style={colorCss ? { color: colorCss, textDecorationColor: colorCss } : undefined}
        className="inline font-inherit underline underline-offset-4 decoration-2 hover:opacity-85 cursor-pointer"
      >
        {seg.value}
      </button>
    );
  });
}

function renderParagraphs(
  paragraphs: SlideLayoutParagraph[],
  scale: number,
  interactiveRefs: boolean,
  onProjectReference?: (parsed: ParsedReference) => void,
  formatRefDisplay?: (parsed: ParsedReference) => string
) {
  return paragraphs.map((p, pIdx) => {
    const align = p.align ?? 'left';
    const marginTop = p.spaceBeforePt ? `${(p.spaceBeforePt * scale).toFixed(2)}px` : undefined;
    const marginBottom = p.spaceAfterPt ? `${(p.spaceAfterPt * scale).toFixed(2)}px` : undefined;
    const paddingLeft = p.level ? `${(p.level * 18 * scale).toFixed(2)}px` : undefined;
    const firstRun = p.runs[0];
    const bulletSizePx = ((firstRun?.sizePt ?? 18) * scale).toFixed(2);
    const bulletColor = firstRun?.color
      ? hexWithOpacity(firstRun.color, firstRun.opacity)
      : undefined;

    return (
      <p
        key={pIdx}
        style={{
          textAlign: align,
          lineHeight: p.lineHeight ?? 1.25,
          marginTop,
          marginBottom,
          paddingLeft,
          margin: `${marginTop ?? '0px'} 0 ${marginBottom ?? '0px'} 0`,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}
      >
        {p.bulletChar && (
          <span
            aria-hidden="true"
            style={{
              fontSize: `${bulletSizePx}px`,
              color: bulletColor,
              marginRight: `${(6 * scale).toFixed(2)}px`,
            }}
          >
            {p.bulletChar}
          </span>
        )}
        {p.runs.map((run, rIdx) => {
          if (run.text === '\n') return <br key={rIdx} />;
          const colorCss = run.color ? hexWithOpacity(run.color, run.opacity) : undefined;
          const fontSizePx = run.sizePt ? `${(run.sizePt * scale).toFixed(2)}px` : undefined;
          const fontFamily = run.fontFamily ? resolveSlideFontStack(run.fontFamily) : undefined;
          const decorations: string[] = [];
          if (run.underline) decorations.push('underline');
          if (run.strike) decorations.push('line-through');

          return (
            <span
              key={rIdx}
              style={{
                color: colorCss,
                fontSize: fontSizePx,
                fontFamily,
                fontWeight: run.bold === true ? 700 : run.bold === false ? 400 : undefined,
                fontStyle: run.italic === true ? 'italic' : run.italic === false ? 'normal' : undefined,
                textDecorationLine: decorations.length > 0 ? decorations.join(' ') : undefined,
              }}
            >
              {renderLinkedRunText(
                run.text,
                colorCss,
                interactiveRefs,
                onProjectReference,
                formatRefDisplay
              )}
            </span>
          );
        })}
      </p>
    );
  });
}

function ShapeLayer({
  el,
  scale,
  layoutWidthPt,
  layoutHeightPt,
  interactiveRefs,
  onProjectReference,
  formatRefDisplay,
}: {
  el: SlideLayoutShapeElement;
  scale: number;
  layoutWidthPt: number;
  layoutHeightPt: number;
  interactiveRefs: boolean;
  onProjectReference?: (parsed: ParsedReference) => void;
  formatRefDisplay?: (parsed: ParsedReference) => string;
}) {
  const bgColor = hexWithOpacity(el.fillColor, el.fillOpacity);
  const bgGradient = sanitizeGradientCss(el.fillGradient);
  const borderColor = hexWithOpacity(el.strokeColor, el.strokeOpacity);
  const borderWidth = el.strokeWidthPt ? Math.max(1, el.strokeWidthPt * scale) : 0;

  const isEllipse = el.preset === 'ellipse';
  const isRoundRect = el.preset === 'roundRect';
  const isTriangle = el.preset === 'triangle';
  const minSidePx =
    Math.min((el.w / 100) * layoutWidthPt, (el.h / 100) * layoutHeightPt) * scale;
  const borderRadius = isEllipse
    ? '9999px'
    : isRoundRect
      ? `${(minSidePx * ((el.borderRadiusPct ?? 16.67) / 100)).toFixed(2)}px`
      : undefined;

  const pad = el.paddingPt;
  const paddingCss = pad
    ? `${(pad.top * scale).toFixed(2)}px ${(pad.right * scale).toFixed(2)}px ${(pad.bottom * scale).toFixed(2)}px ${(pad.left * scale).toFixed(2)}px`
    : `${(3.6 * scale).toFixed(2)}px ${(7.2 * scale).toFixed(2)}px`;

  return (
    <div
      style={{
        position: 'absolute',
        left: `${el.x}%`,
        top: `${el.y}%`,
        width: `${el.w}%`,
        height: `${el.h}%`,
        transform: buildBoxTransform(el),
        backgroundColor: !bgGradient ? bgColor : undefined,
        backgroundImage: bgGradient,
        border:
          borderColor && borderWidth > 0
            ? `${borderWidth.toFixed(2)}px solid ${borderColor}`
            : undefined,
        borderRadius,
        clipPath: isTriangle ? 'polygon(50% 0%, 0% 100%, 100% 100%)' : undefined,
        display: el.paragraphs?.length ? 'flex' : undefined,
        flexDirection: el.paragraphs?.length ? 'column' : undefined,
        justifyContent: el.paragraphs?.length
          ? verticalAlignToJustify(el.verticalAlign)
          : undefined,
        padding: el.paragraphs?.length ? paddingCss : undefined,
        boxSizing: 'border-box',
        overflow: 'visible',
      }}
    >
      {el.paragraphs &&
        el.paragraphs.length > 0 &&
        renderParagraphs(
          el.paragraphs,
          scale,
          interactiveRefs,
          onProjectReference,
          formatRefDisplay
        )}
    </div>
  );
}

function ImageLayer({
  el,
  src,
}: {
  el: SlideLayoutImageElement;
  src?: string;
}) {
  if (!src) return null;
  const crop = el.crop;
  const l = crop?.l ?? 0;
  const t = crop?.t ?? 0;
  const r = crop?.r ?? 0;
  const b = crop?.b ?? 0;
  const hasCrop = l > 0 || t > 0 || r > 0 || b > 0;
  const visibleW = Math.max(0.05, 1 - l - r);
  const visibleH = Math.max(0.05, 1 - t - b);

  return (
    <div
      style={{
        position: 'absolute',
        left: `${el.x}%`,
        top: `${el.y}%`,
        width: `${el.w}%`,
        height: `${el.h}%`,
        transform: buildBoxTransform(el),
        opacity: el.opacity,
        overflow: 'hidden',
      }}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        style={
          hasCrop
            ? {
                position: 'absolute',
                width: `${(100 / visibleW).toFixed(2)}%`,
                height: `${(100 / visibleH).toFixed(2)}%`,
                left: `${((-l / visibleW) * 100).toFixed(2)}%`,
                top: `${((-t / visibleH) * 100).toFixed(2)}%`,
                maxWidth: 'none',
                objectFit: 'fill',
              }
            : {
                width: '100%',
                height: '100%',
                objectFit: 'fill',
              }
        }
      />
    </div>
  );
}

function TableLayer({
  el,
  scale,
  interactiveRefs,
  onProjectReference,
  formatRefDisplay,
}: {
  el: SlideLayoutTableElement;
  scale: number;
  interactiveRefs: boolean;
  onProjectReference?: (parsed: ParsedReference) => void;
  formatRefDisplay?: (parsed: ParsedReference) => string;
}) {
  return (
    <div
      style={{
        position: 'absolute',
        left: `${el.x}%`,
        top: `${el.y}%`,
        width: `${el.w}%`,
        height: `${el.h}%`,
        transform: buildBoxTransform(el),
        overflow: 'hidden',
      }}
    >
      <table
        style={{
          width: '100%',
          height: '100%',
          borderCollapse: 'collapse',
          tableLayout: 'fixed',
        }}
      >
        {el.colWidthsPct.length > 0 && (
          <colgroup>
            {el.colWidthsPct.map((wPct, i) => (
              <col key={i} style={{ width: `${wPct}%` }} />
            ))}
          </colgroup>
        )}
        <tbody>
          {el.rows.map((row, rIdx) => (
            <tr
              key={rIdx}
              style={{
                height: row.heightPct ? `${row.heightPct}%` : undefined,
              }}
            >
              {row.cells.map((cell, cIdx) => {
                const bg = hexWithOpacity(cell.fillColor, cell.fillOpacity);
                const borderColor = sanitizeHexColor(cell.borderColor) ?? 'rgba(255,255,255,0.22)';
                return (
                  <td
                    key={cIdx}
                    colSpan={cell.colSpan}
                    rowSpan={cell.rowSpan}
                    style={{
                      backgroundColor: bg,
                      border: `1px solid ${borderColor}`,
                      verticalAlign:
                        cell.verticalAlign === 'middle'
                          ? 'middle'
                          : cell.verticalAlign === 'bottom'
                            ? 'bottom'
                            : 'top',
                      padding: `${(4 * scale).toFixed(2)}px ${(7 * scale).toFixed(2)}px`,
                    }}
                  >
                    {renderParagraphs(
                      cell.paragraphs,
                      scale,
                      interactiveRefs,
                      onProjectReference,
                      formatRefDisplay
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SlideLayoutCanvas({
  layout,
  mediaUrls,
  onProjectReference,
  formatRefDisplay,
  interactiveRefs = true,
  className = '',
}: SlideLayoutCanvasProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = frameRef.current;
    if (!el || layout.widthPt <= 0) return;

    const updateScale = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) {
        setScale(w / layout.widthPt);
      }
    };
    updateScale();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateScale);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [layout.widthPt]);

  const bgColor = sanitizeHexColor(layout.backgroundColor);
  const bgGradient = sanitizeGradientCss(layout.backgroundGradient);
  const bgImg = layout.backgroundMediaId ? mediaUrls[layout.backgroundMediaId] : undefined;

  return (
    <div
      className={`w-full h-full flex items-center justify-center overflow-hidden bg-black ${className}`}
      data-testid="slide-layout-stage"
    >
      <div
        ref={frameRef}
        data-testid="slide-layout-canvas"
        style={{
          aspectRatio: `${layout.widthPt} / ${layout.heightPt}`,
          width: '100%',
          maxHeight: '100%',
          maxWidth: `calc(100vh * (${layout.widthPt} / ${layout.heightPt}))`,
          backgroundColor: bgColor ?? '#FFFFFF',
          backgroundImage: !bgImg ? bgGradient : undefined,
        }}
        className="relative overflow-hidden shadow-2xl select-text"
      >
        {bgImg && (
          <img
            src={bgImg}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-fill pointer-events-none"
          />
        )}

        {layout.elements.map((el) => {
          if (el.kind === 'shape') {
            return (
              <ShapeLayer
                key={el.id}
                el={el}
                scale={scale}
                layoutWidthPt={layout.widthPt}
                layoutHeightPt={layout.heightPt}
                interactiveRefs={interactiveRefs}
                onProjectReference={onProjectReference}
                formatRefDisplay={formatRefDisplay}
              />
            );
          }
          if (el.kind === 'image') {
            return (
              <ImageLayer
                key={el.id}
                el={el}
                src={mediaUrls[el.mediaId]}
              />
            );
          }
          return (
            <TableLayer
              key={el.id}
              el={el}
              scale={scale}
              interactiveRefs={interactiveRefs}
              onProjectReference={onProjectReference}
              formatRefDisplay={formatRefDisplay}
            />
          );
        })}
      </div>
    </div>
  );
}
