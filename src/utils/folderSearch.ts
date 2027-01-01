import type { Sermon, SermonFolder } from '../types/bible';

export type FolderContentFilter = 'all' | 'pptx' | 'draft';

export function normalizeSearchText(input: string): string {
  return input
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function isPowerPointSermon(sermon: Sermon): boolean {
  const file = sermon.sourceFileName?.toLowerCase() ?? '';
  if (file.endsWith('.pptx') || file.endsWith('.ppt')) return true;
  return Array.isArray(sermon.slides) && sermon.slides.length > 0;
}

export function sermonMatchesQuery(
  sermon: Sermon,
  normalizedQuery: string,
  folderName?: string
): boolean {
  if (!normalizedQuery) return true;
  const haystacks: string[] = [
    sermon.title,
    sermon.content,
    sermon.mainReference,
    sermon.speaker,
    sermon.summary,
    sermon.sourceFileName ?? '',
    folderName ?? '',
  ];
  if (sermon.slides && sermon.slides.length > 0) {
    for (const slide of sermon.slides) {
      haystacks.push(slide.title);
      if (slide.notes) haystacks.push(slide.notes);
      for (const line of slide.body) {
        haystacks.push(line);
      }
      for (const ref of slide.references) {
        haystacks.push(ref);
      }
    }
  }
  return haystacks.some((h) => h && normalizeSearchText(h).includes(normalizedQuery));
}

export function filterFoldersByQuery(
  folders: SermonFolder[],
  sermons: Sermon[],
  query: string
): SermonFolder[] {
  const norm = normalizeSearchText(query);
  if (!norm) return folders;
  return folders.filter((folder) => {
    if (normalizeSearchText(folder.name).includes(norm)) return true;
    return sermons.some(
      (s) => s.folderId === folder.id && sermonMatchesQuery(s, norm, folder.name)
    );
  });
}

export function filterSermonsInFolderWorkspace(params: {
  sermons: Sermon[];
  folders: SermonFolder[];
  selectedFolderId: string;
  query: string;
  filterMode: FolderContentFilter;
}): Sermon[] {
  const { sermons, folders, selectedFolderId, query, filterMode } = params;
  const norm = normalizeSearchText(query);
  const folderNameById = new Map(folders.map((f) => [f.id, f.name]));

  return sermons.filter((s) => {
    if (selectedFolderId === 'unfiled') {
      if (s.folderId && folderNameById.has(s.folderId)) return false;
    } else if (selectedFolderId === 'pptx') {
      if (!isPowerPointSermon(s)) return false;
    } else if (selectedFolderId !== 'all') {
      if (s.folderId !== selectedFolderId) return false;
    }

    if (filterMode === 'pptx' && !isPowerPointSermon(s)) return false;
    if (filterMode === 'draft' && isPowerPointSermon(s)) return false;

    const folderName = s.folderId ? folderNameById.get(s.folderId) : undefined;
    return sermonMatchesQuery(s, norm, folderName);
  });
}

export function countPowerPointSermons(sermons: Sermon[]): number {
  return sermons.reduce((sum, s) => sum + (isPowerPointSermon(s) ? 1 : 0), 0);
}
