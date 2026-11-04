import React, { useEffect, useRef } from 'react';
import { useEditorStore } from './store/useEditorStore';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { MenuBar } from './components/menubar/MenuBar';
import { ToolOptionsBar } from './components/toolbar/ToolOptionsBar';
import { ToolDock } from './components/tooldock/ToolDock';
import { RightSidebar } from './components/panels/RightSidebar';
import { DocumentViewport } from './components/viewport/DocumentViewport';
import { NewDocumentModal } from './components/modals/NewDocumentModal';
import { AdjustmentsModal } from './components/modals/AdjustmentsModal';
import { CanvasSizeModal } from './components/modals/CanvasSizeModal';
import { GlobalContextMenu } from './components/contextmenu/GlobalContextMenu';
import { ImageLoader } from './core/io/ImageLoader';
import { ImageExporter, ExportFormat } from './core/io/ImageExporter';
import { PsdHandler } from './core/io/PsdHandler';
import { ProjectSerializer } from './core/io/ProjectSerializer';
import { createSampleProject } from './assets/sampleImage';

export const App: React.FC = () => {
  const store = useEditorStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Enable keyboard shortcuts
  useKeyboardShortcuts();

  // Suppress native browser context menu globally (Photopea desktop standard)
  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      e.preventDefault();
    };
    window.addEventListener('contextmenu', handleContextMenu, { capture: true });
    return () => window.removeEventListener('contextmenu', handleContextMenu, { capture: true });
  }, []);

  // Initialize sample project with layered artwork on first load
  useEffect(() => {
    const sampleLayers = createSampleProject();
    store.history.clear();
    store.history.pushState('Initial Document', sampleLayers, sampleLayers[1].id);

    useEditorStore.setState({
      document: {
        id: 'doc_sample',
        name: 'photoeditooo-canvas-1',
        width: 1200,
        height: 800,
        zoom: 0.85,
        pan: { x: 40, y: 30 },
        activeLayerId: sampleLayers[1].id,
      },
      layers: sampleLayers,
      activeLayerId: sampleLayers[1].id,
      historyEntries: store.history.getEntries(),
    });
  }, []);

  // Handle opening file (Image, PSD, JSON)
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    await processIncomingFile(file);
    e.target.value = '';
  };

  const processIncomingFile = async (file: File) => {
    try {
      const fileName = file.name.toLowerCase();

      // 1. PSD format
      if (fileName.endsWith('.psd')) {
        const buffer = await file.arrayBuffer();
        const parsed = await PsdHandler.parsePsd(buffer);

        store.history.clear();
        store.history.pushState(`Open ${file.name}`, parsed.layers, parsed.layers[0].id);

        useEditorStore.setState({
          document: {
            id: 'doc_' + Date.now(),
            name: file.name,
            width: parsed.width,
            height: parsed.height,
            zoom: 1.0,
            pan: { x: 40, y: 30 },
            activeLayerId: parsed.layers[0].id,
          },
          layers: parsed.layers,
          activeLayerId: parsed.layers[0].id,
          historyEntries: store.history.getEntries(),
        });
        return;
      }

      // 2. Project JSON format
      if (fileName.endsWith('.json') || fileName.endsWith('.photoeditooo')) {
        const text = await file.text();
        const project = await ProjectSerializer.deserialize(text);

        store.history.clear();
        store.history.pushState(`Open ${project.name}`, project.layers, project.layers[0].id);

        useEditorStore.setState({
          document: {
            id: 'doc_' + Date.now(),
            name: project.name,
            width: project.width,
            height: project.height,
            zoom: 1.0,
            pan: { x: 40, y: 30 },
            activeLayerId: project.layers[0].id,
          },
          layers: project.layers,
          activeLayerId: project.layers[0].id,
          historyEntries: store.history.getEntries(),
        });
        return;
      }

      // 3. Standard Raster Image (PNG, JPG, WEBP, SVG)
      const layer = await ImageLoader.loadFileToLayer(file);
      store.history.clear();
      store.history.pushState(`Open ${file.name}`, [layer], layer.id);

      useEditorStore.setState({
        document: {
          id: 'doc_' + Date.now(),
          name: file.name,
          width: layer.width,
          height: layer.height,
          zoom: 1.0,
          pan: { x: 40, y: 30 },
          activeLayerId: layer.id,
        },
        layers: [layer],
        activeLayerId: layer.id,
        historyEntries: store.history.getEntries(),
      });
    } catch (err) {
      console.error('Failed to load file:', err);
      alert('Could not open file. Unsupported or corrupted file format.');
    }
  };

  // Handle Export / Save
  const handleSaveFile = (format: 'png' | 'jpeg' | 'webp' | 'psd' | 'json') => {
    const { document: doc, layers } = store;
    const baseName = doc.name.replace(/\.[^/.]+$/, '');

    if (format === 'psd') {
      PsdHandler.exportPsd(baseName, doc.width, doc.height, layers);
    } else if (format === 'json') {
      ProjectSerializer.downloadProject({
        name: baseName,
        width: doc.width,
        height: doc.height,
        layers,
      });
    } else {
      ImageExporter.downloadImage(layers, doc.width, doc.height, baseName, format as ExportFormat);
    }
  };

  // Drag and drop file support
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processIncomingFile(file);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className="flex flex-col h-screen w-screen overflow-hidden bg-pea-darkest select-none font-sans"
    >
      {/* Hidden file input for open menu */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*,.psd,.json,.photoeditooo"
        className="hidden"
      />

      {/* Top Menu Bar */}
      <MenuBar
        onOpenFile={() => fileInputRef.current?.click()}
        onSaveFile={handleSaveFile}
      />

      {/* Contextual Tool Options Bar */}
      <ToolOptionsBar />

      {/* Main Workspace: Left Tool Dock, Central Canvas, Right Panels */}
      <div className="flex-1 flex overflow-hidden relative">
        <ToolDock />
        <DocumentViewport />
        <RightSidebar />
      </div>

      {/* Bottom Status Bar */}
      <div className="h-5 bg-pea-darker border-t border-pea-border flex items-center justify-between px-3 text-[10px] text-pea-text/75 select-none">
        <div className="flex items-center space-x-3 font-mono">
          <span>{store.document.width} × {store.document.height} px</span>
          <span className="text-pea-border">|</span>
          <span>{Math.round(store.zoom * 100)}%</span>
          <span className="text-pea-border">|</span>
          <span>RGB / 8-bit</span>
        </div>
        <div className="hidden sm:flex items-center space-x-3 text-[10px] text-pea-text/50">
          <span>Space + Drag to Pan</span>
          <span>•</span>
          <span>Scroll to Zoom</span>
          <span>•</span>
          <span>Ctrl+Z to Undo</span>
        </div>
      </div>

      {/* Floating Dialog Modals */}
      <NewDocumentModal />
      <AdjustmentsModal />
      <CanvasSizeModal />
      <GlobalContextMenu />
    </div>
  );
};
