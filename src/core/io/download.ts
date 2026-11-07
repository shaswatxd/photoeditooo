import { sanitizeFilename } from '../../utils/canvasHelper';

/**
 * Downloads bytes through an object URL, revoking it afterwards. Shared by the
 * binary exporters (TIFF, PDF) so they do not each re-implement the anchor dance.
 */
export function downloadBytes(
  bytes: Uint8Array,
  filename: string,
  mimeType: string
): void {
  if (typeof document === 'undefined') return;
  const safeName = sanitizeFilename(filename, 'photoeditooo-export');
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });

  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = safeName;
    link.href = objectUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // Already revoked
      }
    }, 1000);
    return;
  }

  // Fallback for environments without object URLs.
  const reader = new FileReader();
  reader.onload = () => {
    const link = document.createElement('a');
    link.download = safeName;
    link.href = String(reader.result);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  reader.readAsDataURL(blob);
}
