import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { LayerStyles } from '../../types/editor';
import { X, Check, RotateCcw } from 'lucide-react';

import { EscapeToCancel } from '../common/EscapeToCancel';
export const LayerStylesModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, setLayerStyles } = useEditorStore();
  const activeLayer = layers.find((l) => l.id === activeLayerId);

  const [activeTab, setActiveTab] = useState<
    | 'dropShadow'
    | 'innerShadow'
    | 'outerGlow'
    | 'innerGlow'
    | 'satin'
    | 'bevelEmboss'
    | 'stroke'
    | 'colorOverlay'
    | 'gradientOverlay'
  >('dropShadow');

  // Drop Shadow options
  const [dsEnabled, setDsEnabled] = useState(false);
  const [dsColor, setDsColor] = useState('#000000');
  const [dsOpacity, setDsOpacity] = useState(0.75);
  const [dsOffsetX, setDsOffsetX] = useState(4);
  const [dsOffsetY, setDsOffsetY] = useState(4);
  const [dsBlur, setDsBlur] = useState(8);

  // Inner Shadow options
  const [isEnabled, setIsEnabled] = useState(false);
  const [isColor, setIsColor] = useState('#000000');
  const [isOpacity, setIsOpacity] = useState(0.75);
  const [isOffsetX, setIsOffsetX] = useState(3);
  const [isOffsetY, setIsOffsetY] = useState(3);
  const [isBlur, setIsBlur] = useState(8);

  // Stroke options
  const [strokeEnabled, setStrokeEnabled] = useState(false);
  const [strokeColor, setStrokeColor] = useState('#ff0000');
  const [strokeSize, setStrokeSize] = useState(3);
  const [strokeOpacity, setStrokeOpacity] = useState(1.0);

  // Outer Glow options
  const [ogEnabled, setOgEnabled] = useState(false);
  const [ogColor, setOgColor] = useState('#ffff00');
  const [ogBlur, setOgBlur] = useState(12);
  const [ogOpacity, setOgOpacity] = useState(0.8);

  // Inner Glow options
  const [igEnabled, setIgEnabled] = useState(false);
  const [igColor, setIgColor] = useState('#ffff99');
  const [igBlur, setIgBlur] = useState(10);
  const [igOpacity, setIgOpacity] = useState(0.75);

  // Satin options
  const [saEnabled, setSaEnabled] = useState(false);
  const [saColor, setSaColor] = useState('#000000');
  const [saBlur, setSaBlur] = useState(12);
  const [saDistance, setSaDistance] = useState(10);
  const [saAngle, setSaAngle] = useState(19);
  const [saOpacity, setSaOpacity] = useState(0.45);

  // Bevel & Emboss options
  const [beEnabled, setBeEnabled] = useState(false);
  const [beSize, setBeSize] = useState(5);
  const [beDepth, setBeDepth] = useState(100);
  const [beAngle, setBeAngle] = useState(120);
  const [beHighlightColor, setBeHighlightColor] = useState('#ffffff');
  const [beHighlightOpacity, setBeHighlightOpacity] = useState(0.75);
  const [beShadowColor, setBeShadowColor] = useState('#000000');
  const [beShadowOpacity, setBeShadowOpacity] = useState(0.6);

  // Color Overlay options
  const [coEnabled, setCoEnabled] = useState(false);
  const [coColor, setCoColor] = useState('#3b82f6');
  const [coOpacity, setCoOpacity] = useState(0.8);

  // Gradient Overlay options
  const [goEnabled, setGoEnabled] = useState(false);
  const [goColors, setGoColors] = useState<string[]>(['#3b82f6', '#9333ea']);
  const [goAngle, setGoAngle] = useState(90);
  const [goOpacity, setGoOpacity] = useState(0.9);

  // Save initial backup
  const [initialStyles, setInitialStyles] = useState<LayerStyles | null>(null);

  useEffect(() => {
    const layer = useEditorStore.getState().layers.find((l) => l.id === activeLayerId);
    if (modalOpen === 'layer-styles' && layer) {
      const s = layer.styles || {};
      setInitialStyles(JSON.parse(JSON.stringify(s)));

      setDsEnabled(s.dropShadow?.enabled ?? false);
      setDsColor(s.dropShadow?.color ?? '#000000');
      setDsOpacity(s.dropShadow?.opacity ?? 0.75);
      setDsOffsetX(s.dropShadow?.offsetX ?? 4);
      setDsOffsetY(s.dropShadow?.offsetY ?? 4);
      setDsBlur(s.dropShadow?.blur ?? 8);

      setIsEnabled(s.innerShadow?.enabled ?? false);
      setIsColor(s.innerShadow?.color ?? '#000000');
      setIsOpacity(s.innerShadow?.opacity ?? 0.75);
      setIsOffsetX(s.innerShadow?.offsetX ?? 3);
      setIsOffsetY(s.innerShadow?.offsetY ?? 3);
      setIsBlur(s.innerShadow?.blur ?? 8);

      setStrokeEnabled(s.stroke?.enabled ?? false);
      setStrokeColor(s.stroke?.color ?? '#ff0000');
      setStrokeSize(s.stroke?.size ?? 3);
      setStrokeOpacity(s.stroke?.opacity ?? 1.0);

      setOgEnabled(s.outerGlow?.enabled ?? false);
      setOgColor(s.outerGlow?.color ?? '#ffff00');
      setOgBlur(s.outerGlow?.blur ?? 12);
      setOgOpacity(s.outerGlow?.opacity ?? 0.8);

      setIgEnabled(s.innerGlow?.enabled ?? false);
      setIgColor(s.innerGlow?.color ?? '#ffff99');
      setIgBlur(s.innerGlow?.blur ?? 10);
      setIgOpacity(s.innerGlow?.opacity ?? 0.75);

      setSaEnabled(s.satin?.enabled ?? false);
      setSaColor(s.satin?.color ?? '#000000');
      setSaBlur(s.satin?.blur ?? 12);
      setSaDistance(s.satin?.distance ?? 10);
      setSaAngle(s.satin?.angle ?? 19);
      setSaOpacity(s.satin?.opacity ?? 0.45);

      setBeEnabled(s.bevelEmboss?.enabled ?? false);
      setBeSize(s.bevelEmboss?.size ?? 5);
      setBeDepth(s.bevelEmboss?.depth ?? 100);
      setBeAngle(s.bevelEmboss?.angle ?? 120);
      setBeHighlightColor(s.bevelEmboss?.highlightColor ?? '#ffffff');
      setBeHighlightOpacity(s.bevelEmboss?.highlightOpacity ?? 0.75);
      setBeShadowColor(s.bevelEmboss?.shadowColor ?? '#000000');
      setBeShadowOpacity(s.bevelEmboss?.shadowOpacity ?? 0.6);

      setCoEnabled(s.colorOverlay?.enabled ?? false);
      setCoColor(s.colorOverlay?.color ?? '#3b82f6');
      setCoOpacity(s.colorOverlay?.opacity ?? 0.8);

      setGoEnabled(s.gradientOverlay?.enabled ?? false);
      setGoColors(s.gradientOverlay?.colors && s.gradientOverlay.colors.length >= 2 ? s.gradientOverlay.colors : ['#3b82f6', '#9333ea']);
      setGoAngle(s.gradientOverlay?.angle ?? 90);
      setGoOpacity(s.gradientOverlay?.opacity ?? 0.9);
    }
  }, [modalOpen, activeLayerId]);

  // Live preview without pushing an undo entry on every slider tick.
  useEffect(() => {
    if (modalOpen !== 'layer-styles' || !activeLayer || !initialStyles) return;
    activeLayer.styles = JSON.parse(JSON.stringify({
      dropShadow: { enabled: dsEnabled, color: dsColor, opacity: dsOpacity, offsetX: dsOffsetX, offsetY: dsOffsetY, blur: dsBlur },
      innerShadow: { enabled: isEnabled, color: isColor, opacity: isOpacity, offsetX: isOffsetX, offsetY: isOffsetY, blur: isBlur },
      stroke: { enabled: strokeEnabled, color: strokeColor, size: strokeSize, opacity: strokeOpacity },
      outerGlow: { enabled: ogEnabled, color: ogColor, blur: ogBlur, opacity: ogOpacity },
      innerGlow: { enabled: igEnabled, color: igColor, blur: igBlur, opacity: igOpacity },
      satin: { enabled: saEnabled, color: saColor, blur: saBlur, distance: saDistance, angle: saAngle, opacity: saOpacity },
      bevelEmboss: {
        enabled: beEnabled,
        size: beSize,
        depth: beDepth,
        angle: beAngle,
        highlightColor: beHighlightColor,
        highlightOpacity: beHighlightOpacity,
        shadowColor: beShadowColor,
        shadowOpacity: beShadowOpacity,
      },
      colorOverlay: { enabled: coEnabled, color: coColor, opacity: coOpacity },
      gradientOverlay: { enabled: goEnabled, colors: goColors, angle: goAngle, opacity: goOpacity },
    }));
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
  }, [
    modalOpen, activeLayer, initialStyles,
    dsEnabled, dsColor, dsOpacity, dsOffsetX, dsOffsetY, dsBlur,
    isEnabled, isColor, isOpacity, isOffsetX, isOffsetY, isBlur,
    strokeEnabled, strokeColor, strokeSize, strokeOpacity,
    ogEnabled, ogColor, ogBlur, ogOpacity,
    igEnabled, igColor, igBlur, igOpacity,
    saEnabled, saColor, saBlur, saDistance, saAngle, saOpacity,
    beEnabled, beSize, beDepth, beAngle, beHighlightColor, beHighlightOpacity, beShadowColor, beShadowOpacity,
    coEnabled, coColor, coOpacity,
    goEnabled, goColors, goAngle, goOpacity,
  ]);

  if (modalOpen !== 'layer-styles' || !activeLayer) return null;

  const currentStyles: LayerStyles = {
    dropShadow: {
      enabled: dsEnabled,
      color: dsColor,
      opacity: dsOpacity,
      offsetX: dsOffsetX,
      offsetY: dsOffsetY,
      blur: dsBlur,
    },
    stroke: {
      enabled: strokeEnabled,
      color: strokeColor,
      size: strokeSize,
      opacity: strokeOpacity,
    },
    outerGlow: {
      enabled: ogEnabled,
      color: ogColor,
      blur: ogBlur,
      opacity: ogOpacity,
    },
    innerGlow: {
      enabled: igEnabled,
      color: igColor,
      blur: igBlur,
      opacity: igOpacity,
    },
    satin: {
      enabled: saEnabled,
      color: saColor,
      blur: saBlur,
      distance: saDistance,
      angle: saAngle,
      opacity: saOpacity,
    },
    bevelEmboss: {
      enabled: beEnabled,
      size: beSize,
      depth: beDepth,
      angle: beAngle,
      highlightColor: beHighlightColor,
      highlightOpacity: beHighlightOpacity,
      shadowColor: beShadowColor,
      shadowOpacity: beShadowOpacity,
    },
    innerShadow: {
      enabled: isEnabled,
      color: isColor,
      blur: isBlur,
      offsetX: isOffsetX,
      offsetY: isOffsetY,
      opacity: isOpacity,
    },
    colorOverlay: {
      enabled: coEnabled,
      color: coColor,
      opacity: coOpacity,
    },
    gradientOverlay: {
      enabled: goEnabled,
      colors: goColors,
      angle: goAngle,
      opacity: goOpacity,
    },
  };

  const handleApply = () => {
    // Restore baseline briefly so history captures a single clean undo step against initial styles.
    if (initialStyles) {
      activeLayer.styles = JSON.parse(JSON.stringify(initialStyles));
    }
    setLayerStyles(activeLayer.id, currentStyles);
    openModal(null);
  };

  const handleCancel = () => {
    if (initialStyles) {
      activeLayer.styles = JSON.parse(JSON.stringify(initialStyles));
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    }
    openModal(null);
  };

  const handleReset = () => {
    setDsEnabled(false);
    setDsColor('#000000');
    setDsOpacity(0.75);
    setDsOffsetX(4);
    setDsOffsetY(4);
    setDsBlur(8);

    setStrokeEnabled(false);
    setStrokeColor('#ff0000');
    setStrokeSize(3);
    setStrokeOpacity(1.0);

    setIsEnabled(false);
    setIsColor('#000000');
    setIsOpacity(0.75);
    setIsOffsetX(3);
    setIsOffsetY(3);
    setIsBlur(8);

    setOgEnabled(false);
    setOgColor('#ffff00');
    setOgBlur(12);
    setOgOpacity(0.8);

    setIgEnabled(false);
    setIgColor('#ffff99');
    setIgBlur(10);
    setIgOpacity(0.75);

    setSaEnabled(false);
    setSaColor('#000000');
    setSaBlur(12);
    setSaDistance(10);
    setSaAngle(19);
    setSaOpacity(0.45);

    setBeEnabled(false);
    setBeSize(5);
    setBeDepth(100);
    setBeAngle(120);
    setBeHighlightColor('#ffffff');
    setBeHighlightOpacity(0.75);
    setBeShadowColor('#000000');
    setBeShadowOpacity(0.6);

    setCoEnabled(false);
    setCoColor('#3b82f6');
    setCoOpacity(0.8);

    setGoEnabled(false);
    setGoColors(['#3b82f6', '#9333ea']);
    setGoAngle(90);
    setGoOpacity(0.9);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 select-none animate-backdrop-enter"
      onKeyDown={(e) => {
        if (e.key === 'Escape') handleCancel();
        if (e.key === 'Enter') {
          const target = e.target as HTMLElement | null;
          if (target?.closest('button, a, input, select, textarea, [role="button"]')) return;
          handleApply();
        }
      }}
    >
      <EscapeToCancel onEscape={handleCancel} />
      <div role="dialog" aria-modal="true" aria-label="Layer style" className="bg-pea-panel border border-pea-border rounded shadow-2xl w-[94vw] max-w-[520px] max-h-[92dvh] flex flex-col overflow-hidden text-pea-text animate-in fade-in zoom-in-95 duration-100">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-pea-darker border-b border-pea-border">
          <span className="text-xs font-semibold text-pea-bright">
            Layer Style — {activeLayer.name}
          </span>
          <button
            type="button"
            aria-label="Close layer style"
            onClick={handleCancel}
            className="text-pea-text hover:text-pea-bright p-0.5 rounded hover:bg-pea-hover cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col sm:flex-row flex-1 min-h-0 overflow-y-auto sm:overflow-hidden">
          {/* Left: Styles Checklist */}
          <div className="w-full sm:w-44 shrink-0 bg-pea-darkest border-b sm:border-b-0 sm:border-r border-pea-border p-2 space-y-1">
            <div className="text-ui-xs font-semibold text-pea-text/50 px-2 py-1">
              Styles
            </div>

            {/* Drop Shadow Tab */}
            <div
              onClick={() => setActiveTab('dropShadow')}
              className={`flex items-center space-x-2 px-2 py-1.5 rounded cursor-pointer text-xs ${
                activeTab === 'dropShadow'
                  ? 'bg-pea-accent text-pea-onAccent font-medium'
                  : 'hover:bg-pea-hover text-pea-text'
              }`}
            >
              <input aria-label="Drop shadow"
                type="checkbox"
                checked={dsEnabled}
                onChange={(e) => {
                  e.stopPropagation();
                  setDsEnabled(e.target.checked);
                }}
                className="accent-pea-accent rounded-xs cursor-pointer"
              />
              <span>Drop shadow</span>
            </div>

            {/* Inner Shadow Tab */}
            <div
              onClick={() => setActiveTab('innerShadow')}
              className={`flex items-center space-x-2 px-2 py-1.5 rounded cursor-pointer text-xs ${
                activeTab === 'innerShadow'
                  ? 'bg-pea-accent text-pea-onAccent font-medium'
                  : 'hover:bg-pea-hover text-pea-text'
              }`}
            >
              <input aria-label="Inner shadow"
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => {
                  e.stopPropagation();
                  setIsEnabled(e.target.checked);
                }}
                className="accent-pea-accent rounded-xs cursor-pointer"
              />
              <span>Inner shadow</span>
            </div>

            {/* Outer Glow Tab */}
            <div
              onClick={() => setActiveTab('outerGlow')}
              className={`flex items-center space-x-2 px-2 py-1.5 rounded cursor-pointer text-xs ${
                activeTab === 'outerGlow'
                  ? 'bg-pea-accent text-pea-onAccent font-medium'
                  : 'hover:bg-pea-hover text-pea-text'
              }`}
            >
              <input aria-label="Outer glow"
                type="checkbox"
                checked={ogEnabled}
                onChange={(e) => {
                  e.stopPropagation();
                  setOgEnabled(e.target.checked);
                }}
                className="accent-pea-accent rounded-xs cursor-pointer"
              />
              <span>Outer glow</span>
            </div>

            {/* Inner Glow Tab */}
            <div
              onClick={() => setActiveTab('innerGlow')}
              className={`flex items-center space-x-2 px-2 py-1.5 rounded cursor-pointer text-xs ${
                activeTab === 'innerGlow'
                  ? 'bg-pea-accent text-pea-onAccent font-medium'
                  : 'hover:bg-pea-hover text-pea-text'
              }`}
            >
              <input aria-label="Inner glow"
                type="checkbox"
                checked={igEnabled}
                onChange={(e) => {
                  e.stopPropagation();
                  setIgEnabled(e.target.checked);
                }}
                className="accent-pea-accent rounded-xs cursor-pointer"
              />
              <span>Inner glow</span>
            </div>

            {/* Satin Tab */}
            <div
              onClick={() => setActiveTab('satin')}
              className={`flex items-center space-x-2 px-2 py-1.5 rounded cursor-pointer text-xs ${
                activeTab === 'satin'
                  ? 'bg-pea-accent text-pea-onAccent font-medium'
                  : 'hover:bg-pea-hover text-pea-text'
              }`}
            >
              <input aria-label="Satin"
                type="checkbox"
                checked={saEnabled}
                onChange={(e) => {
                  e.stopPropagation();
                  setSaEnabled(e.target.checked);
                }}
                className="accent-pea-accent rounded-xs cursor-pointer"
              />
              <span>Satin</span>
            </div>

            {/* Bevel & Emboss Tab */}
            <div
              onClick={() => setActiveTab('bevelEmboss')}
              className={`flex items-center space-x-2 px-2 py-1.5 rounded cursor-pointer text-xs ${
                activeTab === 'bevelEmboss'
                  ? 'bg-pea-accent text-pea-onAccent font-medium'
                  : 'hover:bg-pea-hover text-pea-text'
              }`}
            >
              <input aria-label="Bevel and emboss"
                type="checkbox"
                checked={beEnabled}
                onChange={(e) => {
                  e.stopPropagation();
                  setBeEnabled(e.target.checked);
                }}
                className="accent-pea-accent rounded-xs cursor-pointer"
              />
              <span>Bevel &amp; emboss</span>
            </div>

            {/* Stroke Tab */}
            <div
              onClick={() => setActiveTab('stroke')}
              className={`flex items-center space-x-2 px-2 py-1.5 rounded cursor-pointer text-xs ${
                activeTab === 'stroke'
                  ? 'bg-pea-accent text-pea-onAccent font-medium'
                  : 'hover:bg-pea-hover text-pea-text'
              }`}
            >
              <input aria-label="Stroke"
                type="checkbox"
                checked={strokeEnabled}
                onChange={(e) => {
                  e.stopPropagation();
                  setStrokeEnabled(e.target.checked);
                }}
                className="accent-pea-accent rounded-xs cursor-pointer"
              />
              <span>Stroke</span>
            </div>

            {/* Color Overlay Tab */}
            <div
              onClick={() => setActiveTab('colorOverlay')}
              className={`flex items-center space-x-2 px-2 py-1.5 rounded cursor-pointer text-xs ${
                activeTab === 'colorOverlay'
                  ? 'bg-pea-accent text-pea-onAccent font-medium'
                  : 'hover:bg-pea-hover text-pea-text'
              }`}
            >
              <input aria-label="Color overlay"
                type="checkbox"
                checked={coEnabled}
                onChange={(e) => {
                  e.stopPropagation();
                  setCoEnabled(e.target.checked);
                }}
                className="accent-pea-accent rounded-xs cursor-pointer"
              />
              <span>Color overlay</span>
            </div>

            {/* Gradient Overlay Tab */}
            <div
              onClick={() => setActiveTab('gradientOverlay')}
              className={`flex items-center space-x-2 px-2 py-1.5 rounded cursor-pointer text-xs ${
                activeTab === 'gradientOverlay'
                  ? 'bg-pea-accent text-pea-onAccent font-medium'
                  : 'hover:bg-pea-hover text-pea-text'
              }`}
            >
              <input aria-label="Gradient overlay"
                type="checkbox"
                checked={goEnabled}
                onChange={(e) => {
                  e.stopPropagation();
                  setGoEnabled(e.target.checked);
                }}
                className="accent-pea-accent rounded-xs cursor-pointer"
              />
              <span>Gradient overlay</span>
            </div>
          </div>

          {/* Right: Style Parameters */}
          <div className="p-4 space-y-3 bg-pea-panel text-xs sm:flex-1 sm:overflow-y-auto">
            {activeTab === 'dropShadow' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-pea-border pb-2">
                  <span className="font-semibold text-pea-bright">Drop shadow settings</span>
                  <label className="flex items-center space-x-1.5 cursor-pointer text-ui-xs">
                    <input
                      type="checkbox"
                      checked={dsEnabled}
                      onChange={(e) => setDsEnabled(e.target.checked)}
                      className="accent-pea-accent rounded-xs"
                    />
                    <span>Enable</span>
                  </label>
                </div>

                {/* Color & Opacity */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-ui-xs text-pea-text/75 block mb-1">Shadow color</label>
                    <div className="flex items-center space-x-2">
                      <input aria-label="Shadow color"
                        type="color"
                        value={dsColor}
                        onChange={(e) => setDsColor(e.target.value)}
                        className="w-7 h-7 rounded border border-pea-border cursor-pointer bg-transparent"
                      />
                      <input aria-label="Shadow color"
                        type="text"
                        value={dsColor}
                        onChange={(e) => setDsColor(e.target.value)}
                        className="w-20 px-2 py-1 bg-pea-input border border-pea-border rounded text-ui-xs font-mono text-pea-bright"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Opacity</span>
                      <span>{Math.round(dsOpacity * 100)}%</span>
                    </div>
                    <input aria-label="Opacity"
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={dsOpacity}
                      onChange={(e) => setDsOpacity(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>

                {/* Offsets */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Offset X</span>
                      <span>{dsOffsetX} px</span>
                    </div>
                    <input aria-label="Offset X"
                      type="range"
                      min="-50"
                      max="50"
                      value={dsOffsetX}
                      onChange={(e) => setDsOffsetX(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Offset Y</span>
                      <span>{dsOffsetY} px</span>
                    </div>
                    <input aria-label="Offset Y"
                      type="range"
                      min="-50"
                      max="50"
                      value={dsOffsetY}
                      onChange={(e) => setDsOffsetY(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>

                {/* Blur */}
                <div>
                  <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                    <span>Size / blur</span>
                    <span>{dsBlur} px</span>
                  </div>
                  <input aria-label="Size / blur"
                    type="range"
                    min="0"
                    max="60"
                    value={dsBlur}
                    onChange={(e) => setDsBlur(Number(e.target.value))}
                    className="w-full accent-pea-accent cursor-pointer"
                  />
                </div>
              </div>
            ) : activeTab === 'innerShadow' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-pea-border pb-2">
                  <span className="font-semibold text-pea-bright">Inner shadow settings</span>
                  <label className="flex items-center space-x-1.5 cursor-pointer text-ui-xs">
                    <input
                      type="checkbox"
                      checked={isEnabled}
                      onChange={(e) => setIsEnabled(e.target.checked)}
                      className="accent-pea-accent rounded-xs"
                    />
                    <span>Enable</span>
                  </label>
                </div>

                {/* Color & Opacity */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-ui-xs text-pea-text/75 block mb-1">Shadow color</label>
                    <div className="flex items-center space-x-2">
                      <input aria-label="Shadow color"
                        type="color"
                        value={isColor}
                        onChange={(e) => setIsColor(e.target.value)}
                        className="w-7 h-7 rounded border border-pea-border cursor-pointer bg-transparent"
                      />
                      <input aria-label="Shadow color"
                        type="text"
                        value={isColor}
                        onChange={(e) => setIsColor(e.target.value)}
                        className="w-20 px-2 py-1 bg-pea-input border border-pea-border rounded text-ui-xs font-mono text-pea-bright"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Opacity</span>
                      <span>{Math.round(isOpacity * 100)}%</span>
                    </div>
                    <input aria-label="Opacity"
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={isOpacity}
                      onChange={(e) => setIsOpacity(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>

                {/* Offsets & Blur */}
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Distance X</span>
                      <span>{isOffsetX} px</span>
                    </div>
                    <input aria-label="Distance X"
                      type="range"
                      min="-40"
                      max="40"
                      value={isOffsetX}
                      onChange={(e) => setIsOffsetX(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Distance Y</span>
                      <span>{isOffsetY} px</span>
                    </div>
                    <input aria-label="Distance Y"
                      type="range"
                      min="-40"
                      max="40"
                      value={isOffsetY}
                      onChange={(e) => setIsOffsetY(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Blur</span>
                      <span>{isBlur} px</span>
                    </div>
                    <input aria-label="Blur"
                      type="range"
                      min="1"
                      max="40"
                      value={isBlur}
                      onChange={(e) => setIsBlur(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            ) : activeTab === 'outerGlow' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-pea-border pb-2">
                  <span className="font-semibold text-pea-bright">Outer glow settings</span>
                  <label className="flex items-center space-x-1.5 cursor-pointer text-ui-xs">
                    <input
                      type="checkbox"
                      checked={ogEnabled}
                      onChange={(e) => setOgEnabled(e.target.checked)}
                      className="accent-pea-accent rounded-xs"
                    />
                    <span>Enable</span>
                  </label>
                </div>

                {/* Color & Blur */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-ui-xs text-pea-text/75 block mb-1">Glow color</label>
                    <div className="flex items-center space-x-2">
                      <input aria-label="Glow color"
                        type="color"
                        value={ogColor}
                        onChange={(e) => setOgColor(e.target.value)}
                        className="w-7 h-7 rounded border border-pea-border cursor-pointer bg-transparent"
                      />
                      <input aria-label="Glow color"
                        type="text"
                        value={ogColor}
                        onChange={(e) => setOgColor(e.target.value)}
                        className="w-20 px-2 py-1 bg-pea-input border border-pea-border rounded text-ui-xs font-mono text-pea-bright"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Blur (size)</span>
                      <span>{ogBlur} px</span>
                    </div>
                    <input aria-label="Blur (size)"
                      type="range"
                      min="1"
                      max="50"
                      value={ogBlur}
                      onChange={(e) => setOgBlur(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>

                {/* Opacity */}
                <div>
                  <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                    <span>Opacity</span>
                    <span>{Math.round(ogOpacity * 100)}%</span>
                  </div>
                  <input aria-label="Opacity"
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={ogOpacity}
                    onChange={(e) => setOgOpacity(Number(e.target.value))}
                    className="w-full accent-pea-accent cursor-pointer"
                  />
                </div>
              </div>
            ) : activeTab === 'innerGlow' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-pea-border pb-2">
                  <span className="font-semibold text-pea-bright">Inner glow settings</span>
                  <label className="flex items-center space-x-1.5 cursor-pointer text-ui-xs">
                    <input
                      type="checkbox"
                      checked={igEnabled}
                      onChange={(e) => setIgEnabled(e.target.checked)}
                      className="accent-pea-accent rounded-xs"
                    />
                    <span>Enable</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-ui-xs text-pea-text/75 block mb-1">Glow color</label>
                    <div className="flex items-center space-x-2">
                      <input aria-label="Glow color"
                        type="color"
                        value={igColor}
                        onChange={(e) => setIgColor(e.target.value)}
                        className="w-7 h-7 rounded border border-pea-border cursor-pointer bg-transparent"
                      />
                      <input aria-label="Glow color"
                        type="text"
                        value={igColor}
                        onChange={(e) => setIgColor(e.target.value)}
                        className="w-20 px-2 py-1 bg-pea-input border border-pea-border rounded text-ui-xs font-mono text-pea-bright"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Blur (size)</span>
                      <span>{igBlur} px</span>
                    </div>
                    <input aria-label="Blur (size)"
                      type="range"
                      min="1"
                      max="50"
                      value={igBlur}
                      onChange={(e) => setIgBlur(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                    <span>Opacity</span>
                    <span>{Math.round(igOpacity * 100)}%</span>
                  </div>
                  <input aria-label="Opacity"
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={igOpacity}
                    onChange={(e) => setIgOpacity(Number(e.target.value))}
                    className="w-full accent-pea-accent cursor-pointer"
                  />
                </div>
              </div>
            ) : activeTab === 'satin' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-pea-border pb-2">
                  <span className="font-semibold text-pea-bright">Satin settings</span>
                  <label className="flex items-center space-x-1.5 cursor-pointer text-ui-xs">
                    <input
                      type="checkbox"
                      checked={saEnabled}
                      onChange={(e) => setSaEnabled(e.target.checked)}
                      className="accent-pea-accent rounded-xs"
                    />
                    <span>Enable</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-ui-xs text-pea-text/75 block mb-1">Color</label>
                    <div className="flex items-center space-x-2">
                      <input aria-label="Color"
                        type="color"
                        value={saColor}
                        onChange={(e) => setSaColor(e.target.value)}
                        className="w-7 h-7 rounded border border-pea-border cursor-pointer bg-transparent"
                      />
                      <input aria-label="Color"
                        type="text"
                        value={saColor}
                        onChange={(e) => setSaColor(e.target.value)}
                        className="w-20 px-2 py-1 bg-pea-input border border-pea-border rounded text-ui-xs font-mono text-pea-bright"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Opacity</span>
                      <span>{Math.round(saOpacity * 100)}%</span>
                    </div>
                    <input aria-label="Opacity"
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={saOpacity}
                      onChange={(e) => setSaOpacity(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Distance</span>
                      <span>{saDistance} px</span>
                    </div>
                    <input aria-label="Distance"
                      type="range"
                      min="0"
                      max="60"
                      value={saDistance}
                      onChange={(e) => setSaDistance(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Size</span>
                      <span>{saBlur} px</span>
                    </div>
                    <input aria-label="Size"
                      type="range"
                      min="0"
                      max="60"
                      value={saBlur}
                      onChange={(e) => setSaBlur(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Angle</span>
                      <span>{saAngle}°</span>
                    </div>
                    <input aria-label="Angle"
                      type="range"
                      min="0"
                      max="360"
                      value={saAngle}
                      onChange={(e) => setSaAngle(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            ) : activeTab === 'bevelEmboss' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-pea-border pb-2">
                  <span className="font-semibold text-pea-bright">Bevel &amp; emboss settings</span>
                  <label className="flex items-center space-x-1.5 cursor-pointer text-ui-xs">
                    <input
                      type="checkbox"
                      checked={beEnabled}
                      onChange={(e) => setBeEnabled(e.target.checked)}
                      className="accent-pea-accent rounded-xs"
                    />
                    <span>Enable</span>
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Size</span>
                      <span>{beSize} px</span>
                    </div>
                    <input aria-label="Size"
                      type="range"
                      min="1"
                      max="40"
                      value={beSize}
                      onChange={(e) => setBeSize(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Depth</span>
                      <span>{beDepth}%</span>
                    </div>
                    <input aria-label="Depth"
                      type="range"
                      min="10"
                      max="250"
                      value={beDepth}
                      onChange={(e) => setBeDepth(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Angle</span>
                      <span>{beAngle}°</span>
                    </div>
                    <input aria-label="Angle"
                      type="range"
                      min="0"
                      max="360"
                      value={beAngle}
                      onChange={(e) => setBeAngle(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-ui-xs text-pea-text/75 block mb-1">Highlight</label>
                    <div className="flex items-center space-x-2 mb-1.5">
                      <input aria-label="Highlight"
                        type="color"
                        value={beHighlightColor}
                        onChange={(e) => setBeHighlightColor(e.target.value)}
                        className="w-7 h-7 rounded border border-pea-border cursor-pointer bg-transparent"
                      />
                      <span className="text-ui-xs text-pea-text/75">{Math.round(beHighlightOpacity * 100)}%</span>
                    </div>
                    <input aria-label="Highlight"
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={beHighlightOpacity}
                      onChange={(e) => setBeHighlightOpacity(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="text-ui-xs text-pea-text/75 block mb-1">Shadow</label>
                    <div className="flex items-center space-x-2 mb-1.5">
                      <input aria-label="Shadow"
                        type="color"
                        value={beShadowColor}
                        onChange={(e) => setBeShadowColor(e.target.value)}
                        className="w-7 h-7 rounded border border-pea-border cursor-pointer bg-transparent"
                      />
                      <span className="text-ui-xs text-pea-text/75">{Math.round(beShadowOpacity * 100)}%</span>
                    </div>
                    <input aria-label="Shadow"
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={beShadowOpacity}
                      onChange={(e) => setBeShadowOpacity(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            ) : activeTab === 'colorOverlay' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-pea-border pb-2">
                  <span className="font-semibold text-pea-bright">Color overlay settings</span>
                  <label className="flex items-center space-x-1.5 cursor-pointer text-ui-xs">
                    <input
                      type="checkbox"
                      checked={coEnabled}
                      onChange={(e) => setCoEnabled(e.target.checked)}
                      className="accent-pea-accent rounded-xs"
                    />
                    <span>Enable</span>
                  </label>
                </div>

                {/* Color */}
                <div>
                  <label className="text-ui-xs text-pea-text/75 block mb-1">Overlay color</label>
                  <div className="flex items-center space-x-2">
                    <input aria-label="Overlay color"
                      type="color"
                      value={coColor}
                      onChange={(e) => setCoColor(e.target.value)}
                      className="w-7 h-7 rounded border border-pea-border cursor-pointer bg-transparent"
                    />
                    <input aria-label="Overlay color"
                      type="text"
                      value={coColor}
                      onChange={(e) => setCoColor(e.target.value)}
                      className="w-24 px-2 py-1 bg-pea-input border border-pea-border rounded text-ui-xs font-mono text-pea-bright"
                    />
                  </div>
                </div>

                {/* Opacity */}
                <div>
                  <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                    <span>Opacity</span>
                    <span>{Math.round(coOpacity * 100)}%</span>
                  </div>
                  <input aria-label="Opacity"
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={coOpacity}
                    onChange={(e) => setCoOpacity(Number(e.target.value))}
                    className="w-full accent-pea-accent cursor-pointer"
                  />
                </div>
              </div>
            ) : activeTab === 'gradientOverlay' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-pea-border pb-2">
                  <span className="font-semibold text-pea-bright">Gradient overlay settings</span>
                  <label className="flex items-center space-x-1.5 cursor-pointer text-ui-xs">
                    <input
                      type="checkbox"
                      checked={goEnabled}
                      onChange={(e) => setGoEnabled(e.target.checked)}
                      className="accent-pea-accent rounded-xs"
                    />
                    <span>Enable</span>
                  </label>
                </div>

                {/* Gradient Presets */}
                <div>
                  <label className="text-ui-xs text-pea-text/75 block mb-1">Preset palettes</label>
                  <div className="grid grid-cols-4 gap-2 mb-2">
                    {[
                      { label: 'Blue purple', colors: ['#3b82f6', '#9333ea'] },
                      { label: 'Sunset', colors: ['#f97316', '#ec4899'] },
                      { label: 'Emerald', colors: ['#10b981', '#06b6d4'] },
                      { label: 'Monochrome', colors: ['#000000', '#ffffff'] },
                    ].map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setGoColors(p.colors)}
                        className="h-6 rounded border border-pea-border cursor-pointer shadow-2xs transition-transform hover:scale-105"
                        style={{
                          background: `linear-gradient(to right, ${p.colors[0]}, ${p.colors[1]})`,
                        }}
                        title={p.label}
                      />
                    ))}
                  </div>
                  <div className="flex items-center space-x-3">
                    <div className="flex items-center space-x-1">
                      <span className="text-ui-xs text-pea-text/60">Color 1:</span>
                      <input aria-label="Gradient start color"
                        type="color"
                        value={goColors[0] || '#3b82f6'}
                        onChange={(e) => setGoColors([e.target.value, goColors[1] || '#9333ea'])}
                        className="w-6 h-6 rounded border border-pea-border cursor-pointer bg-transparent"
                      />
                    </div>
                    <div className="flex items-center space-x-1">
                      <span className="text-ui-xs text-pea-text/60">Color 2:</span>
                      <input aria-label="Gradient end color"
                        type="color"
                        value={goColors[1] || '#9333ea'}
                        onChange={(e) => setGoColors([goColors[0] || '#3b82f6', e.target.value])}
                        className="w-6 h-6 rounded border border-pea-border cursor-pointer bg-transparent"
                      />
                    </div>
                  </div>
                </div>

                {/* Angle & Opacity */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Angle</span>
                      <span>{goAngle}°</span>
                    </div>
                    <input aria-label="Angle"
                      type="range"
                      min="0"
                      max="360"
                      value={goAngle}
                      onChange={(e) => setGoAngle(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Opacity</span>
                      <span>{Math.round(goOpacity * 100)}%</span>
                    </div>
                    <input aria-label="Opacity"
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={goOpacity}
                      onChange={(e) => setGoOpacity(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-pea-border pb-2">
                  <span className="font-semibold text-pea-bright">Stroke settings</span>
                  <label className="flex items-center space-x-1.5 cursor-pointer text-ui-xs">
                    <input
                      type="checkbox"
                      checked={strokeEnabled}
                      onChange={(e) => setStrokeEnabled(e.target.checked)}
                      className="accent-pea-accent rounded-xs"
                    />
                    <span>Enable</span>
                  </label>
                </div>

                {/* Color & Size */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-ui-xs text-pea-text/75 block mb-1">Stroke color</label>
                    <div className="flex items-center space-x-2">
                      <input aria-label="Stroke color"
                        type="color"
                        value={strokeColor}
                        onChange={(e) => setStrokeColor(e.target.value)}
                        className="w-7 h-7 rounded border border-pea-border cursor-pointer bg-transparent"
                      />
                      <input aria-label="Stroke color"
                        type="text"
                        value={strokeColor}
                        onChange={(e) => setStrokeColor(e.target.value)}
                        className="w-20 px-2 py-1 bg-pea-input border border-pea-border rounded text-ui-xs font-mono text-pea-bright"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                      <span>Size</span>
                      <span>{strokeSize} px</span>
                    </div>
                    <input aria-label="Size"
                      type="range"
                      min="1"
                      max="30"
                      value={strokeSize}
                      onChange={(e) => setStrokeSize(Number(e.target.value))}
                      className="w-full accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>

                {/* Opacity */}
                <div>
                  <div className="flex justify-between text-ui-xs text-pea-text/75 mb-1">
                    <span>Opacity</span>
                    <span>{Math.round(strokeOpacity * 100)}%</span>
                  </div>
                  <input aria-label="Opacity"
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={strokeOpacity}
                    onChange={(e) => setStrokeOpacity(Number(e.target.value))}
                    className="w-full accent-pea-accent cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-pea-darker border-t border-pea-border">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center space-x-1 text-xs text-pea-text/75 hover:text-pea-bright cursor-pointer"
          >
            <RotateCcw size={12} />
            <span>Reset</span>
          </button>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleCancel}
              className="dlg-btn"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="dlg-btn dlg-btn-primary"
            >
              <Check size={13} />
              <span>Apply</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
