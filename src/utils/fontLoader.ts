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

  loadedFonts.add(cleanName);

  return new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(cleanName)}:ital,wght@0,400;0,700;1,400;1,700&display=swap`;
    link.onload = () => {
      // Force document.fonts to recognize new font
      if ('fonts' in document) {
        document.fonts.ready.then(() => resolve(true)).catch(() => resolve(true));
      } else {
        resolve(true);
      }
    };
    link.onerror = () => resolve(false);
    document.head.appendChild(link);
  });
}
