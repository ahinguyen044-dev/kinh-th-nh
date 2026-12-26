import { useCallback, useEffect, useState } from 'react';
import { BibleExplorer } from './components/BibleExplorer';
import { DeckPresenter } from './components/DeckPresenter';
import { HymnBulkImportModal } from './components/HymnBulkImportModal';
import { HymnEditorModal } from './components/HymnEditorModal';
import { HymnLibrary } from './components/HymnLibrary';
import { PptxImportModal } from './components/PptxImportModal';
import { ProjectionScreen } from './components/ProjectionScreen';
import { QueuePanel } from './components/QueuePanel';
import { SermonEditorModal } from './components/SermonEditorModal';
import { SermonStudio } from './components/SermonStudio';
import { ThemeStudio } from './components/ThemeStudio';
import { TopBar } from './components/TopBar';
import type {
  BackdropId,
  BibleTranslation,
  Hymn,
  HymnCategory,
  HymnLanguage,
  NavTab,
  ParsedReference,
  ProjectionSettings,
  QueueItem,
  ResolvedPassage,
  Sermon,
  SlideStyle,
  WorkspaceTheme,
} from './types/bible';
import { resolvePassage } from './utils/bibleApi';
import {
  extractBibleReferences,
  extractUniqueReferencesFromSermon,
  parseBibleReference,
} from './utils/bibleParser';
import {
  collectSlideMediaIds,
  deleteMediaBlobs,
  processAndSaveImageFile,
} from './utils/mediaStore';
import { useCustomBackdrops } from './context/CustomBackdropContext';
import {
  buildBackupPayload,
  downloadBackupFile,
  parseBackupPayload,
} from './utils/backup';
import { hymnToSermonDeck } from './utils/hymns';
import { richTextToPlainText } from './utils/richText';
import { clampFontScale } from './utils/slideStyles';
import {
  loadBibleTranslation,
  loadHymns,
  loadProjectionSettings,
  loadQueue,
  loadSermons,
  loadWorkspaceTheme,
  recordDeletedHymnId,
  saveBibleTranslation,
  saveHymns,
  saveProjectionSettings,
  saveQueue,
  saveSermons,
  saveWorkspaceTheme,
} from './utils/storage';

export default function App() {
  const { customBackdrops, mergeExternalBackdrops } = useCustomBackdrops();
  const [activeTab, setActiveTab] = useState<NavTab>('sermons');
  const [sermons, setSermons] = useState<Sermon[]>(() => loadSermons());
  const [activeSermonId, setActiveSermonId] = useState<string>(
    () => loadSermons()[0]?.id ?? ''
  );
  const [hymns, setHymns] = useState<Hymn[]>(() => loadHymns());
  const [queue, setQueue] = useState<QueueItem[]>(() => loadQueue());
  const [settings, setSettings] = useState<ProjectionSettings>(() =>
    loadProjectionSettings()
  );
  const [workspaceTheme, setWorkspaceTheme] = useState<WorkspaceTheme>(() =>
    loadWorkspaceTheme()
  );
  const [translation, setTranslation] = useState<BibleTranslation>(() =>
    loadBibleTranslation()
  );

  // Sermon Editor, Hymn Editor & PowerPoint Import modals
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSermon, setEditingSermon] = useState<Sermon | null>(null);
  const [hymnEditorOpen, setHymnEditorOpen] = useState(false);
  const [hymnBulkImportOpen, setHymnBulkImportOpen] = useState(false);
  const [editingHymn, setEditingHymn] = useState<Hymn | null>(null);
  const [pptxImportOpen, setPptxImportOpen] = useState(false);

  // Full-screen PowerPoint / Hymn Deck Presenter state
  const [deckOpen, setDeckOpen] = useState(false);
  const [deckSlideIndex, setDeckSlideIndex] = useState(0);
  const [deckSermonId, setDeckSermonId] = useState<string | null>(null);
  const [ephemeralDeck, setEphemeralDeck] = useState<Sermon | null>(null);

  // Full-screen Projection state
  const [projectionOpen, setProjectionOpen] = useState(false);
  const [projectionLoading, setProjectionLoading] = useState(false);
  const [projectionError, setProjectionError] = useState<string | null>(null);
  const [projectedPassage, setProjectedPassage] =
    useState<ResolvedPassage | null>(null);
  const [requestedLabel, setRequestedLabel] = useState('');
  const [projectionContextRefs, setProjectionContextRefs] = useState<
    ParsedReference[]
  >([]);

  // Subtle transient toast feedback for queue actions
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Sync dual-theme `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (workspaceTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveWorkspaceTheme(workspaceTheme);
  }, [workspaceTheme]);

  // Persist user data
  useEffect(() => {
    saveSermons(sermons);
  }, [sermons]);

  useEffect(() => {
    saveHymns(hymns);
  }, [hymns]);

  useEffect(() => {
    saveQueue(queue);
  }, [queue]);

  useEffect(() => {
    saveProjectionSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveBibleTranslation(translation);
  }, [translation]);

  const openProjectionForRef = useCallback(
    async (
      ref: ParsedReference,
      contextRefs?: ParsedReference[],
      translationOverride?: BibleTranslation
    ) => {
      const activeTranslation = translationOverride ?? translation;
      setRequestedLabel(
        activeTranslation === 'ede' ? ref.edeCanonicalLabel : ref.canonicalLabel
      );
      setProjectionOpen(true);
      setProjectionLoading(true);
      setProjectionError(null);
      if (contextRefs) {
        setProjectionContextRefs(contextRefs);
      }

      try {
        const resolved = await resolvePassage(ref, activeTranslation);
        setProjectedPassage(resolved);
      } catch (err) {
        setProjectedPassage(null);
        setProjectionError(
          err instanceof Error
            ? err.message
            : 'Không thể tải câu Kinh Thánh này.'
        );
      } finally {
        setProjectionLoading(false);
      }
    },
    [translation]
  );

  const handleChangeTranslation = useCallback(
    (next: BibleTranslation) => {
      setTranslation(next);
      if (projectionOpen && projectedPassage) {
        void openProjectionForRef(
          projectedPassage.reference,
          projectionContextRefs,
          next
        );
      }
    },
    [projectionOpen, projectedPassage, projectionContextRefs, openProjectionForRef]
  );

  const handleProjectNow = useCallback(() => {
    const activeSermon = sermons.find((s) => s.id === activeSermonId) ?? sermons[0];
    if (activeSermon) {
      const refs = extractUniqueReferencesFromSermon(
        `${activeSermon.content}\n${activeSermon.mainReference}`
      );
      const primary =
        parseBibleReference(activeSermon.mainReference) ??
        refs[0] ??
        parseBibleReference('Giăng 3:16');
      if (primary) {
        void openProjectionForRef(primary, refs);
        return;
      }
    }
    const fallback = parseBibleReference('Giăng 3:16');
    if (fallback) {
      void openProjectionForRef(fallback, []);
    }
  }, [sermons, activeSermonId, openProjectionForRef]);

  const handleExpandWholeChapter = useCallback(() => {
    if (!projectedPassage) return;
    const { bookNr, bookName, edeBookName, chapter } = projectedPassage.reference;
    const wholeRef: ParsedReference = {
      bookNr,
      bookName,
      edeBookName,
      chapter,
      ranges: [],
      isWholeChapter: true,
      canonicalLabel: `${bookName} ${chapter}`,
      edeCanonicalLabel: `${edeBookName} ${chapter}`,
    };
    void openProjectionForRef(wholeRef, projectionContextRefs);
  }, [projectedPassage, openProjectionForRef, projectionContextRefs]);

  const handleSaveSermon = useCallback(
    (data: {
      id?: string;
      title: string;
      speaker: string;
      date: string;
      mainReference: string;
      summary: string;
      content: string;
    }) => {
      if (data.id) {
        setSermons((prev) =>
          prev.map((s) =>
            s.id === data.id
              ? { ...s, ...data, id: s.id, updatedAt: Date.now() }
              : s
          )
        );
        showToast('Đã lưu thay đổi bài giảng.');
      } else {
        const newId = `sermon-${Date.now()}`;
        const created: Sermon = {
          id: newId,
          title: data.title,
          speaker: data.speaker,
          date: data.date,
          mainReference: data.mainReference,
          summary: data.summary,
          content: data.content,
          updatedAt: Date.now(),
        };
        setSermons((prev) => [created, ...prev]);
        setActiveSermonId(newId);
        setActiveTab('sermons');
        showToast('Đã tạo bài giảng mới.');
      }
    },
    [showToast]
  );

  const handleImportPptx = useCallback(
    (imported: Sermon) => {
      setSermons((prev) => [imported, ...prev]);
      setActiveSermonId(imported.id);
      setActiveTab('sermons');
      const count = imported.slides?.length ?? 0;
      showToast(`Đã nhập ${count} trang chiếu từ ${imported.sourceFileName ?? 'PowerPoint'}.`);
    },
    [showToast]
  );

  const handlePresentDeck = useCallback((sermon: Sermon, startIndex = 0) => {
    setEphemeralDeck(null);
    setDeckSermonId(sermon.id);
    setDeckSlideIndex(startIndex);
    setProjectionOpen(false);
    setDeckOpen(true);
  }, []);

  const handlePresentHymn = useCallback((hymn: Hymn, startIndex = 0) => {
    const deck = hymnToSermonDeck(hymn);
    setDeckSermonId(null);
    setEphemeralDeck(deck);
    setDeckSlideIndex(startIndex);
    setProjectionOpen(false);
    setDeckOpen(true);
  }, []);

  const handleSaveHymn = useCallback(
    (data: {
      id?: string;
      number?: string;
      title: string;
      subtitle?: string;
      language: HymnLanguage;
      category: HymnCategory;
      author?: string;
      scriptureRef?: string;
      sections: Hymn['sections'];
      defaultBackdropId?: BackdropId;
    }) => {
      if (data.id) {
        setHymns((prev) =>
          prev.map((h) =>
            h.id === data.id ? { ...h, ...data, id: h.id, updatedAt: Date.now() } : h
          )
        );
        showToast('Đã lưu thay đổi bài Thánh ca.');
      } else {
        const created: Hymn = {
          ...data,
          id: `hymn-${Date.now()}`,
          updatedAt: Date.now(),
        };
        setHymns((prev) => [created, ...prev]);
        showToast('Đã thêm bài Thánh ca mới.');
      }
    },
    [showToast]
  );

  const handleBulkImportHymns = useCallback(
    (imported: Hymn[]) => {
      setHymns((prev) => [...imported, ...prev]);
      showToast(`Đã nhập ${imported.length} bài Thánh ca.`);
    },
    [showToast]
  );

  const handleDeleteHymn = useCallback(
    (id: string) => {
      recordDeletedHymnId(id);
      setHymns((prev) => prev.filter((h) => h.id !== id));
      showToast('Đã xóa bài Thánh ca.');
    },
    [showToast]
  );

  const handleChangeHymnBackdrop = useCallback(
    (id: string, backdropId: BackdropId) => {
      setHymns((prev) =>
        prev.map((h) =>
          h.id === id ? { ...h, defaultBackdropId: backdropId, updatedAt: Date.now() } : h
        )
      );
    },
    []
  );

  const handleUpdateSlideStyle = useCallback(
    (sermonId: string, slideIndex: number, patch: Partial<SlideStyle>) => {
      const updateStyle = (s: Sermon): Sermon => {
        if (!s.slides) return s;
        return {
          ...s,
          slides: s.slides.map((sl) => {
            if (sl.index !== slideIndex) return sl;
            const merged: SlideStyle = { ...(sl.style ?? {}), ...patch };
            // Strip keys explicitly set to undefined so localStorage stays tidy
            for (const k of Object.keys(merged) as Array<keyof SlideStyle>) {
              if (merged[k] === undefined) {
                delete merged[k];
              }
            }
            return {
              ...sl,
              style: Object.keys(merged).length > 0 ? merged : undefined,
            };
          }),
          updatedAt: Date.now(),
        };
      };
      setEphemeralDeck((prev) =>
        prev && prev.id === sermonId ? updateStyle(prev) : prev
      );
      setSermons((prev) =>
        prev.map((s) => (s.id === sermonId ? updateStyle(s) : s))
      );
    },
    []
  );

  const handleApplySlideStyleAll = useCallback(
    (sermonId: string, style: SlideStyle) => {
      const cleaned: SlideStyle = { ...style };
      for (const k of Object.keys(cleaned) as Array<keyof SlideStyle>) {
        if (cleaned[k] === undefined) {
          delete cleaned[k];
        }
      }
      setSermons((prev) =>
        prev.map((s) => {
          if (s.id !== sermonId || !s.slides) return s;
          return {
            ...s,
            slides: s.slides.map((sl) => ({
              ...sl,
              style: Object.keys(cleaned).length > 0 ? { ...cleaned } : undefined,
            })),
            updatedAt: Date.now(),
          };
        })
      );
      showToast('Đã áp dụng định dạng cho tất cả trang chiếu.');
    },
    [showToast]
  );

  const handleResetSlideStyle = useCallback(
    (sermonId: string, slideIndex: number) => {
      setSermons((prev) =>
        prev.map((s) => {
          if (s.id !== sermonId || !s.slides) return s;
          return {
            ...s,
            slides: s.slides.map((sl) =>
              sl.index === slideIndex ? { ...sl, style: undefined } : sl
            ),
            updatedAt: Date.now(),
          };
        })
      );
      showToast(`Đã đặt lại định dạng trang ${slideIndex}.`);
    },
    [showToast]
  );

  const handleUpdateSlideContent = useCallback(
    (
      sermonId: string,
      slideIndex: number,
      patch: { title?: string; body?: string[]; notes?: string }
    ) => {
      const updateOneDeck = (s: Sermon): Sermon => {
        if (!s.slides) return s;
        const nextSlides = s.slides.map((sl) => {
          if (sl.index !== slideIndex) return sl;
          const title = patch.title !== undefined ? patch.title : sl.title;
          const body = patch.body !== undefined ? patch.body : sl.body;
          const notes =
            patch.notes !== undefined ? patch.notes || undefined : sl.notes;
          const combined = [
            richTextToPlainText(title),
            ...body.map((b) => richTextToPlainText(b)),
            richTextToPlainText(notes ?? ''),
          ]
            .filter(Boolean)
            .join('\n');
          const seen = new Set<string>();
          const references: string[] = [];
          for (const span of extractBibleReferences(combined)) {
            const label = span.parsed.canonicalLabel;
            if (!seen.has(label)) {
              seen.add(label);
              references.push(label);
            }
          }
          return { ...sl, title, body, notes, references };
        });
        return { ...s, slides: nextSlides, updatedAt: Date.now() };
      };

      setEphemeralDeck((prev) =>
        prev && prev.id === sermonId ? updateOneDeck(prev) : prev
      );
      setSermons((prev) =>
        prev.map((s) => (s.id === sermonId ? updateOneDeck(s) : s))
      );
    },
    []
  );

  const handleAddSlideAfter = useCallback(
    (sermonId: string, slideIndex: number) => {
      setSermons((prev) =>
        prev.map((s) => {
          if (s.id !== sermonId || !s.slides) return s;
          const pos = s.slides.findIndex((sl) => sl.index === slideIndex);
          const source = pos >= 0 ? s.slides[pos] : s.slides[s.slides.length - 1];
          const newSlide = {
            index: 0,
            title: 'Trang mới',
            body: ['Nhập nội dung hoặc địa chỉ Kinh Thánh tại đây...'],
            references: [],
            style: source?.style ? { ...source.style } : undefined,
          };
          const copy = [...s.slides];
          copy.splice(pos >= 0 ? pos + 1 : copy.length, 0, newSlide);
          const reindexed = copy.map((sl, i) => ({ ...sl, index: i + 1 }));
          return { ...s, slides: reindexed, updatedAt: Date.now() };
        })
      );
      showToast('Đã thêm trang chiếu mới.');
    },
    [showToast]
  );

  const handleDuplicateSlide = useCallback(
    (sermonId: string, slideIndex: number) => {
      setSermons((prev) =>
        prev.map((s) => {
          if (s.id !== sermonId || !s.slides) return s;
          const pos = s.slides.findIndex((sl) => sl.index === slideIndex);
          if (pos < 0) return s;
          const source = s.slides[pos];
          const dup = {
            ...source,
            body: [...source.body],
            references: [...source.references],
            style: source.style ? { ...source.style } : undefined,
          };
          const copy = [...s.slides];
          copy.splice(pos + 1, 0, dup);
          const reindexed = copy.map((sl, i) => ({ ...sl, index: i + 1 }));
          return { ...s, slides: reindexed, updatedAt: Date.now() };
        })
      );
      showToast(`Đã nhân bản trang ${slideIndex}.`);
    },
    [showToast]
  );

  const handleDeleteSlide = useCallback(
    (sermonId: string, slideIndex: number) => {
      setSermons((prev) =>
        prev.map((s) => {
          if (s.id !== sermonId || !s.slides || s.slides.length <= 1) return s;
          const filtered = s.slides.filter((sl) => sl.index !== slideIndex);
          const reindexed = filtered.map((sl, i) => ({ ...sl, index: i + 1 }));
          return { ...s, slides: reindexed, updatedAt: Date.now() };
        })
      );
      showToast(`Đã xóa trang ${slideIndex}.`);
    },
    [showToast]
  );

  const handleMoveSlide = useCallback(
    (sermonId: string, slideIndex: number, direction: -1 | 1) => {
      setSermons((prev) =>
        prev.map((s) => {
          if (s.id !== sermonId || !s.slides) return s;
          const pos = s.slides.findIndex((sl) => sl.index === slideIndex);
          const target = pos + direction;
          if (pos < 0 || target < 0 || target >= s.slides.length) return s;
          const copy = [...s.slides];
          const [moved] = copy.splice(pos, 1);
          copy.splice(target, 0, moved);
          const reindexed = copy.map((sl, i) => ({ ...sl, index: i + 1 }));
          return { ...s, slides: reindexed, updatedAt: Date.now() };
        })
      );
    },
    []
  );

  const handleReplaceSlideBackground = useCallback(
    async (sermonId: string, slideIndex: number, file: File) => {
      const newMediaId = await processAndSaveImageFile(file);
      setSermons((prev) =>
        prev.map((s) => {
          if (s.id !== sermonId || !s.slides) return s;
          const nextSlides = s.slides.map((sl) => {
            if (sl.index !== slideIndex) return sl;
            const merged: SlideStyle = {
              ...(sl.style ?? {}),
              backgroundMediaId: newMediaId,
              backgroundScrim: sl.style?.backgroundScrim ?? 20,
            };
            delete merged.backgroundGradient;
            delete merged.backgroundUrl;
            return { ...sl, style: merged };
          });
          const nextRefs = [
            ...(s.mediaRefs ?? []),
            { id: newMediaId, label: file.name || 'Ảnh tải lên' },
          ];
          return {
            ...s,
            slides: nextSlides,
            mediaRefs: nextRefs,
            updatedAt: Date.now(),
          };
        })
      );
      showToast(`Đã cập nhật hình nền cho trang ${slideIndex}.`);
    },
    [showToast]
  );

  const handleRemoveSlideBackground = useCallback(
    (sermonId: string, slideIndex: number) => {
      handleUpdateSlideStyle(sermonId, slideIndex, {
        backgroundMediaId: undefined,
        backgroundUrl: undefined,
        backgroundGradient: undefined,
        backgroundColor: undefined,
        backgroundScrim: undefined,
      });
    },
    [handleUpdateSlideStyle]
  );

  const handleDeleteSermon = useCallback(
    (id: string) => {
      setSermons((prev) => {
        const target = prev.find((s) => s.id === id);
        const next = prev.filter((s) => s.id !== id);
        if (target?.slides || target?.mediaRefs) {
          const orphanIds = new Set<string>(collectSlideMediaIds(target.slides));
          for (const m of target.mediaRefs ?? []) {
            orphanIds.add(m.id);
          }
          const stillUsed = new Set<string>();
          for (const s of next) {
            for (const mid of collectSlideMediaIds(s.slides)) {
              stillUsed.add(mid);
            }
            for (const m of s.mediaRefs ?? []) {
              stillUsed.add(m.id);
            }
          }
          const toDelete = Array.from(orphanIds).filter((mid) => !stillUsed.has(mid));
          if (toDelete.length > 0) {
            void deleteMediaBlobs(toDelete);
          }
        }
        if (activeSermonId === id) {
          setActiveSermonId(next[0]?.id ?? '');
        }
        if (deckSermonId === id) {
          setDeckOpen(false);
          setDeckSermonId(null);
        }
        return next;
      });
      showToast('Đã xóa bài giảng.');
    },
    [activeSermonId, deckSermonId, showToast]
  );

  const handleAddToQueue = useCallback(
    (ref: ParsedReference, note?: string) => {
      setQueue((prev) => [
        ...prev,
        {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          reference: ref.canonicalLabel,
          note,
        },
      ]);
      showToast(`Đã thêm ${ref.canonicalLabel} vào danh sách chiếu.`);
    },
    [showToast]
  );

  const handleMoveQueueItem = useCallback((index: number, direction: -1 | 1) => {
    setQueue((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }, []);

  const handleRemoveQueueItem = useCallback((id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleUpdateSettings = useCallback(
    (patch: Partial<ProjectionSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleExportBackup = useCallback(() => {
    const payload = buildBackupPayload({
      sermons,
      hymns,
      queue,
      settings,
      customBackdrops,
    });
    downloadBackupFile(payload);
    showToast('Đã tải xuống file sao lưu (.json).');
  }, [sermons, hymns, queue, settings, customBackdrops, showToast]);

  const handleImportBackup = useCallback(
    async (file: File) => {
      const text = await file.text();
      const payload = parseBackupPayload(text);
      if (payload.sermons.length > 0) {
        setSermons(payload.sermons);
        setActiveSermonId(payload.sermons[0].id);
      }
      if (payload.hymns.length > 0) {
        setHymns(payload.hymns);
      }
      setQueue(payload.queue);
      if (payload.settings) {
        setSettings((prev) => ({
          ...prev,
          ...payload.settings,
          fontScale: clampFontScale(payload.settings?.fontScale ?? prev.fontScale),
        }));
      }
      const addedUrls = mergeExternalBackdrops(payload.externalBackdrops);
      showToast(
        `Đã khôi phục ${payload.sermons.length} bài giảng, ${payload.hymns.length} Thánh ca${
          addedUrls > 0 ? `, ${addedUrls} ảnh URL` : ''
        }.`
      );
    },
    [mergeExternalBackdrops, showToast]
  );

  const backupStats = {
    sermonsCount: sermons.length,
    hymnsCount: hymns.length,
    queueCount: queue.length,
    externalUrlsCount: customBackdrops.filter((b) => b.source === 'url').length,
  };

  const activeProjectionLabel = projectionOpen
    ? projectedPassage?.reference.canonicalLabel ?? requestedLabel
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2] dark:bg-[#0D1016] text-[#1C1D20] dark:text-[#F1EFE9]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onProjectNow={handleProjectNow}
        backupStats={backupStats}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
      />

      <main className="flex-1">
        {activeTab === 'sermons' && (
          <SermonStudio
            sermons={sermons}
            activeSermonId={activeSermonId}
            activeProjectionLabel={activeProjectionLabel}
            workspaceTheme={workspaceTheme}
            translation={translation}
            onChangeTranslation={handleChangeTranslation}
            onToggleTheme={() =>
              setWorkspaceTheme((t) => (t === 'dark' ? 'light' : 'dark'))
            }
            onSelectSermon={setActiveSermonId}
            onNewSermon={() => {
              setEditingSermon(null);
              setEditorOpen(true);
            }}
            onImportPptx={() => setPptxImportOpen(true)}
            onPresentDeck={handlePresentDeck}
            onUpdateSlideStyle={handleUpdateSlideStyle}
            onUpdateSlideContent={handleUpdateSlideContent}
            onAddSlideAfter={handleAddSlideAfter}
            onDuplicateSlide={handleDuplicateSlide}
            onDeleteSlide={handleDeleteSlide}
            onMoveSlide={handleMoveSlide}
            onApplySlideStyleAll={handleApplySlideStyleAll}
            onResetSlideStyle={handleResetSlideStyle}
            onReplaceSlideBackground={handleReplaceSlideBackground}
            onRemoveSlideBackground={handleRemoveSlideBackground}
            onEditSermon={(sermon) => {
              setEditingSermon(sermon);
              setEditorOpen(true);
            }}
            onDeleteSermon={handleDeleteSermon}
            onProjectReference={(ref, ctx) => void openProjectionForRef(ref, ctx)}
            onAddToQueue={(ref) => handleAddToQueue(ref)}
          />
        )}

        {activeTab === 'bible' && (
          <BibleExplorer
            translation={translation}
            onChangeTranslation={handleChangeTranslation}
            onProjectReference={(ref, ctx) => void openProjectionForRef(ref, ctx)}
            onAddToQueue={(ref) => handleAddToQueue(ref)}
          />
        )}

        {activeTab === 'hymns' && (
          <HymnLibrary
            hymns={hymns}
            onNewHymn={() => {
              setEditingHymn(null);
              setHymnEditorOpen(true);
            }}
            onBulkImport={() => setHymnBulkImportOpen(true)}
            onEditHymn={(hymn) => {
              setEditingHymn(hymn);
              setHymnEditorOpen(true);
            }}
            onDeleteHymn={handleDeleteHymn}
            onChangeBackdrop={handleChangeHymnBackdrop}
            onPresentHymn={handlePresentHymn}
            onProjectReference={(ref) => void openProjectionForRef(ref, [])}
          />
        )}

        {activeTab === 'queue' && (
          <QueuePanel
            queue={queue}
            translation={translation}
            onAddItem={handleAddToQueue}
            onMoveItem={handleMoveQueueItem}
            onRemoveItem={handleRemoveQueueItem}
            onClearQueue={() => {
              setQueue([]);
              showToast('Đã xóa toàn bộ danh sách chiếu.');
            }}
            onProjectReference={(ref, ctx) => void openProjectionForRef(ref, ctx)}
          />
        )}

        {activeTab === 'theme' && (
          <ThemeStudio
            settings={settings}
            workspaceTheme={workspaceTheme}
            translation={translation}
            onChangeTranslation={handleChangeTranslation}
            onUpdateSettings={handleUpdateSettings}
            onToggleWorkspaceTheme={() =>
              setWorkspaceTheme((t) => (t === 'dark' ? 'light' : 'dark'))
            }
            onPreviewLive={() => {
              const jn = parseBibleReference('Giăng 3:16');
              if (jn) void openProjectionForRef(jn, []);
            }}
            onNotify={showToast}
          />
        )}
      </main>

      <SermonEditorModal
        open={editorOpen}
        initialSermon={editingSermon}
        onClose={() => setEditorOpen(false)}
        onSave={handleSaveSermon}
      />

      <HymnEditorModal
        open={hymnEditorOpen}
        initialHymn={editingHymn}
        onClose={() => setHymnEditorOpen(false)}
        onSave={handleSaveHymn}
      />

      <HymnBulkImportModal
        open={hymnBulkImportOpen}
        onClose={() => setHymnBulkImportOpen(false)}
        onImport={handleBulkImportHymns}
      />

      <PptxImportModal
        open={pptxImportOpen}
        translation={translation}
        onClose={() => setPptxImportOpen(false)}
        onImport={handleImportPptx}
      />

      {deckOpen && !projectionOpen && (() => {
        const deckSermon =
          ephemeralDeck ?? sermons.find((s) => s.id === deckSermonId);
        if (!deckSermon || !deckSermon.slides?.length) return null;
        const deckRefs = extractUniqueReferencesFromSermon(
          deckSermon.slides
            .map((sl) =>
              [
                richTextToPlainText(sl.title),
                ...sl.body.map((b) => richTextToPlainText(b)),
                richTextToPlainText(sl.notes ?? ''),
              ].join('\n')
            )
            .join('\n')
        );
        return (
          <DeckPresenter
            sermon={deckSermon}
            initialSlideIndex={deckSlideIndex}
            settings={settings}
            translation={translation}
            contextRefs={deckRefs}
            onChangeTranslation={handleChangeTranslation}
            onSlideIndexChange={setDeckSlideIndex}
            onProjectReference={(ref, ctx) => void openProjectionForRef(ref, ctx)}
            onUpdateSlideStyle={(slideIndex, patch) =>
              handleUpdateSlideStyle(deckSermon.id, slideIndex, patch)
            }
            onUpdateSlideContent={(slideIndex, patch) =>
              handleUpdateSlideContent(deckSermon.id, slideIndex, patch)
            }
            onAddSlideAfter={(slideIndex) =>
              handleAddSlideAfter(deckSermon.id, slideIndex)
            }
            onDuplicateSlide={(slideIndex) =>
              handleDuplicateSlide(deckSermon.id, slideIndex)
            }
            onDeleteSlide={(slideIndex) =>
              handleDeleteSlide(deckSermon.id, slideIndex)
            }
            onApplySlideStyleAll={(style) =>
              handleApplySlideStyleAll(deckSermon.id, style)
            }
            onResetSlideStyle={(slideIndex) =>
              handleResetSlideStyle(deckSermon.id, slideIndex)
            }
            onReplaceSlideBackground={(slideIndex, file) =>
              handleReplaceSlideBackground(deckSermon.id, slideIndex, file)
            }
            onRemoveSlideBackground={(slideIndex) =>
              handleRemoveSlideBackground(deckSermon.id, slideIndex)
            }
            onClose={() => {
              setDeckOpen(false);
              setEphemeralDeck(null);
            }}
          />
        );
      })()}

      {projectionOpen && (
        <ProjectionScreen
          passage={projectedPassage}
          loading={projectionLoading}
          error={projectionError}
          requestedLabel={requestedLabel}
          settings={settings}
          translation={translation}
          contextRefs={projectionContextRefs}
          currentRefLabel={projectedPassage?.reference.canonicalLabel ?? requestedLabel}
          backLabel={deckOpen ? `Quay lại trang ${deckSlideIndex + 1}` : undefined}
          onChangeTranslation={handleChangeTranslation}
          onUpdateSettings={handleUpdateSettings}
          onNavigateReference={(ref) => void openProjectionForRef(ref)}
          onExpandWholeChapter={handleExpandWholeChapter}
          onClose={() => setProjectionOpen(false)}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#1C1D20] text-[#F7F6F2] dark:bg-[#F4F1EA] dark:text-[#0D1016] shadow-xl animate-projection-in"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
