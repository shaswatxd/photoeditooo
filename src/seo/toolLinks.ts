/**
 * Addresses and short names of the tool guide pages, kept apart from their
 * full text so the editor can link to them without bundling every page.
 * Tests check this list against TOOL_PAGES in toolPages.ts.
 */
export const TOOL_LINKS: ReadonlyArray<{ slug: string; name: string }> = [
  { slug: 'online-psd-editor', name: 'PSD editor' },
  { slug: 'remove-background', name: 'Remove background' },
  { slug: 'heic-to-jpg', name: 'HEIC to JPG' },
  { slug: 'resize-image', name: 'Resize image' },
  { slug: 'blur-background', name: 'Blur background' },
  { slug: 'crop-image', name: 'Crop image' },
  { slug: 'compress-image', name: 'Compress image' },
  { slug: 'jpg-to-png', name: 'JPG to PNG' },
  { slug: 'add-watermark', name: 'Add watermark' },
];
