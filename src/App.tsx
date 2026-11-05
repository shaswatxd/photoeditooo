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
import { ImageSizeModal } from './components/modals/ImageSizeModal';
import { FillModal } from './components/modals/FillModal';
import { KeyboardShortcutsModal } from './components/modals/KeyboardShortcutsModal';
import { ColorPickerModal } from './components/modals/ColorPickerModal';
import { LevelsModal } from './components/modals/LevelsModal';
import { CurvesModal } from './components/modals/CurvesModal';
import { LayerStylesModal } from './components/modals/LayerStylesModal';
import { FilterGalleryModal } from './components/modals/FilterGalleryModal';
import { ColorRangeModal } from './components/modals/ColorRangeModal';
import { TextEditorModal } from './components/modals/TextEditorModal';
import { ConfirmDiscardModal } from './components/modals/ConfirmDiscardModal';
import { PromptModal } from './components/modals/PromptModal';
import { AboutModal } from './components/modals/AboutModal';
import { CommandPalette } from './components/palette/CommandPalette';
import { GlobalContextMenu } from './components/contextmenu/GlobalContextMenu';
import { ToastContainer, notify } from './components/common/ToastContainer';
import { ImageLoader } from './core/io/ImageLoader';
import { ImageExporter, ExportFormat } from './core/io/ImageExporter';
import { PsdHandler } from './core/io/PsdHandler';
import { ProjectSerializer } from './core/io/ProjectSerializer';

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

  // Global clipboard paste support (Ctrl+V) - Photopea standard
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            await processIncomingFile(file);
            break;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  // Handle opening file (Image, PSD, JSON)
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    await processIncomingFile(file);
    e.target.value = '';
  };

  const processIncomingFile = async (file: File) => {
    const executeLoad = async () => {
      try {
        const fileName = file.name.toLowerCase();

        // 1. PSD format
        if (fileName.endsWith('.psd')) {
          const buffer = await file.arrayBuffer();
          const parsed = await PsdHandler.parsePsd(buffer);

          store.openDocumentSafe({
            name: file.name,
            width: parsed.width,
            height: parsed.height,
            layers: parsed.layers,
            activeLayerId: parsed.layers[0]?.id,
          });
          notify(`Loaded PSD: ${file.name}`, 'success');
          return;
        }

        // 2. Project JSON format
        if (fileName.endsWith('.json') || fileName.endsWith('.photoeditooo')) {
          const text = await file.text();
          const project = await ProjectSerializer.deserialize(text);

          store.openDocumentSafe({
            name: project.name,
            width: project.width,
            height: project.height,
            layers: project.layers,
            activeLayerId: project.layers[0]?.id,
          });
          notify(`Loaded Project: ${project.name}`, 'success');
          return;
        }

        // 3. Standard Raster Image (PNG, JPG, WEBP, SVG)
        const layer = await ImageLoader.loadFileToLayer(file);
        store.openDocumentSafe({
          name: file.name,
          width: layer.width,
          height: layer.height,
          layers: [layer],
          activeLayerId: layer.id,
        });
        notify(`Loaded Image: ${file.name}`, 'success');
      } catch (err: any) {
        console.error('Failed to load file:', err);
        notify('Could not open file: ' + (err?.message || 'Unsupported format'), 'error');
      }
    };

    if (store.hasDocument && store.isDirty) {
      store.requestDiscardConfirmation(
        () => {
          executeLoad();
        },
        `Document "${store.document.name}" has unsaved changes. Opening "${file.name}" will replace your current workspace.`,
        'Open File'
      );
    } else {
      await executeLoad();
    }
  };

  const handleOpenUrl = async (url: string) => {
    const executeOpenUrl = async () => {
      try {
        const parsedName = url.split('/').pop()?.split('?')[0] || 'url-image';
        const layer = await ImageLoader.loadUrlToLayer(url, parsedName);

        store.openDocumentSafe({
          name: parsedName,
          width: layer.width,
          height: layer.height,
          layers: [layer],
          activeLayerId: layer.id,
        });
        notify(`Loaded image from URL: ${parsedName}`, 'success');
      } catch (err: any) {
        console.error('Failed to load URL image:', err);
        notify('Could not load image from URL: ' + (err.message || 'CORS or network error'), 'error');
      }
    };

    if (store.hasDocument && store.isDirty) {
      store.requestDiscardConfirmation(
        () => {
          executeOpenUrl();
        },
        `Document "${store.document.name}" has unsaved changes. Opening from URL will replace your current workspace.`,
        'Open Image from URL'
      );
    } else {
      await executeOpenUrl();
    }
  };

  // Handle Export / Save
  const handleSaveFile = async (format: 'png' | 'jpeg' | 'webp' | 'psd' | 'json') => {
    const { document: doc, layers } = store;
    const baseName = doc.name.replace(/\.[^/.]+$/, '');

    try {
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
        await ImageExporter.downloadImage(layers, doc.width, doc.height, baseName, format as ExportFormat);
      }
      store.setDirty(false);
      notify(`Exported successfully as ${format.toUpperCase()}`, 'success');
    } catch (err: any) {
      console.error('Export error:', err);
      notify(`Export failed: ${err?.message || 'Unknown error'}`, 'error');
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
        <DocumentViewport
          onOpenFile={() => fileInputRef.current?.click()}
          onOpenUrl={handleOpenUrl}
        />
        <RightSidebar />
      </div>

      {/* Bottom Status Bar */}
      <div className="h-5 bg-pea-darker border-t border-pea-border flex items-center justify-between px-3 text-[10px] text-pea-text/75 select-none">
        <div className="flex items-center space-x-3 font-mono">
          <span>{store.hasDocument ? `${store.document.width} × ${store.document.height} px` : 'PhotoEditooo'}</span>
          <span className="text-pea-border">|</span>
          <span>{store.hasDocument ? `${Math.round(store.zoom * 100)}%` : 'Ready'}</span>
          <span className="text-pea-border">|</span>
          <span>{store.activeChannel === 'rgb' ? 'RGB' : store.activeChannel.toUpperCase()} / 8-bit</span>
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
      <LevelsModal />
      <CurvesModal />
      <CanvasSizeModal />
      <ImageSizeModal />
      <FillModal />
      <KeyboardShortcutsModal />
      <ColorPickerModal />
      <LayerStylesModal />
      <FilterGalleryModal />
      <ColorRangeModal />
      <TextEditorModal />
      <ConfirmDiscardModal />
      <PromptModal />
      <AboutModal />
      <GlobalContextMenu />
      <CommandPalette />
      <ToastContainer />
    </div>
  );
};
