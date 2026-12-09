import { isCustomFont, restoreCustomFonts } from './customFonts';

export type FontCategory = 'all' | 'display' | 'sans' | 'serif' | 'handwriting' | 'monospace';

export interface FontOption {
  label: string;
  value: string;
  category: 'display' | 'sans' | 'serif' | 'handwriting' | 'monospace';
  popular?: boolean;
  sampleText?: string;
}

export const FONT_CATEGORIES: { id: FontCategory; label: string }[] = [
  { id: 'all', label: 'All Fonts' },
  { id: 'display', label: 'Display & Headlines' },
  { id: 'sans', label: 'Modern Sans' },
  { id: 'serif', label: 'Classic Serif' },
  { id: 'handwriting', label: 'Handwriting & Script' },
  { id: 'monospace', label: 'Monospace' },
];

export const FONT_FAMILIES: FontOption[] = [
  // Display & Bold Headlines
  { label: 'Bebas Neue', value: '"Bebas Neue", sans-serif', category: 'display', popular: true, sampleText: 'HEADLINE BOLD' },
  { label: 'Anton', value: '"Anton", sans-serif', category: 'display', popular: true, sampleText: 'IMPACT STYLE' },
  { label: 'Oswald', value: '"Oswald", sans-serif', category: 'display', popular: true, sampleText: 'POSTER TYPE' },
  { label: 'Righteous', value: '"Righteous", cursive', category: 'display', popular: true, sampleText: 'RETRO FUTURE' },
  { label: 'Alfa Slab One', value: '"Alfa Slab One", serif', category: 'display', sampleText: 'HEAVY TITLES' },
  { label: 'Archivo Black', value: '"Archivo Black", sans-serif', category: 'display', sampleText: 'ULTRA BOLD' },
  { label: 'Bangers', value: '"Bangers", cursive', category: 'display', sampleText: 'COMIC ACTION' },
  { label: 'Impact', value: 'Impact, fantasy, sans-serif', category: 'display', sampleText: 'CLASSIC MEME' },

  // Clean & Modern Sans-Serif
  { label: 'Inter', value: '"Inter", sans-serif', category: 'sans', popular: true, sampleText: 'Clean modern interface' },
  { label: 'Poppins', value: '"Poppins", sans-serif', category: 'sans', popular: true, sampleText: 'Geometric elegance' },
  { label: 'Montserrat', value: '"Montserrat", sans-serif', category: 'sans', popular: true, sampleText: 'Architectural beauty' },
  { label: 'Roboto', value: '"Roboto", sans-serif', category: 'sans', popular: true, sampleText: 'Natural reading rhythm' },
  { label: 'Open Sans', value: '"Open Sans", sans-serif', category: 'sans', sampleText: 'Neutral friendly legibility' },
  { label: 'Lato', value: '"Lato", sans-serif', category: 'sans', sampleText: 'Warm humanistic curves' },
  { label: 'Raleway', value: '"Raleway", sans-serif', category: 'sans', sampleText: 'Sophisticated thin & bold' },
  { label: 'Work Sans', value: '"Work Sans", sans-serif', category: 'sans', sampleText: 'Optimized for screen typography' },
  { label: 'DM Sans', value: '"DM Sans", sans-serif', category: 'sans', sampleText: 'Contemporary precision' },
  { label: 'Plus Jakarta Sans', value: '"Plus Jakarta Sans", sans-serif', category: 'sans', sampleText: 'Modern tech aesthetic' },
  { label: 'Arial', value: 'Arial, sans-serif', category: 'sans', sampleText: 'Universal standard' },
  { label: 'Helvetica', value: 'Helvetica, Arial, sans-serif', category: 'sans', sampleText: 'Swiss modernist design' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", sans-serif', category: 'sans', sampleText: 'Geometric humanist' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif', category: 'sans', sampleText: 'High screen clarity' },
  { label: 'Segoe UI', value: '"Segoe UI", Tahoma, sans-serif', category: 'sans', sampleText: 'Fluent Windows typeface' },

  // Elegant Serif
  { label: 'Playfair Display', value: '"Playfair Display", serif', category: 'serif', popular: true, sampleText: 'Editorial Luxury' },
  { label: 'Merriweather', value: '"Merriweather", serif', category: 'serif', popular: true, sampleText: 'Delightful readability' },
  { label: 'Cinzel', value: '"Cinzel", serif', category: 'serif', popular: true, sampleText: 'CLASSICAL MONUMENTS' },
  { label: 'Lora', value: '"Lora", serif', category: 'serif', sampleText: 'Contemporary literary serif' },
  { label: 'Cormorant Garamond', value: '"Cormorant Garamond", serif', category: 'serif', sampleText: 'Traditional book typography' },
  { label: 'Bodoni Moda', value: '"Bodoni Moda", serif', category: 'serif', sampleText: 'High-contrast fashion' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif', category: 'serif', sampleText: 'Academic classic' },
  { label: 'Georgia', value: 'Georgia, serif', category: 'serif', sampleText: 'Screen-optimized serif' },

  // Handwritten & Script
  { label: 'Pacifico', value: '"Pacifico", cursive', category: 'handwriting', popular: true, sampleText: 'Sunny surf brush' },
  { label: 'Lobster', value: '"Lobster", cursive', category: 'handwriting', popular: true, sampleText: 'Retro bold cursive' },
  { label: 'Dancing Script', value: '"Dancing Script", cursive', category: 'handwriting', popular: true, sampleText: 'Lively bounce script' },
  { label: 'Caveat', value: '"Caveat", cursive', category: 'handwriting', popular: true, sampleText: 'Natural handwritten notes' },
  { label: 'Permanent Marker', value: '"Permanent Marker", cursive', category: 'handwriting', popular: true, sampleText: 'LOUD MARKER PEN' },
  { label: 'Sacramento', value: '"Sacramento", cursive', category: 'handwriting', sampleText: 'Charming upright script' },
  { label: 'Satisfy', value: '"Satisfy", cursive', category: 'handwriting', sampleText: 'Smooth fluid signatures' },
  { label: 'Great Vibes', value: '"Great Vibes", cursive', category: 'handwriting', sampleText: 'Calligraphic celebration' },
  { label: 'Comic Sans MS', value: '"Comic Sans MS", cursive', category: 'handwriting', sampleText: 'Playful casual comics' },

  // Monospace
  { label: 'JetBrains Mono', value: '"JetBrains Mono", monospace', category: 'monospace', popular: true, sampleText: 'const code = 100;' },
  { label: 'Space Mono', value: '"Space Mono", monospace', category: 'monospace', sampleText: 'Retro techno monospace' },
  { label: 'Fira Code', value: '"Fira Code", monospace', category: 'monospace', sampleText: 'fn main() => true' },
  { label: 'Courier New', value: '"Courier New", Courier, monospace', category: 'monospace', sampleText: 'Typewriter text' },
];

const loadedFonts = new Set<string>();
let preloadedBatch = false;

/**
 * Preloads the top popular Google Web Fonts in a single consolidated stylesheet.
 * Makes font switching instantaneous and eliminates layout shifts.
 */
export function preloadPopularFonts(): void {
  if (preloadedBatch || typeof document === 'undefined') return;
  preloadedBatch = true;

  const popularNames = [
    'Bebas+Neue',
    'Anton',
    'Oswald:wght@500;700',
    'Righteous',
    'Alfa+Slab+One',
    'Archivo+Black',
    'Bangers',
    'Inter:wght@400;700',
    'Poppins:wght@400;700',
    'Montserrat:wght@400;700',
    'Roboto:wght@400;700',
    'Open+Sans:wght@400;700',
    'Lato:wght@400;700',
    'Work+Sans:wght@400;700',
    'Playfair+Display:ital,wght@0,700;1,400',
    'Merriweather:ital,wght@0,400;0,700',
    'Cinzel:wght@700',
    'Lora:ital,wght@0,400;0,700',
    'Pacifico',
    'Lobster',
    'Dancing+Script:wght@700',
    'Caveat:wght@700',
    'Permanent+Marker',
    'Great+Vibes',
    'JetBrains+Mono:wght@400;700',
  ];

  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${popularNames.join('&family=')}&display=swap`;
  link.onload = () => {
    popularNames.forEach((name) => {
      const clean = name.split(':')[0].replace(/\+/g, ' ');
      loadedFonts.add(clean);
    });
  };
  link.onerror = () => {
    // Offline or CSP: fallback to lazy per-font loading
    preloadedBatch = false;
  };
  document.head.appendChild(link);
}

/**
 * Dynamically loads a Google Font by name into the document head if not already loaded.
 * Asynchronous, non-blocking, zero main-thread overhead.
 */
export function loadGoogleFont(fontFamilyName: string): Promise<boolean> {
  // Extract clean font name (e.g. '"Playfair Display", serif' -> 'Playfair Display')
  const cleanName = fontFamilyName.split(',')[0].replace(/['"]/g, '').trim();

  // Uploaded fonts are local: never ask Google Fonts for their names.
  if (isCustomFont(cleanName)) return Promise.resolve(true);
  void restoreCustomFonts();

  // Skip standard local/system fonts
  const systemFonts = [
    'arial', 'helvetica', 'times new roman', 'georgia', 'courier new',
    'impact', 'trebuchet ms', 'verdana', 'segoe ui', 'comic sans ms',
    'sans-serif', 'serif', 'monospace', 'cursive', 'fantasy',
  ];
  if (systemFonts.includes(cleanName.toLowerCase())) {
    return Promise.resolve(true);
  }

  if (typeof document === 'undefined') return Promise.resolve(false);

  if (loadedFonts.has(cleanName)) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(cleanName)}:ital,wght@0,400;0,700;1,400;1,700&display=swap`;
    link.onload = () => {
      if ('fonts' in document) {
        document.fonts.ready
          .then(() => {
            loadedFonts.add(cleanName);
            resolve(true);
          })
          .catch(() => resolve(false));
      } else {
        loadedFonts.add(cleanName);
        resolve(true);
      }
    };
    link.onerror = () => {
      loadedFonts.delete(cleanName);
      link.remove();
      resolve(false);
    };
    document.head.appendChild(link);
  });
}
