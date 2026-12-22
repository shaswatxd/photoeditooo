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
  { slug: 'photo-editor-online', name: 'Online photo editor' },
  { slug: 'remove-object-from-photo', name: 'Remove objects' },
  { slug: 'change-photo-background', name: 'Change background' },
  { slug: 'raw-to-jpg', name: 'RAW to JPG' },
  { slug: 'pdf-to-jpg', name: 'PDF to JPG' },
  { slug: 'tiff-to-jpg', name: 'TIFF to JPG' },
  { slug: 'webp-to-jpg', name: 'WebP to JPG' },
  { slug: 'rotate-image', name: 'Rotate image' },
  { slug: 'straighten-photo', name: 'Straighten photo' },
  { slug: 'black-and-white-photo', name: 'Black and white' },
  { slug: 'sharpen-image', name: 'Sharpen image' },
  { slug: 'upscale-image', name: 'Upscale image' },
  { slug: 'add-text-to-photo', name: 'Add text' },
  { slug: 'resize-image-for-instagram', name: 'Social media sizes' },
  { slug: 'pixelate-image', name: 'Pixelate image' },
  { slug: 'red-eye-remover', name: 'Red eye remover' },
  { slug: 'photo-filters', name: 'Photo filters' },
  { slug: 'apply-lut-online', name: 'Apply LUT' },
  { slug: 'reduce-image-noise', name: 'Reduce noise' },
  { slug: 'liquify-photo', name: 'Liquify' },
  { slug: 'batch-edit-photos', name: 'Batch edit photos' },
  { slug: 'brighten-photo', name: 'Brighten photo' },
];
