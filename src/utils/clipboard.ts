/**
 * Returns true when the user currently has a non-empty text selection.
 * Used to avoid triggering click-to-project when dragging to highlight text.
 */
export function hasActiveTextSelection(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const sel = window.getSelection();
    return Boolean(sel && sel.toString().trim().length > 0);
  } catch {
    return false;
  }
}

/**
 * Copies plain text to the clipboard using navigator.clipboard when available,
 * falling back to a temporary off-screen textarea + execCommand('copy')
 * so copying still works inside restricted iframes or non-HTTPS origins.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);

    const sel = document.getSelection();
    const savedRanges: Range[] = [];
    if (sel) {
      for (let i = 0; i < sel.rangeCount; i += 1) {
        savedRanges.push(sel.getRangeAt(i).cloneRange());
      }
    }

    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);

    if (sel) {
      sel.removeAllRanges();
      for (const range of savedRanges) {
        sel.addRange(range);
      }
    }
    return ok;
  } catch {
    return false;
  }
}
