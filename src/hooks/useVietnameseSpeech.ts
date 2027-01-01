import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

function mapSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Chưa được cấp quyền micro. Hãy cho phép quyền micro trên trình duyệt rồi thử lại.';
    case 'no-speech':
      return 'Chưa nghe thấy giọng nói. Hãy thử nói gần micro hơn.';
    case 'audio-capture':
      return 'Không tìm thấy micro trên thiết bị.';
    case 'network':
      return 'Cần kết nối mạng để nhận diện giọng nói tiếng Việt.';
    case 'aborted':
      return '';
    default:
      return 'Không thể nhận diện giọng nói lúc này. Hãy thử lại.';
  }
}

export interface UseVietnameseSpeechOptions {
  continuous?: boolean;
  lang?: string;
  onFinalTranscript?: (text: string) => void;
  onInterimTranscript?: (text: string) => void;
  onError?: (message: string) => void;
}

export function useVietnameseSpeech({
  continuous = false,
  lang = 'vi-VN',
  onFinalTranscript,
  onInterimTranscript,
  onError,
}: UseVietnameseSpeechOptions) {
  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const supported = isSpeechRecognitionSupported();

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const callbacksRef = useRef({ onFinalTranscript, onInterimTranscript, onError });
  callbacksRef.current = { onFinalTranscript, onInterimTranscript, onError };

  const stop = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors when already ended
    }
    setListening(false);
    setInterimText('');
  }, []);

  const start = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      const msg =
        'Trình duyệt này chưa hỗ trợ nhận diện giọng nói. Hãy dùng Chrome, Edge hoặc bản .exe trên Windows.';
      setError(msg);
      callbacksRef.current.onError?.(msg);
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore abort error
      }
      recognitionRef.current = null;
    }

    setError(null);
    setInterimText('');

    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = continuous;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setListening(true);
    };

    rec.onresult = (ev) => {
      let interim = '';
      let finalChunk = '';
      for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
        const res = ev.results[i];
        const transcript = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalChunk += transcript;
        } else {
          interim += transcript;
        }
      }
      const cleanInterim = interim.trim();
      setInterimText(cleanInterim);
      callbacksRef.current.onInterimTranscript?.(cleanInterim);

      const cleanFinal = finalChunk.trim();
      if (cleanFinal) {
        setInterimText('');
        callbacksRef.current.onFinalTranscript?.(cleanFinal);
      }
    };

    rec.onerror = (ev) => {
      const msg = mapSpeechError(ev.error);
      if (msg) {
        setError(msg);
        callbacksRef.current.onError?.(msg);
      }
      setListening(false);
      setInterimText('');
    };

    rec.onend = () => {
      setListening(false);
      setInterimText('');
      if (recognitionRef.current === rec) {
        recognitionRef.current = null;
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      const msg = 'Không thể bắt đầu micro. Hãy thử bấm lại.';
      setError(msg);
      callbacksRef.current.onError?.(msg);
      setListening(false);
      recognitionRef.current = null;
    }
  }, [continuous, lang]);

  const toggle = useCallback(() => {
    if (listening) {
      stop();
    } else {
      start();
    }
  }, [listening, start, stop]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup abort error
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  return {
    supported,
    listening,
    interimText,
    error,
    start,
    stop,
    toggle,
    clearError: () => setError(null),
  };
}
