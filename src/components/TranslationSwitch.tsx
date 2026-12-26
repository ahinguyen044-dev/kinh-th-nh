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
        className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-white/10"
      >
        {OPTIONS.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              aria-pressed={active}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#D4AE58] text-[#0D1016]'
                  : 'text-[#D7DCE4] hover:bg-white/12'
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
      className="flex items-center gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#161B25]"
    >
      {OPTIONS.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={active}
            className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-white dark:bg-[#232B3A] text-[#1C1D20] dark:text-[#F4F1EA] shadow-xs'
                : 'text-[#62666D] dark:text-[#98A0AE] hover:text-[#1C1D20] dark:hover:text-[#F4F1EA]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
