/**
 * Static landing pages for the editor's main jobs ("open a PSD online",
 * "remove a background"). They are plain HTML written at build time, so search
 * engines and link previews read them without running the app, and each one
 * sends the visitor straight into the editor.
 *
 * Only claim what the editor really does: every page is checked by tests.
 */

export const SITE_URL = 'https://photoeditooo.vercel.app';

export interface ToolPageFaq {
  q: string;
  a: string;
}

export interface ToolPage {
  /** URL path segment, served at `/<slug>`. */
  slug: string;
  /** Short name used in links between pages. */
  name: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
  steps: string[];
  features: string[];
  faq: ToolPageFaq[];
}

const PRIVACY_FAQ: ToolPageFaq = {
  q: 'Are my photos uploaded anywhere?',
  a: 'No. PhotoEditooo runs in your browser, and your files are opened and edited on your own device.',
};

const PRICE_FAQ: ToolPageFaq = {
  q: 'Do I need an account?',
  a: 'No. Open the editor and start; there is nothing to sign up for.',
};

export const TOOL_PAGES: ToolPage[] = [
  {
    slug: 'online-psd-editor',
    name: 'PSD editor',
    title: 'Online PSD Editor: Open and Edit PSD Files in Your Browser | PhotoEditooo',
    description:
      'Open PSD files in your browser with their layers, edit them, and save back to PSD, PNG or JPEG. No install, no account, and files stay on your device.',
    heading: 'Open and edit PSD files online',
    intro:
      'Drop a Photoshop file into PhotoEditooo and keep working on it: layers, groups, text and layer effects open as layers you can change, then save it again as a PSD or export a flat image.',
    steps: [
      'Open the editor and drop your .psd file on the start screen, or use File > Open.',
      'Pick a layer in the Layers panel to move it, hide it, change its blend mode or edit it.',
      'Use File > Export to save a PSD that keeps the layers, or a PNG, JPEG or WebP image.',
    ],
    features: [
      'Layers, groups, masks and blend modes stay separate',
      'Drop shadow and stroke effects come in as editable layer styles',
      'Save back to PSD, or export PNG, JPEG, WebP, PDF, TIFF or SVG',
      'Works on a laptop or a phone, with nothing to install',
    ],
    faq: [
      {
        q: 'Can I save my changes as a PSD again?',
        a: 'Yes. File > Export > PSD keeps your layers so the file still opens in other editors.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'remove-background',
    name: 'Remove background',
    title: 'Remove Image Background Online, Free and in Your Browser | PhotoEditooo',
    description:
      'Remove the background from a photo in one click, then keep editing or place a new backdrop. Runs in your browser, so the photo never leaves your device.',
    heading: 'Remove a photo background in one click',
    intro:
      'PhotoEditooo finds the subject of your photo and removes what is behind it, right in your browser. You can then touch up the edge, blur the old background instead, or put a studio backdrop behind the subject.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Edit > Remove background.',
      'Export a transparent PNG, or add a new background first.',
    ],
    features: [
      'One-click subject cut-out that runs on your device',
      'Blur the background instead of removing it',
      'Replace the background with a studio backdrop',
      'Export a transparent PNG or WebP',
    ],
    faq: [
      {
        q: 'Which photos work best?',
        a: 'Photos where the person or object stands out clearly from what is behind it. You can clean up the edge afterwards with the brush and mask tools.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'heic-to-jpg',
    name: 'HEIC to JPG',
    title: 'Convert HEIC to JPG Online: Open iPhone Photos in Your Browser | PhotoEditooo',
    description:
      'Open HEIC photos from an iPhone in your browser and save them as JPG, PNG or WebP. Edit them first if you like. Nothing is uploaded.',
    heading: 'Convert HEIC photos to JPG',
    intro:
      'iPhones save photos as HEIC, which many apps and websites will not take. Open the HEIC file in PhotoEditooo and save it as a JPG, PNG or WebP, with the option to crop, resize or adjust it on the way.',
    steps: [
      'Open the editor and drop in your .heic or .heif photo.',
      'Crop, resize or adjust it if you want to.',
      'Choose File > Quick export > JPEG to save a JPG.',
    ],
    features: [
      'Opens HEIC and HEIF files, and TIFF too',
      'Saves JPEG, PNG or WebP',
      'Crop, resize and color tools before you save',
      'The photo is converted on your device',
    ],
    faq: [
      {
        q: 'Can I convert several photos at once?',
        a: 'File > Batch process photos lets you resize and export a set of images together.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'resize-image',
    name: 'Resize image',
    title: 'Resize an Image Online by Pixels or Percent | PhotoEditooo',
    description:
      'Resize a photo by pixels or percent, crop it, or fit it to Instagram, YouTube and other social sizes. Free, in your browser, with no upload.',
    heading: 'Resize an image to any size',
    intro:
      'Set a new width and height in pixels or percent, keep the proportions locked, and export. For social posts, pick a ready size and PhotoEditooo fits your photo to it.',
    steps: [
      'Open the editor and drop in your image.',
      'Choose Image > Image size, then enter pixels or a percent.',
      'Export as PNG, JPEG or WebP.',
    ],
    features: [
      'Resize by pixels or percent with proportions locked',
      'Ready sizes for social media posts and covers',
      'Smart upscale to 2× or 4×',
      'Canvas size, crop and trim tools',
    ],
    faq: [
      {
        q: 'Can I make an image bigger without it going blurry?',
        a: 'Image > Smart upscale enlarges a photo 2× or 4× and keeps edges sharper than a plain resize.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'blur-background',
    name: 'Blur background',
    title: 'Blur Photo Background or Faces Online | PhotoEditooo',
    description:
      'Blur the background behind a person for a portrait look, or blur faces for privacy. One click in your browser, and your photo stays on your device.',
    heading: 'Blur a photo background or faces',
    intro:
      'Give a phone photo a soft portrait background, or hide faces before you share a picture. PhotoEditooo finds the subject or the faces for you and blurs the rest.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Edit > Blur background, or Edit > Blur faces.',
      'Export the result as JPEG, PNG or WebP.',
    ],
    features: [
      'Portrait-style background blur in one click',
      'Face blur for privacy before sharing',
      'Undo, or paint the blur back by hand with masks',
      'Runs on your device, with nothing uploaded',
    ],
    faq: [
      {
        q: 'Can I blur only part of the picture?',
        a: 'Yes. Select an area with the selection tools and use a blur filter on just that part.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'crop-image',
    name: 'Crop image',
    title: 'Crop an Image Online to Any Shape or Ratio | PhotoEditooo',
    description:
      'Crop a photo freehand or to a fixed 1:1, 16:9 or 4:3 shape, straighten it and export. Free, in your browser, and your photo is never uploaded.',
    heading: 'Crop an image online',
    intro:
      'Drag a crop box over the part of the photo you want to keep, or lock it to a square or widescreen shape first. PhotoEditooo can also straighten a tilted horizon and trim see-through edges for you.',
    steps: [
      'Open the editor and drop in your photo.',
      'Pick the Crop tool, choose a ratio if you want one, and drag the box.',
      'Press Enter or the Crop button, then export as JPEG, PNG or WebP.',
    ],
    features: [
      'Free crop, or locked 1:1, 16:9 and 4:3 shapes',
      'Straighten a tilted photo before you crop',
      'Image > Trim cuts away see-through edges in one step',
      'Ready sizes for Instagram, YouTube and other social posts',
    ],
    faq: [
      {
        q: 'Can I undo a crop?',
        a: 'Yes. Edit > Undo, or Ctrl+Z, brings the cropped part back.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'compress-image',
    name: 'Compress image',
    title: 'Compress an Image Online: Smaller JPG, PNG and WebP Files | PhotoEditooo',
    description:
      'Make a photo file smaller by setting the quality and size, and see the file size before you save. Works in your browser with nothing uploaded.',
    heading: 'Compress an image to a smaller file',
    intro:
      'Big photos are slow to send and many sites limit the upload size. In PhotoEditooo you pick JPEG or WebP, move the quality slider and shrink the pixel size, and the export window shows the file size before you save.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose File > Export, then pick JPEG or WebP.',
      'Lower the quality or the image size until the file size suits you, then save.',
    ],
    features: [
      'Quality slider with a file size shown before you save',
      'Shrink the width and height at the same time',
      'WebP files are usually smaller than JPEG at the same quality',
      'Batch process compresses a whole set of photos at once',
    ],
    faq: [
      {
        q: 'Which quality should I pick?',
        a: 'Around 80% keeps a photo looking the same to most eyes while making the file much smaller. Check the preview before you save.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'jpg-to-png',
    name: 'JPG to PNG',
    title: 'Convert JPG to PNG Online, or PNG to JPG and WebP | PhotoEditooo',
    description:
      'Convert a JPG to PNG, a PNG to JPG, or either one to WebP, right in your browser. Edit the picture first if you like. Nothing is uploaded.',
    heading: 'Convert JPG to PNG and back',
    intro:
      'Open any JPG, PNG or WebP picture and save it in the format you need. Remove the background on the way and the PNG keeps the see-through parts.',
    steps: [
      'Open the editor and drop in your JPG or PNG.',
      'Edit it if you want to, for example with Edit > Remove background.',
      'Choose File > Quick export and pick PNG, JPEG or WebP.',
    ],
    features: [
      'Converts between JPG, PNG and WebP',
      'PNG and WebP keep transparent areas',
      'Also opens HEIC, TIFF, PDF and PSD files',
      'Batch process converts a whole set of photos at once',
    ],
    faq: [
      {
        q: 'Does converting JPG to PNG make it look better?',
        a: 'No. It keeps the picture exactly as it is now, and lets you add transparency, but it cannot bring back detail the JPG already lost.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'add-watermark',
    name: 'Add watermark',
    title: 'Add a Watermark to Photos Online, Text or Logo | PhotoEditooo',
    description:
      'Put your name or logo on a photo as a watermark, in one corner or repeated across it, then save. Watermark many photos at once. Free, with no upload.',
    heading: 'Add a watermark to your photos',
    intro:
      'Protect the photos you share by placing your name, handle or logo on them. Choose where it sits, how see-through it is and its angle, or repeat it across the whole picture.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Layer > Add watermark, then type your text or pick a logo image.',
      'Set the position, size and opacity, apply it, and export the photo.',
    ],
    features: [
      'Text or logo watermark, with opacity, angle and shadow',
      'Place it in any corner or repeat it as a tiled pattern',
      'Lands on its own layer, so you can move or hide it later',
      'Batch process adds the same watermark to many photos',
    ],
    faq: [
      {
        q: 'Will it remember my watermark next time?',
        a: 'Yes. Your last watermark settings are kept in this browser, so the next photo takes one click.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
];

/** The page that lists every tool, served at `/tools`. */
export const TOOLS_HUB = {
  slug: 'tools',
  title: 'Free Online Photo Tools | PhotoEditooo',
  description:
    'Free photo tools in your browser: edit PSDs, remove backgrounds, crop, resize, compress, convert and watermark images. No upload, no account.',
  heading: 'Free photo tools in your browser',
  intro:
    'Every tool below opens the full PhotoEditooo editor, so you can keep going with layers, filters and export once the first job is done.',
};

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** JSON inside a script tag must not be able to close it. */
const jsonLd = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c');

const STYLE = `
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:#101114;color:#c9ccd3;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:#7aa2ff}
header,main,footer{max-width:760px;margin:0 auto;padding:0 20px}
header{display:flex;align-items:center;justify-content:space-between;padding-top:20px;padding-bottom:20px}
.brand{display:flex;align-items:center;gap:10px;color:#f2f3f5;font-weight:600;text-decoration:none}
.brand img{width:28px;height:28px}
h1{color:#f2f3f5;font-size:clamp(28px,5vw,40px);line-height:1.2;margin:24px 0 12px}
h2{color:#f2f3f5;font-size:20px;margin:40px 0 12px}
.lead{font-size:18px;color:#d7d9de}
.cta{display:inline-block;margin:20px 0 8px;padding:12px 22px;border-radius:8px;background:#3b6cf6;color:#fff;font-weight:600;text-decoration:none}
.cta:hover{background:#2f5be0}
.cta:focus-visible,a:focus-visible{outline:2px solid #7aa2ff;outline-offset:3px}
ol,ul{padding-left:22px}
li{margin:6px 0}
details{border:1px solid #2a2d35;border-radius:8px;padding:12px 16px;margin:10px 0;background:#16181d}
summary{cursor:pointer;color:#f2f3f5;font-weight:500}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;padding:0;list-style:none}
.grid a{display:block;height:100%;padding:14px 16px;border:1px solid #2a2d35;border-radius:8px;background:#16181d;color:#f2f3f5;text-decoration:none}
.grid a:hover{border-color:#3b6cf6}
.grid span{display:block;margin-top:4px;color:#9a9ea8;font-size:14px}
footer{margin-top:56px;padding-top:20px;padding-bottom:40px;border-top:1px solid #2a2d35;color:#9a9ea8;font-size:14px}
`;

interface ShellOptions {
  slug: string;
  title: string;
  description: string;
  body: string;
  structuredData: unknown[];
}

function pageShell({ slug, title, description, body, structuredData }: ShellOptions): string {
  const url = `${SITE_URL}/${slug}`;
  const ld = structuredData
    .map((item) => `    <script type="application/ld+json">${jsonLd(item)}</script>`)
    .join('\n');
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#101114" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="PhotoEditooo" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${SITE_URL}/og-image.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${SITE_URL}/og-image.png" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <style>${STYLE.trim()}</style>
${ld}
  </head>
  <body>
    <header>
      <a class="brand" href="/"><img src="/favicon.svg" alt="" width="28" height="28" />PhotoEditooo</a>
      <a href="/tools">All tools</a>
    </header>
    <main>
${body}
    </main>
    <footer>
      <p>PhotoEditooo is a free photo editor that runs in your browser. Your files stay on your device.</p>
      <p><a href="/">Open the editor</a> · <a href="/tools">All tools</a></p>
    </footer>
  </body>
</html>
`;
}

const toolCards = (pages: ToolPage[]): string =>
  `      <ul class="grid">\n${pages
    .map(
      (p) =>
        `        <li><a href="/${p.slug}">${escapeHtml(p.name)}<span>${escapeHtml(p.heading)}</span></a></li>`
    )
    .join('\n')}\n      </ul>`;

const appData = (page: { slug: string; description: string }, name: string) => ({
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name,
  url: `${SITE_URL}/${page.slug}`,
  description: page.description,
  applicationCategory: 'MultimediaApplication',
  operatingSystem: 'Any (runs in a web browser)',
  browserRequirements: 'Requires JavaScript',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
});

export function renderToolPage(page: ToolPage): string {
  const others = TOOL_PAGES.filter((p) => p.slug !== page.slug);
  const body = `      <h1>${escapeHtml(page.heading)}</h1>
      <p class="lead">${escapeHtml(page.intro)}</p>
      <a class="cta" href="/">Open the editor</a>

      <h2>How to do it</h2>
      <ol>
${page.steps.map((s) => `        <li>${escapeHtml(s)}</li>`).join('\n')}
      </ol>

      <h2>What you can do</h2>
      <ul>
${page.features.map((f) => `        <li>${escapeHtml(f)}</li>`).join('\n')}
      </ul>

      <h2>Questions</h2>
${page.faq
  .map(
    (f) =>
      `      <details>\n        <summary>${escapeHtml(f.q)}</summary>\n        <p>${escapeHtml(f.a)}</p>\n      </details>`
  )
  .join('\n')}

      <h2>More tools</h2>
${toolCards(others)}`;

  return pageShell({
    slug: page.slug,
    title: page.title,
    description: page.description,
    body,
    structuredData: [
      appData(page, `PhotoEditooo ${page.name}`),
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: page.faq.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  });
}

export function renderToolsHub(): string {
  const body = `      <h1>${escapeHtml(TOOLS_HUB.heading)}</h1>
      <p class="lead">${escapeHtml(TOOLS_HUB.intro)}</p>
      <a class="cta" href="/">Open the editor</a>

      <h2>Tools</h2>
${toolCards(TOOL_PAGES)}`;
  return pageShell({
    slug: TOOLS_HUB.slug,
    title: TOOLS_HUB.title,
    description: TOOLS_HUB.description,
    body,
    structuredData: [appData(TOOLS_HUB, 'PhotoEditooo')],
  });
}

export function renderSitemap(): string {
  const urls = [
    { loc: `${SITE_URL}/`, priority: '1.0' },
    { loc: `${SITE_URL}/${TOOLS_HUB.slug}`, priority: '0.8' },
    ...TOOL_PAGES.map((p) => ({ loc: `${SITE_URL}/${p.slug}`, priority: '0.8' })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) =>
      `  <url>\n    <loc>${u.loc}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
  )
  .join('\n')}
</urlset>
`;
}

/** Every file the build writes for these pages, by output path. */
export function seoFiles(): Record<string, string> {
  const files: Record<string, string> = {
    [`${TOOLS_HUB.slug}.html`]: renderToolsHub(),
    'sitemap.xml': renderSitemap(),
  };
  for (const page of TOOL_PAGES) files[`${page.slug}.html`] = renderToolPage(page);
  return files;
}
