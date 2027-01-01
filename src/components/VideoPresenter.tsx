import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useVideoObjectUrl } from '../hooks/useVideoObjectUrl';
import {
  formatVideoDuration,
  type StoredVideoItem,
  type VideoFitMode,
} from '../utils/videoStore';

interface VideoPresenterProps {
  video: StoredVideoItem;
  playlist: StoredVideoItem[];
  onSelectVideo: (video: StoredVideoItem) => void;
  onClose: () => void;
}

export function VideoPresenter({
  video,
  playlist,
  onSelectVideo,
  onClose,
}: VideoPresenterProps) {
  const { url, loading, error } = useVideoObjectUrl(video.id);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  const [playing, setPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(video.durationSec || 0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [loop, setLoop] = useState(false);
  const [fit, setFit] = useState<VideoFitMode>('contain');
  const [blackout, setBlackout] = useState(false);
  const [whiteout, setWhiteout] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);

  const currentIdx = playlist.findIndex((item) => item.id === video.id);
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx < playlist.length - 1;

  const bumpControls = useCallback(() => {
    setControlsVisible(true);
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 2800);
  }, []);

  useEffect(() => {
    setCurrentTime(0);
    setDuration(video.durationSec || 0);
    setPlaying(true);
    setBlackout(false);
    setWhiteout(false);
    bumpControls();
  }, [video.id, video.durationSec, bumpControls]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !url) return;
    el.muted = muted;
    el.volume = volume;
    el.loop = loop;
  }, [muted, volume, loop, url]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !url) return;
    if (playing && !blackout && !whiteout) {
      void el.play().catch(() => {
        setPlaying(false);
      });
    } else {
      el.pause();
    }
  }, [playing, blackout, whiteout, url]);

  const togglePlay = useCallback(() => {
    setPlaying((p) => !p);
    bumpControls();
  }, [bumpControls]);

  const seekBy = useCallback(
    (deltaSec: number) => {
      const el = videoRef.current;
      if (!el) return;
      const target = Math.min(el.duration || duration || 0, Math.max(0, el.currentTime + deltaSec));
      el.currentTime = target;
      setCurrentTime(target);
      bumpControls();
    },
    [duration, bumpControls]
  );

  const handleSeekInput = (value: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = value;
    setCurrentTime(value);
  };

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        } else {
          onClose();
        }
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        seekBy(-10);
      } else if (e.key === 'ArrowRight') {
        seekBy(10);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'b') {
        setBlackout((b) => !b);
        setWhiteout(false);
      } else if (e.key.toLowerCase() === 'w') {
        setWhiteout((w) => !w);
        setBlackout(false);
      } else if (e.key.toLowerCase() === 'f') {
        void toggleFullscreen();
      } else if (e.key.toLowerCase() === 'l') {
        setLoop((l) => !l);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, togglePlay, seekBy, toggleFullscreen]);

  useEffect(() => {
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Trình chiếu video: ${video.title}`}
      data-testid="video-presenter"
      onMouseMove={bumpControls}
      className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center overflow-hidden select-none"
    >
      {/* Main full-screen video canvas */}
      {loading ? (
        <p className="text-sm text-[#F4F1EA]/75">Đang tải video...</p>
      ) : error ? (
        <p role="alert" className="text-sm text-rose-400 px-6 text-center">
          {error}
        </p>
      ) : url ? (
        <video
          ref={videoRef}
          src={url}
          playsInline
          autoPlay
          muted={muted}
          loop={loop}
          onClick={togglePlay}
          onDoubleClick={() => void toggleFullscreen()}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (Number.isFinite(v.duration)) setDuration(v.duration);
            v.volume = volume;
            v.muted = muted;
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            if (!loop) setPlaying(false);
          }}
          className={`w-full h-full cursor-pointer ${
            fit === 'cover' ? 'object-cover' : 'object-contain'
          }`}
        />
      ) : null}

      {/* Blackout / Whiteout overlays */}
      {blackout && (
        <div
          aria-label="Màn đen"
          className="absolute inset-0 z-20 bg-black animate-backdrop-fade"
        />
      )}
      {whiteout && (
        <div
          aria-label="Màn trắng"
          className="absolute inset-0 z-20 bg-[#FCFBF7] animate-backdrop-fade"
        />
      )}

      {/* Top minimal bar */}
      <div
        className={`fixed top-0 inset-x-0 z-30 flex items-center justify-between gap-3 px-5 py-3.5 bg-gradient-to-b from-black/75 via-black/35 to-transparent transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="min-w-0">
          <h1 className="text-sm sm:text-base font-semibold text-white truncate">
            {video.title}
          </h1>
          <p className="text-[11px] text-white/65 truncate">
            Space: phát/dừng · ←/→: tua 10s · B/W: đen/trắng · F: toàn màn hình · ESC: đóng
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Thu nhỏ màn hình' : 'Toàn màn hình'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white/15 hover:bg-white/25 text-white backdrop-blur-md cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isFullscreen ? 'Thu nhỏ' : 'Toàn màn'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trình chiếu video"
            className="p-2 rounded-lg bg-white/15 hover:bg-rose-600 text-white backdrop-blur-md cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Bottom floating liquid glass video control dock */}
      <div
        className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,760px)] rounded-2xl bg-[#1D1D1F]/84 backdrop-blur-2xl border border-white/15 px-4 py-3 text-white shadow-2xl space-y-2.5 transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Seek bar */}
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] tabular-nums text-white/80 w-11 text-right shrink-0">
            {formatVideoDuration(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(duration, 0.1)}
            step={0.1}
            value={Math.min(currentTime, Math.max(duration, 0.1))}
            onChange={(e) => handleSeekInput(Number(e.target.value))}
            aria-label="Thanh tua video"
            className="flex-1 h-1.5 accent-[#0A84FF] cursor-pointer"
          />
          <span className="font-mono text-[11px] tabular-nums text-white/70 w-11 shrink-0">
            {formatVideoDuration(duration)}
          </span>
        </div>

        {/* Transport buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {hasPrev && (
              <button
                type="button"
                onClick={() => onSelectVideo(playlist[currentIdx - 1])}
                aria-label="Video trước"
                className="p-1.5 rounded-lg hover:bg-white/12 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => seekBy(-10)}
              aria-label="Lùi 10 giây"
              title="Lùi 10 giây"
              className="p-1.5 rounded-lg hover:bg-white/12 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Tạm dừng' : 'Phát video'}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-[#0A84FF] hover:bg-[#409CFF] text-white cursor-pointer"
            >
              {playing ? (
                <Pause className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{playing ? 'Tạm dừng' : 'Phát'}</span>
            </button>
            <button
              type="button"
              onClick={() => seekBy(10)}
              aria-label="Tiến 10 giây"
              title="Tiến 10 giây"
              className="p-1.5 rounded-lg hover:bg-white/12 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" aria-hidden="true" />
            </button>
            {hasNext && (
              <button
                type="button"
                onClick={() => onSelectVideo(playlist[currentIdx + 1])}
                aria-label="Video tiếp theo"
                className="p-1.5 rounded-lg hover:bg-white/12 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'}
              className="p-1.5 rounded-lg hover:bg-white/12 cursor-pointer"
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-4 h-4 text-rose-400" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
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
              }}
              aria-label="Âm lượng"
              className="w-16 h-1.5 accent-[#0A84FF] cursor-pointer hidden sm:block"
            />
            <button
              type="button"
              onClick={() => setLoop((l) => !l)}
              aria-pressed={loop}
              title="Lặp lại liên tục (L)"
              className={`px-2 py-1.5 text-[11px] font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer ${
                loop ? 'bg-[#0A84FF] text-white' : 'hover:bg-white/12 text-white/80'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Lặp</span>
            </button>
            <button
              type="button"
              onClick={() => setFit((f) => (f === 'contain' ? 'cover' : 'contain'))}
              title="Chế độ khung hình"
              className={`px-2 py-1.5 text-[11px] font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                fit === 'cover' ? 'bg-[#0A84FF] text-white' : 'hover:bg-white/12 text-white/80'
              }`}
            >
              {fit === 'cover' ? 'Tràn màn' : 'Vừa khung'}
            </button>
            <button
              type="button"
              onClick={() => {
                setBlackout((b) => !b);
                setWhiteout(false);
              }}
              aria-pressed={blackout}
              title="Màn đen (B)"
              className={`p-1.5 rounded-lg cursor-pointer ${
                blackout ? 'bg-[#0A84FF] text-white' : 'hover:bg-white/12 text-white/80'
              }`}
            >
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setWhiteout((w) => !w);
                setBlackout(false);
              }}
              aria-pressed={whiteout}
              title="Màn trắng (W)"
              className={`p-1.5 rounded-lg cursor-pointer ${
                whiteout ? 'bg-[#0A84FF] text-white' : 'hover:bg-white/12 text-white/80'
              }`}
            >
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
