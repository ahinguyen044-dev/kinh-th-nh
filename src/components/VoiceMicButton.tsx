import { Mic, MicOff, Square } from 'lucide-react';

interface VoiceMicButtonProps {
  listening: boolean;
  supported?: boolean;
  label?: string;
  activeLabel?: string;
  ariaLabel: string;
  size?: 'xs' | 'sm';
  compact?: boolean;
  onClick: () => void;
  title?: string;
}

export function VoiceMicButton({
  listening,
  supported = true,
  label = 'Giọng nói',
  activeLabel = 'Dừng nghe',
  ariaLabel,
  size = 'sm',
  compact = false,
  onClick,
  title,
}: VoiceMicButtonProps) {
  const iconSize = size === 'xs' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const paddingClass = compact
    ? size === 'xs'
      ? 'p-1.5'
      : 'p-2'
    : size === 'xs'
      ? 'px-2.5 py-1 text-[11.5px]'
      : 'px-3 py-1.5 text-xs';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-pressed={listening}
      title={
        title ??
        (!supported
          ? 'Trình duyệt chưa hỗ trợ nhận diện giọng nói (khuyên dùng Chrome/Edge)'
          : listening
            ? 'Bấm để dừng thu âm giọng nói'
            : ariaLabel)
      }
      className={`inline-flex items-center justify-center gap-1.5 font-medium rounded-[8px] transition-all cursor-pointer whitespace-nowrap shrink-0 ${paddingClass} ${
        listening
          ? 'bg-rose-600 text-white shadow-[0_0_0_3px_rgba(225,29,72,0.22)] animate-pulse'
          : !supported
            ? 'bg-black/[0.04] dark:bg-white/[0.06] text-[var(--app-muted)] opacity-75 hover:opacity-100'
            : 'app-accent-soft-btn'
      }`}
    >
      {listening ? (
        <Square className={`${iconSize} fill-current`} aria-hidden="true" />
      ) : !supported ? (
        <MicOff className={iconSize} aria-hidden="true" />
      ) : (
        <Mic className={iconSize} aria-hidden="true" />
      )}
      {!compact && <span>{listening ? activeLabel : label}</span>}
    </button>
  );
}
