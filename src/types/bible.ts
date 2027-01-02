export type Testament = 'OT' | 'NT';
export type BibleTranslation = 'vi' | 'ede' | 'bilingual';

export interface BibleBook {
  nr: number;
  name: string; // Traditional Evangelical Vietnamese display name (Bản Truyền Thống 1926)
  edeName: string; // Official Ê-đê display name (Klei Aê Diê Blŭ 2015)
  httlvnSlug: string; // Slug used by kinhthanh.httlvn.org
  shortName: string; // Concise Vietnamese abbreviation
  testament: Testament;
  chapters: number;
  aliases: string[];
}

export interface VerseRange {
  start: number;
  end: number;
}

export interface ParsedReference {
  bookNr: number;
  bookName: string;
  edeBookName: string;
  chapter: number;
  ranges: VerseRange[]; // empty means entire chapter
  isWholeChapter: boolean;
  canonicalLabel: string;
  edeCanonicalLabel: string;
}

export interface VerseItem {
  chapter: number;
  verse: number;
  text: string;
  secondaryText?: string; // Used in bilingual mode (Ê-đê alongside Vietnamese)
}

export interface ResolvedPassage {
  reference: ParsedReference;
  verses: VerseItem[];
  source: 'cache' | 'api' | 'seed';
  translation: BibleTranslation;
  translationLabel: string;
}

export type SlideTextAlign = 'left' | 'center' | 'right' | 'justify';
export type SlideVerticalAlign = 'top' | 'middle' | 'bottom';
export type SlideContentWidth = 'normal' | 'wide' | 'full';
export type SlideTextShadow = 'none' | 'soft' | 'strong' | 'outline';
export type SlideBackgroundFit = 'cover' | 'contain' | 'fill';

export interface SlideMediaRef {
  id: string;
  label: string;
}

export interface SlideStyle {
  fontFamily?: string;
  titleSizePx?: number;
  bodySizePx?: number;
  titleColor?: string;
  bodyColor?: string;
  linkColor?: string;
  titleBold?: boolean;
  titleItalic?: boolean;
  titleUnderline?: boolean;
  titleUppercase?: boolean;
  bodyBold?: boolean;
  bodyItalic?: boolean;
  bodyUnderline?: boolean;
  lineHeight?: number; // 1.0 - 2.2
  letterSpacingPx?: number; // -2 - 8
  textShadow?: SlideTextShadow;
  textAlign?: SlideTextAlign;
  verticalAlign?: SlideVerticalAlign;
  contentWidth?: SlideContentWidth;
  paddingX?: number; // 1 - 16 (% viewport width)
  paddingY?: number; // 2 - 16 (% viewport height)
  showRefButtons?: boolean;
  backgroundColor?: string;
  backgroundGradient?: string;
  backgroundMediaId?: string;
  backgroundUrl?: string; // Sanitized local curated backdrop path (/src/assets/images/...)
  backgroundFit?: SlideBackgroundFit;
  backgroundScrim?: number; // 0 - 85 (%)
  backgroundOverlayColor?: string;
  layoutMode?: 'exact' | 'flow'; // 'exact' renders faithful PPTX coordinates when slide.layout exists
}

export interface SlideLayoutRun {
  text: string;
  color?: string;
  opacity?: number; // 0 - 1
  fontFamily?: string;
  sizePt?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
}

export interface SlideLayoutParagraph {
  align?: SlideTextAlign;
  lineHeight?: number;
  spaceBeforePt?: number;
  spaceAfterPt?: number;
  level?: number;
  bulletChar?: string;
  runs: SlideLayoutRun[];
}

export interface SlideLayoutBoxBase {
  id: string;
  x: number; // % of slide width
  y: number; // % of slide height
  w: number; // % of slide width
  h: number; // % of slide height
  rotationDeg?: number;
  flipH?: boolean;
  flipV?: boolean;
}

export type SlideLayoutShapePreset =
  | 'rect'
  | 'roundRect'
  | 'ellipse'
  | 'line'
  | 'triangle'
  | 'other';

export interface SlideLayoutShapeElement extends SlideLayoutBoxBase {
  kind: 'shape';
  preset?: SlideLayoutShapePreset;
  fillColor?: string;
  fillOpacity?: number;
  fillGradient?: string;
  strokeColor?: string;
  strokeWidthPt?: number;
  strokeOpacity?: number;
  borderRadiusPct?: number;
  verticalAlign?: SlideVerticalAlign;
  paddingPt?: { top: number; right: number; bottom: number; left: number };
  paragraphs?: SlideLayoutParagraph[];
}

export interface SlideLayoutImageElement extends SlideLayoutBoxBase {
  kind: 'image';
  mediaId: string;
  opacity?: number;
  crop?: { l?: number; t?: number; r?: number; b?: number }; // 0 - 1 fraction
}

export interface SlideLayoutTableCell {
  colSpan?: number;
  rowSpan?: number;
  fillColor?: string;
  fillOpacity?: number;
  borderColor?: string;
  verticalAlign?: SlideVerticalAlign;
  paragraphs: SlideLayoutParagraph[];
}

export interface SlideLayoutTableRow {
  heightPct?: number;
  cells: SlideLayoutTableCell[];
}

export interface SlideLayoutTableElement extends SlideLayoutBoxBase {
  kind: 'table';
  colWidthsPct: number[];
  rows: SlideLayoutTableRow[];
}

export type SlideLayoutElement =
  | SlideLayoutShapeElement
  | SlideLayoutImageElement
  | SlideLayoutTableElement;

export interface SlideLayout {
  widthPt: number;
  heightPt: number;
  backgroundColor?: string;
  backgroundGradient?: string;
  backgroundMediaId?: string;
  elements: SlideLayoutElement[];
}

export interface SermonSlide {
  index: number; // 1-based slide number from the PowerPoint deck
  title: string;
  body: string[];
  notes?: string;
  references: string[]; // Canonical Vietnamese labels detected in this slide (and notes)
  style?: SlideStyle;
  layout?: SlideLayout;
}

export interface SermonFolder {
  id: string;
  name: string;
  color?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Sermon {
  id: string;
  folderId?: string;
  title: string;
  speaker: string;
  date: string;
  mainReference: string;
  summary: string;
  content: string;
  slides?: SermonSlide[];
  mediaRefs?: SlideMediaRef[]; // All safe raster images extracted from the imported PPTX
  sourceFileName?: string;
  updatedAt: number;
}

export interface QueueItem {
  id: string;
  reference: string;
  note?: string;
}

export type BackdropCategory = 'holiday' | 'worship' | 'nature' | 'classic';

export type BackdropId =
  | 'open-scripture'
  | 'dawn-mountain'
  | 'deep-slate'
  | 'olive-light'
  | 'christmas-star'
  | 'easter-sunrise'
  | 'worship-light'
  | 'peaceful-lake'
  | 'wheat-harvest'
  | 'wedding-blossoms'
  | 'heavenly-clouds'
  | 'autumn-forest'
  | 'solid-obsidian'
  | 'solid-ivory';

export interface BackdropOption {
  id: BackdropId;
  label: string;
  subtitle: string;
  category: BackdropCategory;
  imageUrl?: string;
  bgClass: string;
  isLight: boolean;
  defaultScrim: number; // 0 - 85
}

export type IdleScreenTitleFont = 'serif' | 'sans' | 'worship' | 'playfair' | 'script';

export interface IdleScreenConfig {
  title: string;
  subtitle: string;
  verse?: string;
  verseRef?: string;
  backdropId?: BackdropId;
  backgroundColor?: string;
  scrimOpacity?: number; // 0 - 85 (%)
  titleFont: IdleScreenTitleFont;
  titleSizeScale: number; // 0.6 - 1.8
  titleColor?: string;
  subtitleColor?: string;
  textAlign: 'center' | 'left' | 'right';
  syncBrandTitle: boolean;
  showSubtitle: boolean;
}

export interface ProjectionSettings {
  backdropId: BackdropId;
  scrimOpacity: number; // 0 - 85
  fontFamily: 'serif' | 'sans';
  fontScale: number; // 0.5 - 3.0 (50% - 300%)
  textAlign: 'left' | 'center' | 'right';
  versesPerSlide: 1 | 2 | 3 | 0; // 0 = show all verses in one slide
  showVerseNumbers: boolean;
  showTranslationCredit: boolean;
  bibleTextColor?: string;
  bibleRefColor?: string;
  bibleRefScale?: number; // 0.6 - 1.8 multiplier for Bible reference title
  bibleContentWidth?: SlideContentWidth;
  biblePaddingX?: number; // 0 - 12 (% viewport width)
  idleScreen?: IdleScreenConfig;
}

export type HymnLanguage = 'vi' | 'ede';
export type HymnCategory = 'worship' | 'praise' | 'grace' | 'holiday' | 'thanksgiving';

export interface HymnSection {
  id: string;
  label: string; // e.g., "Câu 1", "Điệp khúc", "Câu 2"
  lines: string[];
}

export interface Hymn {
  id: string;
  number?: string; // e.g., "43", "59", "KMK 125"
  title: string;
  subtitle?: string; // e.g., original title or Vietnamese meaning for Ê-đê hymn
  language: HymnLanguage;
  category: HymnCategory;
  author?: string;
  scriptureRef?: string; // Linked Bible reference e.g. "Thi-thiên 23:1-6"
  sections: HymnSection[];
  defaultBackdropId?: BackdropId;
  updatedAt: number;
}

export type NavTab =
  | 'folders'
  | 'sermons'
  | 'bible'
  | 'hymns'
  | 'videos'
  | 'quiz'
  | 'queue'
  | 'theme';
export type WorkspaceTheme =
  | 'light'
  | 'dark'
  | 'liquid'
  | 'liquid-dark'
  | 'liquid-sunset'
  | 'liquid-aurora'
  | 'warm'
  | 'midnight'
  | 'ocean'
  | 'sage';
