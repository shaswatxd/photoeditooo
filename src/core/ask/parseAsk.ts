/**
 * "Ask": turns a plain sentence typed in the command palette into editor
 * actions, with no AI model and nothing sent anywhere. "make it brighter",
 * "resize to 1080x1080", "remove the background and crop to square".
 *
 * Pure: it only describes what to do; runAsk.ts does it.
 */

export type AskAction =
  | { kind: 'command'; command: string; label: string }
  | { kind: 'modal'; modal: string; label: string }
  | { kind: 'tool'; tool: string; label: string }
  | { kind: 'adjust'; label: string; opts: AdjustOpts }
  | { kind: 'filter'; filter: 'sepia' | 'grayscale' | 'invert'; label: string }
  | { kind: 'resize'; width: number; height: number; label: string }
  | { kind: 'crop-ratio'; rw: number; rh: number; label: string }
  | { kind: 'rotate'; turns: 1 | 2 | 3; label: string }
  | { kind: 'flip'; direction: 'horizontal' | 'vertical'; label: string }
  | { kind: 'blur-background'; radius: number; label: string }
  | { kind: 'text'; text: string; label: string };

export interface AdjustOpts {
  brightness?: number;
  contrast?: number;
  saturation?: number;
  temperature?: number;
  exposure?: number;
}

export interface AskContext {
  width: number;
  height: number;
}

/** How strong "a little", plain, and "a lot" are, on the -100..100 sliders. */
const LITTLE = 15;
const NORMAL = 30;
const LOT = 55;

function strength(part: string): number {
  const pct = /(\d{1,3})\s*%/.exec(part);
  if (pct && !/\b(resize|scale|size|shrink|enlarge)\b/.test(part)) return Math.min(100, Number(pct[1]));
  if (/\b(a little|a bit|bit|slightly|slight|tiny|touch|little|somewhat)\b/.test(part)) return LITTLE;
  if (/\b(a lot|lots|much|very|really|way|super|extremely|heavily|strongly|more and more)\b/.test(part)) return LOT;
  return NORMAL;
}

const amountWord = (n: number) => (n <= LITTLE ? 'a little' : n >= LOT ? 'a lot' : '');

const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/[“”"]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

/** Splits "do this and then that, also this" into its steps. Quoted text stays whole. */
export function splitSteps(text: string): string[] {
  const quoted: string[] = [];
  const masked = text
    .replace(/"[^"]*"/g, (q) => {
      quoted.push(q);
      return `⟦${quoted.length - 1}⟧`;
    })
    // Phrases that contain "and" but are one thing.
    .replace(/\bblack\s*(?:and|&)\s*white\b/gi, 'black-white');
  return masked
    .split(/\s*(?:,|;|\band then\b|\bthen\b|\band also\b|\balso\b|\band\b|\bplus\b)\s*/)
    .map((p) => p.replace(/⟦(\d+)⟧/g, (_, i) => quoted[Number(i)]).trim())
    .filter(Boolean);
}

type Rule = (part: string, raw: string, ctx: AskContext) => AskAction | null;

const has = (part: string, re: RegExp) => re.test(part);

const rules: Rule[] = [
  // Undo / redo first, so "undo the blur" is not read as "blur".
  (p) => (has(p, /^(undo|go back|revert)\b/) ? { kind: 'command', command: 'edit-undo', label: 'Undo' } : null),
  (p) => (has(p, /^redo\b/) ? { kind: 'command', command: 'edit-redo', label: 'Redo' } : null),

  // Text: add text "Hello"
  (p, raw) => {
    if (!has(p, /\b(add|write|put|type|insert)\b.*\b(text|caption|title|words?)\b|\b(add|write|type)\s+"/)) return null;
    const q = /"([^"]+)"/.exec(raw.replace(/[“”]/g, '"'));
    const text = q ? q[1] : 'Your text';
    return { kind: 'text', text, label: q ? `Add text "${text}"` : 'Add a text layer' };
  },

  // Background
  (p) =>
    has(p, /\b(remove|delete|erase|cut out|get rid of|drop)\b.*\b(background|bg|backdrop)\b|\btransparent (background|bg)\b|\bcut ?out\b/)
      ? { kind: 'command', command: 'edit-remove-bg', label: 'Remove background' }
      : null,
  (p) => {
    if (!has(p, /\bblur\b.*\b(background|bg|behind)\b|\b(bokeh|portrait mode|portrait blur)\b/)) return null;
    const s = strength(p);
    const radius = s <= LITTLE ? 6 : s >= LOT ? 18 : 10;
    return { kind: 'blur-background', radius, label: `Blur the background${amountWord(s) ? ` ${amountWord(s)}` : ''}` };
  },
  (p) =>
    has(p, /\b(change|replace|new|swap|different)\b.*\b(background|bg|backdrop)\b/)
      ? { kind: 'modal', modal: 'background-studio', label: 'Change background (Background studio)' }
      : null,

  // Selections
  (p) => (has(p, /\bselect\b.*\bsky\b/) ? { kind: 'command', command: 'sel-sky-ai', label: 'Select sky' } : null),
  (p) => (has(p, /\bselect\b.*\b(people|persons|everyone|faces)\b/) ? { kind: 'command', command: 'sel-people-ai', label: 'Select people' } : null),
  (p) =>
    has(p, /\bselect\b.*\b(subject|person|main|object|him|her|it)\b/)
      ? { kind: 'command', command: 'sel-subject-ai', label: 'Select subject' }
      : null,
  (p) => (has(p, /\b(select all|select everything)\b/) ? { kind: 'command', command: 'sel-all', label: 'Select all' } : null),
  (p) => (has(p, /\b(deselect|unselect|clear selection|select none)\b/) ? { kind: 'command', command: 'sel-desel', label: 'Deselect' } : null),

  // Size: "resize to 1080x1350", "1920 wide", "50%", "half size"
  (p, _raw, ctx) => {
    const wh = /(\d{2,5})\s*(?:x|×|by|\*)\s*(\d{2,5})/.exec(p);
    if (wh && !has(p, /\bcrop\b/)) {
      const width = Number(wh[1]);
      const height = Number(wh[2]);
      return { kind: 'resize', width, height, label: `Resize to ${width} × ${height} px` };
    }
    const pct = /(\d{1,3})\s*%/.exec(p);
    if (pct && has(p, /\b(resize|scale|size|shrink|smaller|reduce)\b/)) {
      const k = Number(pct[1]) / 100;
      if (k > 0 && k < 1) {
        const width = Math.max(1, Math.round(ctx.width * k));
        const height = Math.max(1, Math.round(ctx.height * k));
        return { kind: 'resize', width, height, label: `Resize to ${pct[1]}% (${width} × ${height} px)` };
      }
    }
    if (has(p, /\b(half size|half the size|halve)\b/)) {
      const width = Math.max(1, Math.round(ctx.width / 2));
      const height = Math.max(1, Math.round(ctx.height / 2));
      return { kind: 'resize', width, height, label: `Resize to half (${width} × ${height} px)` };
    }
    const wide = /(\d{2,5})\s*(?:px\s*)?(wide|width|tall|high|height)\b/.exec(p);
    if (wide && has(p, /\b(resize|make|scale|size|set)\b/)) {
      const n = Number(wide[1]);
      const byWidth = /wide|width/.test(wide[2]);
      const width = byWidth ? n : Math.max(1, Math.round((ctx.width * n) / ctx.height));
      const height = byWidth ? Math.max(1, Math.round((ctx.height * n) / ctx.width)) : n;
      return { kind: 'resize', width, height, label: `Resize to ${width} × ${height} px` };
    }
    return null;
  },
  (p) =>
    has(p, /\b(expand|extend|outpaint|uncrop|zoom out)\b|\b(add|more) (room|space|background)\b|\bmake (it|the photo|the image) wider\b/)
      ? { kind: 'modal', modal: 'generative-expand', label: 'Generative expand (AI paints more around the photo)' }
      : null,
  (p) =>
    has(p, /\b(upscale|enlarge|bigger|higher resolution|increase resolution|super resolution|double the size|2x|4x)\b/)
      ? { kind: 'modal', modal: 'smart-upscale', label: 'Upscale with AI (Smart upscale)' }
      : null,
  (p) =>
    has(p, /\b(instagram|youtube|whatsapp|tiktok|facebook|linkedin|twitter|thumbnail|story|stories|reel)\b/)
      ? { kind: 'command', command: 'file-social-resizer', label: 'Resize for social media' }
      : null,

  // Crop to a shape
  (p) => {
    if (!has(p, /\b(crop|square|make it)\b/)) return null;
    if (has(p, /\bsquare\b|1\s*:\s*1/)) return { kind: 'crop-ratio', rw: 1, rh: 1, label: 'Crop to a square (1:1)' };
    const r = /(\d{1,2})\s*:\s*(\d{1,2})/.exec(p);
    if (r) return { kind: 'crop-ratio', rw: Number(r[1]), rh: Number(r[2]), label: `Crop to ${r[1]}:${r[2]}` };
    if (has(p, /\bcrop\b/)) return { kind: 'tool', tool: 'crop', label: 'Crop tool' };
    return null;
  },

  // Rotate and flip
  (p) => {
    if (!has(p, /\b(rotate|turn)\b/)) return null;
    if (has(p, /180|upside/)) return { kind: 'rotate', turns: 2, label: 'Rotate 180°' };
    if (has(p, /\b(left|counter ?clockwise|anti ?clockwise|ccw)\b|-90|270/)) return { kind: 'rotate', turns: 3, label: 'Rotate 90° counterclockwise' };
    return { kind: 'rotate', turns: 1, label: 'Rotate 90° clockwise' };
  },
  (p) => {
    if (!has(p, /\b(flip|mirror)\b/) && !has(p, /\bupside down\b/)) return null;
    const vertical = has(p, /\b(vertical|vertically|upside down|top to bottom)\b/);
    return vertical
      ? { kind: 'flip', direction: 'vertical', label: 'Flip vertical' }
      : { kind: 'flip', direction: 'horizontal', label: 'Flip horizontal (mirror)' };
  },
  (p) => (has(p, /\b(puppet|bend|reshape|pose)\b/) ? { kind: 'modal', modal: 'puppet-warp', label: 'Puppet warp…' } : null),
  (p) => (has(p, /\b(straighten|level the horizon|tilted|crooked)\b/) ? { kind: 'command', command: 'image-straighten', label: 'Straighten…' } : null),

  // Colour looks
  (p) =>
    has(p, /\b(black-white|black and white|b&w|bw|grayscale|greyscale|monochrome|mono)\b/)
      ? { kind: 'filter', filter: 'grayscale', label: 'Black and white' }
      : null,
  (p) => (has(p, /\b(sepia|old photo|antique)\b/) ? { kind: 'filter', filter: 'sepia', label: 'Sepia' } : null),
  (p) => (has(p, /\b(invert|negative)\b/) ? { kind: 'filter', filter: 'invert', label: 'Invert colors' } : null),
  (p) => (has(p, /\b(vintage|film look|retro|cinematic|moody|look|filter|preset)\b/) ? { kind: 'modal', modal: 'looks', label: 'Looks (vintage, film, moody…)' } : null),

  // Retouch and fixes
  (p) =>
    has(p, /\b(retouch|smooth (the )?skin|skin|blemish|pimples?|acne|beautify)\b/)
      ? { kind: 'modal', modal: 'portrait-retouch', label: 'Portrait retouch' }
      : null,
  (p) =>
    has(p, /\b(remove|erase|delete|get rid of)\b.*\b(object|person|people|thing|logo|text|watermark|wire|power ?lines?|spot|stranger)\b/)
      ? { kind: 'tool', tool: 'remove-object', label: 'Remove object tool (circle what to remove)' }
      : null,
  (p) =>
    has(p, /\b(auto ?enhance|enhance|fix (it|the photo|colou?rs?|lighting)|improve|make it (look )?better|auto fix)\b/)
      ? { kind: 'command', command: 'filter-auto-enhance', label: 'Auto enhance' }
      : null,
  (p) => (has(p, /\b(sharpen|sharper|crisper|crisp|clearer|less blurry)\b/) ? { kind: 'command', command: 'filter-sharpen', label: 'Sharpen' } : null),
  (p) => (has(p, /\b(depth|distance)\b.*\bblur\b|\bblur\b.*\b(far|distance|depth)\b/) ? { kind: 'modal', modal: 'depth-blur', label: 'Depth blur…' } : null),
  (p) => (has(p, /^\s*(blur|soften|blur it|blur the (photo|image|picture))\s*$/) ? { kind: 'command', command: 'filter-gauss', label: 'Gaussian blur' } : null),

  // Light and colour amounts (checked last: many sentences mention "more")
  (p) => {
    const opts: AdjustOpts = {};
    const parts: string[] = [];
    const s = strength(p);
    const say = (word: string) => parts.push(amountWord(s) ? `${word} ${amountWord(s)}` : word);
    if (has(p, /\b(brighter|brighten|lighter|lighten|more light|too dark|less dark|light it up)\b/)) {
      opts.brightness = s;
      say('Brighter');
    } else if (has(p, /\b(darker|darken|dimmer|less bright|too bright|moodier)\b/)) {
      opts.brightness = -s;
      say('Darker');
    }
    if (has(p, /\b(more contrast|punchier|punchy|pop|increase contrast|higher contrast|contrastier)\b/)) {
      opts.contrast = s;
      say('More contrast');
    } else if (has(p, /\b(less contrast|flatter|softer contrast|lower contrast|reduce contrast)\b/)) {
      opts.contrast = -s;
      say('Less contrast');
    }
    if (has(p, /\b(more colou?rful|more vivid|vivid|vibrant|saturate|more saturat\w*|richer colou?rs?|more colou?r)\b/)) {
      opts.saturation = s;
      say('More colorful');
    } else if (has(p, /\b(less colou?rful|muted|desaturat\w*|less saturat\w*|less colou?r|washed)\b/)) {
      opts.saturation = -s;
      say('Less colorful');
    }
    if (has(p, /\b(warmer|warm|golden|sunnier|more yellow|more orange)\b/)) {
      opts.temperature = s;
      say('Warmer');
    } else if (has(p, /\b(cooler|cool|colder|cold|bluer|more blue)\b/)) {
      opts.temperature = -s;
      say('Cooler');
    }
    if (!parts.length) return null;
    return { kind: 'adjust', opts, label: parts.join(', ') };
  },

  // Exports and odds
  (p) => (has(p, /\b(export|save as|download|save)\b/) ? { kind: 'modal', modal: 'export-as', label: 'Export…' } : null),
];

/** Every action asked for in `text`, in order. Empty when nothing is understood. */
export function parseAsk(text: string, ctx: AskContext): AskAction[] {
  const raw = text.trim();
  if (raw.length < 3) return [];
  const actions: AskAction[] = [];
  for (const step of splitSteps(raw)) {
    const part = clean(step);
    for (const rule of rules) {
      const action = rule(part, step, ctx);
      if (action) {
        actions.push(action);
        break;
      }
    }
  }
  return actions;
}
