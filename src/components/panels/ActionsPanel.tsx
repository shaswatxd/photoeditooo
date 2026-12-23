import React, { useRef, useState } from 'react';
import {
  Play,
  Circle,
  Square,
  Trash2,
  Download,
  Upload,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import { BUILT_IN_ACTIONS, useActionsStore, type EditorAction } from '../../store/useActionsStore';
import { useEditorStore } from '../../store/useEditorStore';
import { notify } from '../common/ToastContainer';
import { downloadBytes } from '../../core/io/download';
import { sanitizeFilename } from '../../utils/canvasHelper';

/** Keep in step with the emitRecordedAction calls in useEditorStore. */
const RECORDABLE =
  'Actions record adjustment layers, smart filters and layer changes. Brush strokes and filters applied straight to the photo are not recorded.';

export const ActionsPanel: React.FC = () => {
  const customActions = useActionsStore((s) => s.customActions);
  const isRecording = useActionsStore((s) => s.isRecording);
  const recordingName = useActionsStore((s) => s.recordingName);
  const recordingSteps = useActionsStore((s) => s.recordingSteps);
  const isPlaying = useActionsStore((s) => s.isPlaying);
  const startRecording = useActionsStore((s) => s.startRecording);
  const stopRecording = useActionsStore((s) => s.stopRecording);
  const playAction = useActionsStore((s) => s.playAction);
  const deleteAction = useActionsStore((s) => s.deleteAction);
  const exportActionJson = useActionsStore((s) => s.exportActionJson);
  const importActionsJson = useActionsStore((s) => s.importActionsJson);
  const openPromptModal = useEditorStore((s) => s.openPromptModal);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allActions: EditorAction[] = [...customActions, ...BUILT_IN_ACTIONS];

  const handleToggleRecord = () => {
    if (isRecording) {
      const saved = stopRecording();
      if (saved) {
        notify(`Saved action "${saved.name}" (${saved.steps.length} steps)`, 'success');
      } else {
        notify(`Nothing was recorded. ${RECORDABLE}`, 'warn');
      }
      return;
    }
    openPromptModal({
      title: 'Record new action',
      label: 'Action name:',
      defaultValue: `Action ${customActions.length + 1}`,
      confirmText: 'Record',
      onConfirm: (value) => {
        startRecording(value);
        notify(`Recording "${value.trim() || 'Action'}" — make your edits, then press Stop. ${RECORDABLE}`, 'info');
      },
    });
  };

  const handlePlay = async (action: EditorAction) => {
    try {
      const res = await playAction(action.id);
      if (res.ok) {
        notify(`Played "${res.name}" (${res.ran} step${res.ran === 1 ? '' : 's'})`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed to run', 'error');
    }
  };

  const handleExport = (action: EditorAction) => {
    const json = exportActionJson(action.id);
    if (!json) return;
    const filename = `${sanitizeFilename(action.name, 'action')}.json`;
    downloadBytes(new TextEncoder().encode(json), filename, 'application/json');
    notify(`Exported ${filename}`, 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const count = importActionsJson(text);
      notify(`Imported ${count} action${count === 1 ? '' : 's'}`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not import actions JSON', 'error');
    }
  };

  return (
    <div className="flex flex-col h-full bg-pea-panel text-pea-text select-none">
      {/* Recording Banner */}
      {isRecording && (
        <div
          role="status"
          className="px-2 py-1 bg-red-500/15 border-b border-red-500/30 flex items-center justify-between text-ui-xs text-red-300"
        >
          <span className="flex items-center gap-1.5 truncate">
            <Circle size={8} className="fill-red-500 text-red-500 animate-pulse shrink-0" />
            <span className="truncate">
              Recording {recordingName} ({recordingSteps.length})
            </span>
          </span>
          <button
            type="button"
            onClick={handleToggleRecord}
            className="text-red-200 hover:text-white underline cursor-pointer shrink-0 ml-1"
          >
            Stop
          </button>
        </div>
      )}

      {/* Actions List */}
      <div className="flex-1 overflow-y-auto divide-y divide-pea-border/40">
        {allActions.map((action) => {
          const isExpanded = expandedId === action.id;
          return (
            <div key={action.id} className="text-xs">
              <div className="flex items-center gap-1 px-2 py-1.5 hover:bg-pea-hover transition-colors">
                <button
                  type="button"
                  aria-label={isExpanded ? `Collapse ${action.name}` : `Expand ${action.name}`}
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedId(isExpanded ? null : action.id)}
                  className="text-pea-text/60 hover:text-pea-bright cursor-pointer p-0.5 shrink-0"
                >
                  {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </button>
                <span className="flex-1 min-w-0 truncate text-pea-bright font-medium">
                  {action.name}
                </span>
                <span className="text-ui-xs text-pea-text/50 shrink-0 mr-0.5">
                  {action.steps.length}
                </span>
                <button
                  type="button"
                  disabled={isPlaying || isRecording}
                  aria-label={`Play ${action.name}`}
                  title={`Play ${action.name}`}
                  onClick={() => void handlePlay(action)}
                  className="p-1 rounded text-pea-accent hover:bg-pea-active cursor-pointer disabled:opacity-40"
                >
                  <Play size={12} />
                </button>
                <button
                  type="button"
                  aria-label={`Export ${action.name}`}
                  title="Export action JSON"
                  onClick={() => handleExport(action)}
                  className="p-1 rounded text-pea-text/70 hover:text-pea-bright hover:bg-pea-active cursor-pointer"
                >
                  <Download size={11} />
                </button>
                {!action.builtIn && (
                  <button
                    type="button"
                    aria-label={`Delete ${action.name}`}
                    title={`Delete ${action.name}`}
                    onClick={() => {
                      deleteAction(action.id);
                      notify(`Deleted "${action.name}"`, 'info');
                    }}
                    className="p-1 rounded text-pea-text/60 hover:text-red-400 hover:bg-pea-active cursor-pointer"
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>

              {isExpanded && (
                <ol className="pl-7 pr-2 pb-1.5 space-y-0.5 text-ui-xs text-pea-text/75">
                  {action.steps.map((step, idx) => (
                    <li key={idx} className="truncate">
                      {idx + 1}. {step.label}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer Toolbar */}
      <div className="px-2 py-1.5 bg-pea-darker border-t border-pea-border flex items-center justify-between gap-1 shrink-0">
        <button
          type="button"
          onClick={handleToggleRecord}
          disabled={isPlaying}
          aria-label={isRecording ? 'Stop recording action' : 'Record new action'}
          className={`flex items-center gap-1 px-2 py-1 rounded text-ui-xs font-medium cursor-pointer transition-colors disabled:opacity-40 ${
            isRecording
              ? 'bg-red-600 hover:bg-red-500 text-white'
              : 'bg-pea-panel hover:bg-pea-hover border border-pea-border text-pea-bright'
          }`}
        >
          {isRecording ? (
            <>
              <Square size={10} className="fill-current" />
              <span>Stop</span>
            </>
          ) : (
            <>
              <Circle size={10} className="fill-red-500 text-red-500" />
              <span>Record</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Import actions JSON"
          title="Import actions JSON"
          className="flex items-center gap-1 px-2 py-1 rounded text-ui-xs text-pea-text hover:text-pea-bright hover:bg-pea-hover cursor-pointer"
        >
          <Upload size={11} />
          <span>Import</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleImportFile}
        />
      </div>
    </div>
  );
};
