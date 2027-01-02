import type {
  BackdropId,
  BibleTranslation,
  ProjectionSettings,
  SermonSlide,
} from './bible';
import type {
  QuizClueQuestion,
  QuizGridLayout,
  QuizMode,
  QuizScoreTeam,
  QuizWindowTile,
} from './quiz';

export interface ProjectorBibleVerse {
  verse: number;
  text: string;
  secondaryText?: string;
}

export interface ProjectorBiblePayload {
  kind: 'bible';
  canonicalLabel: string;
  bookName: string;
  edeBookName: string;
  chapter: number;
  isWholeChapter: boolean;
  translationLabel: string;
  titleOverride?: string;
  verses: ProjectorBibleVerse[];
  slideIndex: number; // 0-based chunk index inside verses
}

export interface ProjectorSlidePayload {
  kind: 'slide';
  sourceType: 'sermon' | 'hymn';
  deckId: string;
  deckTitle: string;
  totalSlides: number;
  slideIndex: number; // 0-based index
  slides: SermonSlide[];
}

export interface ProjectorIdlePayload {
  kind: 'idle';
}

export interface ProjectorVideoPayload {
  kind: 'video';
  videoId: string;
  title: string;
  playing: boolean;
  currentTime: number;
  playbackSeq: number;
  muted: boolean;
  volume: number; // 0 - 1
  loop: boolean;
  fit: 'contain' | 'cover';
  duration?: number;
}

export interface ProjectorQuizPayload {
  kind: 'quiz';
  quizId: string;
  title: string;
  category: string;
  mode: QuizMode;
  backdropId?: BackdropId;
  secretWord?: string;
  secretDescription?: string;
  secretBibleRef?: string;
  secretImageMediaId?: string;
  gridLayout: QuizGridLayout;
  tiles: QuizWindowTile[];
  openedTileNumbers: number[];
  activeTileNumber: number | null;
  activeTileAnswerRevealed: boolean;
  secretWordRevealed: boolean;
  showWordSlots: boolean;
  questions: QuizClueQuestion[];
  questionIndex: number;
  revealedHintsCount: number;
  questionAnswerRevealed: boolean;
  showScoreboard: boolean;
  teams: QuizScoreTeam[];
}

export type ProjectorPayload =
  | ProjectorIdlePayload
  | ProjectorBiblePayload
  | ProjectorSlidePayload
  | ProjectorVideoPayload
  | ProjectorQuizPayload;

export interface ProjectorState {
  version: 1;
  updatedAt: number;
  payload: ProjectorPayload;
  settings: ProjectionSettings;
  translation: BibleTranslation;
  deckZoom: number; // 0.5 - 3.0 for slide/hymn decks
  blackout: boolean;
  whiteout: boolean;
  hideText: boolean;
}

export interface ScreenBounds {
  left: number;
  top: number;
  width: number;
  height: number;
  isPrimary?: boolean;
  isInternal?: boolean;
  label?: string;
}

export type ProjectorMessage =
  | { type: 'STATE_UPDATE'; state: ProjectorState; ts: number }
  | { type: 'PROJECTOR_READY'; ts: number }
  | { type: 'PROJECTOR_CLOSED'; ts: number }
  | {
      type: 'MOVE_TO_SCREEN';
      bounds: ScreenBounds;
      autoFullscreen?: boolean;
      ts: number;
    }
  | { type: 'PING'; ts: number }
  | { type: 'PONG'; ts: number };

export interface DesktopDisplayInfo {
  count: number;
  hasSecondary: boolean;
  secondaryBounds?: { x: number; y: number; width: number; height: number } | null;
}

export type DualScreenMode = 'auto' | 'always' | 'single';

export type DesktopUpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface DesktopUpdateStatus {
  state: DesktopUpdateState;
  currentVersion: string;
  version?: string;
  percent?: number;
  releaseNotes?: string;
  error?: string;
}

export interface LhsDesktopBridge {
  isElectron: true;
  getDisplayInfo: () => Promise<DesktopDisplayInfo>;
  openProjectorWindow: () => Promise<{ opened: boolean; onSecondary: boolean }>;
  moveProjectorToSecondary?: () => Promise<{ moved: boolean; onSecondary: boolean }>;
  closeProjectorWindow: () => Promise<boolean>;
  isProjectorWindowOpen: () => Promise<boolean>;
  onProjectorClosed: (callback: () => void) => () => void;
  onDisplaysChanged?: (callback: (info: DesktopDisplayInfo) => void) => () => void;
  getAppVersion?: () => Promise<string>;
  getUpdateStatus?: () => Promise<DesktopUpdateStatus>;
  checkForUpdates?: () => Promise<{ ok: boolean; status: DesktopUpdateStatus }>;
  downloadUpdate?: () => Promise<{ ok: boolean }>;
  installUpdate?: () => Promise<boolean>;
  onUpdateStatus?: (callback: (status: DesktopUpdateStatus) => void) => () => void;
}

declare global {
  interface Window {
    lhsDesktop?: LhsDesktopBridge;
  }
}
