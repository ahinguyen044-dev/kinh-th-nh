import type { BibleTranslation } from '../types/bible';

interface TranslationSwitchProps {
  value: BibleTranslation;
  onChange: (value: BibleTranslation) => void;
  variant?: 'default' | 'overlay';
}

const OPTIONS: Array<{ id: BibleTranslation; label: string }> = [
  { id: 'vi', label: 'Việt' },
  { id: 'ede', label: 'Ê-đê' },
  { id: 'bilingual', label: 'Song ngữ' },
];

export function TranslationSwitch({
  value,
  onChange,
  variant = 'default',
}: TranslationSwitchProps) {
  if (variant === 'overlay') {
    return (
      <div
        role="group"
        aria-label="Chọn ngôn ngữ Kinh Thánh"
        className="inline-flex items-center gap-0.5 p-0.5 rounded-[9px] bg-white/12"
      >
        {OPTIONS.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              aria-pressed={active}
              className={`px-2.5 py-1 text-xs font-medium rounded-[7px] transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#0A84FF] text-white shadow-xs'
                  : 'text-[#E5E5EA]/85 hover:bg-white/12'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Chọn ngôn ngữ Kinh Thánh"
      className="flex items-center gap-0.5 p-[3px] rounded-[9px] bg-black/[0.06] dark:bg-white/[0.09]"
    >
      {OPTIONS.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={active}
            className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-[7px] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_3px_rgba(0,0,0,0.10),0_0_0_0.5px_rgba(0,0,0,0.04)]'
                : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
