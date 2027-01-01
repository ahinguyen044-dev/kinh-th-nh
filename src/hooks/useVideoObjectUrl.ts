import { useEffect, useState } from 'react';
import { getStoredVideoBlob } from '../utils/videoStore';

export function useVideoObjectUrl(videoId: string | null | undefined): {
  url: string | null;
  loading: boolean;
  error: string | null;
} {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!videoId) {
      setUrl(null);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setLoading(true);
    setError(null);

    void getStoredVideoBlob(videoId)
      .then((blob) => {
        if (cancelled) return;
        if (!blob) {
          setUrl(null);
          setError('Không tìm thấy tệp video trong bộ nhớ trình duyệt.');
          setLoading(false);
          return;
        }
        createdUrl = URL.createObjectURL(blob);
        setUrl(createdUrl);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setUrl(null);
        setError('Không thể đọc tệp video.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [videoId]);

  return { url, loading, error };
}
