import type {
  BibleTranslation,
  ProjectionSettings,
  SermonSlide,
} from './bible';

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

export type ProjectorPayload =
  | ProjectorIdlePayload
  | ProjectorBiblePayload
  | ProjectorSlidePayload;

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

export interface LhsDesktopBridge {
  isElectron: true;
  getDisplayInfo: () => Promise<DesktopDisplayInfo>;
  openProjectorWindow: () => Promise<{ opened: boolean; onSecondary: boolean }>;
  moveProjectorToSecondary?: () => Promise<{ moved: boolean; onSecondary: boolean }>;
  closeProjectorWindow: () => Promise<boolean>;
  isProjectorWindowOpen: () => Promise<boolean>;
  onProjectorClosed: (callback: () => void) => () => void;
  onDisplaysChanged?: (callback: (info: DesktopDisplayInfo) => void) => () => void;
}

declare global {
  interface Window {
    lhsDesktop?: LhsDesktopBridge;
  }
}
