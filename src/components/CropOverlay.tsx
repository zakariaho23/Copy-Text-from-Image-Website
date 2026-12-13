import { useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { CropRegion } from '../types/ocr';

type HandleKind = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface DragSession {
  kind: HandleKind;
  pointerId: number;
  startX: number;
  startY: number;
  startCrop: CropRegion;
  rectWidth: number;
  rectHeight: number;
}

interface CropOverlayProps {
  crop: CropRegion;
  onChange: (next: CropRegion) => void;
  disabled?: boolean;
}

const MIN_SIZE = 0.06;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function CropOverlay({ crop, onChange, disabled = false }: CropOverlayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sessionRef = useRef<DragSession | null>(null);

  const startDrag = (kind: HandleKind) => (event: ReactPointerEvent<HTMLElement>) => {
    if (disabled) return;
    event.preventDefault();
    event.stopPropagation();

    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    sessionRef.current = {
      kind,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startCrop: crop,
      rectWidth: rect.width,
      rectHeight: rect.height,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const session = sessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;

    const dx = (event.clientX - session.startX) / session.rectWidth;
    const dy = (event.clientY - session.startY) / session.rectHeight;
    const s = session.startCrop;

    if (session.kind === 'move') {
      onChange({
        x: clamp(s.x + dx, 0, 1 - s.width),
        y: clamp(s.y + dy, 0, 1 - s.height),
        width: s.width,
        height: s.height,
      });
      return;
    }

    let left = s.x;
    let top = s.y;
    let right = s.x + s.width;
    let bottom = s.y + s.height;

    if (session.kind.includes('w')) {
      left = clamp(s.x + dx, 0, right - MIN_SIZE);
    }
    if (session.kind.includes('e')) {
      right = clamp(s.x + s.width + dx, left + MIN_SIZE, 1);
    }
    if (session.kind.includes('n')) {
      top = clamp(s.y + dy, 0, bottom - MIN_SIZE);
    }
    if (session.kind.includes('s')) {
      bottom = clamp(s.y + s.height + dy, top + MIN_SIZE, 1);
    }

    onChange({
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    });
  };

  const endDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const session = sessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    sessionRef.current = null;
  };

  const corners: { kind: HandleKind; posClass: string; cursorClass: string }[] = [
    { kind: 'nw', posClass: '-left-4 -top-4', cursorClass: 'cursor-nwse-resize' },
    { kind: 'ne', posClass: '-right-4 -top-4', cursorClass: 'cursor-nesw-resize' },
    { kind: 'sw', posClass: '-bottom-4 -left-4', cursorClass: 'cursor-nesw-resize' },
    { kind: 'se', posClass: '-bottom-4 -right-4', cursorClass: 'cursor-nwse-resize' },
  ];

  const edges: {
    kind: HandleKind;
    posClass: string;
    pillClass: string;
    cursorClass: string;
  }[] = [
    {
      kind: 'n',
      posClass: 'left-1/2 -top-4 -translate-x-1/2',
      pillClass: 'h-1.5 w-6',
      cursorClass: 'cursor-ns-resize',
    },
    {
      kind: 's',
      posClass: 'left-1/2 -bottom-4 -translate-x-1/2',
      pillClass: 'h-1.5 w-6',
      cursorClass: 'cursor-ns-resize',
    },
    {
      kind: 'w',
      posClass: '-left-4 top-1/2 -translate-y-1/2',
      pillClass: 'h-6 w-1.5',
      cursorClass: 'cursor-ew-resize',
    },
    {
      kind: 'e',
      posClass: '-right-4 top-1/2 -translate-y-1/2',
      pillClass: 'h-6 w-1.5',
      cursorClass: 'cursor-ew-resize',
    },
  ];

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 overflow-hidden touch-none select-none"
      aria-label="Crop region selector"
    >
      <div
        role="presentation"
        onPointerDown={startDrag('move')}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="absolute cursor-move border-2 border-white shadow-[0_0_0_9999px_rgba(15,23,42,0.52)]"
        style={{
          left: `${crop.x * 100}%`,
          top: `${crop.y * 100}%`,
          width: `${crop.width * 100}%`,
          height: `${crop.height * 100}%`,
        }}
      >
        {/* Subtle rule-of-thirds guides */}
        <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
          <div className="border-b border-r border-white/25" />
          <div className="border-b border-r border-white/25" />
          <div className="border-b border-white/25" />
          <div className="border-b border-r border-white/25" />
          <div className="border-b border-r border-white/25" />
          <div className="border-b border-white/25" />
          <div className="border-r border-white/25" />
          <div className="border-r border-white/25" />
          <div />
        </div>

        {/* Corner handles with generous mobile touch targets */}
        {corners.map(({ kind, posClass, cursorClass }) => (
          <div
            key={kind}
            role="slider"
            aria-label={`Resize ${kind} corner`}
            aria-valuenow={Math.round(crop.width * 100)}
            tabIndex={0}
            onPointerDown={startDrag(kind)}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className={`absolute flex h-8 w-8 items-center justify-center touch-none ${posClass} ${cursorClass}`}
          >
            <span className="h-3.5 w-3.5 rounded-sm border-2 border-blue-600 bg-white shadow-sm" />
          </div>
        ))}

        {/* Edge handles */}
        {edges.map(({ kind, posClass, pillClass, cursorClass }) => (
          <div
            key={kind}
            role="slider"
            aria-label={`Resize ${kind} edge`}
            aria-valuenow={Math.round(crop.height * 100)}
            tabIndex={0}
            onPointerDown={startDrag(kind)}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className={`absolute flex h-8 w-8 items-center justify-center touch-none ${posClass} ${cursorClass}`}
          >
            <span
              className={`rounded-full border border-blue-600 bg-white shadow-sm ${pillClass}`}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
