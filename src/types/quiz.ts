import type { BackdropId } from './bible';

export type QuizMode = 'window-reveal' | 'clue-cards';
export type QuizDifficulty = 'easy' | 'medium' | 'hard';
export type QuizGridLayout = '2x2' | '2x3' | '3x3' | '3x4' | '4x4';

export interface QuizWindowTile {
  id: string;
  number: number; // 1-based tile number
  clue: string; // Hint/question inside this window
  answer: string; // Answer (hidden on Screen 2 until revealed)
  bibleRef?: string; // Optional Bible reference (e.g. "Lu-ca 2:7")
}

export interface QuizClueQuestion {
  id: string;
  prompt: string;
  hints: string[]; // 1..5 progressive hints
  options?: string[]; // Optional A/B/C/D options
  answer: string;
  bibleRef?: string;
  difficulty: QuizDifficulty;
  points: number;
}

export interface QuizScoreTeam {
  id: string;
  name: string;
  score: number;
}

export interface BibleQuiz {
  id: string;
  title: string;
  subtitle?: string;
  category: string;
  mode: QuizMode;
  backdropId?: BackdropId;
  // Window-tile reveal fields
  secretWord?: string;
  secretDescription?: string;
  secretBibleRef?: string;
  secretImageMediaId?: string;
  gridLayout?: QuizGridLayout;
  tiles?: QuizWindowTile[];
  // Progressive clue-card fields
  questions?: QuizClueQuestion[];
  updatedAt: number;
}

export interface QuizLiveState {
  quizId: string;
  // Window-reveal state
  openedTileNumbers: number[]; // Tiles fully opened (revealing secret backdrop/word)
  activeTileNumber: number | null; // Currently focused window showing clue overlay
  activeTileAnswerRevealed: boolean;
  secretWordRevealed: boolean;
  showWordSlots: boolean; // Show letter blanks underneath/above grid
  // Clue-cards state
  questionIndex: number;
  revealedHintsCount: number; // 0..hints.length
  questionAnswerRevealed: boolean;
  showScoreboard: boolean;
  teams: QuizScoreTeam[];
}
