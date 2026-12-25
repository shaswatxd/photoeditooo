import React from 'react';
import { Columns2, Download, Home, Redo2, Undo2 } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { AccountMenu } from '../menubar/AccountMenu';
import { PhotoeditoooIcon } from '../brand/PhotoeditoooLogo';

const BarButton: React.FC<{
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  children: React.ReactNode;
}> = ({ label, onClick, disabled, pressed, children }) => (
  <button
    type="button"
    aria-label={label}
    aria-pressed={pressed}
    onClick={onClick}
    disabled={disabled}
    className={`size-11 shrink-0 flex items-center justify-center rounded-md cursor-pointer touch-manipulation disabled:opacity-30 ${
      pressed ? 'bg-pea-hover text-pea-bright' : 'text-pea-text active:bg-pea-hover'
    }`}
  >
    {children}
  </button>
);

/** The phone's only top row: leave, undo, compare, everything else, save. */
export const PhoneTopBar: React.FC<{ menu: React.ReactNode }> = ({ menu }) => {
  const { hasDocument, isWelcomeScreen, setWelcomeScreen, history, undo, redo, beforeAfterMode, toggleBeforeAfter, openModal } =
    useEditorStore();
  const editing = hasDocument && !isWelcomeScreen;

  return (
    <header className="h-13 shrink-0 bg-pea-darkest border-b border-pea-border flex items-center gap-0.5 px-1.5 select-none relative z-50">
      {editing ? (
        <>
          <BarButton label="Home" onClick={() => setWelcomeScreen(true)}>
            <Home size={20} aria-hidden="true" />
          </BarButton>
          <BarButton label="Undo" onClick={() => undo()} disabled={!history.canUndo()}>
            <Undo2 size={20} aria-hidden="true" />
          </BarButton>
          <BarButton label="Redo" onClick={() => redo()} disabled={!history.canRedo()}>
            <Redo2 size={20} aria-hidden="true" />
          </BarButton>
        </>
      ) : (
        <span className="flex items-center gap-2 px-2 text-sm font-semibold text-pea-bright">
          <PhotoeditoooIcon size={22} />
          PhotoEditooo
        </span>
      )}
      <div className="ml-auto flex items-center gap-0.5">
        {editing ? (
          <BarButton
            label="Compare before and after"
            pressed={beforeAfterMode !== 'off'}
            onClick={() => toggleBeforeAfter()}
          >
            <Columns2 size={20} aria-hidden="true" />
          </BarButton>
        ) : (
          <AccountMenu />
        )}
        {menu}
        {editing && (
          <button
            type="button"
            onClick={() => openModal('export-as')}
            className="h-10 ml-1 px-3.5 flex items-center gap-1.5 rounded-md bg-pea-accent text-pea-onAccent text-sm font-semibold cursor-pointer touch-manipulation"
          >
            <Download size={16} aria-hidden="true" />
            Save
          </button>
        )}
      </div>
    </header>
  );
};
