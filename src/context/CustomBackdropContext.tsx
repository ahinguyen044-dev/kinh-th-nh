import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getBackdropById } from '../data/backdrops';
import type { BackdropOption } from '../types/bible';
import {
  buildCustomBackdropOption,
  createUrlCustomBackdrop,
  deriveBackdropLabelFromFileName,
  loadCustomBackdrops,
  saveCustomBackdrops,
  type CustomBackdrop,
} from '../utils/customBackdropsLogic';
import {
  deleteMediaBlobs,
  processAndSaveImageFile,
  useSlideMediaUrls,
} from '../utils/mediaStore';

interface CustomBackdropContextValue {
  customBackdrops: CustomBackdrop[];
  customOptions: BackdropOption[];
  customMediaUrls: Record<string, string>;
  resolveBackdrop: (id: string) => BackdropOption;
  addFiles: (files: FileList | File[]) => Promise<CustomBackdrop[]>;
  addUrl: (rawUrl: string, label?: string) => CustomBackdrop;
  mergeExternalBackdrops: (incoming: CustomBackdrop[]) => number;
  removeBackdrop: (id: string) => void;
  renameBackdrop: (id: string, label: string) => void;
}

const CustomBackdropContext = createContext<CustomBackdropContextValue | null>(
  null
);

export function CustomBackdropProvider({ children }: { children: ReactNode }) {
  const [customBackdrops, setCustomBackdrops] = useState<CustomBackdrop[]>(() =>
    loadCustomBackdrops()
  );

  useEffect(() => {
    saveCustomBackdrops(customBackdrops);
  }, [customBackdrops]);

  const fileMediaIds = useMemo(
    () =>
      customBackdrops
        .filter((b) => b.source === 'file' && b.mediaId)
        .map((b) => b.mediaId as string),
    [customBackdrops]
  );

  const customMediaUrls = useSlideMediaUrls(undefined, fileMediaIds);

  const customOptions = useMemo(
    () =>
      customBackdrops.map((item) =>
        buildCustomBackdropOption(item, customMediaUrls)
      ),
    [customBackdrops, customMediaUrls]
  );

  const resolveBackdrop = useCallback(
    (id: string): BackdropOption => {
      const found = customOptions.find((opt) => opt.id === id);
      if (found && found.imageUrl) return found;
      return getBackdropById(id as BackdropOption['id']);
    },
    [customOptions]
  );

  const addFiles = useCallback(
    async (files: FileList | File[]): Promise<CustomBackdrop[]> => {
      const list = Array.from(files);
      if (list.length === 0) return [];
      const created: CustomBackdrop[] = [];
      for (const file of list) {
        const mediaId = await processAndSaveImageFile(file);
        created.push({
          id: `custom-file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          label: deriveBackdropLabelFromFileName(file.name),
          source: 'file',
          mediaId,
          isLight: false,
          defaultScrim: 38,
          createdAt: Date.now(),
        });
      }
      setCustomBackdrops((prev) => [...created, ...prev]);
      return created;
    },
    []
  );

  const addUrl = useCallback((rawUrl: string, label?: string): CustomBackdrop => {
    const item = createUrlCustomBackdrop(rawUrl, label);
    setCustomBackdrops((prev) => [item, ...prev]);
    return item;
  }, []);

  const mergeExternalBackdrops = useCallback(
    (incoming: CustomBackdrop[]): number => {
      if (incoming.length === 0) return 0;
      const existingUrls = new Set(customBackdrops.map((b) => b.url).filter(Boolean));
      const existingIds = new Set(customBackdrops.map((b) => b.id));
      const toAdd = incoming.filter(
        (item) =>
          item.source === 'url' &&
          item.url &&
          !existingIds.has(item.id) &&
          !existingUrls.has(item.url)
      );
      if (toAdd.length === 0) return 0;
      setCustomBackdrops((prev) => {
        const prevUrls = new Set(prev.map((b) => b.url).filter(Boolean));
        const prevIds = new Set(prev.map((b) => b.id));
        const fresh = incoming.filter(
          (item) =>
            item.source === 'url' &&
            item.url &&
            !prevIds.has(item.id) &&
            !prevUrls.has(item.url)
        );
        return fresh.length > 0 ? [...fresh, ...prev] : prev;
      });
      return toAdd.length;
    },
    [customBackdrops]
  );

  const removeBackdrop = useCallback((id: string) => {
    setCustomBackdrops((prev) => {
      const target = prev.find((b) => b.id === id);
      if (target?.source === 'file' && target.mediaId) {
        void deleteMediaBlobs([target.mediaId]);
      }
      return prev.filter((b) => b.id !== id);
    });
  }, []);

  const renameBackdrop = useCallback((id: string, label: string) => {
    const clean = label.trim().slice(0, 40);
    if (!clean) return;
    setCustomBackdrops((prev) =>
      prev.map((b) => (b.id === id ? { ...b, label: clean } : b))
    );
  }, []);

  const value = useMemo<CustomBackdropContextValue>(
    () => ({
      customBackdrops,
      customOptions,
      customMediaUrls,
      resolveBackdrop,
      addFiles,
      addUrl,
      mergeExternalBackdrops,
      removeBackdrop,
      renameBackdrop,
    }),
    [
      customBackdrops,
      customOptions,
      customMediaUrls,
      resolveBackdrop,
      addFiles,
      addUrl,
      mergeExternalBackdrops,
      removeBackdrop,
      renameBackdrop,
    ]
  );

  return (
    <CustomBackdropContext.Provider value={value}>
      {children}
    </CustomBackdropContext.Provider>
  );
}

export function useCustomBackdrops(): CustomBackdropContextValue {
  const ctx = useContext(CustomBackdropContext);
  if (!ctx) {
    throw new Error('useCustomBackdrops must be used inside CustomBackdropProvider');
  }
  return ctx;
}
