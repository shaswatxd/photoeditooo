import React, { useState } from 'react';
import { LayersPanel } from './LayersPanel';
import { HistoryPanel } from './HistoryPanel';
import { ColorPanel } from './ColorPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { Layers, History, Palette, Sliders } from 'lucide-react';

export const RightSidebar: React.FC = () => {
  const [topTab, setTopTab] = useState<'layers' | 'history'>('layers');
  const [bottomTab, setBottomTab] = useState<'color' | 'properties'>('color');

  return (
    <div className="w-64 bg-pea-panel border-l border-pea-border flex flex-col h-full select-none z-30">
      {/* Top Half: Layers & History */}
      <div className="flex-1 flex flex-col min-h-0 border-b border-pea-border">
        {/* Tabs header */}
        <div className="flex bg-pea-darker border-b border-pea-border text-xs">
          <button
            onClick={() => setTopTab('layers')}
            className={`flex-1 py-1.5 flex items-center justify-center space-x-1.5 border-r border-pea-border font-medium transition-colors ${
              topTab === 'layers'
                ? 'bg-pea-panel text-pea-bright border-b-2 border-b-pea-accent'
                : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            <Layers size={13} />
            <span>Layers</span>
          </button>
          <button
            onClick={() => setTopTab('history')}
            className={`flex-1 py-1.5 flex items-center justify-center space-x-1.5 font-medium transition-colors ${
              topTab === 'history'
                ? 'bg-pea-panel text-pea-bright border-b-2 border-b-pea-accent'
                : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            <History size={13} />
            <span>History</span>
          </button>
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-hidden">
          {topTab === 'layers' ? <LayersPanel /> : <HistoryPanel />}
        </div>
      </div>

      {/* Bottom Half: Color & Properties */}
      <div className="h-64 flex flex-col min-h-0">
        {/* Tabs header */}
        <div className="flex bg-pea-darker border-b border-pea-border text-xs">
          <button
            onClick={() => setBottomTab('color')}
            className={`flex-1 py-1.5 flex items-center justify-center space-x-1.5 border-r border-pea-border font-medium transition-colors ${
              bottomTab === 'color'
                ? 'bg-pea-panel text-pea-bright border-b-2 border-b-pea-accent'
                : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            <Palette size={13} />
            <span>Color</span>
          </button>
          <button
            onClick={() => setBottomTab('properties')}
            className={`flex-1 py-1.5 flex items-center justify-center space-x-1.5 font-medium transition-colors ${
              bottomTab === 'properties'
                ? 'bg-pea-panel text-pea-bright border-b-2 border-b-pea-accent'
                : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            <Sliders size={13} />
            <span>Properties</span>
          </button>
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-hidden">
          {bottomTab === 'color' ? <ColorPanel /> : <PropertiesPanel />}
        </div>
      </div>
    </div>
  );
};
