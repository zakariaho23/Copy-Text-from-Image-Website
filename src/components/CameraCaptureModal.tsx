import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, RefreshCw, Upload, X } from 'lucide-react';

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}

export function CameraCaptureModal({
  isOpen,
  onClose,
  onCapture,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [status, setStatus] = useState<'starting' | 'ready' | 'error'>('starting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      return;
    }

    let cancelled = false;
    setStatus('starting');
    setErrorMessage(null);

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!cancelled) {
          setStatus('error');
          setErrorMessage(
            'Live camera access is unavailable in this browser. You can still take or pick a photo directly below.',
          );
        }
        return;
      }

      try {
        stopStream();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput');
          if (!cancelled) setCanSwitchCamera(videoInputs.length > 1);
        } catch {
          // Ignore device enumeration errors
        }

        if (!cancelled) setStatus('ready');
      } catch (error) {
        if (!cancelled) {
          const msg =
            error instanceof Error && error.name === 'NotAllowedError'
              ? 'Camera permission was denied. Allow camera access in your browser settings or use the photo button below.'
              : 'Could not open your camera. Check that no other app is using it, or use the photo button below.';
          setStatus('error');
          setErrorMessage(msg);
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [isOpen, facingMode, stopStream]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        canvas.width = 0;
        canvas.height = 0;
        if (!blob) return;
        const file = new File([blob], `camera-scan-${Date.now()}.png`, {
          type: 'image/png',
        });
        stopStream();
        onCapture(file);
        onClose();
      },
      'image/png',
      0.95,
    );
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan with camera"
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-deep/75 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <input
        ref={fallbackInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) {
            onCapture(file);
            onClose();
          }
        }}
      />

      <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-navy-muted dark:bg-navy-surface">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-navy-muted">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-brand dark:text-brand-bright" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-navy dark:text-slate-100">
              Scan Document or Photo
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera scanner"
            className="rounded-md p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-navy dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="relative aspect-[4/3] w-full bg-navy-deep sm:aspect-video">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`h-full w-full object-cover ${status === 'ready' ? 'opacity-100' : 'opacity-0'}`}
          />

          {/* Subtle scanner corner brackets matching CopyText brand mark */}
          {status === 'ready' && (
            <div className="pointer-events-none absolute inset-6 sm:inset-8" aria-hidden="true">
              <div className="absolute left-0 top-0 h-7 w-7 rounded-tl-md border-l-2 border-t-2 border-brand-bright" />
              <div className="absolute right-0 top-0 h-7 w-7 rounded-tr-md border-r-2 border-t-2 border-brand-bright" />
              <div className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-md border-b-2 border-l-2 border-brand-bright" />
              <div className="absolute bottom-0 right-0 h-7 w-7 rounded-br-md border-b-2 border-r-2 border-brand-bright" />
            </div>
          )}

          {status === 'starting' && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-300">
              Starting camera…
            </div>
          )}

          {status === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
              <AlertCircle className="h-8 w-8 text-brand-bright" aria-hidden="true" />
              <p className="max-w-sm text-sm leading-relaxed text-slate-200">
                {errorMessage}
              </p>
              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Take or Choose Photo</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 dark:border-navy-muted">
          <div className="flex items-center gap-2">
            {canSwitchCamera && status === 'ready' && (
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-navy-muted dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Flip Camera</span>
              </button>
            )}
            <span className="hidden text-xs text-slate-500 sm:inline dark:text-slate-400">
              Align text flat inside the frame for sharpest results
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={status !== 'ready'}
              onClick={handleCaptureFrame}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>Capture Photo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
