import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { PhotoeditoooIcon } from '../brand/PhotoeditoooLogo';
import { X, Plus } from 'lucide-react';

export const DocumentTabs: React.FC = () => {
  const { document: doc, openModal } = useEditorStore();

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm(`Close "${doc.name}" and start a new canvas?`)) {
      openModal('new-doc');
    }
  };

  return (
    <div className="h-6 bg-pea-darkest border-b border-pea-border flex items-center px-2 select-none overflow-x-auto text-xs space-x-1">
      {/* Active Tab with unified brand icon */}
      <div className="flex items-center space-x-1.5 px-2.5 py-0.5 bg-pea-darker border-t-2 border-t-pea-accent border-r border-l border-pea-border text-pea-bright font-medium rounded-t-xs">
        <PhotoeditoooIcon size={12} />
        <span className="truncate max-w-[160px] text-[11px]">{doc.name}</span>
        <button
          onClick={handleClose}
          title="Close Project (Alt+W)"
          className="text-pea-text hover:text-pea-bright p-0.5 rounded-xs hover:bg-pea-hover cursor-pointer ml-1"
        >
          <X size={11} />
        </button>
      </div>

      {/* New Project Tab Button (+) */}
      <button
        onClick={() => openModal('new-doc')}
        title="Create New Project"
        className="w-5 h-5 flex items-center justify-center text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs cursor-pointer ml-1"
      >
        <Plus size={12} />
      </button>
    </div>
  );
};
