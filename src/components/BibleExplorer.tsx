import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Check, Copy, ListPlus, Presentation, Search } from 'lucide-react';
import { BIBLE_BOOKS } from '../data/books';
import { useVietnameseSpeech } from '../hooks/useVietnameseSpeech';
import type {
  BibleTranslation,
  ParsedReference,
  Testament,
  VerseItem,
} from '../types/bible';
import { fetchChapter } from '../utils/bibleApi';
import {
  formatReferenceLabel,
  getTranslationLabel,
  parseBibleReference,
} from '../utils/bibleParser';
import { copyTextToClipboard, hasActiveTextSelection } from '../utils/clipboard';
import { parseSpokenBibleReference } from '../utils/voiceBible';
import { TranslationSwitch } from './TranslationSwitch';
import { VoiceMicButton } from './VoiceMicButton';

interface BibleExplorerProps {
  translation: BibleTranslation;
  onChangeTranslation: (translation: BibleTranslation) => void;
  onProjectReference: (ref: ParsedReference, contextRefs: ParsedReference[]) => void;
  onAddToQueue: (ref: ParsedReference) => void;
}

export function BibleExplorer({
  translation,
  onChangeTranslation,
  onProjectReference,
  onAddToQueue,
}: BibleExplorerProps) {
  const [testament, setTestament] = useState<Testament>('NT');
  const [selectedBookNr, setSelectedBookNr] = useState(43); // Giăng
  const [selectedChapter, setSelectedChapter] = useState(3);
  const [verses, setVerses] = useState<VerseItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rangeStart, setRangeStart] = useState<number | null>(16);
  const [rangeEnd, setRangeEnd] = useState<number | null>(16);
  const [searchInput, setSearchInput] = useState('');
  const [searchError, setSearchError] = useState('');
  const [copiedVerse, setCopiedVerse] = useState<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyVerse = async (v: VerseItem) => {
    const refLabel = `${activeBookName} ${selectedChapter}:${v.verse}`;
    const body = v.secondaryText ? `${v.text}\n${v.secondaryText}` : v.text;
    const ok = await copyTextToClipboard(`${refLabel} — ${body}`);
    if (ok) {
      setCopiedVerse(v.verse);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedVerse(null), 1500);
    }
  };

  const filteredBooks = useMemo(
    () => BIBLE_BOOKS.filter((b) => b.testament === testament),
    [testament]
  );

  const selectedBook = useMemo(
    () => BIBLE_BOOKS.find((b) => b.nr === selectedBookNr) ?? BIBLE_BOOKS[42],
    [selectedBookNr]
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchChapter(selectedBook.nr, selectedChapter, translation)
      .then((res) => {
        if (cancelled) return;
        setVerses(res.verses);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setVerses([]);
        setError(err instanceof Error ? err.message : 'Không thể tải chương này.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedBook.nr, selectedChapter, translation]);

  const handleSelectBook = (bookNr: number) => {
    setSelectedBookNr(bookNr);
    setSelectedChapter(1);
    setRangeStart(null);
    setRangeEnd(null);
  };

  const applyAndProjectRef = (parsed: ParsedReference) => {
    setSearchError('');
    const book = BIBLE_BOOKS.find((b) => b.nr === parsed.bookNr);
    if (book) {
      setTestament(book.testament);
      setSelectedBookNr(book.nr);
      setSelectedChapter(parsed.chapter);
      if (parsed.ranges.length > 0) {
        setRangeStart(parsed.ranges[0].start);
        setRangeEnd(parsed.ranges[0].end);
      } else {
        setRangeStart(null);
        setRangeEnd(null);
      }
    }
    onProjectReference(parsed, []);
  };

  const voiceSearch = useVietnameseSpeech({
    continuous: false,
    onFinalTranscript: (spoken) => {
      setSearchInput(spoken);
      const parsed = parseSpokenBibleReference(spoken);
      if (!parsed) {
        setSearchError(
          `Chưa nhận ra địa chỉ từ "${spoken}". Hãy nói VD: "Giăng 3 câu 16" hoặc "Thi thiên 23 câu 1 đến 6"`
        );
        return;
      }
      setSearchInput(parsed.canonicalLabel);
      applyAndProjectRef(parsed);
    },
    onError: (msg) => setSearchError(msg),
  });

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseBibleReference(searchInput) ?? parseSpokenBibleReference(searchInput);
    if (!parsed) {
      setSearchError(
        'Không nhận ra địa chỉ. Ví dụ: Phi-líp 4:13, Y-Yôhan 3:16, Châm-ngôn 3:5-6'
      );
      return;
    }
    applyAndProjectRef(parsed);
  };

  const handleVerseClick = (verseNum: number) => {
    const ranges = [{ start: verseNum, end: verseNum }];
    const ref: ParsedReference = {
      bookNr: selectedBook.nr,
      bookName: selectedBook.name,
      edeBookName: selectedBook.edeName,
      chapter: selectedChapter,
      ranges,
      isWholeChapter: false,
      canonicalLabel: formatReferenceLabel(selectedBook.name, selectedChapter, ranges),
      edeCanonicalLabel: formatReferenceLabel(
        selectedBook.edeName,
        selectedChapter,
        ranges
      ),
    };
    setRangeStart(verseNum);
    setRangeEnd(verseNum);
    onProjectReference(ref, []);
  };

  const handleProjectSelection = () => {
    const ranges =
      rangeStart !== null
        ? [
            {
              start: Math.min(rangeStart, rangeEnd ?? rangeStart),
              end: Math.max(rangeStart, rangeEnd ?? rangeStart),
            },
          ]
        : [];
    const ref: ParsedReference = {
      bookNr: selectedBook.nr,
      bookName: selectedBook.name,
      edeBookName: selectedBook.edeName,
      chapter: selectedChapter,
      ranges,
      isWholeChapter: ranges.length === 0,
      canonicalLabel: formatReferenceLabel(selectedBook.name, selectedChapter, ranges),
      edeCanonicalLabel: formatReferenceLabel(
        selectedBook.edeName,
        selectedChapter,
        ranges
      ),
    };
    onProjectReference(ref, []);
  };

  const activeBookName =
    translation === 'ede' ? selectedBook.edeName : selectedBook.name;

  const selectionCanonicalVi =
    rangeStart !== null
      ? formatReferenceLabel(selectedBook.name, selectedChapter, [
          {
            start: Math.min(rangeStart, rangeEnd ?? rangeStart),
            end: Math.max(rangeStart, rangeEnd ?? rangeStart),
          },
        ])
      : `${selectedBook.name} ${selectedChapter}`;

  const selectionCanonicalEde =
    rangeStart !== null
      ? formatReferenceLabel(selectedBook.edeName, selectedChapter, [
          {
            start: Math.min(rangeStart, rangeEnd ?? rangeStart),
            end: Math.max(rangeStart, rangeEnd ?? rangeStart),
          },
        ])
      : `${selectedBook.edeName} ${selectedChapter}`;

  const selectionLabel =
    translation === 'ede' ? selectionCanonicalEde : selectionCanonicalVi;

  return (
    <div className="w-full px-3 sm:px-4 lg:px-5 xl:px-6 py-4 md:py-5 space-y-4">
      {/* Search bar + Translation selector */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <form onSubmit={handleSearch} className="w-full max-w-2xl space-y-2">
          <label
            htmlFor="bible-explorer-search"
            className="block text-[20px] font-bold tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]"
          >
            Tra cứu toàn bộ Kinh Thánh (66 sách)
          </label>
          <div className="flex items-center gap-2 rounded-[12px] border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#2C2C2E] px-4 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus-within:border-[#007AFF]/60 transition-colors">
            <Search className="w-4 h-4 text-[#86868B] shrink-0" aria-hidden="true" />
            <input
              id="bible-explorer-search"
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (searchError) setSearchError('');
              }}
              placeholder="VD: Y-Yôhan 3:16, Châm-ngôn 3:5-6, Rm 8:28"
              className="flex-1 min-w-0 bg-transparent text-sm text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] outline-none"
            />
            <VoiceMicButton
              listening={voiceSearch.listening}
              supported={voiceSearch.supported}
              label="Nói"
              activeLabel="Dừng"
              ariaLabel="Tìm kiếm địa chỉ Kinh Thánh bằng giọng nói"
              size="xs"
              onClick={voiceSearch.toggle}
              title="Đọc tiếng Việt (VD: Thi thiên 23 câu 1 đến 6)"
            />
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold rounded-[8px] bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Chiếu ngay
            </button>
          </div>
          {voiceSearch.listening && (
            <p aria-live="polite" className="text-xs text-rose-600 dark:text-rose-400">
              {voiceSearch.interimText
                ? `Đang nghe: “${voiceSearch.interimText}…”`
                : 'Hãy đọc địa chỉ Kinh Thánh (VD: "Giăng 3 câu 16", "Thi thiên 23 câu 1 đến 6")…'}
            </p>
          )}
          {searchError && (
            <p role="alert" className="text-xs text-[#FF3B30] dark:text-[#FF453A]">
              {searchError}
            </p>
          )}
        </form>

        <div className="w-full sm:w-auto sm:min-w-[240px]">
          <TranslationSwitch value={translation} onChange={onChangeTranslation} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[264px_minmax(0,1fr)] gap-5 items-start">
        {/* Books frosted sidebar */}
        <aside className="rounded-[16px] app-sidebar backdrop-blur-xl border p-3.5 space-y-3">
          <div className="flex items-center gap-0.5 p-[3px] rounded-[9px] bg-black/[0.06] dark:bg-white/[0.09]">
            <button
              type="button"
              onClick={() => setTestament('OT')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                testament === 'OT'
                  ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                  : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
              }`}
            >
              Cựu Ước (39)
            </button>
            <button
              type="button"
              onClick={() => setTestament('NT')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                testament === 'NT'
                  ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                  : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
              }`}
            >
              Tân Ước (27)
            </button>
          </div>

          <div className="max-h-[560px] overflow-y-auto pr-1 space-y-0.5">
            {filteredBooks.map((book) => {
              const selected = book.nr === selectedBook.nr;
              return (
                <button
                  key={book.nr}
                  type="button"
                  onClick={() => handleSelectBook(book.nr)}
                  className={`w-full flex items-center justify-between px-3 py-1.5 text-[13.5px] rounded-[8px] transition-colors cursor-pointer text-left ${
                    selected
                      ? 'bg-[#007AFF]/[0.11] dark:bg-[#0A84FF]/[0.22] font-semibold text-[#0055B3] dark:text-white'
                      : 'text-[#1D1D1F] dark:text-[#E5E5EA] hover:bg-black/[0.045] dark:hover:bg-white/[0.07]'
                  }`}
                >
                  <span className="truncate">
                    {translation === 'ede'
                      ? book.edeName
                      : translation === 'bilingual'
                        ? `${book.name} · ${book.edeName}`
                        : book.name}
                  </span>
                  <span
                    className={`text-xs font-mono tabular-nums shrink-0 ml-2 ${
                      selected
                        ? 'text-[#0066D6]/80 dark:text-[#64D2FF]/90'
                        : 'text-[#86868B] dark:text-[#8E8E93]'
                    }`}
                  >
                    {book.chapters}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Chapter & Verses Reader Sheet */}
        <section className="min-w-0 bg-white dark:bg-[#2C2C2E] border border-black/[0.07] dark:border-white/[0.08] rounded-[18px] p-6 sm:p-8 space-y-6 shadow-[0_1px_4px_rgba(0,0,0,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.06] dark:border-white/[0.08] pb-5">
            <div>
              <h2 className="text-2xl font-bold tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                {translation === 'bilingual'
                  ? `${selectedBook.name} ${selectedChapter} · ${selectedBook.edeName} ${selectedChapter}`
                  : `${activeBookName} ${selectedChapter}`}
              </h2>
              <p className="mt-1 text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                {getTranslationLabel(translation)} · Bấm để chiếu · Bôi đen bất kỳ đoạn nào để sao chép
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleProjectSelection}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-[9px] bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Chiếu {selectionLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const ranges =
                    rangeStart !== null
                      ? [
                          {
                            start: Math.min(rangeStart, rangeEnd ?? rangeStart),
                            end: Math.max(rangeStart, rangeEnd ?? rangeStart),
                          },
                        ]
                      : [];
                  onAddToQueue({
                    bookNr: selectedBook.nr,
                    bookName: selectedBook.name,
                    edeBookName: selectedBook.edeName,
                    chapter: selectedChapter,
                    ranges,
                    isWholeChapter: ranges.length === 0,
                    canonicalLabel: selectionCanonicalVi,
                    edeCanonicalLabel: selectionCanonicalEde,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[9px] border border-black/[0.1] dark:border-white/[0.14] bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.03] dark:hover:bg-[#48484A] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ListPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thêm hàng đợi</span>
              </button>
            </div>
          </div>

          {/* Chapter Picker */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
              Chọn chương
            </span>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: selectedBook.chapters }, (_, i) => i + 1).map(
                (ch) => {
                  const active = ch === selectedChapter;
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => {
                        setSelectedChapter(ch);
                        setRangeStart(null);
                        setRangeEnd(null);
                      }}
                      className={`w-9 h-8 text-xs font-mono tabular-nums rounded-[8px] transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF] font-semibold'
                          : 'bg-black/[0.045] dark:bg-white/[0.08] text-[#1D1D1F] dark:text-[#E5E5EA] hover:bg-black/[0.09] dark:hover:bg-white/[0.14]'
                      }`}
                    >
                      {ch}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Verse List */}
          {loading ? (
            <div className="space-y-3 pt-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-5 rounded-md bg-black/[0.06] dark:bg-white/[0.08] animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <p role="alert" className="text-sm text-[#FF3B30] dark:text-[#FF453A] py-6">
              {error}
            </p>
          ) : (
            <ol className="space-y-1 pt-2">
              {verses.map((v) => {
                const inRange =
                  rangeStart !== null &&
                  v.verse >= Math.min(rangeStart, rangeEnd ?? rangeStart) &&
                  v.verse <= Math.max(rangeStart, rangeEnd ?? rangeStart);
                const isCopied = copiedVerse === v.verse;
                return (
                  <li
                    key={v.verse}
                    className={`group w-full px-3 py-2.5 rounded-[10px] transition-colors duration-150 flex items-start gap-3 ${
                      inRange
                        ? 'bg-[#007AFF]/[0.09] dark:bg-[#0A84FF]/[0.18] text-[#1D1D1F] dark:text-white'
                        : 'hover:bg-black/[0.035] dark:hover:bg-white/[0.06] text-[#1D1D1F] dark:text-[#E5E5EA]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleVerseClick(v.verse)}
                      aria-label={`Chiếu ${activeBookName} ${selectedChapter}:${v.verse}`}
                      title={`Chiếu ${activeBookName} ${selectedChapter}:${v.verse}`}
                      className="font-mono text-xs tabular-nums text-[#007AFF] dark:text-[#0A84FF] hover:underline pt-1 w-6 shrink-0 text-right cursor-pointer select-none"
                    >
                      {v.verse}
                    </button>
                    <div
                      data-copyable="true"
                      onClick={() => {
                        if (hasActiveTextSelection()) return;
                        handleVerseClick(v.verse);
                      }}
                      className="flex-1 min-w-0 space-y-1 select-text cursor-text"
                    >
                      <p className="font-serif text-[16px] leading-relaxed">
                        {v.text}
                      </p>
                      {v.secondaryText && (
                        <p className="font-serif italic text-[14.5px] leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                          {v.secondaryText}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCopyVerse(v);
                      }}
                      aria-label={`Sao chép ${activeBookName} ${selectedChapter}:${v.verse}`}
                      title={`Sao chép câu ${v.verse}`}
                      className={`shrink-0 mt-0.5 p-1.5 rounded-md transition-all cursor-pointer select-none ${
                        isCopied
                          ? 'opacity-100 text-[#007AFF] dark:text-[#64D2FF] bg-[#007AFF]/[0.12] dark:bg-[#0A84FF]/[0.20]'
                          : 'opacity-0 group-hover:opacity-100 focus:opacity-100 text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
