import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { X } from 'lucide-react';

export const DocumentTabs: React.FC = () => {
  const { document: doc } = useEditorStore();

  return (
    <div className="h-6 bg-pea-darkest border-b border-pea-border flex items-center px-2 select-none overflow-x-auto text-xs">
      <div className="flex items-center space-x-1 px-3 py-1 bg-pea-darker border-t-2 border-t-pea-accent border-r border-l border-pea-border text-pea-bright font-medium rounded-t-xs">
        <span className="truncate max-w-[150px]">{doc.name}</span>
        <button
          onClick={(e) => {
            e.stopPropagation();
          }}
          className="text-pea-text hover:text-pea-bright p-0.5 rounded-full"
        >
          <X size={11} />
        </button>
      </div>
    </div>
  );
};
