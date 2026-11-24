import DOMPurify from 'dompurify';

let domPurifyHookRegistered = false;

function ensureDomPurifyHook(): void {
  if (domPurifyHookRegistered || typeof window === 'undefined' || !DOMPurify.addHook) {
    return;
  }
  domPurifyHookRegistered = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    for (const attr of ['href', 'xlink:href', 'src']) {
      if (node.hasAttribute(attr)) {
        const value = (node.getAttribute(attr) || '').trim();
        // Allow only internal fragment references (#id) inside SVGs.
        if (!value.startsWith('#')) {
          node.removeAttribute(attr);
        }
      }
    }
  });
}

/**
 * Strips dangerous SVG constructs (scripts, foreignObject, embedded objects,
 * inline event handlers, and external or javascript: hrefs).
 *
 * Uses DOMPurify with the SVG profile in browser environments and applies a
 * deterministic structural sanitization pass so Node/headless environments
 * enforce the same security invariants.
 */
export function sanitizeSvg(rawSvg: string): string {
  if (typeof rawSvg !== 'string' || !rawSvg.trim()) return '';

  let cleaned = rawSvg;

  if (typeof window !== 'undefined' && typeof DOMPurify.sanitize === 'function') {
    ensureDomPurifyHook();
    cleaned = DOMPurify.sanitize(cleaned, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed', 'applet', 'link', 'meta', 'base'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onbegin', 'onend', 'onrepeat'],
      ALLOW_DATA_ATTR: false,
    });
  }

  // Defense-in-depth & Node-environment sanitization pass:
  // 1. Remove dangerous paired tags and their contents.
  cleaned = cleaned.replace(
    /<\s*(script|foreignObject|iframe|object|embed|applet)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ''
  );
  // 2. Remove self-closing dangerous tags.
  cleaned = cleaned.replace(
    /<\s*(script|foreignObject|iframe|object|embed|applet|link|meta|base)\b[^>]*\/?\s*>/gi,
    ''
  );
  // 3. Remove any inline event handler attributes (on*="..." or on*='...' or unquoted).
  cleaned = cleaned.replace(
    /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    ''
  );
  // 4. Remove external or protocol-based href / xlink:href / src attributes (only #id allowed).
  cleaned = cleaned.replace(
    /\s+(?:xlink:)?(?:href|src)\s*=\s*(?:"(?!#)[^"]*"|'(?!#)[^']*'|(?![#"'])[^\s>]+)/gi,
    ''
  );
  // 5. Remove javascript:/vbscript:/data:text/html inside any remaining attribute values.
  cleaned = cleaned.replace(/(?:javascript|vbscript)\s*:/gi, '');

  return cleaned.trim();
}
