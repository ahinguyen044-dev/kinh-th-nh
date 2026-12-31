import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  FileDown,
  FileUp,
  Music,
  Pencil,
  Plus,
  Presentation,
  Search,
  Trash2,
} from 'lucide-react';
import { BACKDROP_OPTIONS, getBackdropById } from '../data/backdrops';
import type {
  BackdropId,
  Hymn,
  HymnCategory,
  HymnLanguage,
  ParsedReference,
} from '../types/bible';
import { parseBibleReference } from '../utils/bibleParser';
import { copyTextToClipboard } from '../utils/clipboard';
import {
  HYMN_CATEGORY_LABELS,
  filterHymns,
} from '../utils/hymns';

interface HymnLibraryProps {
  hymns: Hymn[];
  onNewHymn: () => void;
  onBulkImport: () => void;
  onEditHymn: (hymn: Hymn) => void;
  onDeleteHymn: (id: string) => void;
  onChangeBackdrop: (id: string, backdropId: BackdropId) => void;
  onPresentHymn: (hymn: Hymn, startSlideIndex?: number) => void;
  onExportHymnPptx: (hymn: Hymn) => void;
  onProjectReference: (ref: ParsedReference) => void;
}

const LANGUAGE_FILTERS: Array<{ id: 'all' | HymnLanguage; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'vi', label: 'Tiếng Việt' },
  { id: 'ede', label: 'Tiếng Ê-đê' },
];

const CATEGORY_FILTERS: Array<{ id: 'all' | HymnCategory; label: string }> = [
  { id: 'all', label: 'Mọi đề tài' },
  { id: 'worship', label: 'Thờ phượng' },
  { id: 'praise', label: 'Ngợi khen' },
  { id: 'grace', label: 'Ân điển' },
  { id: 'holiday', label: 'Giáng Sinh & Phục Sinh' },
  { id: 'thanksgiving', label: 'Cảm tạ' },
];

export function HymnLibrary({
  hymns,
  onNewHymn,
  onBulkImport,
  onEditHymn,
  onDeleteHymn,
  onChangeBackdrop,
  onPresentHymn,
  onExportHymnPptx,
  onProjectReference,
}: HymnLibraryProps) {
  const [query, setQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState<'all' | HymnLanguage>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | HymnCategory>('all');
  const [selectedId, setSelectedId] = useState<string>(hymns[0]?.id ?? '');

  const filteredHymns = useMemo(
    () => filterHymns(hymns, query, languageFilter, categoryFilter),
    [hymns, query, languageFilter, categoryFilter]
  );

  const activeHymn =
    filteredHymns.find((h) => h.id === selectedId) ??
    hymns.find((h) => h.id === selectedId) ??
    filteredHymns[0] ??
    null;

  const activeBackdrop = getBackdropById(
    activeHymn?.defaultBackdropId ?? 'worship-light'
  );
  const linkedRef = activeHymn?.scriptureRef
    ? parseBibleReference(activeHymn.scriptureRef)
    : null;

  const photoBackdrops = useMemo(
    () => BACKDROP_OPTIONS.filter((b) => Boolean(b.imageUrl)),
    []
  );

  const viCount = hymns.filter((h) => h.language === 'vi').length;
  const edeCount = hymns.filter((h) => h.language === 'ede').length;

  return (
    <div className="w-full px-3 sm:px-4 lg:px-5 xl:px-6 py-4 md:py-5 grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-4 items-start">
      {/* Left Rail: Frosted macOS sidebar */}
      <aside className="lg:sticky lg:top-[76px] space-y-4">
        <div className="rounded-[16px] app-sidebar backdrop-blur-xl border p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-bold tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                Thánh Ca
              </h1>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                {viCount} Việt · {edeCount} Ê-đê
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onBulkImport}
                aria-label="Nhập hàng loạt Thánh ca"
                title="Nhập hàng loạt từ .txt / .json"
                className="p-1.5 rounded-[8px] border border-black/[0.09] dark:border-white/[0.12] bg-white dark:bg-white/[0.07] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#007AFF] dark:hover:text-[#0A84FF] cursor-pointer"
              >
                <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onNewHymn}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-[8px] bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thêm bài</span>
              </button>
            </div>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#86868B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Tìm bài hát Thánh ca"
              placeholder="Tìm tên, số bài hoặc lời..."
              className="w-full pl-9 pr-3 py-2 text-[13px] rounded-[10px] bg-black/[0.045] dark:bg-white/[0.08] border border-transparent focus:border-[#007AFF]/60 focus:bg-white dark:focus:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] outline-none transition-colors"
            />
          </div>

          <div
            role="group"
            aria-label="Lọc theo ngôn ngữ Thánh ca"
            className="grid grid-cols-3 gap-0.5 p-[3px] rounded-[9px] bg-black/[0.06] dark:bg-white/[0.09]"
          >
            {LANGUAGE_FILTERS.map((opt) => {
              const active = languageFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLanguageFilter(opt.id)}
                  aria-pressed={active}
                  className={`py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                      : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_FILTERS.map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  aria-pressed={active}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-[7px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                      : 'bg-black/[0.045] dark:bg-white/[0.07] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="max-h-[420px] overflow-y-auto -mx-1 px-1 space-y-0.5">
            {filteredHymns.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                Không tìm thấy bài hát phù hợp.
              </p>
            ) : (
              filteredHymns.map((hymn) => {
                const selected = activeHymn?.id === hymn.id;
                return (
                  <button
                    key={hymn.id}
                    type="button"
                    onClick={() => setSelectedId(hymn.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-[10px] transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#007AFF]/[0.11] dark:bg-[#0A84FF]/[0.22]'
                        : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                        {hymn.number ?? (hymn.language === 'ede' ? 'KMK' : 'TC')}
                      </span>
                      <span className="text-[10px] font-medium text-[#86868B] dark:text-[#8E8E93]">
                        {hymn.language === 'ede' ? 'Ê-đê' : 'Việt'}
                      </span>
                    </div>
                    <p
                      className={`text-[13.5px] font-semibold leading-snug mt-0.5 line-clamp-1 ${
                        selected
                          ? 'text-[#0055B3] dark:text-white'
                          : 'text-[#1D1D1F] dark:text-[#F5F5F7]'
                      }`}
                    >
                      {hymn.title}
                    </p>
                    {hymn.subtitle && (
                      <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] truncate mt-0.5">
                        {hymn.subtitle}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </aside>

      {/* Main Sheet: Selected Hymn Lyrics & Instant Slide Projection */}
      <section className="space-y-5">
        {!activeHymn ? (
          <div className="rounded-[18px] bg-white dark:bg-[#2C2C2E] border border-black/[0.07] dark:border-white/[0.08] p-12 text-center space-y-3 shadow-[0_1px_4px_rgba(0,0,0,0.04)]">
            <Music className="w-8 h-8 mx-auto text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
            <p className="text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Chưa chọn bài Thánh ca nào
            </p>
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1A6]">
              Chọn một bài ở cột bên trái hoặc thêm bài hát mới cho Hội Thánh.
            </p>
          </div>
        ) : (
          <article className="rounded-[18px] app-card border overflow-hidden">
            {/* Hero preview banner using the hymn's chosen worship backdrop */}
            <div className="relative px-6 md:px-8 py-7 overflow-hidden">
              {activeBackdrop.imageUrl && (
                <>
                  <img
                    src={activeBackdrop.imageUrl}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  />
                  <div
                    aria-hidden="true"
                    className={`absolute inset-0 pointer-events-none ${
                      activeBackdrop.isLight
                        ? 'bg-white/75'
                        : 'bg-gradient-to-t from-[#1C1C1E]/85 via-[#1C1C1E]/55 to-[#1C1C1E]/40'
                    }`}
                  />
                </>
              )}
              <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <p
                    className={`text-xs font-medium tracking-wide ${
                      activeBackdrop.isLight ? 'text-[#007AFF]' : 'text-[#64D2FF]'
                    }`}
                  >
                    {activeHymn.number ? `${activeHymn.number} · ` : ''}
                    {activeHymn.language === 'ede'
                      ? 'Thánh Ca Ê-đê (Klei Mmuñ)'
                      : 'Thánh Ca Tin Lành Việt Nam'}
                    {' · '}
                    {HYMN_CATEGORY_LABELS[activeHymn.category]}
                  </p>
                  <h2
                    className={`text-2xl md:text-3xl font-bold tracking-[-0.025em] leading-tight ${
                      activeBackdrop.isLight ? 'text-[#18191D]' : 'text-[#F7F5EE]'
                    }`}
                  >
                    {activeHymn.title}
                  </h2>
                  {activeHymn.subtitle && (
                    <p
                      className={`text-sm ${
                        activeBackdrop.isLight ? 'text-[#3A3A3C]' : 'text-[#E5E5EA]'
                      }`}
                    >
                      {activeHymn.subtitle}
                    </p>
                  )}
                  <div
                    className={`flex flex-wrap items-center gap-3 pt-1 text-xs ${
                      activeBackdrop.isLight ? 'text-[#6E6E73]' : 'text-[#D1D1D6]'
                    }`}
                  >
                    {activeHymn.author && <span>{activeHymn.author}</span>}
                    {linkedRef && (
                      <button
                        type="button"
                        onClick={() => onProjectReference(linkedRef)}
                        className={`inline-flex items-center gap-1 underline underline-offset-4 cursor-pointer font-medium ${
                          activeBackdrop.isLight
                            ? 'text-[#007AFF]'
                            : 'text-[#64D2FF] hover:text-white'
                        }`}
                      >
                        <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{activeHymn.scriptureRef}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onEditHymn(activeHymn)}
                    aria-label={`Chỉnh sửa ${activeHymn.title}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[9px] bg-white/92 text-[#1D1D1F] hover:bg-white cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sửa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteHymn(activeHymn.id)}
                    aria-label={`Xóa ${activeHymn.title}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-white/90 text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xóa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportHymnPptx(activeHymn)}
                    aria-label={`Xuất PowerPoint ${activeHymn.title}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[9px] bg-white/92 text-[#1D1D1F] hover:bg-white cursor-pointer whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xuất .pptx</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPresentHymn(activeHymn, 0)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-[10px] app-accent-btn shadow-lg cursor-pointer whitespace-nowrap"
                  >
                    <Presentation className="w-4 h-4" aria-hidden="true" />
                    <span>Chiếu bài hát</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Quick worship backdrop selector */}
            <div className="px-6 md:px-8 py-3.5 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center gap-3 overflow-x-auto">
              <span className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] whitespace-nowrap shrink-0">
                Hình nền chiếu:
              </span>
              <div className="flex items-center gap-2">
                {photoBackdrops.slice(0, 8).map((bg) => {
                  const selected = activeBackdrop.id === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => onChangeBackdrop(activeHymn.id, bg.id)}
                      title={`Đổi hình nền sang ${bg.label}`}
                      className={`relative w-14 h-9 rounded-[7px] overflow-hidden border-2 transition-all cursor-pointer shrink-0 ${
                        selected
                          ? 'border-[#007AFF] dark:border-[#0A84FF] scale-105'
                          : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={bg.imageUrl}
                        alt={bg.label}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Verse & Chorus cards (highlight to copy or click to project straight from that verse) */}
            <div className="p-6 md:p-8 grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeHymn.sections.map((section, idx) => (
                <HymnSectionCard
                  key={section.id}
                  section={section}
                  onProject={() => onPresentHymn(activeHymn, idx + 1)}
                />
              ))}
            </div>
          </article>
        )}
      </section>
    </div>
  );
}

function HymnSectionCard({
  section,
  onProject,
}: {
  section: Hymn['sections'][number];
  onProject: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(section.lines.join('\n'));
    if (ok) {
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="group rounded-[14px] border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7]/75 dark:bg-[#1C1C1E]/80 p-5 flex flex-col justify-between gap-4 hover:border-[#007AFF]/45 dark:hover:border-[#0A84FF]/45 transition-colors">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 select-none">
          <span className="text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF]">
            {section.label}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label={`Sao chép lời ${section.label}`}
              title={`Sao chép lời ${section.label}`}
              className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer transition-colors ${
                copied
                  ? 'text-[#007AFF] dark:text-[#0A84FF]'
                  : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Đã chép</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sao chép</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onProject}
              className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#007AFF] dark:hover:text-[#0A84FF] cursor-pointer whitespace-nowrap"
            >
              Chiếu từ đoạn này →
            </button>
          </div>
        </div>
        <div
          data-copyable="true"
          className="font-serif text-[16px] leading-relaxed text-[#1D1D1F] dark:text-[#F5F5F7] space-y-1 select-text cursor-text"
        >
          {section.lines.map((line, lineIdx) => (
            <p key={lineIdx}>{line}</p>
          ))}
        </div>
      </div>
    </div>
  );
}
