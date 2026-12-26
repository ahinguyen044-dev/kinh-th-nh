import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ListPlus, Presentation, Search } from 'lucide-react';
import { BIBLE_BOOKS } from '../data/books';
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
import { TranslationSwitch } from './TranslationSwitch';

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

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseBibleReference(searchInput);
    if (!parsed) {
      setSearchError(
        'Không nhận ra địa chỉ. Ví dụ: Phi-líp 4:13, Y-Yôhan 3:16, Châm-ngôn 3:5-6'
      );
      return;
    }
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
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-6 md:py-8 space-y-6">
      {/* Search bar + Translation selector */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <form onSubmit={handleSearch} className="w-full max-w-2xl space-y-2">
          <label
            htmlFor="bible-explorer-search"
            className="block font-serif text-xl font-semibold text-[#1C1D20] dark:text-[#F4F1EA]"
          >
            Tra cứu toàn bộ Kinh Thánh (66 sách)
          </label>
          <div className="flex items-center gap-2 rounded-lg border border-[#D8D4C9] dark:border-[#242C3B] bg-white dark:bg-[#141922] px-4 py-2.5">
            <Search className="w-4 h-4 text-[#7D828C] shrink-0" aria-hidden="true" />
            <input
              id="bible-explorer-search"
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (searchError) setSearchError('');
              }}
              placeholder="VD: Y-Yôhan 3:16, Châm-ngôn 3:5-6, Rm 8:28"
              className="flex-1 min-w-0 bg-transparent text-sm text-[#1C1D20] dark:text-[#F4F1EA] placeholder:text-[#8E929B] outline-none"
            />
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-medium rounded-md bg-[#1C1D20] text-[#F7F6F2] hover:bg-[#31333A] dark:bg-[#D4AE58] dark:text-[#0D1016] dark:hover:bg-[#E0BE70] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Chiếu ngay
            </button>
          </div>
          {searchError && (
            <p role="alert" className="text-xs text-[#B42318] dark:text-[#F97066]">
              {searchError}
            </p>
          )}
        </form>

        <div className="w-full sm:w-auto sm:min-w-[240px]">
          <TranslationSwitch value={translation} onChange={onChangeTranslation} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-8 items-start">
        {/* Books sidebar */}
        <aside className="space-y-4">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#161B25]">
            <button
              type="button"
              onClick={() => setTestament('OT')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                testament === 'OT'
                  ? 'bg-white dark:bg-[#232B3A] text-[#1C1D20] dark:text-[#F4F1EA] shadow-xs'
                  : 'text-[#62666D] dark:text-[#98A0AE] hover:text-[#1C1D20] dark:hover:text-[#F4F1EA]'
              }`}
            >
              Cựu Ước (39)
            </button>
            <button
              type="button"
              onClick={() => setTestament('NT')}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                testament === 'NT'
                  ? 'bg-white dark:bg-[#232B3A] text-[#1C1D20] dark:text-[#F4F1EA] shadow-xs'
                  : 'text-[#62666D] dark:text-[#98A0AE] hover:text-[#1C1D20] dark:hover:text-[#F4F1EA]'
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
                  className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-md transition-colors cursor-pointer text-left ${
                    selected
                      ? 'bg-[#EAE6DC] dark:bg-[#1B2331] font-medium text-[#1C1D20] dark:text-[#F4F1EA]'
                      : 'text-[#4A4E57] dark:text-[#A9B1BE] hover:bg-[#EFECE4] dark:hover:bg-[#151A24]'
                  }`}
                >
                  <span className="truncate">
                    {translation === 'ede'
                      ? book.edeName
                      : translation === 'bilingual'
                        ? `${book.name} · ${book.edeName}`
                        : book.name}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#888C96] shrink-0 ml-2">
                    {book.chapters}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Chapter & Verses Reader */}
        <section className="min-w-0 bg-[#FDFCF9] dark:bg-[#12161F] border border-[#E5E2D9] dark:border-[#1E2430] rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#ECE8DE] dark:border-[#1E2430] pb-5">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#1C1D20] dark:text-[#F4F1EA]">
                {translation === 'bilingual'
                  ? `${selectedBook.name} ${selectedChapter} · ${selectedBook.edeName} ${selectedChapter}`
                  : `${activeBookName} ${selectedChapter}`}
              </h2>
              <p className="mt-1 text-xs text-[#62666D] dark:text-[#98A0AE]">
                {getTranslationLabel(translation)} · Bấm vào bất kỳ câu nào để chiếu toàn màn hình
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleProjectSelection}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#1C1D20] text-[#F7F6F2] hover:bg-[#31333A] dark:bg-[#D4AE58] dark:text-[#0D1016] dark:hover:bg-[#E0BE70] transition-colors cursor-pointer whitespace-nowrap"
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
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#D8D4C9] dark:border-[#242C3B] text-[#3E424A] dark:text-[#C8CFD9] hover:bg-[#EFECE4] dark:hover:bg-[#1A212E] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ListPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thêm hàng đợi</span>
              </button>
            </div>
          </div>

          {/* Chapter Picker */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-[#62666D] dark:text-[#98A0AE]">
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
                      className={`w-9 h-8 text-xs font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#9A7422] text-white dark:bg-[#D4AE58] dark:text-[#0D1016] font-medium'
                          : 'bg-[#F1EFE9] dark:bg-[#181E29] text-[#4A4E57] dark:text-[#B8C0CC] hover:bg-[#E4E0D5] dark:hover:bg-[#222B3B]'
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
                  className="h-5 rounded bg-[#EAE6DC] dark:bg-[#1A212E] animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <p role="alert" className="text-sm text-[#B42318] dark:text-[#F97066] py-6">
              {error}
            </p>
          ) : (
            <ol className="space-y-1.5 pt-2">
              {verses.map((v) => {
                const inRange =
                  rangeStart !== null &&
                  v.verse >= Math.min(rangeStart, rangeEnd ?? rangeStart) &&
                  v.verse <= Math.max(rangeStart, rangeEnd ?? rangeStart);
                return (
                  <li key={v.verse}>
                    <button
                      type="button"
                      onClick={() => handleVerseClick(v.verse)}
                      aria-label={`Chiếu ${activeBookName} ${selectedChapter}:${v.verse}`}
                      className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors duration-150 cursor-pointer flex items-start gap-3 ${
                        inRange
                          ? 'bg-[#9A7422]/12 dark:bg-[#D4AE58]/14 text-[#1C1D20] dark:text-[#F4F1EA]'
                          : 'hover:bg-[#F1EFE9] dark:hover:bg-[#181E29] text-[#2F3238] dark:text-[#D7DCE4]'
                      }`}
                    >
                      <span className="font-mono text-xs tabular-nums text-[#8C6719] dark:text-[#DFBE6F] pt-1 w-6 shrink-0 text-right">
                        {v.verse}
                      </span>
                      <span className="flex-1 min-w-0 space-y-1">
                        <span className="block font-serif text-[16px] leading-relaxed">
                          {v.text}
                        </span>
                        {v.secondaryText && (
                          <span className="block font-serif italic text-[14.5px] leading-relaxed text-[#5E626B] dark:text-[#AEB6C4]">
                            {v.secondaryText}
                          </span>
                        )}
                      </span>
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
