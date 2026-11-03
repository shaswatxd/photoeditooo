import React from 'react';

interface RulersProps {
  width: number;
  height: number;
  zoom: number;
  panX: number;
  panY: number;
}

export const Rulers: React.FC<RulersProps> = ({ width, height, zoom, panX, panY }) => {
  // Ensure at least 65 screen pixels between labels so numbers NEVER overlap
  const minScreenLabelDistance = 65;
  const targetDocStep = minScreenLabelDistance / Math.max(0.005, zoom);

  const CANDIDATES = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
  const majorStep = CANDIDATES.find((c) => c >= targetDocStep) || 50000;
  const minorStep = majorStep / 5;

  // Horizontal ruler ticks
  const hTicks: { docVal: number; screenVal: number; isMajor: boolean }[] = [];
  const maxDocX = width + majorStep;
  for (let docX = 0; docX <= maxDocX; docX += minorStep) {
    const screenX = docX * zoom + panX;
    if (screenX >= -50 && screenX <= (typeof window !== 'undefined' ? window.innerWidth + 50 : 2000)) {
      const isMajor = Math.round(docX) % majorStep === 0;
      hTicks.push({ docVal: Math.round(docX), screenVal: screenX, isMajor });
    }
  }

  // Vertical ruler ticks
  const vTicks: { docVal: number; screenVal: number; isMajor: boolean }[] = [];
  const maxDocY = height + majorStep;
  for (let docY = 0; docY <= maxDocY; docY += minorStep) {
    const screenY = docY * zoom + panY;
    if (screenY >= -50 && screenY <= (typeof window !== 'undefined' ? window.innerHeight + 50 : 2000)) {
      const isMajor = Math.round(docY) % majorStep === 0;
      vTicks.push({ docVal: Math.round(docY), screenVal: screenY, isMajor });
    }
  }

  return (
    <>
      {/* Corner box */}
      <div className="absolute top-0 left-0 w-4 h-4 bg-pea-darkest border-r border-b border-pea-border z-20 text-[8px] text-pea-text/60 flex items-center justify-center font-mono select-none">
        px
      </div>

      {/* Horizontal Ruler */}
      <div className="absolute top-0 left-4 right-0 h-4 bg-pea-darker border-b border-pea-border overflow-hidden z-10 pointer-events-none select-none">
        <svg className="w-full h-full text-pea-text/70 text-[8.5px] font-mono">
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

      {/* Vertical Ruler */}
      <div className="absolute top-4 left-0 bottom-0 w-4 bg-pea-darker border-r border-pea-border overflow-hidden z-10 pointer-events-none select-none">
        <svg className="w-full h-full text-pea-text/70 text-[8.5px] font-mono">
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
