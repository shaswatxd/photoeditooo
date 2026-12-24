import React, { useRef, useEffect, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { VectorPath } from '../../types/editor';
import { PenTool } from '../../core/tools/PenTool';
import type { BooleanPathOp } from '../../core/vector/pathBoolean';
import { notify } from '../common/ToastContainer';
import {
  Circle,
  SquareDashed,
  Plus,
  Trash2,
  Paintbrush,
  Spline,
} from 'lucide-react';

const PathThumbnail: React.FC<{ path: VectorPath }> = ({ path }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { document } = useEditorStore();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Dark checkerboard
    ctx.fillStyle = '#181818';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (path.anchors.length > 0) {
      const scaleX = canvas.width / Math.max(1, document.width);
      const scaleY = canvas.height / Math.max(1, document.height);

      ctx.save();
      ctx.scale(scaleX, scaleY);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5 / Math.min(scaleX, scaleY);
      PenTool.tracePath(ctx, path.anchors, path.closed);
      ctx.stroke();
      ctx.restore();
    }
  }, [path, document.width, document.height]);

  return (
    <canvas
      ref={canvasRef}
      width={32}
      height={22}
      className="border border-pea-border rounded-2xs mr-2.5 bg-pea-darkest pointer-events-none"
    />
  );
};

export const PathsPanel: React.FC = () => {
  const {
    paths,
    activePathId,
    setActivePath,
    addPath,
    deletePath,
    convertPathToSelection,
    makeWorkPathFromSelection,
    fillPath,
    strokePath,
    booleanPaths,
    selectionMask,
    activeTool,
    setActiveTool,
  } = useEditorStore();

  const [secondPathId, setSecondPathId] = useState<string>('');
  const otherPaths = paths.filter((p) => p.id !== activePathId);
  const resolvedSecondId =
    otherPaths.some((p) => p.id === secondPathId) ? secondPathId : otherPaths[0]?.id ?? '';

  const runBoolean = (op: BooleanPathOp) => {
    if (!activePathId || !resolvedSecondId) return;
    const created = booleanPaths(op, activePathId, resolvedSecondId);
    if (created.length === 0) {
      notify('Boolean operation produced an empty path', 'warn');
    }
  };

  const handleNewPath = () => {
    const newPath: VectorPath = {
      id: 'path_' + Math.random().toString(36).substring(2, 9),
      name: `Path ${paths.length + 1}`,
      anchors: [],
      closed: false,
    };
    addPath(newPath);
    if (activeTool !== 'pen') {
      setActiveTool('pen');
    }
  };

  return (
    <div className="flex flex-col h-full bg-pea-panel select-none text-xs text-pea-text">
      {/* Paths List */}
      <div className="flex-1 overflow-y-auto divide-y divide-pea-border/40">
        {paths.length === 0 ? (
          <div className="px-5 py-7 flex flex-col items-center gap-2 text-center animate-panel-in">
            <span className="text-ui-base font-medium text-pea-bright">No paths yet</span>
            <span className="text-ui-sm text-pea-text leading-relaxed">
              Draw one with the Pen tool, or use Select &gt; Turn selection into a path. Paths are handy for exact
              selections and clean shapes.
            </span>
            <button
              type="button"
              onClick={() => setActiveTool('pen')}
              className="dlg-btn mt-1.5"
            >
              Use the Pen tool
            </button>
          </div>
        ) : (
          paths.map((p) => {
            const isSelected = activePathId === p.id;
            return (
              <div
                key={p.id}
                onClick={() => setActivePath(p.id)}
                className={`flex items-center px-3 py-1.5 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-pea-accent/20 border-l-2 border-l-pea-accent text-pea-bright font-medium'
                    : 'hover:bg-pea-hover'
                }`}
              >
                <PathThumbnail path={p} />
                <div className="flex-1 flex items-center justify-between">
                  <span className="text-ui-sm">{p.name}</span>
                  <span className="text-ui-xs text-pea-text/50">
                    {p.anchors.length} {p.anchors.length === 1 ? 'pt' : 'pts'} {p.closed ? '(closed)' : ''}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Boolean Path Operations (visible when 2+ paths exist) */}
      {paths.length >= 2 && activePathId && (
        <div className="px-3 py-1.5 bg-pea-darker/80 border-t border-pea-border/70 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-ui-xs text-pea-text/70 shrink-0">Combine with:</span>
            <select
              aria-label="Second path for boolean operation"
              value={resolvedSecondId}
              onChange={(e) => setSecondPathId(e.target.value)}
              className="flex-1 min-w-0 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-ui-xs text-pea-bright rounded-2xs"
            >
              {otherPaths.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                ['union', 'Unite'],
                ['subtract', 'Subtract'],
                ['intersect', 'Intersect'],
                ['exclude', 'Exclude'],
              ] as const
            ).map(([op, label]) => (
              <button
                key={op}
                type="button"
                onClick={() => runBoolean(op)}
                disabled={!resolvedSecondId}
                className="px-1.5 py-0.5 bg-pea-hover hover:bg-pea-accent hover:text-pea-onAccent text-ui-xs rounded-2xs transition-colors cursor-pointer disabled:opacity-40"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Path Footer Actions */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-pea-darker border-t border-pea-border text-pea-text">
        <div className="flex items-center space-x-1">
          {/* Fill Path with Foreground Color */}
          <button
            onClick={() => fillPath()}
            disabled={!activePathId}
            title="Fill path with foreground color"
            className="p-1 hover:text-pea-bright hover:bg-pea-hover rounded transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <Circle size={13} className="fill-current" />
          </button>

          {/* Stroke Path with Brush */}
          <button
            onClick={() => strokePath()}
            disabled={!activePathId}
            title="Stroke path with brush"
            className="p-1 hover:text-pea-bright hover:bg-pea-hover rounded transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <Paintbrush size={13} />
          </button>

          {/* Load Path as Selection */}
          <button
            onClick={() => convertPathToSelection()}
            disabled={!activePathId}
            title="Load path as selection"
            className="p-1 hover:text-pea-bright hover:bg-pea-hover rounded transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <SquareDashed size={13} />
          </button>

          {/* Make Work Path from Selection */}
          <button
            onClick={() => makeWorkPathFromSelection()}
            disabled={!selectionMask?.hasSelection()}
            title="Make work path from selection"
            className="p-1 hover:text-pea-bright hover:bg-pea-hover rounded transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <Spline size={13} />
          </button>
        </div>

        <div className="flex items-center space-x-1">
          <button
            onClick={handleNewPath}
            title="Create new path (pen tool)"
            className="p-1 hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
          >
            <Plus size={13} />
          </button>
          <button
            onClick={() => activePathId && deletePath(activePathId)}
            disabled={!activePathId}
            title="Delete current path"
            className="p-1 hover:text-red-400 hover:bg-pea-hover rounded transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
