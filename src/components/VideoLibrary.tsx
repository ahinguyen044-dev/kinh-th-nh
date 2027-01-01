import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Film,
  Maximize2,
  Pause,
  Pencil,
  Play,
  Presentation,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useVideoObjectUrl } from '../hooks/useVideoObjectUrl';
import { normalizeSearchText } from '../utils/folderSearch';
import {
  formatFileSize,
  formatVideoDuration,
  type StoredVideoItem,
  type VideoFitMode,
} from '../utils/videoStore';

interface VideoLibraryProps {
  videos: StoredVideoItem[];
  activeProjectingVideoId?: string | null;
  projectingPlaying?: boolean;
  onImportFiles: (files: FileList | File[]) => Promise<void>;
  onRenameVideo: (id: string, title: string) => Promise<void>;
  onDeleteVideo: (id: string) => Promise<void>;
  onPresentVideo: (
    video: StoredVideoItem,
    opts?: {
      startAt?: number;
      muted?: boolean;
      volume?: number;
      loop?: boolean;
      fit?: VideoFitMode;
      playing?: boolean;
    }
  ) => void;
  onSyncPlayback?: (
    patch: {
      playing?: boolean;
      currentTime?: number;
      muted?: boolean;
      volume?: number;
      loop?: boolean;
      fit?: VideoFitMode;
    },
    bumpSeq?: boolean
  ) => void;
  onNotify: (msg: string) => void;
}

export function VideoLibrary({
  videos,
  activeProjectingVideoId,
  onImportFiles,
  onRenameVideo,
  onDeleteVideo,
  onPresentVideo,
  onSyncPlayback,
  onNotify,
}: VideoLibraryProps) {
  const [selectedId, setSelectedId] = useState<string>(videos[0]?.id ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [importing, setImporting] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Embedded monitor preview controls
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [loop, setLoop] = useState(false);
  const [fit, setFit] = useState<VideoFitMode>('contain');

  const filteredVideos = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    if (!q) return videos;
    return videos.filter(
      (v) =>
        normalizeSearchText(v.title).includes(q) ||
        normalizeSearchText(v.fileName).includes(q)
    );
  }, [videos, searchQuery]);

  const selectedVideo = useMemo(
    () =>
      filteredVideos.find((v) => v.id === selectedId) ??
      videos.find((v) => v.id === selectedId) ??
      filteredVideos[0] ??
      null,
    [filteredVideos, videos, selectedId]
  );

  useEffect(() => {
    if (videos.length > 0 && !videos.some((v) => v.id === selectedId)) {
      setSelectedId(videos[0].id);
    }
  }, [videos, selectedId]);

  useEffect(() => {
    setPreviewPlaying(false);
    setPreviewTime(0);
    setPreviewDuration(selectedVideo?.durationSec ?? 0);
  }, [selectedVideo?.id, selectedVideo?.durationSec]);

  const { url: previewUrl, loading: previewLoading, error: previewError } =
    useVideoObjectUrl(selectedVideo?.id ?? null);

  const isProjectingSelected = Boolean(
    selectedVideo && activeProjectingVideoId === selectedVideo.id
  );

  const handleFilesSelected = useCallback(
    async (files: FileList | File[] | null) => {
      if (!files || files.length === 0) return;
      setImporting(true);
      try {
        await onImportFiles(files);
      } finally {
        setImporting(false);
      }
    },
    [onImportFiles]
  );

  const togglePreviewPlay = () => {
    const el = previewVideoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().then(() => {
        setPreviewPlaying(true);
        if (isProjectingSelected) {
          onSyncPlayback?.({ playing: true, currentTime: el.currentTime }, false);
        }
      }).catch(() => {
        onNotify('Không thể phát video này trên trình duyệt.');
      });
    } else {
      el.pause();
      setPreviewPlaying(false);
      if (isProjectingSelected) {
        onSyncPlayback?.({ playing: false, currentTime: el.currentTime }, false);
      }
    }
  };

  const handleSeekPreview = (nextTime: number) => {
    const el = previewVideoRef.current;
    if (!el) return;
    el.currentTime = nextTime;
    setPreviewTime(nextTime);
    if (isProjectingSelected) {
      onSyncPlayback?.({ currentTime: nextTime }, true);
    }
  };

  return (
    <div className="w-full px-3 sm:px-4 lg:px-5 xl:px-6 py-4 md:py-5 space-y-5">
      {/* Header & primary import button */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-[-0.025em] text-[var(--app-text)]">
            Thư viện & Trình chiếu Video
          </h1>
          <p className="mt-1 text-sm text-[var(--app-muted)]">
            Nhập tệp video MP4, WebM, MOV, MKV lưu trên máy và trình chiếu thẳng như slide sang màn 1 hoặc màn 2.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="video/*,.mp4,.m4v,.mov,.webm,.ogg,.ogv,.mkv"
            onChange={(e) => {
              void handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-[10px] app-accent-btn disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>{importing ? 'Đang nhập video...' : 'Nhập file video'}</span>
          </button>
        </div>
      </div>

      {/* Main split workspace: Library list + Built-in live player */}
      <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-5 items-start">
        {/* Left: Video library list & drop zone */}
        <aside
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void handleFilesSelected(e.dataTransfer.files);
          }}
          className={`rounded-[16px] app-sidebar backdrop-blur-xl border p-4 space-y-3 transition-colors ${
            dragOver ? 'ring-2 ring-[var(--app-accent)] bg-[var(--app-accent-soft)]' : ''
          }`}
        >
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--app-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm video theo tên..."
              aria-label="Tìm video theo tên"
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-[8px] app-input border border-transparent focus:border-[var(--app-accent)] outline-none"
            />
          </div>

          {filteredVideos.length === 0 ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-10 px-4 border border-dashed border-[var(--app-border)] rounded-[12px] text-center space-y-2 hover:border-[var(--app-accent)] transition-colors cursor-pointer"
            >
              <Film className="w-8 h-8 mx-auto text-[var(--app-accent)] opacity-80" aria-hidden="true" />
              <p className="text-sm font-semibold text-[var(--app-text)]">
                {searchQuery.trim() ? 'Không tìm thấy video phù hợp' : 'Chưa có video nào'}
              </p>
              <p className="text-xs text-[var(--app-muted)]">
                Kéo thả tệp video vào đây hoặc bấm để chọn từ máy tính (tối đa 500 MB/video).
              </p>
            </button>
          ) : (
            <div className="max-h-[560px] overflow-y-auto -mx-1 px-1 space-y-2">
              {filteredVideos.map((video) => {
                const selected = selectedVideo?.id === video.id;
                const isLive = activeProjectingVideoId === video.id;
                const isRenaming = renamingId === video.id;

                return (
                  <div
                    key={video.id}
                    className={`rounded-[12px] p-2 border transition-colors ${
                      selected
                        ? 'bg-[var(--app-accent-soft)] border-[var(--app-accent)]/35'
                        : 'bg-[var(--app-card)] border-[var(--app-border)] app-hover'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedId(video.id)}
                        className="relative w-24 aspect-video rounded-[7px] overflow-hidden bg-black shrink-0 cursor-pointer"
                        aria-label={`Chọn video ${video.title}`}
                      >
                        {video.thumbnailDataUrl ? (
                          <img
                            src={video.thumbnailDataUrl}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/60">
                            <Film className="w-5 h-5" aria-hidden="true" />
                          </div>
                        )}
                        {video.durationSec > 0 && (
                          <span className="absolute bottom-1 right-1 px-1 py-0.5 text-[10px] font-mono tabular-nums rounded bg-black/75 text-white leading-none">
                            {formatVideoDuration(video.durationSec)}
                          </span>
                        )}
                      </button>

                      <div className="flex-1 min-w-0 space-y-1">
                        {isRenaming ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              autoFocus
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && renameDraft.trim()) {
                                  void onRenameVideo(video.id, renameDraft.trim());
                                  setRenamingId(null);
                                }
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              aria-label="Tên video mới"
                              className="flex-1 min-w-0 px-2 py-1 text-xs rounded-[6px] app-input border border-[var(--app-accent)] outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (renameDraft.trim()) {
                                  void onRenameVideo(video.id, renameDraft.trim());
                                }
                                setRenamingId(null);
                              }}
                              aria-label="Lưu tên video"
                              className="p-1 text-[var(--app-accent)] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedId(video.id)}
                            className="block w-full text-left cursor-pointer"
                          >
                            <p className="text-[12.5px] font-semibold text-[var(--app-text)] line-clamp-2 leading-snug">
                              {video.title}
                            </p>
                          </button>
                        )}
                        <div className="flex items-center justify-between gap-1 text-[10.5px] text-[var(--app-muted)]">
                          <span className="truncate font-mono tabular-nums">
                            {formatFileSize(video.sizeBytes)}
                            {isLive ? ' · Đang chiếu' : ''}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onPresentVideo(video, {
                                  startAt: 0,
                                  muted,
                                  volume,
                                  loop,
                                  fit,
                                  playing: true,
                                })
                              }
                              title="Chiếu ngay video này"
                              aria-label={`Chiếu video ${video.title}`}
                              className="p-1 rounded hover:bg-[var(--app-accent-soft)] text-[var(--app-accent)] cursor-pointer"
                            >
                              <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(video.id);
                                setRenameDraft(video.title);
                              }}
                              aria-label={`Đổi tên ${video.title}`}
                              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 text-[var(--app-muted)] cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                            </button>
                            {confirmDeleteId === video.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  void onDeleteVideo(video.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-rose-600 text-white cursor-pointer"
                              >
                                Xóa
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(video.id)}
                                aria-label={`Xóa ${video.title}`}
                                className="p-1 rounded hover:text-rose-500 text-[var(--app-muted)] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {videos.length > 0 && (
            <p className="text-[11px] text-[var(--app-muted)] pt-1 border-t border-[var(--app-border)]">
              Mẹo: kéo thả thêm tệp MP4 / WebM / MOV vào danh sách này để nhập nhanh.
            </p>
          )}
        </aside>

        {/* Right: Built-in video player stage & direct projection controls */}
        <section className="app-card border rounded-[18px] p-4 sm:p-6 space-y-4">
          {!selectedVideo ? (
            <div className="aspect-video rounded-[14px] bg-black/90 flex flex-col items-center justify-center text-center px-6 space-y-3 text-white">
              <Film className="w-10 h-10 text-white/50" aria-hidden="true" />
              <h2 className="text-lg font-semibold">Trình phát & chiếu Video trực tiếp</h2>
              <p className="text-xs sm:text-sm text-white/70 max-w-md">
                Nhập video bài giảng, lời chứng, hoạt cảnh lễ hoặc video nền thờ phượng để phát trực tiếp toàn màn hình hoặc chiếu sang màn 2 giống hệt slide.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[9px] app-accent-btn cursor-pointer"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Chọn video từ máy</span>
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-[var(--app-text)] truncate">
                    {selectedVideo.title}
                  </h2>
                  <p className="text-xs text-[var(--app-muted)] truncate">
                    {selectedVideo.fileName} · {formatFileSize(selectedVideo.sizeBytes)}
                    {selectedVideo.durationSec > 0
                      ? ` · ${formatVideoDuration(selectedVideo.durationSec)}`
                      : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onPresentVideo(selectedVideo, {
                      startAt: previewTime,
                      muted,
                      volume,
                      loop,
                      fit,
                      playing: true,
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-[10px] app-accent-btn cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Presentation className="w-4 h-4" aria-hidden="true" />
                  <span>{isProjectingSelected ? 'Chiếu lại / Sang màn 2' : 'Chiếu video ngay'}</span>
                </button>
              </div>

              {/* Video stage */}
              <div className="relative aspect-video w-full rounded-[14px] overflow-hidden bg-black flex items-center justify-center">
                {previewLoading ? (
                  <p className="text-sm text-white/70">Đang chuẩn bị trình phát...</p>
                ) : previewError ? (
                  <p role="alert" className="text-sm text-rose-400 px-6 text-center">
                    {previewError}
                  </p>
                ) : previewUrl ? (
                  <video
                    ref={previewVideoRef}
                    src={previewUrl}
                    playsInline
                    muted={muted}
                    loop={loop}
                    onClick={togglePreviewPlay}
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget;
                      if (Number.isFinite(v.duration)) setPreviewDuration(v.duration);
                      v.volume = volume;
                      v.muted = muted;
                    }}
                    onTimeUpdate={(e) => setPreviewTime(e.currentTarget.currentTime)}
                    onPlay={() => setPreviewPlaying(true)}
                    onPause={() => setPreviewPlaying(false)}
                    onEnded={() => {
                      if (!loop) setPreviewPlaying(false);
                    }}
                    className={`w-full h-full cursor-pointer ${
                      fit === 'cover' ? 'object-cover' : 'object-contain'
                    }`}
                  />
                ) : null}

                {!previewPlaying && previewUrl && !previewLoading && (
                  <button
                    type="button"
                    onClick={togglePreviewPlay}
                    aria-label="Phát xem trước"
                    className="p-4 rounded-full bg-black/55 hover:bg-[#0A84FF] text-white backdrop-blur-md transition-colors cursor-pointer absolute"
                  >
                    <Play className="w-7 h-7 fill-current ml-0.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Embedded player transport controls */}
              <div className="rounded-[12px] app-card-subtle border border-[var(--app-border)] p-3 space-y-2.5">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] tabular-nums text-[var(--app-muted)] w-11 text-right shrink-0">
                    {formatVideoDuration(previewTime)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(previewDuration, 0.1)}
                    step={0.1}
                    value={Math.min(previewTime, Math.max(previewDuration, 0.1))}
                    onChange={(e) => handleSeekPreview(Number(e.target.value))}
                    aria-label="Tua thời gian video"
                    className="flex-1 h-1.5 accent-[var(--app-accent)] cursor-pointer"
                  />
                  <span className="font-mono text-[11px] tabular-nums text-[var(--app-muted)] w-11 shrink-0">
                    {formatVideoDuration(previewDuration)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={togglePreviewPlay}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[8px] app-accent-btn cursor-pointer"
                    >
                      {previewPlaying ? (
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{previewPlaying ? 'Tạm dừng' : 'Phát thử'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSeekPreview(0)}
                      aria-label="Về đầu video"
                      title="Về đầu video"
                      className="p-1.5 rounded-[8px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !muted;
                        setMuted(next);
                        if (previewVideoRef.current) previewVideoRef.current.muted = next;
                        if (isProjectingSelected) onSyncPlayback?.({ muted: next }, false);
                      }}
                      aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'}
                      className="p-1.5 rounded-[8px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover cursor-pointer"
                    >
                      {muted || volume === 0 ? (
                        <VolumeX className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={muted ? 0 : volume}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setVolume(v);
                        setMuted(v === 0);
                        if (previewVideoRef.current) {
                          previewVideoRef.current.volume = v;
                          previewVideoRef.current.muted = v === 0;
                        }
                        if (isProjectingSelected) {
                          onSyncPlayback?.({ volume: v, muted: v === 0 }, false);
                        }
                      }}
                      aria-label="Âm lượng video"
                      className="w-20 h-1.5 accent-[var(--app-accent)] cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = !loop;
                        setLoop(next);
                        if (previewVideoRef.current) previewVideoRef.current.loop = next;
                        if (isProjectingSelected) onSyncPlayback?.({ loop: next }, false);
                      }}
                      aria-pressed={loop}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer ${
                        loop
                          ? 'app-accent-btn'
                          : 'border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Lặp lại</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next: VideoFitMode = fit === 'contain' ? 'cover' : 'contain';
                        setFit(next);
                        if (isProjectingSelected) onSyncPlayback?.({ fit: next }, false);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer whitespace-nowrap ${
                        fit === 'cover'
                          ? 'app-accent-btn'
                          : 'border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover'
                      }`}
                    >
                      <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{fit === 'cover' ? 'Tràn màn hình' : 'Vừa khung'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
