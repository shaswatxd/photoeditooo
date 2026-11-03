import React from 'react';

interface RulersProps {
  width: number;
  height: number;
  zoom: number;
  panX: number;
  panY: number;
}

export const Rulers: React.FC<RulersProps> = ({ width, height, zoom, panX, panY }) => {
  const step = 50 * zoom;

  return (
    <>
      {/* Corner box */}
      <div className="absolute top-0 left-0 w-4 h-4 bg-pea-darkest border-r border-b border-pea-border z-20 text-[8px] text-pea-text/50 flex items-center justify-center font-mono">
        px
      </div>

      {/* Horizontal Ruler */}
      <div className="absolute top-0 left-4 right-0 h-4 bg-pea-darker border-b border-pea-border overflow-hidden z-10 pointer-events-none select-none">
        <svg className="w-full h-full text-pea-text/60 text-[9px] font-mono">
          {Array.from({ length: Math.ceil(width / Math.max(10, step)) + 5 }).map((_, i) => {
            const docX = i * 50;
            const screenX = docX * zoom + panX;
            return (
              <g key={i}>
                <line x1={screenX} y1={8} x2={screenX} y2={16} stroke="#3f3f3f" strokeWidth={1} />
                <text x={screenX + 2} y={11} fill="#888888">
                  {docX}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Vertical Ruler */}
      <div className="absolute top-4 left-0 bottom-0 w-4 bg-pea-darker border-r border-pea-border overflow-hidden z-10 pointer-events-none select-none">
        <svg className="w-full h-full text-pea-text/60 text-[9px] font-mono">
          {Array.from({ length: Math.ceil(height / Math.max(10, step)) + 5 }).map((_, i) => {
            const docY = i * 50;
            const screenY = docY * zoom + panY;
            return (
              <g key={i}>
                <line x1={8} y1={screenY} x2={16} y2={screenY} stroke="#3f3f3f" strokeWidth={1} />
                <text x={2} y={screenY - 2} fill="#888888" transform={`rotate(-90 2,${screenY - 2})`}>
                  {docY}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </>
  );
};
