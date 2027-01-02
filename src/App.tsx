import { useCallback, useEffect, useState } from 'react';
import { BibleExplorer } from './components/BibleExplorer';
import { DeckPresenter } from './components/DeckPresenter';
import { DualScreenBar } from './components/DualScreenBar';
import { FolderWorkspace } from './components/FolderWorkspace';
import { HymnBulkImportModal } from './components/HymnBulkImportModal';
import { HymnEditorModal } from './components/HymnEditorModal';
import { HymnLibrary } from './components/HymnLibrary';
import { HandwritingScanModal } from './components/HandwritingScanModal';
import { PdfImportModal } from './components/PdfImportModal';
import { PptxImportModal } from './components/PptxImportModal';
import { ProjectionScreen } from './components/ProjectionScreen';
import { QueuePanel } from './components/QueuePanel';
import { SelectionCopyBar } from './components/SelectionCopyBar';
import { SermonEditorModal } from './components/SermonEditorModal';
import { SermonStudio } from './components/SermonStudio';
import { ThemeStudio } from './components/ThemeStudio';
import { QuizPresenter } from './components/QuizPresenter';
import { QuizStudio } from './components/QuizStudio';
import { TopBar } from './components/TopBar';
import { VideoLibrary } from './components/VideoLibrary';
import { VideoPresenter } from './components/VideoPresenter';
import { useDualScreenController } from './hooks/useDualScreenController';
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
  SermonFolder,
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
import { getBackdropById } from './data/backdrops';
import { exportHymnToPptx, exportSermonToPptx } from './utils/pptxExporter';
import { resolveEffectiveBrandTitle } from './utils/idleScreen';
import { richTextToPlainText } from './utils/richText';
import {
  findFolderForSermonDate,
  formatVietnameseSermonDate,
} from './utils/folderDateMatch';
import { clampFontScale } from './utils/slideStyles';
import {
  getWorkspaceThemeMeta,
  isDarkWorkspaceTheme,
  reorderSlides,
} from './utils/themes';
import {
  clearDirectoryHandle,
  loadDirectoryHandle,
  pickLocalDirectory,
  queryDirectoryPermission,
  readWorkspaceFromDirectory,
  saveDirectoryHandle,
  syncWorkspaceToDirectory,
} from './utils/localFolderStore';
import {
  loadBibleTranslation,
  loadFolders,
  loadHymns,
  loadProjectionSettings,
  loadQueue,
  loadSermons,
  loadWorkspaceTheme,
  recordDeletedHymnId,
  saveBibleTranslation,
  saveFolders,
  saveHymns,
  saveProjectionSettings,
  saveQueue,
  saveSermons,
  saveWorkspaceTheme,
} from './utils/storage';
import type { BibleQuiz, QuizLiveState } from './types/quiz';
import {
  createInitialQuizLiveState,
  loadQuizzes,
  mergeMissingSeedQuizzes,
  saveQuizzes,
} from './utils/quizLogic';
import {
  deleteStoredVideo,
  importVideoFile,
  listStoredVideos,
  updateStoredVideoTitle,
  type StoredVideoItem,
  type VideoFitMode,
} from './utils/videoStore';

export default function App() {
  const { customBackdrops, customMediaUrls, mergeExternalBackdrops } = useCustomBackdrops();
  const [activeTab, setActiveTab] = useState<NavTab>('sermons');
  const [folders, setFolders] = useState<SermonFolder[]>(() => loadFolders());
  const [sermons, setSermons] = useState<Sermon[]>(() => loadSermons());
  const [activeSermonId, setActiveSermonId] = useState<string>(
    () => loadSermons()[0]?.id ?? ''
  );
  // Real local folder sync state (File System Access API + persisted handle)
  const [localDirHandle, setLocalDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [localPermission, setLocalPermission] = useState<PermissionState | 'none'>('none');
  const [autoSaveLocal, setAutoSaveLocal] = useState(true);
  const [lastSavedLocalAt, setLastSavedLocalAt] = useState<number | null>(null);
  const [isSyncingLocal, setIsSyncingLocal] = useState(false);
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
  const [pdfImportOpen, setPdfImportOpen] = useState(false);
  const [handwritingScanOpen, setHandwritingScanOpen] = useState(false);

  // Full-screen PowerPoint / Hymn Deck Presenter state
  const [deckOpen, setDeckOpen] = useState(false);
  const [deckSlideIndex, setDeckSlideIndex] = useState(0);
  const [deckSermonId, setDeckSermonId] = useState<string | null>(null);
  const [ephemeralDeck, setEphemeralDeck] = useState<Sermon | null>(null);

  // Local Video Library & Direct Presenter state (IndexedDB persisted)
  const [videos, setVideos] = useState<StoredVideoItem[]>([]);
  const [videoPresenterOpen, setVideoPresenterOpen] = useState(false);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  // Bible Quiz & Window-Tile Mystery Reveal state (localStorage persisted)
  const [quizzes, setQuizzes] = useState<BibleQuiz[]>(() => loadQuizzes());
  const [activeQuizId, setActiveQuizId] = useState<string>(
    () => loadQuizzes()[0]?.id ?? ''
  );
  const [quizLiveState, setQuizLiveState] = useState<QuizLiveState>(() => {
    const first = loadQuizzes()[0];
    return first
      ? createInitialQuizLiveState(first)
      : {
          quizId: '',
          openedTileNumbers: [],
          activeTileNumber: null,
          activeTileAnswerRevealed: false,
          secretWordRevealed: false,
          showWordSlots: true,
          questionIndex: 0,
          revealedHintsCount: 0,
          questionAnswerRevealed: false,
          showScoreboard: false,
          teams: [
            { id: 'team-a', name: 'Đội 1', score: 0 },
            { id: 'team-b', name: 'Đội 2', score: 0 },
          ],
        };
  });
  const [quizPresenterOpen, setQuizPresenterOpen] = useState(false);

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

  const dualScreen = useDualScreenController({
    settings,
    translation,
    sermons,
    onNotify: showToast,
  });

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Sync data-theme attribute & `.dark` class on <html> for all 6 themes
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = workspaceTheme;
    if (isDarkWorkspaceTheme(workspaceTheme)) {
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
    saveFolders(folders);
  }, [folders]);

  // Restore saved local folder handle on app start across sessions
  useEffect(() => {
    let active = true;
    (async () => {
      const savedHandle = await loadDirectoryHandle();
      if (!active || !savedHandle) return;
      setLocalDirHandle(savedHandle);
      const perm = await queryDirectoryPermission(savedHandle, 'readwrite');
      if (active) setLocalPermission(perm);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Hydrate persisted video library metadata from IndexedDB
  useEffect(() => {
    let active = true;
    void listStoredVideos()
      .then((items) => {
        if (active) setVideos(items);
      })
      .catch(() => {
        // Ignore IndexedDB unavailability in restricted environments
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounced auto-save to the linked local computer folder when permission is granted
  useEffect(() => {
    if (!localDirHandle || !autoSaveLocal || localPermission !== 'granted') return;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          await syncWorkspaceToDirectory(localDirHandle, folders, sermons);
          setLastSavedLocalAt(Date.now());
        } catch {
          // Silent background failure; user can retry manually
        }
      })();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [localDirHandle, autoSaveLocal, localPermission, folders, sermons]);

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

  useEffect(() => {
    saveQuizzes(quizzes);
  }, [quizzes]);

  // Keep Screen 2 synced live whenever the host controls or edits the currently projected quiz
  useEffect(() => {
    if (
      !dualScreen.isConnected ||
      dualScreen.projectorState.payload.kind !== 'quiz'
    ) {
      return;
    }
    const targetQuiz = quizzes.find((q) => q.id === quizLiveState.quizId);
    if (!targetQuiz) return;
    if (dualScreen.projectorState.payload.quizId !== targetQuiz.id) return;
    dualScreen.projectQuiz(targetQuiz, quizLiveState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizLiveState, quizzes]);

  const openProjectionForRef = useCallback(
    async (
      ref: ParsedReference,
      contextRefs?: ParsedReference[],
      translationOverride?: BibleTranslation
    ) => {
      const activeTranslation = translationOverride ?? translation;
      const label =
        activeTranslation === 'ede' ? ref.edeCanonicalLabel : ref.canonicalLabel;
      setRequestedLabel(label);
      if (contextRefs) {
        setProjectionContextRefs(contextRefs);
      }

      if (dualScreen.shouldUseSecondScreen) {
        const openingNow = !dualScreen.isConnected;
        setProjectionOpen(false);
        setDeckOpen(false);
        if (openingNow) {
          dualScreen.clearProjector();
          dualScreen.ensureProjectorOpen();
        }
        try {
          const resolved = await resolvePassage(ref, activeTranslation);
          setProjectedPassage(resolved);
          dualScreen.projectBiblePassage(resolved, 0);
          showToast(
            openingNow
              ? `Đang mở màn 2 và chiếu: ${label}`
              : `Đang chiếu lên màn 2: ${label}`
          );
        } catch (err) {
          showToast(
            err instanceof Error
              ? err.message
              : 'Không thể tải câu Kinh Thánh này.'
          );
        }
        return;
      }

      setProjectionOpen(true);
      setProjectionLoading(true);
      setProjectionError(null);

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
    [translation, dualScreen, showToast]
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
        const now = Date.now();
        const newId = `sermon-${now}`;
        const matchedFolder = findFolderForSermonDate(folders, data.date, now);
        const created: Sermon = {
          id: newId,
          folderId: matchedFolder?.id,
          title: data.title,
          speaker: data.speaker,
          date: data.date,
          mainReference: data.mainReference,
          summary: data.summary,
          content: data.content,
          updatedAt: now,
        };
        setSermons((prev) => [created, ...prev]);
        setActiveSermonId(newId);
        setActiveTab('sermons');
        showToast(
          matchedFolder
            ? `Đã tạo bài giảng mới và thêm vào thư mục "${matchedFolder.name}".`
            : 'Đã tạo bài giảng mới.'
        );
      }
    },
    [folders, showToast]
  );

  const handleImportPptx = useCallback(
    (imported: Sermon) => {
      const matchedFolder = imported.folderId
        ? undefined
        : findFolderForSermonDate(folders, imported.date, Date.now());
      const finalSermon: Sermon = matchedFolder
        ? { ...imported, folderId: matchedFolder.id }
        : imported;
      setSermons((prev) => [finalSermon, ...prev]);
      setActiveSermonId(finalSermon.id);
      setActiveTab('sermons');
      const count = finalSermon.slides?.length ?? 0;
      showToast(
        matchedFolder
          ? `Đã nhập ${count} trang chiếu từ ${finalSermon.sourceFileName ?? 'PowerPoint'} vào thư mục "${matchedFolder.name}".`
          : `Đã nhập ${count} trang chiếu từ ${finalSermon.sourceFileName ?? 'PowerPoint'}.`
      );
    },
    [folders, showToast]
  );

  const handlePresentDeck = useCallback(
    (sermon: Sermon, startIndex = 0) => {
      if (dualScreen.shouldUseSecondScreen) {
        const openingNow = !dualScreen.isConnected;
        setProjectionOpen(false);
        setDeckOpen(false);
        dualScreen.projectDeck(sermon, startIndex, 'sermon');
        if (openingNow) {
          dualScreen.ensureProjectorOpen();
        }
        showToast(
          openingNow
            ? `Đang mở màn 2 và chiếu: ${sermon.title} (Trang ${startIndex + 1})`
            : `Đang chiếu lên màn 2: ${sermon.title} (Trang ${startIndex + 1})`
        );
        return;
      }
      setEphemeralDeck(null);
      setDeckSermonId(sermon.id);
      setDeckSlideIndex(startIndex);
      setProjectionOpen(false);
      setDeckOpen(true);
    },
    [dualScreen, showToast]
  );

  const handlePresentHymn = useCallback(
    (hymn: Hymn, startIndex = 0) => {
      const deck = hymnToSermonDeck(hymn);
      if (dualScreen.shouldUseSecondScreen) {
        const openingNow = !dualScreen.isConnected;
        setProjectionOpen(false);
        setDeckOpen(false);
        dualScreen.projectDeck(deck, startIndex, 'hymn');
        if (openingNow) {
          dualScreen.ensureProjectorOpen();
        }
        showToast(
          openingNow
            ? `Đang mở màn 2 và chiếu Thánh ca: ${hymn.title} (Trang ${startIndex + 1})`
            : `Đang chiếu Thánh ca lên màn 2: ${hymn.title} (Trang ${startIndex + 1})`
        );
        return;
      }
      setDeckSermonId(null);
      setEphemeralDeck(deck);
      setDeckSlideIndex(startIndex);
      setProjectionOpen(false);
      setDeckOpen(true);
    },
    [dualScreen, showToast]
  );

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
          return {
            ...s,
            slides: reorderSlides(s.slides, pos, target),
            updatedAt: Date.now(),
          };
        })
      );
    },
    []
  );

  const handleReorderSlide = useCallback(
    (sermonId: string, fromPos: number, toPos: number) => {
      setSermons((prev) =>
        prev.map((s) => {
          if (s.id !== sermonId || !s.slides) return s;
          if (fromPos === toPos) return s;
          return {
            ...s,
            slides: reorderSlides(s.slides, fromPos, toPos),
            updatedAt: Date.now(),
          };
        })
      );
      showToast(`Đã chuyển trang ${fromPos + 1} đến vị trí ${toPos + 1}.`);
    },
    [showToast]
  );

  const handleExportSermonPptx = useCallback(
    async (sermon: Sermon) => {
      showToast('Đang tạo file PowerPoint (.pptx)...');
      try {
        const themeMeta = getWorkspaceThemeMeta(workspaceTheme);
        const fileName = await exportSermonToPptx(sermon, {
          customMediaUrls,
          defaultBgHex: themeMeta.swatch.card,
          isDarkTheme: themeMeta.isDark,
        });
        showToast(`Đã xuất: ${fileName}`);
      } catch (err) {
        showToast(
          err instanceof Error
            ? `Không thể xuất PowerPoint: ${err.message}`
            : 'Không thể xuất file PowerPoint.'
        );
      }
    },
    [workspaceTheme, customMediaUrls, showToast]
  );

  const handleExportHymnPptx = useCallback(
    async (hymn: Hymn) => {
      showToast('Đang tạo file PowerPoint Thánh ca (.pptx)...');
      try {
        const backdrop = getBackdropById(hymn.defaultBackdropId ?? 'worship-light');
        const fileName = await exportHymnToPptx(hymn, backdrop);
        showToast(`Đã xuất: ${fileName}`);
      } catch (err) {
        showToast(
          err instanceof Error
            ? `Không thể xuất PowerPoint: ${err.message}`
            : 'Không thể xuất file PowerPoint.'
        );
      }
    },
    [showToast]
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

  const handleCreateFolder = useCallback(
    (name: string, color: string): SermonFolder => {
      const now = Date.now();
      const created: SermonFolder = {
        id: `folder-${now}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        color,
        createdAt: now,
        updatedAt: now,
      };
      setFolders((prev) => [...prev, created]);
      showToast(`Đã tạo thư mục "${name}".`);
      return created;
    },
    [showToast]
  );

  const handleRenameFolder = useCallback(
    (id: string, name: string) => {
      setFolders((prev) =>
        prev.map((f) => (f.id === id ? { ...f, name, updatedAt: Date.now() } : f))
      );
      showToast(`Đã đổi tên thư mục thành "${name}".`);
    },
    [showToast]
  );

  const handleDeleteFolder = useCallback(
    (id: string) => {
      setFolders((prev) => prev.filter((f) => f.id !== id));
      setSermons((prev) =>
        prev.map((s) => (s.folderId === id ? { ...s, folderId: undefined } : s))
      );
      showToast('Đã xóa thư mục (các bài giảng được giữ ở Chưa phân loại).');
    },
    [showToast]
  );

  const handleCreateSermonDraft = useCallback(
    (folderId?: string): Sermon => {
      const now = Date.now();
      const dateStr = new Date(now).toISOString().slice(0, 10);
      const matchedFolder = folderId
        ? undefined
        : findFolderForSermonDate(folders, dateStr, now);
      const created: Sermon = {
        id: `sermon-${now}-${Math.random().toString(36).slice(2, 6)}`,
        folderId: folderId ?? matchedFolder?.id,
        title: 'Bài giảng mới',
        speaker: '',
        date: dateStr,
        mainReference: '',
        summary: '',
        content: '',
        updatedAt: now,
      };
      setSermons((prev) => [created, ...prev]);
      setActiveSermonId(created.id);
      if (matchedFolder) {
        showToast(`Đã tạo bài giảng mới trong thư mục "${matchedFolder.name}".`);
      }
      return created;
    },
    [folders, showToast]
  );

  const handleUpdateSermonFields = useCallback((id: string, patch: Partial<Sermon>) => {
    setSermons((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, ...patch, id: s.id, updatedAt: Date.now() } : s
      )
    );
  }, []);

  const handlePickLocalFolder = useCallback(async () => {
    try {
      const handle = await pickLocalDirectory();
      await saveDirectoryHandle(handle);
      setLocalDirHandle(handle);
      setLocalPermission('granted');
      setIsSyncingLocal(true);
      const { filesWritten } = await syncWorkspaceToDirectory(handle, folders, sermons);
      setLastSavedLocalAt(Date.now());
      showToast(`Đã liên kết "${handle.name}" và lưu ${filesWritten} tệp.`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      showToast(
        err instanceof Error
          ? err.message
          : 'Không thể mở thư mục trên máy tính.'
      );
    } finally {
      setIsSyncingLocal(false);
    }
  }, [folders, sermons, showToast]);

  const handleSyncToLocalFolder = useCallback(async () => {
    if (!localDirHandle) return;
    try {
      setIsSyncingLocal(true);
      const { filesWritten, folderCount } = await syncWorkspaceToDirectory(
        localDirHandle,
        folders,
        sermons
      );
      setLocalPermission('granted');
      setLastSavedLocalAt(Date.now());
      showToast(`Đã lưu ${filesWritten} tệp vào ${folderCount} thư mục trên máy.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể lưu vào thư mục trên máy.'
      );
    } finally {
      setIsSyncingLocal(false);
    }
  }, [localDirHandle, folders, sermons, showToast]);

  const handleLoadFromLocalFolder = useCallback(async () => {
    if (!localDirHandle) return;
    try {
      setIsSyncingLocal(true);
      const result = await readWorkspaceFromDirectory(localDirHandle);
      setLocalPermission('granted');
      if (result.folders.length > 0) setFolders(result.folders);
      if (result.sermons.length > 0) {
        setSermons(result.sermons);
        setActiveSermonId(result.sermons[0].id);
      }
      showToast(
        `Đã đọc ${result.sermons.length} bài viết từ "${localDirHandle.name}".`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể đọc thư mục trên máy.'
      );
    } finally {
      setIsSyncingLocal(false);
    }
  }, [localDirHandle, showToast]);

  const handleDisconnectLocalFolder = useCallback(async () => {
    await clearDirectoryHandle();
    setLocalDirHandle(null);
    setLocalPermission('none');
    setLastSavedLocalAt(null);
    showToast('Đã ngắt liên kết thư mục trên máy.');
  }, [showToast]);

  const handleImportFallbackBundle = useCallback(
    (importedFolders: SermonFolder[], importedSermons: Sermon[]) => {
      const mergedFolders = (() => {
        const seen = new Set(folders.map((f) => f.id));
        return [...folders, ...importedFolders.filter((f) => !seen.has(f.id))];
      })();
      if (importedFolders.length > 0) {
        setFolders(mergedFolders);
      }
      const validFolderIds = new Set(mergedFolders.map((f) => f.id));
      let autoAssignedCount = 0;
      const resolvedSermons = importedSermons.map((s) => {
        if (s.folderId && validFolderIds.has(s.folderId)) return s;
        const matched = findFolderForSermonDate(mergedFolders, s.date);
        if (!matched) return s;
        autoAssignedCount += 1;
        return { ...s, folderId: matched.id };
      });
      if (resolvedSermons.length > 0) {
        setSermons((prev) => {
          const seen = new Set(prev.map((s) => s.id));
          return [...resolvedSermons.filter((s) => !seen.has(s.id)), ...prev];
        });
        setActiveSermonId(resolvedSermons[0].id);
      }
      showToast(
        autoAssignedCount > 0
          ? `Đã nhập ${resolvedSermons.length} bài viết (${autoAssignedCount} bài tự vào thư mục theo ngày).`
          : `Đã nhập ${resolvedSermons.length} bài viết từ tệp.`
      );
    },
    [folders, showToast]
  );

  const handleImportVideoFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      let okCount = 0;
      let lastError: string | null = null;
      const added: StoredVideoItem[] = [];
      for (const file of list) {
        try {
          const item = await importVideoFile(file);
          added.push(item);
          okCount += 1;
        } catch (err) {
          lastError = err instanceof Error ? err.message : 'Không thể nhập video.';
        }
      }
      if (added.length > 0) {
        setVideos((prev) => [...added.reverse(), ...prev]);
        setActiveTab('videos');
      }
      if (okCount > 0 && lastError) {
        showToast(`Đã nhập ${okCount} video. Một số tệp lỗi: ${lastError}`);
      } else if (okCount > 0) {
        showToast(`Đã nhập ${okCount} video vào thư viện.`);
      } else if (lastError) {
        showToast(lastError);
      }
    },
    [showToast]
  );

  const handleRenameVideo = useCallback(
    async (id: string, title: string) => {
      const updated = await updateStoredVideoTitle(id, title);
      if (!updated) return;
      setVideos((prev) => prev.map((v) => (v.id === id ? updated : v)));
      if (
        dualScreen.isConnected &&
        dualScreen.projectorState.payload.kind === 'video' &&
        dualScreen.projectorState.payload.videoId === id
      ) {
        dualScreen.updateVideoPlayback({ title: updated.title }, false);
      }
      showToast(`Đã đổi tên video thành "${updated.title}".`);
    },
    [dualScreen, showToast]
  );

  const handleDeleteVideo = useCallback(
    async (id: string) => {
      await deleteStoredVideo(id);
      setVideos((prev) => prev.filter((v) => v.id !== id));
      if (activeVideoId === id) {
        setVideoPresenterOpen(false);
        setActiveVideoId(null);
      }
      if (
        dualScreen.projectorState.payload.kind === 'video' &&
        dualScreen.projectorState.payload.videoId === id
      ) {
        dualScreen.clearProjector();
      }
      showToast('Đã xóa video khỏi thư viện.');
    },
    [activeVideoId, dualScreen, showToast]
  );

  const handlePresentVideo = useCallback(
    (
      video: StoredVideoItem,
      opts?: {
        startAt?: number;
        muted?: boolean;
        volume?: number;
        loop?: boolean;
        fit?: VideoFitMode;
        playing?: boolean;
      }
    ) => {
      if (dualScreen.shouldUseSecondScreen) {
        const openingNow = !dualScreen.isConnected;
        setProjectionOpen(false);
        setDeckOpen(false);
        setVideoPresenterOpen(false);
        dualScreen.projectVideo(video, {
          currentTime: opts?.startAt ?? 0,
          muted: opts?.muted ?? false,
          volume: opts?.volume ?? 1,
          loop: opts?.loop ?? false,
          fit: opts?.fit ?? 'contain',
          playing: opts?.playing ?? true,
        });
        if (openingNow) {
          dualScreen.ensureProjectorOpen();
        }
        showToast(
          openingNow
            ? `Đang mở màn 2 và phát video: ${video.title}`
            : `Đang chiếu video lên màn 2: ${video.title}`
        );
        return;
      }
      setProjectionOpen(false);
      setDeckOpen(false);
      setActiveVideoId(video.id);
      setVideoPresenterOpen(true);
    },
    [dualScreen, showToast]
  );

  const handleSelectQuiz = useCallback(
    (id: string) => {
      setActiveQuizId(id);
      const found = quizzes.find((q) => q.id === id);
      if (found) {
        setQuizLiveState((prev) =>
          prev.quizId === id ? prev : createInitialQuizLiveState(found)
        );
      }
    },
    [quizzes]
  );

  const handleSaveQuiz = useCallback((updated: BibleQuiz) => {
    setQuizzes((prev) => {
      const exists = prev.some((q) => q.id === updated.id);
      return exists
        ? prev.map((q) => (q.id === updated.id ? updated : q))
        : [updated, ...prev];
    });
    setQuizLiveState((prev) =>
      prev.quizId === updated.id ? prev : createInitialQuizLiveState(updated)
    );
  }, []);

  const handleDeleteQuiz = useCallback(
    (id: string) => {
      setQuizzes((prev) => {
        const next = prev.filter((q) => q.id !== id);
        if (activeQuizId === id) {
          setActiveQuizId(next[0]?.id ?? '');
          if (next[0]) setQuizLiveState(createInitialQuizLiveState(next[0]));
        }
        return next;
      });
      if (
        dualScreen.projectorState.payload.kind === 'quiz' &&
        dualScreen.projectorState.payload.quizId === id
      ) {
        dualScreen.clearProjector();
      }
      if (quizLiveState.quizId === id) {
        setQuizPresenterOpen(false);
      }
      showToast('Đã xóa bộ câu đố Kinh Thánh.');
    },
    [activeQuizId, dualScreen, quizLiveState.quizId, showToast]
  );

  const handleImportMissingSeeds = useCallback(() => {
    setQuizzes((prev) => {
      const merged = mergeMissingSeedQuizzes(prev);
      const added = merged.length - prev.length;
      if (added > 0) {
        showToast(`Đã nạp thêm ${added} bộ câu đố Kinh Thánh mẫu.`);
      } else {
        showToast('Kho câu đố đã có đầy đủ các bộ mẫu.');
      }
      return merged;
    });
  }, [showToast]);

  const handlePresentQuiz = useCallback(
    (quiz: BibleQuiz) => {
      const nextLive =
        quizLiveState.quizId === quiz.id
          ? quizLiveState
          : createInitialQuizLiveState(quiz);
      setActiveQuizId(quiz.id);
      setQuizLiveState(nextLive);
      if (dualScreen.shouldUseSecondScreen) {
        const openingNow = !dualScreen.isConnected;
        setProjectionOpen(false);
        setDeckOpen(false);
        setVideoPresenterOpen(false);
        setQuizPresenterOpen(false);
        dualScreen.projectQuiz(quiz, nextLive);
        if (openingNow) {
          dualScreen.ensureProjectorOpen();
        }
        showToast(
          openingNow
            ? `Đang mở màn 2 và chiếu đố vui: ${quiz.title}`
            : `Đang chiếu đố vui lên màn 2: ${quiz.title}`
        );
        return;
      }
      setProjectionOpen(false);
      setDeckOpen(false);
      setVideoPresenterOpen(false);
      setQuizPresenterOpen(true);
    },
    [dualScreen, quizLiveState, showToast]
  );

  const handleProjectBibleRefFromQuiz = useCallback(
    (refLabel: string) => {
      const parsed = parseBibleReference(refLabel);
      if (parsed) {
        setQuizPresenterOpen(false);
        void openProjectionForRef(parsed, []);
      } else {
        showToast(`Không nhận diện được địa chỉ Kinh Thánh: ${refLabel}`);
      }
    },
    [openProjectionForRef, showToast]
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

  const activeProjectionLabel = dualScreen.isConnected
    ? dualScreen.projectorState.payload.kind === 'bible'
      ? dualScreen.projectorState.payload.canonicalLabel
      : null
    : projectionOpen
      ? projectedPassage?.reference.canonicalLabel ?? requestedLabel
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--app-bg)] text-[var(--app-text)]">
      <TopBar
        activeTab={activeTab}
        brandTitle={resolveEffectiveBrandTitle(settings.idleScreen)}
        workspaceTheme={workspaceTheme}
        onSelectTheme={setWorkspaceTheme}
        onSelectTab={setActiveTab}
        onProjectNow={handleProjectNow}
        backupStats={backupStats}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        dualScreen={{
          isConnected: dualScreen.isConnected,
          isElectron: dualScreen.isElectron,
          hasSecondaryDisplay: dualScreen.hasSecondaryDisplay,
          directExtendReady: Boolean(dualScreen.secondaryScreen),
          onOpenElectron: () => void dualScreen.openProjector(),
          onWebLinkClick: (skipWebOpen) =>
            void dualScreen.openProjector({ skipWebOpen }),
        }}
      />

      <main className={`flex-1 ${dualScreen.isConnected ? 'pb-24' : ''}`}>
        {activeTab === 'folders' && (
          <FolderWorkspace
            folders={folders}
            sermons={sermons}
            linkedFolderName={localDirHandle?.name ?? null}
            localPermission={localPermission}
            autoSaveLocal={autoSaveLocal}
            lastSavedAt={lastSavedLocalAt}
            isSyncingLocal={isSyncingLocal}
            onCreateFolder={handleCreateFolder}
            onRenameFolder={handleRenameFolder}
            onDeleteFolder={handleDeleteFolder}
            onCreateSermonDraft={handleCreateSermonDraft}
            onUpdateSermon={handleUpdateSermonFields}
            onDeleteSermon={handleDeleteSermon}
            onOpenInSermonStudio={(sermonId) => {
              setActiveSermonId(sermonId);
              setActiveTab('sermons');
            }}
            onImportPptx={() => setPptxImportOpen(true)}
            onExportPptx={(sermon) => void handleExportSermonPptx(sermon)}
            onProjectReference={(ref, ctx) => void openProjectionForRef(ref, ctx)}
            onPickLocalFolder={() => void handlePickLocalFolder()}
            onSyncToLocalFolder={() => void handleSyncToLocalFolder()}
            onLoadFromLocalFolder={() => void handleLoadFromLocalFolder()}
            onDisconnectLocalFolder={() => void handleDisconnectLocalFolder()}
            onToggleAutoSaveLocal={setAutoSaveLocal}
            onImportFallbackBundle={handleImportFallbackBundle}
            onNotify={showToast}
          />
        )}

        {activeTab === 'sermons' && (
          <SermonStudio
            sermons={sermons}
            activeSermonId={activeSermonId}
            activeProjectionLabel={activeProjectionLabel}
            workspaceTheme={workspaceTheme}
            translation={translation}
            onChangeTranslation={handleChangeTranslation}
            onSelectTheme={setWorkspaceTheme}
            onSelectSermon={setActiveSermonId}
            onNewSermon={() => {
              setEditingSermon(null);
              setEditorOpen(true);
            }}
            onImportPptx={() => setPptxImportOpen(true)}
            onImportPdf={() => setPdfImportOpen(true)}
            onScanHandwriting={() => setHandwritingScanOpen(true)}
            onExportPptx={(sermon) => void handleExportSermonPptx(sermon)}
            onPresentDeck={handlePresentDeck}
            onUpdateSlideStyle={handleUpdateSlideStyle}
            onUpdateSlideContent={handleUpdateSlideContent}
            onAddSlideAfter={handleAddSlideAfter}
            onDuplicateSlide={handleDuplicateSlide}
            onDeleteSlide={handleDeleteSlide}
            onMoveSlide={handleMoveSlide}
            onReorderSlide={handleReorderSlide}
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
            onExportHymnPptx={(hymn) => void handleExportHymnPptx(hymn)}
            onProjectReference={(ref) => void openProjectionForRef(ref, [])}
          />
        )}

        {activeTab === 'videos' && (
          <VideoLibrary
            videos={videos}
            activeProjectingVideoId={
              dualScreen.isConnected &&
              dualScreen.projectorState.payload.kind === 'video'
                ? dualScreen.projectorState.payload.videoId
                : null
            }
            projectingPlaying={
              dualScreen.isConnected &&
              dualScreen.projectorState.payload.kind === 'video'
                ? dualScreen.projectorState.payload.playing
                : false
            }
            onImportFiles={handleImportVideoFiles}
            onRenameVideo={handleRenameVideo}
            onDeleteVideo={handleDeleteVideo}
            onPresentVideo={handlePresentVideo}
            onSyncPlayback={(patch, bumpSeq) =>
              dualScreen.updateVideoPlayback(patch, bumpSeq)
            }
            onNotify={showToast}
          />
        )}

        {activeTab === 'quiz' && (
          <QuizStudio
            quizzes={quizzes}
            activeQuizId={activeQuizId}
            liveState={quizLiveState}
            isProjectingQuizOnScreen2={
              dualScreen.isConnected &&
              dualScreen.projectorState.payload.kind === 'quiz' &&
              dualScreen.projectorState.payload.quizId === activeQuizId
            }
            onSelectQuiz={handleSelectQuiz}
            onSaveQuiz={handleSaveQuiz}
            onDeleteQuiz={handleDeleteQuiz}
            onImportMissingSeeds={handleImportMissingSeeds}
            onChangeLiveState={setQuizLiveState}
            onPresentQuiz={handlePresentQuiz}
            onProjectBibleRef={handleProjectBibleRefFromQuiz}
            onNotify={showToast}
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
            dualScreenMode={dualScreen.dualScreenMode}
            hasSecondaryDisplay={dualScreen.hasSecondaryDisplay}
            isElectron={dualScreen.isElectron}
            supportsWebExtend={dualScreen.supportsWebExtend}
            extendPermission={dualScreen.extendPermission}
            onEnableWebExtend={() => void dualScreen.enableWebExtend()}
            onChangeDualScreenMode={dualScreen.setDualScreenMode}
            onChangeTranslation={handleChangeTranslation}
            onUpdateSettings={handleUpdateSettings}
            onSelectWorkspaceTheme={setWorkspaceTheme}
            onPreviewLive={() => {
              const jn = parseBibleReference('Giăng 3:16');
              if (jn) void openProjectionForRef(jn, []);
            }}
            onShowIdleOnScreen2={() => {
              dualScreen.clearProjector();
              dualScreen.ensureProjectorOpen();
              showToast('Đã mở màn chờ trên màn chiếu 2.');
            }}
            onNotify={showToast}
          />
        )}
      </main>

      <SermonEditorModal
        open={editorOpen}
        initialSermon={editingSermon}
        folders={folders}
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
        folders={folders}
        onClose={() => setPptxImportOpen(false)}
        onImport={handleImportPptx}
      />

      <PdfImportModal
        open={pdfImportOpen}
        translation={translation}
        folders={folders}
        onClose={() => setPdfImportOpen(false)}
        onImport={handleImportPptx}
      />

      <HandwritingScanModal
        open={handwritingScanOpen}
        mode="standalone"
        onClose={() => setHandwritingScanOpen(false)}
        onCreateSermon={({ title, mainReference, content }) => {
          const todayLabel = formatVietnameseSermonDate(new Date());
          handleSaveSermon({
            title,
            speaker: 'Mục sư Hội Thánh',
            date: todayLabel,
            mainReference,
            summary: 'Tạo từ ảnh chụp chữ viết tay',
            content,
          });
        }}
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

      {videoPresenterOpen && !projectionOpen && !deckOpen && (() => {
        const activeVideo =
          videos.find((v) => v.id === activeVideoId) ?? videos[0];
        if (!activeVideo) return null;
        return (
          <VideoPresenter
            video={activeVideo}
            playlist={videos}
            onSelectVideo={(next) => setActiveVideoId(next.id)}
            onClose={() => setVideoPresenterOpen(false)}
          />
        );
      })()}

      {quizPresenterOpen && !projectionOpen && !deckOpen && !videoPresenterOpen && (() => {
        const activeQuiz =
          quizzes.find((q) => q.id === activeQuizId) ?? quizzes[0];
        if (!activeQuiz) return null;
        return (
          <QuizPresenter
            quiz={activeQuiz}
            liveState={
              quizLiveState.quizId === activeQuiz.id
                ? quizLiveState
                : createInitialQuizLiveState(activeQuiz)
            }
            onChangeLiveState={setQuizLiveState}
            onProjectBibleRef={handleProjectBibleRefFromQuiz}
            onClose={() => setQuizPresenterOpen(false)}
          />
        );
      })()}

      {dualScreen.isConnected &&
        !projectionOpen &&
        !deckOpen &&
        !videoPresenterOpen &&
        !quizPresenterOpen && (
          <DualScreenBar
            state={dualScreen.projectorState}
            totalSteps={dualScreen.totalSteps}
            canMoveToSecondary={
              dualScreen.isElectron
                ? dualScreen.hasSecondaryDisplay
                : dualScreen.supportsWebExtend
            }
            onMoveToSecondary={() => void dualScreen.moveProjectorToSecondary()}
            onStep={dualScreen.stepSlide}
            onToggleHideText={dualScreen.toggleHideText}
            onToggleBlackout={dualScreen.toggleBlackout}
            onToggleWhiteout={dualScreen.toggleWhiteout}
            onClear={dualScreen.clearProjector}
            onZoomChange={(nextScale) =>
              dualScreen.setProjectorZoom(nextScale, (scale) =>
                handleUpdateSettings({ fontScale: scale })
              )
            }
            onUpdateSettings={handleUpdateSettings}
            onUpdateBiblePayload={dualScreen.updateBiblePayload}
            onResetBibleText={dualScreen.resetBiblePayload}
            onUpdateVideoPlayback={dualScreen.updateVideoPlayback}
            onOpenQuizControls={() => {
              if (dualScreen.projectorState.payload.kind === 'quiz') {
                setActiveQuizId(dualScreen.projectorState.payload.quizId);
              }
              setActiveTab('quiz');
            }}
            onClose={() => void dualScreen.closeProjector()}
          />
        )}

      <SelectionCopyBar />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-5 z-50 px-4 py-2.5 text-[13px] font-medium rounded-xl bg-[#1D1D1F]/90 text-white dark:bg-[#F5F5F7]/92 dark:text-[#1D1D1F] backdrop-blur-xl shadow-[0_8px_24px_rgba(0,0,0,0.18)] border border-white/10 dark:border-black/10 animate-projection-in ${
            dualScreen.isConnected ? 'bottom-24' : 'bottom-5'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
