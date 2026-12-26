import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type CSSProperties,
} from 'react';
import {
  parseRichTextLines,
  resolveRunFontStack,
  sanitizeRichTextHtml,
  type RichRunStyle,
} from '../utils/richText';
import { sanitizeHexColor } from '../utils/slideStyles';

export interface SelectionSnapshot {
  hasSelection: boolean;
  rect: { top: number; left: number; right: number; bottom: number } | null;
  computedStyle: {
    color?: string;
    fontSizePx?: number;
    fontFamily?: string;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
  };
}

export interface RichEditableHandle {
  focus: () => void;
  applyStyle: (patch: RichRunStyle) => void;
  clearSelectionFormatting: () => void;
  hasActiveSelection: () => boolean;
}

interface RichEditableFieldProps {
  value: string;
  ariaLabel: string;
  autoFocus?: boolean;
  className?: string;
  style?: CSSProperties;
  placeholder?: string;
  onChange: (sanitizedHtml: string) => void;
  onSelectionChange?: (snapshot: SelectionSnapshot) => void;
}

/**
 * Populates a contentEditable element using safe DOM node creation only
 * (zero innerHTML assignment from strings).
 */
function populateEditableDom(root: HTMLElement, value: string): void {
  while (root.firstChild) {
    root.removeChild(root.firstChild);
  }
  const lines = parseRichTextLines(value);
  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      root.appendChild(document.createElement('br'));
    }
    for (const run of line.runs) {
      const hasAny =
        run.style.bold !== undefined ||
        run.style.italic !== undefined ||
        run.style.underline !== undefined ||
        run.style.color !== undefined ||
        run.style.fontSizePx !== undefined ||
        run.style.fontFamily !== undefined;

      if (!hasAny) {
        root.appendChild(document.createTextNode(run.text));
      } else {
        const span = document.createElement('span');
        if (run.style.color) span.style.color = run.style.color;
        if (run.style.fontSizePx) span.style.fontSize = `${run.style.fontSizePx}px`;
        if (run.style.fontFamily) {
          const stack = resolveRunFontStack(run.style.fontFamily);
          if (stack) {
            span.style.fontFamily = stack;
            span.dataset.fontKey = run.style.fontFamily;
          }
        }
        if (run.style.bold === true) span.style.fontWeight = '700';
        if (run.style.bold === false) span.style.fontWeight = '400';
        if (run.style.italic === true) span.style.fontStyle = 'italic';
        if (run.style.italic === false) span.style.fontStyle = 'normal';
        if (run.style.underline === true) span.style.textDecoration = 'underline';
        if (run.style.underline === false) span.style.textDecoration = 'none';
        span.textContent = run.text;
        root.appendChild(span);
      }
    }
  });
}

function rgbToHex(rgb: string): string | undefined {
  const direct = sanitizeHexColor(rgb);
  if (direct) return direct;
  const m = rgb.match(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (!m) return undefined;
  const hex = (n: string) =>
    Math.min(255, Math.max(0, Number(n)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${hex(m[1])}${hex(m[2])}${hex(m[3])}`;
}

/**
 * Serializes a contentEditable subtree into safe HTML while preserving
 * `data-font-key` attributes as CSS `font-family:<key>` tokens.
 */
function serializeEditableNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'br') return '<br>';

  const childrenHtml = Array.from(el.childNodes).map(serializeEditableNode).join('');

  if (tag === 'b' || tag === 'strong') return `<b>${childrenHtml}</b>`;
  if (tag === 'i' || tag === 'em') return `<i>${childrenHtml}</i>`;
  if (tag === 'u') return `<u>${childrenHtml}</u>`;
  if (tag === 'div' || tag === 'p') return `<div>${childrenHtml}</div>`;
  if (tag === 'span') {
    const cssParts: string[] = [];
    if (el.style.color) {
      const hex = rgbToHex(el.style.color);
      if (hex) cssParts.push(`color:${hex}`);
    }
    if (el.style.fontSize) {
      cssParts.push(`font-size:${el.style.fontSize}`);
    }
    const fontKey = el.dataset.fontKey;
    if (fontKey) {
      cssParts.push(`font-family:${fontKey}`);
    } else if (el.style.fontFamily) {
      cssParts.push(`font-family:${el.style.fontFamily.replace(/"/g, "'")}`);
    }
    if (el.style.fontWeight) cssParts.push(`font-weight:${el.style.fontWeight}`);
    if (el.style.fontStyle) cssParts.push(`font-style:${el.style.fontStyle}`);
    if (el.style.textDecoration || el.style.textDecorationLine) {
      cssParts.push(
        `text-decoration:${el.style.textDecorationLine || el.style.textDecoration}`
      );
    }
    if (cssParts.length === 0) return childrenHtml;
    return `<span style="${cssParts.join(';')}">${childrenHtml}</span>`;
  }
  return childrenHtml;
}

function getSelectedTextStyle(el: HTMLElement, range: Range): SelectionSnapshot['computedStyle'] {
  let node: Node | null = range.startContainer;
  if (node.nodeType === Node.TEXT_NODE) {
    node = node.parentElement;
  }
  const targetEl = node instanceof HTMLElement && el.contains(node) ? node : el;
  const computed = window.getComputedStyle(targetEl);
  const weightNum = Number(computed.fontWeight);
  const datasetFontKey =
    targetEl.closest('[data-font-key]')?.getAttribute('data-font-key') ?? undefined;

  return {
    color: rgbToHex(computed.color),
    fontSizePx: Math.round(parseFloat(computed.fontSize) || 0) || undefined,
    fontFamily: datasetFontKey,
    bold: computed.fontWeight === 'bold' || weightNum >= 600,
    italic: computed.fontStyle === 'italic',
    underline: computed.textDecorationLine.includes('underline'),
  };
}

function applyStyleToRange(root: HTMLElement, patch: RichRunStyle): void {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  if (range.collapsed || !root.contains(range.commonAncestorContainer)) return;

  // Walk text nodes intersecting the selection and wrap only the selected slice
  const textNodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current: Node | null;
  while ((current = walker.nextNode())) {
    if (range.intersectsNode(current)) {
      textNodes.push(current as Text);
    }
  }
  if (textNodes.length === 0) return;

  let firstWrapped: Node | null = null;
  let lastWrapped: Node | null = null;

  for (const textNode of textNodes) {
    const startOffset = textNode === range.startContainer ? range.startOffset : 0;
    const endOffset =
      textNode === range.endContainer ? range.endOffset : textNode.length;
    if (startOffset >= endOffset) continue;

    let targetNode: Text = textNode;
    if (endOffset < targetNode.length) {
      targetNode.splitText(endOffset);
    }
    if (startOffset > 0) {
      targetNode = targetNode.splitText(startOffset);
    }

    // Read existing inline style from closest span inside root if exact single child
    const parentEl = targetNode.parentElement;
    const span = document.createElement('span');

    if (parentEl && parentEl !== root && parentEl.tagName === 'SPAN') {
      if (parentEl.style.color) span.style.color = parentEl.style.color;
      if (parentEl.style.fontSize) span.style.fontSize = parentEl.style.fontSize;
      if (parentEl.dataset.fontKey) {
        span.dataset.fontKey = parentEl.dataset.fontKey;
        const st = resolveRunFontStack(parentEl.dataset.fontKey);
        if (st) span.style.fontFamily = st;
      }
      if (parentEl.style.fontWeight) span.style.fontWeight = parentEl.style.fontWeight;
      if (parentEl.style.fontStyle) span.style.fontStyle = parentEl.style.fontStyle;
      if (parentEl.style.textDecoration) {
        span.style.textDecoration = parentEl.style.textDecoration;
      }
    }

    if (patch.color !== undefined) span.style.color = patch.color;
    if (patch.fontSizePx !== undefined) span.style.fontSize = `${patch.fontSizePx}px`;
    if (patch.fontFamily !== undefined) {
      const stack = resolveRunFontStack(patch.fontFamily);
      if (stack) {
        span.style.fontFamily = stack;
        span.dataset.fontKey = patch.fontFamily;
      }
    }
    if (patch.bold !== undefined) {
      span.style.fontWeight = patch.bold ? '700' : '400';
    }
    if (patch.italic !== undefined) {
      span.style.fontStyle = patch.italic ? 'italic' : 'normal';
    }
    if (patch.underline !== undefined) {
      span.style.textDecoration = patch.underline ? 'underline' : 'none';
    }

    parentEl?.insertBefore(span, targetNode);
    span.appendChild(targetNode);

    if (!firstWrapped) firstWrapped = targetNode;
    lastWrapped = targetNode;
  }

  // Restore selection over the newly styled text nodes so user can keep tweaking
  if (firstWrapped && lastWrapped) {
    const newRange = document.createRange();
    newRange.setStartBefore(firstWrapped);
    newRange.setEndAfter(lastWrapped);
    sel.removeAllRanges();
    sel.addRange(newRange);
  }
}

function clearFormattingInRange(root: HTMLElement): void {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  if (range.collapsed || !root.contains(range.commonAncestorContainer)) return;

  const text = range.toString();
  const plainNode = document.createTextNode(text);
  range.deleteContents();
  range.insertNode(plainNode);

  // Re-select plain node
  const nextRange = document.createRange();
  nextRange.selectNodeContents(plainNode);
  sel.removeAllRanges();
  sel.addRange(nextRange);
}

export const RichEditableField = forwardRef<RichEditableHandle, RichEditableFieldProps>(
  function RichEditableField(
    {
      value,
      ariaLabel,
      autoFocus,
      className,
      style,
      placeholder,
      onChange,
      onSelectionChange,
    },
    ref
  ) {
    const elRef = useRef<HTMLDivElement>(null);
    const lastEmittedRef = useRef<string>(value);

    // Populate DOM safely on mount and only when external value diverges from user edits
    useEffect(() => {
      const el = elRef.current;
      if (!el) return;
      if (value === lastEmittedRef.current && el.childNodes.length > 0) return;
      populateEditableDom(el, value);
      lastEmittedRef.current = value;
    }, [value]);

    // Auto-focus only when requested on mount
    useEffect(() => {
      if (autoFocus && elRef.current) {
        elRef.current.focus();
      }
    }, [autoFocus]);

    const emitChange = useCallback(() => {
      const el = elRef.current;
      if (!el) return;
      const raw = serializeEditableNode(el);
      const sanitized = sanitizeRichTextHtml(raw);
      lastEmittedRef.current = sanitized;
      onChange(sanitized);
    }, [onChange]);

    const reportSelection = useCallback(() => {
      const el = elRef.current;
      if (!el || !onSelectionChange) return;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) {
        onSelectionChange({ hasSelection: false, rect: null, computedStyle: {} });
        return;
      }
      const range = sel.getRangeAt(0);
      if (range.collapsed || !el.contains(range.commonAncestorContainer)) {
        onSelectionChange({ hasSelection: false, rect: null, computedStyle: {} });
        return;
      }
      const domRect = range.getBoundingClientRect();
      onSelectionChange({
        hasSelection: true,
        rect: {
          top: domRect.top,
          left: domRect.left,
          right: domRect.right,
          bottom: domRect.bottom,
        },
        computedStyle: getSelectedTextStyle(el, range),
      });
    }, [onSelectionChange]);

    useImperativeHandle(
      ref,
      () => ({
        focus: () => elRef.current?.focus(),
        hasActiveSelection: () => {
          const el = elRef.current;
          const sel = window.getSelection();
          if (!el || !sel || sel.rangeCount === 0) return false;
          const range = sel.getRangeAt(0);
          return !range.collapsed && el.contains(range.commonAncestorContainer);
        },
        applyStyle: (patch: RichRunStyle) => {
          const el = elRef.current;
          if (!el) return;
          applyStyleToRange(el, patch);
          emitChange();
          reportSelection();
        },
        clearSelectionFormatting: () => {
          const el = elRef.current;
          if (!el) return;
          clearFormattingInRange(el);
          emitChange();
          reportSelection();
        },
      }),
      [emitChange, reportSelection]
    );

    return (
      <div
        ref={elRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        data-placeholder={placeholder}
        onInput={emitChange}
        onMouseUp={reportSelection}
        onKeyUp={reportSelection}
        onSelect={reportSelection}
        onPaste={(e) => {
          e.preventDefault();
          const plain = e.clipboardData.getData('text/plain');
          document.execCommand('insertText', false, plain);
        }}
        style={style}
        className={`outline-none whitespace-pre-wrap break-words ${className ?? ''}`}
      />
    );
  }
);
