import React, { useState, useEffect, useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  X,
  Check,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Type,
  Sparkles,
} from 'lucide-react';
import { safeHexColor } from '../../utils/canvasHelper';
import { loadGoogleFont } from '../../utils/fontLoader';
import { layoutCurvedText, layoutWarpedText } from '../../utils/textLayout';
import { FontPickerDropdown } from '../common/FontPickerDropdown';
import { TextWarpStyle } from '../../types/editor';

export const TextEditorModal: React.FC = () => {
  const { modalOpen, openModal, layers, editingTextLayerId, activeLayerId, updateTextLayer } =
    useEditorStore();
  const targetId = editingTextLayerId || activeLayerId;
  const targetLayer = layers.find((l) => l.id === targetId);

  const [text, setText] = useState('');
  const [fontFamily, setFontFamily] = useState('Arial, sans-serif');
  const [fontSize, setFontSize] = useState(36);
  const [color, setColor] = useState('#ffffff');
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  const [align, setAlign] = useState<'left' | 'center' | 'right'>('left');
  const [lineHeight, setLineHeight] = useState(45);
  const [curve, setCurve] = useState(0);
  const [warpStyle, setWarpStyle] = useState<TextWarpStyle>('none');
  const [warpBend, setWarpBend] = useState(30);
  const [warpDistortH, setWarpDistortH] = useState(0);

  // Stroke / Outline
  const [strokeEnabled, setStrokeEnabled] = useState(false);
  const [strokeColor, setStrokeColor] = useState('#000000');
  const [strokeWidth, setStrokeWidth] = useState(4);

  // Drop Shadow / Glow
  const [shadowEnabled, setShadowEnabled] = useState(false);
  const [shadowColor, setShadowColor] = useState('#000000');
  const [shadowBlur, setShadowBlur] = useState(10);
  const [shadowOffsetX, setShadowOffsetX] = useState(3);
  const [shadowOffsetY, setShadowOffsetY] = useState(3);

  const [renderTrigger, setRenderTrigger] = useState(0);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  // Auto load Google Font when changed
  useEffect(() => {
    loadGoogleFont(fontFamily).then(() => {
      setRenderTrigger((c) => c + 1);
    });
  }, [fontFamily]);

  useEffect(() => {
    if (modalOpen === 'text-editor' && targetLayer && targetLayer.type === 'text') {
      const td = targetLayer.textData || {
        text: 'PhotoEditooo',
        fontFamily: 'Arial, sans-serif',
        fontSize: 36,
        color: '#ffffff',
        bold: false,
        italic: false,
        align: 'left',
        lineHeight: 45,
        curve: 0,
      };
      setText(td.text || '');
      setFontFamily(td.fontFamily || 'Arial, sans-serif');
      setFontSize(td.fontSize || 36);
      setColor(td.color || '#ffffff');
      setBold(Boolean(td.bold));
      setItalic(Boolean(td.italic));
      setAlign(td.align || 'left');
      setLineHeight(td.lineHeight || Math.round((td.fontSize || 36) * 1.25));
      setCurve(td.curve ?? 0);
      setWarpStyle(td.warpStyle || (td.curve ? 'arc' : 'none'));
      setWarpBend(td.warpBend ?? (td.curve || 30));
      setWarpDistortH(td.warpDistortH ?? 0);

      // Stroke
      const sWidth = td.strokeWidth ?? 0;
      setStrokeEnabled(sWidth > 0);
      setStrokeWidth(sWidth > 0 ? sWidth : 4);
      setStrokeColor(td.strokeColor || '#000000');

      // Shadow
      const hasSh = Boolean(
        td.shadowColor &&
          ((td.shadowBlur ?? 0) > 0 || (td.shadowOffsetX ?? 0) !== 0 || (td.shadowOffsetY ?? 0) !== 0)
      );
      setShadowEnabled(hasSh);
      setShadowColor(td.shadowColor || '#000000');
      setShadowBlur(td.shadowBlur ?? 10);
      setShadowOffsetX(td.shadowOffsetX ?? 3);
      setShadowOffsetY(td.shadowOffsetY ?? 3);
    }
  }, [modalOpen, targetLayer]);

  // Live preview canvas rendering
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Dark checkerboard background
    const pattern = 8;
    for (let x = 0; x < canvas.width; x += pattern) {
      for (let y = 0; y < canvas.height; y += pattern) {
        ctx.fillStyle =
          (Math.floor(x / pattern) + Math.floor(y / pattern)) % 2 === 0 ? '#181a20' : '#22252e';
        ctx.fillRect(x, y, pattern, pattern);
      }
    }

    ctx.save();
    const scale = Math.min(1, 160 / Math.max(1, fontSize * 2));
    ctx.scale(scale, scale);

    const fontStyle = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${fontSize}px ${fontFamily}`;
    ctx.font = fontStyle;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';

    const hasSh = shadowEnabled && Boolean(shadowBlur > 0 || shadowOffsetX !== 0 || shadowOffsetY !== 0);
    const hasSt = strokeEnabled && strokeWidth > 0;

    if (hasSh) {
      ctx.shadowColor = shadowColor;
      ctx.shadowBlur = shadowBlur;
      ctx.shadowOffsetX = shadowOffsetX;
      ctx.shadowOffsetY = shadowOffsetY;
    }

    const lines = (text || 'Sample Text').split('\n');
    const lh = lineHeight || fontSize * 1.25;

    const startY = 16 / scale;

    if (warpStyle !== 'none') {
      const singleLine = (text || 'Sample Text').replace(/\n/g, ' ');
      const chars = Array.from(singleLine);
      const widths = chars.map((ch) => ctx.measureText(ch).width);
      const glyphs = layoutWarpedText(
        chars,
        widths,
        warpStyle,
        warpBend,
        warpDistortH,
        0,
        canvas.width / 2 / scale,
        startY + fontSize * 0.65,
        fontSize
      );

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      if (hasSt) {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeWidth;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.miterLimit = 2;
        for (const glyph of glyphs) {
          ctx.save();
          ctx.translate(glyph.x, glyph.y);
          ctx.rotate(glyph.rotation);
          if (glyph.scaleX !== 1 || glyph.scaleY !== 1) {
            ctx.scale(glyph.scaleX, glyph.scaleY);
          }
          ctx.strokeText(glyph.char, -glyph.width / 2, 0);
          ctx.restore();
        }
      }

      if (hasSt && hasSh) {
        ctx.shadowColor = 'transparent';
      }

      for (const glyph of glyphs) {
        ctx.save();
        ctx.translate(glyph.x, glyph.y);
        ctx.rotate(glyph.rotation);
        if (glyph.scaleX !== 1 || glyph.scaleY !== 1) {
          ctx.scale(glyph.scaleX, glyph.scaleY);
        }
        ctx.fillText(glyph.char, -glyph.width / 2, 0);
        ctx.restore();
      }
    } else if (curve !== 0) {
      const curvedText = (text || 'Sample Text').replace(/\n/g, ' ');
      const chars = Array.from(curvedText);
      const widths = chars.map((ch) => ctx.measureText(ch).width);
      const glyphs = layoutCurvedText(
        chars,
        widths,
        curve,
        canvas.width / 2 / scale,
        startY + fontSize * 0.5
      );

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      if (hasSt) {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeWidth;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.miterLimit = 2;
        for (const glyph of glyphs) {
          ctx.save();
          ctx.translate(glyph.x, glyph.y);
          ctx.rotate(glyph.rotation);
          ctx.strokeText(glyph.char, -glyph.width / 2, 0);
          ctx.restore();
        }
      }

      if (hasSt && hasSh) {
        ctx.shadowColor = 'transparent';
      }

      for (const glyph of glyphs) {
        ctx.save();
        ctx.translate(glyph.x, glyph.y);
        ctx.rotate(glyph.rotation);
        ctx.fillText(glyph.char, -glyph.width / 2, 0);
        ctx.restore();
      }
    } else {
      let startX = 16 / scale;
      if (align === 'center') {
        startX = canvas.width / 2 / scale;
      } else if (align === 'right') {
        startX = (canvas.width - 16) / scale;
      }

      if (hasSt) {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeWidth;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.miterLimit = 2;
        for (let i = 0; i < lines.length; i++) {
          ctx.strokeText(lines[i], startX, startY + i * lh);
        }
      }

      if (hasSt && hasSh) {
        ctx.shadowColor = 'transparent';
      }

      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], startX, startY + i * lh);
      }
    }
    ctx.restore();
  }, [
    text,
    fontFamily,
    fontSize,
    color,
    bold,
    warpStyle,
    warpBend,
    warpDistortH,
    italic,
    align,
    lineHeight,
    curve,
    strokeEnabled,
    strokeColor,
    strokeWidth,
    shadowEnabled,
    shadowColor,
    shadowBlur,
    shadowOffsetX,
    shadowOffsetY,
    renderTrigger,
  ]);

  if (modalOpen !== 'text-editor' || !targetLayer) return null;

  const handleApply = () => {
    updateTextLayer(targetLayer.id, {
      text,
      fontFamily,
      fontSize,
      color,
      bold,
      italic,
      align,
      lineHeight,
      curve: warpStyle === 'none' ? curve : 0,
      warpStyle: warpStyle !== 'none' ? warpStyle : undefined,
      warpBend: warpStyle !== 'none' ? warpBend : undefined,
      warpDistortH: warpStyle !== 'none' ? warpDistortH : undefined,
      strokeColor: strokeEnabled ? strokeColor : undefined,
      strokeWidth: strokeEnabled ? strokeWidth : 0,
      shadowColor: shadowEnabled ? shadowColor : undefined,
      shadowBlur: shadowEnabled ? shadowBlur : 0,
      shadowOffsetX: shadowEnabled ? shadowOffsetX : 0,
      shadowOffsetY: shadowEnabled ? shadowOffsetY : 0,
    });
    openModal(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleApply();
    } else if (e.key === 'Escape') {
      openModal(null);
    }
  };

  // Quick Preset Styles
  const applyPreset = (preset: 'clean' | 'youtube' | 'neon' | 'retro' | 'luxury') => {
    switch (preset) {
      case 'clean':
        setStrokeEnabled(false);
        setShadowEnabled(false);
        setColor('#ffffff');
        break;
      case 'youtube':
        setFontFamily('"Bebas Neue", sans-serif');
        setColor('#ffffff');
        setStrokeEnabled(true);
        setStrokeColor('#000000');
        setStrokeWidth(6);
        setShadowEnabled(true);
        setShadowColor('rgba(0,0,0,0.8)');
        setShadowBlur(8);
        setShadowOffsetX(3);
        setShadowOffsetY(4);
        break;
      case 'neon':
        setFontFamily('"Righteous", cursive');
        setColor('#00f0ff');
        setStrokeEnabled(true);
        setStrokeColor('#0033aa');
        setStrokeWidth(3);
        setShadowEnabled(true);
        setShadowColor('#00f0ff');
        setShadowBlur(16);
        setShadowOffsetX(0);
        setShadowOffsetY(0);
        break;
      case 'retro':
        setFontFamily('"Pacifico", cursive');
        setColor('#ffbe0b');
        setStrokeEnabled(true);
        setStrokeColor('#d00000');
        setStrokeWidth(4);
        setShadowEnabled(true);
        setShadowColor('#ff006e');
        setShadowBlur(6);
        setShadowOffsetX(4);
        setShadowOffsetY(4);
        break;
      case 'luxury':
        setFontFamily('"Playfair Display", serif');
        setColor('#ffd700');
        setStrokeEnabled(false);
        setShadowEnabled(true);
        setShadowColor('rgba(0,0,0,0.9)');
        setShadowBlur(12);
        setShadowOffsetX(2);
        setShadowOffsetY(4);
        break;
    }
  };

  return (
    <div
      className="fixed inset-0 z-modal bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-backdrop-enter"
      onKeyDown={handleKeyDown}
    >
      <div role="dialog" aria-modal="true" aria-label="Edit text" className="bg-pea-panel border border-pea-border rounded-lg shadow-2xl w-full max-w-xl max-h-[92dvh] text-pea-text overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 bg-pea-darker border-b border-pea-border flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Type size={16} className="text-pea-accent" />
            <h2 className="text-sm font-semibold text-pea-bright">Typography &amp; text effects</h2>
          </div>
          <button
            type="button"
            aria-label="Close text editor"
            onClick={() => openModal(null)}
            className="p-1 hover:bg-pea-hover text-pea-text hover:text-pea-bright rounded transition-colors cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 space-y-4 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
          {/* Textarea */}
          <div className="space-y-1">
            <label className="text-ui-xs font-semibold text-pea-text/80 flex items-center justify-between">
              <span>Text content (supports multi-line)</span>
              <span className="text-ui-xs text-pea-text/50 font-normal">Ctrl+Enter to commit</span>
            </label>
            <textarea aria-label="Text content"
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={2}
              placeholder="Type your text here..."
              className="w-full bg-pea-darkest border border-pea-border rounded px-3 py-2 text-pea-bright text-sm focus:outline-hidden focus:border-pea-accent resize-none custom-scrollbar font-sans"
            />
          </div>

          {/* Quick Creator Presets */}
          <div className="space-y-1">
            <div className="flex items-center space-x-1.5 text-ui-xs font-semibold text-pea-text/80">
              <Sparkles size={12} className="text-amber-400" />
              <span>Style presets</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'clean', label: 'Plain' },
                { id: 'youtube', label: 'Bold' },
                { id: 'neon', label: 'Neon' },
                { id: 'retro', label: 'Retro' },
                { id: 'luxury', label: 'Serif' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id as Parameters<typeof applyPreset>[0])}
                  className="px-2.5 py-1 text-ui-xs bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-xs text-pea-text hover:text-white transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Typography Controls Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-pea-darker/60 p-3 rounded border border-pea-border/60">
            {/* Font Family (Visual Picker) */}
            <div className="space-y-1 sm:col-span-2 sm:col-span-1">
              <label className="text-ui-xs text-pea-text/70 block">Font family (Google web fonts)</label>
              <FontPickerDropdown value={fontFamily} onChange={(val) => setFontFamily(val)} />
            </div>

            {/* Font Size */}
            <div className="space-y-1 sm:col-span-2 sm:col-span-1">
              <div className="flex justify-between items-center text-ui-xs text-pea-text/70">
                <span>Font size</span>
                <span className="font-mono text-pea-bright">{fontSize}px</span>
              </div>
              <div className="flex items-center space-x-2">
                <input aria-label="Font size"
                  type="range"
                  min="10"
                  max="180"
                  value={fontSize}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setFontSize(val);
                    setLineHeight(Math.round(val * 1.25));
                  }}
                  className="flex-1 accent-pea-accent cursor-pointer"
                />
                <input aria-label="Font size"
                  type="number"
                  min="8"
                  max="300"
                  value={fontSize}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setFontSize(val);
                    setLineHeight(Math.round(val * 1.25));
                  }}
                  className="w-14 bg-pea-darkest border border-pea-border rounded px-1.5 py-0.5 text-pea-bright font-mono text-xs text-right"
                />
              </div>
            </div>

            {/* Formatting: Bold, Italic & Alignment */}
            <div className="space-y-1">
              <label className="text-ui-xs text-pea-text/70 block">Font style &amp; alignment</label>
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => setBold(!bold)}
                  title="Bold"
                  className={`p-1.5 rounded border transition-colors ${
                    bold
                      ? 'bg-pea-accent text-white border-pea-accent'
                      : 'bg-pea-darkest border-pea-border text-pea-text hover:text-white'
                  }`}
                >
                  <Bold size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => setItalic(!italic)}
                  title="Italic"
                  className={`p-1.5 rounded border transition-colors ${
                    italic
                      ? 'bg-pea-accent text-white border-pea-accent'
                      : 'bg-pea-darkest border-pea-border text-pea-text hover:text-white'
                  }`}
                >
                  <Italic size={13} />
                </button>
                <div className="h-4 w-px bg-pea-border mx-1" />
                <button
                  type="button"
                  onClick={() => setAlign('left')}
                  title="Align left"
                  className={`p-1.5 rounded border transition-colors ${
                    align === 'left'
                      ? 'bg-pea-accent text-white border-pea-accent'
                      : 'bg-pea-darkest border-pea-border text-pea-text hover:text-white'
                  }`}
                >
                  <AlignLeft size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => setAlign('center')}
                  title="Align center"
                  className={`p-1.5 rounded border transition-colors ${
                    align === 'center'
                      ? 'bg-pea-accent text-white border-pea-accent'
                      : 'bg-pea-darkest border-pea-border text-pea-text hover:text-white'
                  }`}
                >
                  <AlignCenter size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => setAlign('right')}
                  title="Align right"
                  className={`p-1.5 rounded border transition-colors ${
                    align === 'right'
                      ? 'bg-pea-accent text-white border-pea-accent'
                      : 'bg-pea-darkest border-pea-border text-pea-text hover:text-white'
                  }`}
                >
                  <AlignRight size={13} />
                </button>
              </div>
            </div>

            {/* Text Color & Line Height */}
            <div className="space-y-1">
              <label className="text-ui-xs text-pea-text/70 block">Text fill color &amp; spacing</label>
              <div className="flex items-center space-x-2">
                <div className="flex items-center space-x-1.5 bg-pea-darkest border border-pea-border rounded px-2 py-0.5">
                  <input aria-label="Text color"
                    type="color"
                    value={safeHexColor(color, '#ffffff')}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-5 h-5 bg-transparent border-0 rounded cursor-pointer p-0"
                  />
                  <span className="font-mono text-xs uppercase text-pea-bright">{color}</span>
                </div>
                <div className="flex items-center space-x-1 flex-1">
                  <span className="text-ui-xs text-pea-text/60">Line:</span>
                  <input aria-label="Line"
                    type="number"
                    min="10"
                    max="300"
                    value={lineHeight}
                    onChange={(e) => setLineHeight(Number(e.target.value))}
                    className="w-12 bg-pea-darkest border border-pea-border rounded px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
                  />
                  <span className="text-ui-xs text-pea-text/50">px</span>
                </div>
              </div>

              {/* Text Warp & Curved Path Studio */}
              <div className="pt-2 border-t border-pea-border/50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-ui-xs text-pea-text/70 font-semibold">
                    Text warp &amp; deformation
                  </span>
                  {warpStyle !== 'none' && (
                    <button
                      type="button"
                      onClick={() => {
                        setWarpStyle('none');
                        setCurve(0);
                      }}
                      className="text-ui-xs text-pea-accent hover:underline cursor-pointer"
                    >
                      Reset to straight
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1">
                  {[
                    { id: 'none', label: 'Straight' },
                    { id: 'arc', label: 'Arc' },
                    { id: 'arch', label: 'Arch' },
                    { id: 'bulge', label: 'Bulge' },
                    { id: 'wave', label: 'Wave' },
                    { id: 'flag', label: 'Flag' },
                    { id: 'circle', label: 'Circle (badge)' },
                    { id: 'fisheye', label: 'Fisheye' },
                  ].map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWarpStyle(w.id as Parameters<typeof setWarpStyle>[0])}
                      className={`px-2 py-0.5 rounded-2xs text-ui-xs border transition-colors cursor-pointer ${
                        warpStyle === w.id
                          ? 'bg-pea-accent text-white border-pea-accent font-medium'
                          : 'bg-pea-darkest text-pea-text hover:text-pea-bright border-pea-border hover:bg-pea-hover'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>

                {warpStyle !== 'none' ? (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-ui-xs text-pea-text/60 w-12">Bend:</span>
                      <input aria-label="Bend"
                        type="range"
                        min={-100}
                        max={100}
                        step={1}
                        value={warpBend}
                        onChange={(e) => setWarpBend(Number(e.target.value))}
                        className="flex-1 accent-pea-accent cursor-pointer"
                      />
                      <span className="font-mono text-ui-xs text-pea-bright w-8 text-right">{warpBend}%</span>
                    </div>

                    <div className="flex items-center space-x-2">
                      <span className="text-ui-xs text-pea-text/60 w-12">Distort:</span>
                      <input aria-label="Distort"
                        type="range"
                        min={-100}
                        max={100}
                        step={1}
                        value={warpDistortH}
                        onChange={(e) => setWarpDistortH(Number(e.target.value))}
                        className="flex-1 accent-pea-accent cursor-pointer"
                      />
                      <span className="font-mono text-ui-xs text-pea-bright w-8 text-right">{warpDistortH}%</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center space-x-2 pt-0.5">
                    <span className="text-ui-xs text-pea-text/60 w-12">Curve:</span>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      step={1}
                      value={curve}
                      onChange={(e) => setCurve(Number(e.target.value))}
                      aria-label="Text curve"
                      className="flex-1 accent-pea-accent cursor-pointer"
                    />
                    <span className="font-mono text-ui-xs text-pea-bright w-8 text-right">{curve}</span>
                    <button
                      type="button"
                      onClick={() => setCurve(0)}
                      className="text-ui-xs px-1.5 py-0.5 rounded-xs border border-pea-border text-pea-text/70 hover:text-pea-bright hover:border-pea-accent transition-colors cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Outline & Shadow Effects Panels */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {/* Outline / Stroke Section */}
            <div className="bg-pea-darker/60 p-3 rounded border border-pea-border/60 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-ui-xs font-semibold text-pea-text/90 flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={strokeEnabled}
                    onChange={(e) => setStrokeEnabled(e.target.checked)}
                    className="accent-pea-accent rounded"
                  />
                  <span>Text stroke (outline)</span>
                </label>
                {strokeEnabled && (
                  <span className="text-ui-xs font-mono text-sky-400">{strokeWidth}px</span>
                )}
              </div>

              {strokeEnabled && (
                <div className="space-y-2 pt-1 border-t border-pea-border/40">
                  <div className="flex items-center justify-between">
                    <span className="text-ui-xs text-pea-text/70">Outline color:</span>
                    <div className="flex items-center space-x-1.5 bg-pea-darkest border border-pea-border rounded px-1.5 py-0.5">
                      <input aria-label="Outline color"
                        type="color"
                        value={safeHexColor(strokeColor, '#000000')}
                        onChange={(e) => setStrokeColor(e.target.value)}
                        className="w-4 h-4 bg-transparent border-0 rounded cursor-pointer p-0"
                      />
                      <span className="font-mono text-ui-xs uppercase text-pea-bright">
                        {strokeColor}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <span className="text-ui-xs text-pea-text/70 w-10">Width:</span>
                    <input aria-label="Width"
                      type="range"
                      min={1}
                      max={30}
                      value={strokeWidth}
                      onChange={(e) => setStrokeWidth(Number(e.target.value))}
                      className="flex-1 accent-pea-accent cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Drop Shadow / Glow Section */}
            <div className="bg-pea-darker/60 p-3 rounded border border-pea-border/60 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-ui-xs font-semibold text-pea-text/90 flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shadowEnabled}
                    onChange={(e) => setShadowEnabled(e.target.checked)}
                    className="accent-pea-accent rounded"
                  />
                  <span>Drop shadow / glow</span>
                </label>
                {shadowEnabled && (
                  <span className="text-ui-xs font-mono text-sky-400">{shadowBlur}px blur</span>
                )}
              </div>

              {shadowEnabled && (
                <div className="space-y-2 pt-1 border-t border-pea-border/40">
                  <div className="flex items-center justify-between">
                    <span className="text-ui-xs text-pea-text/70">Shadow color:</span>
                    <div className="flex items-center space-x-1.5 bg-pea-darkest border border-pea-border rounded px-1.5 py-0.5">
                      <input aria-label="Shadow color"
                        type="color"
                        value={safeHexColor(shadowColor, '#000000')}
                        onChange={(e) => setShadowColor(e.target.value)}
                        className="w-4 h-4 bg-transparent border-0 rounded cursor-pointer p-0"
                      />
                      <span className="font-mono text-ui-xs uppercase text-pea-bright">
                        {shadowColor}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <span className="text-ui-xs text-pea-text/70 w-10">Blur:</span>
                    <input aria-label="Blur"
                      type="range"
                      min={0}
                      max={35}
                      value={shadowBlur}
                      onChange={(e) => setShadowBlur(Number(e.target.value))}
                      className="flex-1 accent-pea-accent cursor-pointer"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center space-x-1">
                      <span className="text-ui-xs text-pea-text/70">Offset X:</span>
                      <input aria-label="Offset X"
                        type="number"
                        min={-30}
                        max={30}
                        value={shadowOffsetX}
                        onChange={(e) => setShadowOffsetX(Number(e.target.value))}
                        className="w-12 bg-pea-darkest border border-pea-border rounded px-1 py-0.5 text-pea-bright font-mono text-ui-xs text-right"
                      />
                    </div>
                    <div className="flex items-center space-x-1">
                      <span className="text-ui-xs text-pea-text/70">Offset Y:</span>
                      <input aria-label="Offset Y"
                        type="number"
                        min={-30}
                        max={30}
                        value={shadowOffsetY}
                        onChange={(e) => setShadowOffsetY(Number(e.target.value))}
                        className="w-12 bg-pea-darkest border border-pea-border rounded px-1 py-0.5 text-pea-bright font-mono text-ui-xs text-right"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Preview Canvas */}
          <div className="space-y-1">
            <label className="text-ui-xs font-semibold text-pea-text/80 block">Preview</label>
            <div className="border border-pea-border rounded bg-pea-darkest p-1 overflow-hidden flex items-center justify-center">
              <canvas
                ref={previewCanvasRef}
                width={500}
                height={90}
                className="w-full h-[90px] rounded object-contain"
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 bg-pea-darker border-t border-pea-border flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              if (targetLayer) {
                useEditorStore.getState().rasterizeLayer(targetLayer.id);
                openModal(null);
              }
            }}
            title="Convert vector text layer to raster pixels"
            className="text-xs text-pea-text/70 hover:text-amber-400 transition-colors cursor-pointer"
          >
            Rasterize type
          </button>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => openModal(null)}
              className="dlg-btn"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="dlg-btn dlg-btn-primary"
            >
              <Check size={14} />
              <span>Apply changes</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
