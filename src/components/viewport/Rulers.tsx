import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';

interface RulersProps {
  width: number;
  height: number;
  zoom: number;
  panX: number;
  panY: number;
}

export const Rulers: React.FC<RulersProps> = ({ width: _width, height: _height, zoom, panX, panY }) => {
  const addGuide = useEditorStore((s) => s.addGuide);

  // Ensure at least 65 screen pixels between labels so numbers NEVER overlap
  const minScreenLabelDistance = 65;
  const targetDocStep = minScreenLabelDistance / Math.max(0.005, zoom);

  const CANDIDATES = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
  const majorStep = CANDIDATES.find((c) => c >= targetDocStep) || 50000;
  const minorStep = majorStep / 5;

  // Horizontal ruler ticks across entire viewport width
  const screenW = typeof window !== 'undefined' ? window.innerWidth : 2000;
  const startDocX = Math.floor((-panX - 50) / Math.max(0.005, zoom) / minorStep) * minorStep;
  const endDocX = Math.ceil((screenW - panX + 50) / Math.max(0.005, zoom) / minorStep) * minorStep;

  const hTicks: { docVal: number; screenVal: number; isMajor: boolean }[] = [];
  let count = 0;
  for (let docX = startDocX; docX <= endDocX && count < 2500; docX += minorStep, count++) {
    const screenX = docX * zoom + panX;
    if (screenX >= 16 && screenX <= screenW + 50) {
      const isMajor = Math.round(docX) % majorStep === 0;
      hTicks.push({ docVal: Math.round(docX), screenVal: screenX, isMajor });
    }
  }

  // Vertical ruler ticks across entire viewport height
  const screenH = typeof window !== 'undefined' ? window.innerHeight : 2000;
  const startDocY = Math.floor((-panY - 50) / Math.max(0.005, zoom) / minorStep) * minorStep;
  const endDocY = Math.ceil((screenH - panY + 50) / Math.max(0.005, zoom) / minorStep) * minorStep;

  const vTicks: { docVal: number; screenVal: number; isMajor: boolean }[] = [];
  count = 0;
  for (let docY = startDocY; docY <= endDocY && count < 2500; docY += minorStep, count++) {
    const screenY = docY * zoom + panY;
    if (screenY >= 16 && screenY <= screenH + 50) {
      const isMajor = Math.round(docY) % majorStep === 0;
      vTicks.push({ docVal: Math.round(docY), screenVal: screenY, isMajor });
    }
  }

  const handleHorizontalPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rulerEl = e.currentTarget;
    const rulerRect = rulerEl.getBoundingClientRect();

    const handlePointerUp = (upEvent: PointerEvent) => {
      window.removeEventListener('pointerup', handlePointerUp);

      const clientY = upEvent.clientY;
      if (clientY > rulerRect.bottom) {
        const relY = clientY - rulerRect.bottom;
        const docY = (relY - panY) / zoom;
        addGuide({ type: 'h', pos: Math.round(docY) });
      }
    };

    window.addEventListener('pointerup', handlePointerUp);
  };

  const handleVerticalPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rulerEl = e.currentTarget;
    const rulerRect = rulerEl.getBoundingClientRect();

    const handlePointerUp = (upEvent: PointerEvent) => {
      window.removeEventListener('pointerup', handlePointerUp);

      const clientX = upEvent.clientX;
      if (clientX > rulerRect.right) {
        const relX = clientX - rulerRect.right;
        const docX = (relX - panX) / zoom;
        addGuide({ type: 'v', pos: Math.round(docX) });
      }
    };

    window.addEventListener('pointerup', handlePointerUp);
  };

  return (
    <>
      {/* Corner box */}
      <div className="absolute top-0 left-0 w-4 h-4 bg-pea-darkest border-r border-b border-pea-border z-20 text-ui-xs text-pea-text/60 flex items-center justify-center font-mono select-none">
        px
      </div>

      {/* Horizontal Ruler (Draggable for Guides) */}
      <div
        onPointerDown={handleHorizontalPointerDown}
        className="absolute top-0 left-4 right-0 h-4 bg-pea-darker border-b border-pea-border overflow-hidden z-10 pointer-events-auto cursor-ns-resize select-none touch-none"
        title="Drag down to add a horizontal guide"
      >
        <svg className="w-full h-full text-pea-text/70 text-[8.5px] font-mono pointer-events-none">
          {hTicks.map((t, idx) => (
            <g key={idx}>
              <line
                x1={t.screenVal}
                y1={t.isMajor ? 6 : 11}
                x2={t.screenVal}
                y2={16}
                stroke={t.isMajor ? '#4b5563' : '#374151'}
                strokeWidth={1}
              />
              {t.isMajor && (
                <text x={t.screenVal + 2} y={10} fill="#9ca3af" fontSize="8.5">
                  {t.docVal}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>

      {/* Vertical Ruler (Draggable for Guides) */}
      <div
        onPointerDown={handleVerticalPointerDown}
        className="absolute top-4 left-0 bottom-0 w-4 bg-pea-darker border-r border-pea-border overflow-hidden z-10 pointer-events-auto cursor-ew-resize select-none touch-none"
        title="Drag right to add a vertical guide"
      >
        <svg className="w-full h-full text-pea-text/70 text-[8.5px] font-mono pointer-events-none">
          {vTicks.map((t, idx) => (
            <g key={idx}>
              <line
                x1={t.isMajor ? 6 : 11}
                y1={t.screenVal}
                x2={16}
                y2={t.screenVal}
                stroke={t.isMajor ? '#4b5563' : '#374151'}
                strokeWidth={1}
              />
              {t.isMajor && (
                <text
                  x={2}
                  y={t.screenVal - 2}
                  fill="#9ca3af"
                  fontSize="8.5"
                  transform={`rotate(-90 2,${t.screenVal - 2})`}
                >
                  {t.docVal}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
    </>
  );
};
