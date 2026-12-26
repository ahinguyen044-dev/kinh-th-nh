import { useMemo, useState } from 'react';
import {
  BookOpen,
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
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-6 grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] gap-6 items-start">
      {/* Left Rail: Search, Language Toggle, Category Filter & Song List */}
      <aside className="lg:sticky lg:top-20 space-y-4">
        <div className="rounded-xl bg-[#FCFBF8] dark:bg-[#131720] border border-[#E5E2D9] dark:border-[#202633] p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="font-serif text-lg font-semibold text-[#1C1D20] dark:text-[#F4F1EA]">
                Thánh Ca
              </h1>
              <p className="text-xs text-[#62666D] dark:text-[#98A0AE]">
                {viCount} Việt · {edeCount} Ê-đê
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onBulkImport}
                aria-label="Nhập hàng loạt Thánh ca"
                title="Nhập hàng loạt từ .txt / .json"
                className="p-1.5 rounded-lg border border-[#DDD9CE] dark:border-[#2A3242] text-[#4C5058] dark:text-[#C5CBD6] hover:border-[#9A7422] dark:hover:border-[#D4AE58] cursor-pointer"
              >
                <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onNewHymn}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#1C1D20] text-[#F7F6F2] hover:bg-[#31333A] dark:bg-[#D4AE58] dark:text-[#0D1016] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thêm bài</span>
              </button>
            </div>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8C8F96]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Tìm bài hát Thánh ca"
              placeholder="Tìm tên, số bài hoặc lời..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white dark:bg-[#0D1016] border border-[#DDD9CE] dark:border-[#2A3242] outline-none focus:border-[#9A7422] dark:focus:border-[#D4AE58]"
            />
          </div>

          <div
            role="group"
            aria-label="Lọc theo ngôn ngữ Thánh ca"
            className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#0D1016]"
          >
            {LANGUAGE_FILTERS.map((opt) => {
              const active = languageFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLanguageFilter(opt.id)}
                  aria-pressed={active}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FCFBF8] dark:bg-[#1E2430] text-[#1C1D20] dark:text-[#F4F1EA] shadow-sm'
                      : 'text-[#62666D] dark:text-[#98A0AE] hover:text-[#1C1D20] dark:hover:text-[#F4F1EA]'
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
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#9A7422]/12 dark:bg-[#D4AE58]/18 border-[#9A7422] dark:border-[#D4AE58] text-[#7D5C16] dark:text-[#E5C57A]'
                      : 'border-[#E5E2D9] dark:border-[#242B38] text-[#62666D] dark:text-[#98A0AE] hover:border-[#9A7422]/50'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="max-h-[420px] overflow-y-auto -mx-1 px-1 space-y-1">
            {filteredHymns.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#62666D] dark:text-[#98A0AE]">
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
                    className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#F3EEE1] dark:bg-[#1D2230] border-[#D4C49B] dark:border-[#D4AE58]/60'
                        : 'border-transparent hover:bg-[#F3F1EB] dark:hover:bg-[#181D28]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-semibold text-[#9A7422] dark:text-[#D4AE58]">
                        {hymn.number ?? (hymn.language === 'ede' ? 'KMK' : 'TC')}
                      </span>
                      <span className="text-[10px] font-medium text-[#7A7E86] dark:text-[#8E96A5]">
                        {hymn.language === 'ede' ? 'Ê-đê' : 'Việt'}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#1C1D20] dark:text-[#F4F1EA] leading-snug mt-0.5 line-clamp-1">
                      {hymn.title}
                    </p>
                    {hymn.subtitle && (
                      <p className="text-xs text-[#62666D] dark:text-[#98A0AE] truncate mt-0.5">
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
          <div className="rounded-xl bg-[#FCFBF8] dark:bg-[#131720] border border-[#E5E2D9] dark:border-[#202633] p-12 text-center space-y-3">
            <Music className="w-8 h-8 mx-auto text-[#9A7422] dark:text-[#D4AE58]" aria-hidden="true" />
            <p className="font-serif text-lg text-[#1C1D20] dark:text-[#F4F1EA]">
              Chưa chọn bài Thánh ca nào
            </p>
            <p className="text-sm text-[#62666D] dark:text-[#98A0AE]">
              Chọn một bài ở cột bên trái hoặc thêm bài hát mới cho Hội Thánh.
            </p>
          </div>
        ) : (
          <article className="rounded-2xl bg-[#FCFBF8] dark:bg-[#131720] border border-[#E5E2D9] dark:border-[#202633] overflow-hidden">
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
                        : 'bg-gradient-to-t from-[#0D1016]/85 via-[#0D1016]/60 to-[#0D1016]/45'
                    }`}
                  />
                </>
              )}
              <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <p
                    className={`text-xs font-medium tracking-wide ${
                      activeBackdrop.isLight ? 'text-[#7D5C16]' : 'text-[#E3C170]'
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
                    className={`font-serif text-2xl md:text-3xl font-semibold leading-tight ${
                      activeBackdrop.isLight ? 'text-[#18191D]' : 'text-[#F7F5EE]'
                    }`}
                  >
                    {activeHymn.title}
                  </h2>
                  {activeHymn.subtitle && (
                    <p
                      className={`text-sm ${
                        activeBackdrop.isLight ? 'text-[#3A3D44]' : 'text-[#DCD8CD]'
                      }`}
                    >
                      {activeHymn.subtitle}
                    </p>
                  )}
                  <div
                    className={`flex flex-wrap items-center gap-3 pt-1 text-xs ${
                      activeBackdrop.isLight ? 'text-[#4C5058]' : 'text-[#CBD1DB]'
                    }`}
                  >
                    {activeHymn.author && <span>{activeHymn.author}</span>}
                    {linkedRef && (
                      <button
                        type="button"
                        onClick={() => onProjectReference(linkedRef)}
                        className={`inline-flex items-center gap-1 underline underline-offset-4 cursor-pointer font-medium ${
                          activeBackdrop.isLight
                            ? 'text-[#846114]'
                            : 'text-[#E3C170] hover:text-[#F5DBA0]'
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
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-white/90 text-[#1C1D20] hover:bg-white cursor-pointer"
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
                    onClick={() => onPresentHymn(activeHymn, 0)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#D4AE58] text-[#0D1016] hover:bg-[#E0BE70] shadow-lg cursor-pointer whitespace-nowrap"
                  >
                    <Presentation className="w-4 h-4" aria-hidden="true" />
                    <span>Chiếu bài hát</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Quick worship backdrop selector */}
            <div className="px-6 md:px-8 py-3.5 border-b border-[#E5E2D9] dark:border-[#202633] flex items-center gap-3 overflow-x-auto">
              <span className="text-xs font-medium text-[#62666D] dark:text-[#98A0AE] whitespace-nowrap shrink-0">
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
                      className={`relative w-14 h-9 rounded-md overflow-hidden border-2 transition-all cursor-pointer shrink-0 ${
                        selected
                          ? 'border-[#9A7422] dark:border-[#D4AE58] scale-105'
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

            {/* Verse & Chorus cards (click any card to project straight from that verse!) */}
            <div className="p-6 md:p-8 grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeHymn.sections.map((section, idx) => (
                <div
                  key={section.id}
                  className="group rounded-xl border border-[#E5E2D9] dark:border-[#222938] bg-white dark:bg-[#0D1016] p-5 flex flex-col justify-between gap-4 hover:border-[#9A7422]/60 dark:hover:border-[#D4AE58]/60 transition-colors"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#9A7422] dark:text-[#D4AE58]">
                        {section.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => onPresentHymn(activeHymn, idx + 1)}
                        className="text-xs font-medium text-[#62666D] dark:text-[#98A0AE] hover:text-[#9A7422] dark:hover:text-[#D4AE58] cursor-pointer"
                      >
                        Chiếu từ đoạn này →
                      </button>
                    </div>
                    <div className="font-serif text-[16px] leading-relaxed text-[#1C1D20] dark:text-[#EDEAE2] space-y-1">
                      {section.lines.map((line, lineIdx) => (
                        <p key={lineIdx}>{line}</p>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </article>
        )}
      </section>
    </div>
  );
}
