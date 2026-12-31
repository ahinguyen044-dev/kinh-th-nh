import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyTextToClipboard } from '../utils/clipboard';

interface SelectionSnapshot {
  text: string;
  top: number;
  left: number;
}

interface SelectionCopyBarProps {
  onCopied?: (text: string) => void;
}

function isEditableOrIgnoredTarget(node: Node | null): boolean {
  if (!node) return true;
  const el =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as Element)
      : node.parentElement;
  if (!el) return true;
  if (el.closest('input, textarea, select, [contenteditable="true"]')) {
    return true;
  }
  return false;
}

function isInsideCopyableArea(node: Node | null): boolean {
  if (!node) return false;
  const el =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as Element)
      : node.parentElement;
  if (!el) return false;
  return Boolean(el.closest('[data-copyable="true"]'));
}

export function SelectionCopyBar({ onCopied }: SelectionCopyBarProps) {
  const [snapshot, setSnapshot] = useState<SelectionSnapshot | null>(null);
  const [copied, setCopied] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  const clearCopiedTimer = useCallback(() => {
    if (resetTimerRef.current) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  const readSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      setSnapshot(null);
      setCopied(false);
      return;
    }

    const text = sel.toString().trim();
    if (!text) {
      setSnapshot(null);
      setCopied(false);
      return;
    }

    const anchorOk = isInsideCopyableArea(sel.anchorNode);
    const focusOk = isInsideCopyableArea(sel.focusNode);
    if (!anchorOk && !focusOk) {
      setSnapshot(null);
      setCopied(false);
      return;
    }

    if (
      isEditableOrIgnoredTarget(sel.anchorNode) ||
      isEditableOrIgnoredTarget(sel.focusNode)
    ) {
      setSnapshot(null);
      setCopied(false);
      return;
    }

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setSnapshot(null);
      return;
    }

    const barWidth = 124;
    const barHeight = 36;
    const padding = 12;

    const rawLeft = rect.left + rect.width / 2;
    const clampedLeft = Math.min(
      window.innerWidth - barWidth / 2 - padding,
      Math.max(barWidth / 2 + padding, rawLeft)
    );

    const placeAbove = rect.top > barHeight + 20;
    const top = placeAbove
      ? rect.top - barHeight - 10
      : Math.min(window.innerHeight - barHeight - padding, rect.bottom + 10);

    setSnapshot((prev) => {
      if (!prev || prev.text !== text) {
        setCopied(false);
      }
      return { text, top, left: clampedLeft };
    });
  }, []);

  useEffect(() => {
    const onSelectionChange = () => {
      // Short debounce so mouse-drag selection rect settles smoothly
      window.requestAnimationFrame(readSelection);
    };
    const onMouseUp = () => window.setTimeout(readSelection, 10);
    const onScroll = () => setSnapshot(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSnapshot(null);
      }
    };

    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('touchend', onMouseUp);
    document.addEventListener('selectionchange', onSelectionChange);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('touchend', onMouseUp);
      document.removeEventListener('selectionchange', onSelectionChange);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKeyDown);
      clearCopiedTimer();
    };
  }, [readSelection, clearCopiedTimer]);

  const handleCopy = async () => {
    if (!snapshot) return;
    const ok = await copyTextToClipboard(snapshot.text);
    if (ok) {
      setCopied(true);
      onCopied?.(snapshot.text);
      clearCopiedTimer();
      resetTimerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 1600);
    }
  };

  if (!snapshot) return null;

  return (
    <div
      role="toolbar"
      aria-label="Sao chép đoạn chữ đã chọn"
      data-testid="selection-copy-bar"
      style={{
        top: `${snapshot.top}px`,
        left: `${snapshot.left}px`,
        transform: 'translateX(-50%)',
      }}
      className="fixed z-[80] select-none"
    >
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void handleCopy()}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[10px] shadow-xl backdrop-blur-xl border transition-colors whitespace-nowrap cursor-pointer ${
          copied
            ? 'bg-[#007AFF] text-white border-[#0A84FF]'
            : 'bg-[#1D1D1F]/90 text-[#F5F5F7] border-white/[0.14] hover:bg-[#2C2C2E]'
        }`}
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Đã sao chép</span>
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Sao chép</span>
          </>
        )}
      </button>
    </div>
  );
}
