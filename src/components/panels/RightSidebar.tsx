import React, { useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { LayersPanel } from './LayersPanel';
import { HistoryPanel } from './HistoryPanel';
import { ColorPanel } from './ColorPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { PhotoeditoooIcon } from '../brand/PhotoeditoooLogo';
import { Layers, History, Palette, Sliders, X } from 'lucide-react';

export const RightSidebar: React.FC = () => {
  const [topTab, setTopTab] = useState<'layers' | 'history'>('layers');
  const [bottomTab, setBottomTab] = useState<'color' | 'properties'>('color');
  const { isSidebarOpen, setSidebarOpen } = useEditorStore();

  const sidebarContent = (
    <div className="flex flex-col h-full bg-pea-panel select-none">
      {/* Mobile Drawer Header with Close Button */}
      <div className="flex items-center justify-between px-3 py-2 bg-pea-darkest border-b border-pea-border md:hidden">
        <div className="flex items-center space-x-2">
          <PhotoeditoooIcon size={14} />
          <span className="font-semibold text-pea-bright text-xs">Workstation Panels</span>
        </div>
        <button
          onClick={() => setSidebarOpen(false)}
          className="p-1 text-pea-text hover:text-pea-bright cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>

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

  return (
    <>
      {/* Desktop docked sidebar */}
      <div className="hidden md:flex w-64 border-l border-pea-border flex-col h-full z-30 shrink-0">
        {sidebarContent}
      </div>

      {/* Mobile slide-out drawer overlay */}
      {isSidebarOpen && (
        <div className="fixed inset-0 z-[150] flex md:hidden">
          {/* Backdrop */}
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-2xs transition-opacity"
          />

          {/* Drawer container */}
          <div className="relative ml-auto w-72 max-w-[85vw] h-full shadow-2xl border-l border-pea-border z-10">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
