export interface FontOption {
  label: string;
  value: string;
}

export const FONT_FAMILIES: FontOption[] = [
  // Clean Sans-Serif
  { label: 'Inter', value: '"Inter", sans-serif' },
  { label: 'Roboto', value: '"Roboto", sans-serif' },
  { label: 'Poppins', value: '"Poppins", sans-serif' },
  { label: 'Montserrat', value: '"Montserrat", sans-serif' },
  { label: 'Open Sans', value: '"Open Sans", sans-serif' },
  { label: 'Lato', value: '"Lato", sans-serif' },
  { label: 'Oswald', value: '"Oswald", sans-serif' },
  { label: 'Raleway', value: '"Raleway", sans-serif' },
  { label: 'Arial', value: 'Arial, sans-serif' },
  { label: 'Helvetica', value: 'Helvetica, Arial, sans-serif' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", sans-serif' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Segoe UI', value: '"Segoe UI", Tahoma, sans-serif' },

  // Elegant Serif
  { label: 'Playfair Display', value: '"Playfair Display", serif' },
  { label: 'Merriweather', value: '"Merriweather", serif' },
  { label: 'Cinzel', value: '"Cinzel", serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { label: 'Georgia', value: 'Georgia, serif' },

  // Display & Bold Headlines
  { label: 'Bebas Neue', value: '"Bebas Neue", sans-serif' },
  { label: 'Anton', value: '"Anton", sans-serif' },
  { label: 'Righteous', value: '"Righteous", cursive' },
  { label: 'Impact', value: 'Impact, fantasy, sans-serif' },

  // Handwritten & Script
  { label: 'Pacifico', value: '"Pacifico", cursive' },
  { label: 'Lobster', value: '"Lobster", cursive' },
  { label: 'Dancing Script', value: '"Dancing Script", cursive' },
  { label: 'Caveat', value: '"Caveat", cursive' },
  { label: 'Permanent Marker', value: '"Permanent Marker", cursive' },
  { label: 'Comic Sans MS', value: '"Comic Sans MS", cursive' },

  // Monospace
  { label: 'Courier New', value: '"Courier New", Courier, monospace' },
];

const loadedFonts = new Set<string>();

/**
 * Dynamically loads a Google Font by name into the document head if not already loaded.
 * Asynchronous, non-blocking, zero main-thread overhead.
 */
export function loadGoogleFont(fontFamilyName: string): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false);

  // Extract clean font name (e.g. '"Playfair Display", serif' -> 'Playfair Display')
  const cleanName = fontFamilyName.split(',')[0].replace(/['"]/g, '').trim();

  // Skip standard local/system fonts
  const systemFonts = [
    'arial', 'helvetica', 'times new roman', 'georgia', 'courier new',
    'impact', 'trebuchet ms', 'verdana', 'segoe ui', 'comic sans ms',
    'sans-serif', 'serif', 'monospace', 'cursive', 'fantasy',
  ];
  if (systemFonts.includes(cleanName.toLowerCase())) {
    return Promise.resolve(true);
  }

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
      // Offline or blocked by CSP: do not claim the font is available, and allow
      // a later retry (for example after reconnecting).
      loadedFonts.delete(cleanName);
      link.remove();
      resolve(false);
    };
    document.head.appendChild(link);
  });
}
