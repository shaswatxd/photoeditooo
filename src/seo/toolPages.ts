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
  a: 'Not for basic editing and saving PNG, JPEG or WebP pictures. AI tools, saving PSD, PDF, TIFF and SVG files, larger sizes and cloud projects need a free account.',
};

export const TOOL_PAGES: ToolPage[] = [
  {
    slug: 'online-psd-editor',
    name: 'PSD editor',
    title: 'Online PSD Editor: Open and Edit PSD Files in Your Browser | PhotoEditooo',
    description:
      'Open PSD files in your browser with their layers, edit them, and save back to PSD, PNG or JPEG. No install, and files stay on your device.',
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
      'AI upscale to 2× or 4×',
      'Canvas size, crop and trim tools',
    ],
    faq: [
      {
        q: 'Can I make an image bigger without it going blurry?',
        a: 'Image > Smart upscale with AI detail enlarges a photo 2× or 4× and rebuilds sharp edges, much better than a plain resize.',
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
  {
    slug: 'photo-editor-online',
    name: 'Online photo editor',
    title: 'Free Online Photo Editor with Layers, No Ads | PhotoEditooo',
    description:
      'A full photo editor in your browser: layers, masks, selections, filters, AI background removal and PSD files. No ads, and photos stay on your device.',
    heading: 'A full photo editor in your browser',
    intro:
      'PhotoEditooo works like a desktop photo editor, but it opens in a browser tab. Edit with layers, masks, brushes and filters, cut out subjects with on-device AI, and save as PSD, PNG, JPEG, WebP or AVIF.',
    steps: [
      'Open the editor and drop in a photo, a PSD or a PDF page, or start a new project.',
      'Use the tools on the left and the Layers panel on the right to edit.',
      'Choose File > Export to save the result.',
    ],
    features: [
      'Layers, groups, masks, blend modes and layer styles',
      'Selection, brush, clone, healing, pen, type and shape tools',
      'AI tools that run on your device: remove background, select subject, remove objects',
      'Install it as an app and keep editing offline',
    ],
    faq: [
      {
        q: 'Does it show ads?',
        a: 'No. There are no ads in the editor or on these pages.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'remove-object-from-photo',
    name: 'Remove objects',
    title: 'Remove Objects, People or Text from a Photo Online | PhotoEditooo',
    description:
      'Paint over an unwanted object, person or text in a photo and on-device AI fills the gap with matching background. Free, in your browser, with no upload.',
    heading: 'Remove unwanted objects from a photo',
    intro:
      'Circle a stranger in the background, a power line or a date stamp, and PhotoEditooo fills the area with what should be behind it. For small spots, the Spot healing tool fixes them in one click.',
    steps: [
      'Open the editor and drop in your photo.',
      'Pick the Remove object tool and draw a loose loop around what you want gone, or switch it to Brush and paint over it.',
      'Let go to fill the area, then export the photo.',
    ],
    features: [
      'AI fill that rebuilds the background behind the object',
      'Spot healing and Patch tools for small marks and blemishes',
      'Edit > Content-aware fill for a selected area',
      'Clone stamp when you want to copy pixels by hand',
    ],
    faq: [
      {
        q: 'What if the fill does not look right?',
        a: 'Press Ctrl+Z to undo and paint a slightly bigger area, or fix the last bits with the Clone stamp.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'change-photo-background',
    name: 'Change background',
    title: 'Change Photo Background Online to a Color or New Image | PhotoEditooo',
    description:
      'Swap the background of a photo for a plain color, a studio backdrop or your own picture. The subject is cut out on your device, with nothing uploaded.',
    heading: 'Change the background of a photo',
    intro:
      'Put a product on clean white, a portrait on a studio backdrop, or a person in front of a new scene. PhotoEditooo cuts the subject out, then Background studio places the new background behind it.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Edit > Background studio and pick a color, a backdrop or your own image.',
      'Apply it and export as JPEG, PNG or WebP.',
    ],
    features: [
      'Subject cut out by on-device AI',
      'Plain colors, studio backdrops or your own picture behind it',
      'The cut-out stays on its own layer for touch-ups',
      'Refine edges in the Select menu for hair and fur',
    ],
    faq: [
      {
        q: 'Can I get a see-through background instead?',
        a: 'Yes. Use Edit > Remove background and export as PNG or WebP to keep the transparency.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'raw-to-jpg',
    name: 'RAW to JPG',
    title: 'Convert Camera RAW and DNG to JPG Online | PhotoEditooo',
    description:
      'Open DNG, CR2, CR3, NEF, ARW, ORF, RW2 and RAF camera files in your browser and save them as JPG, PNG or WebP. Nothing is uploaded or installed.',
    heading: 'Convert camera RAW files to JPG',
    intro:
      'Open a RAW file from a Canon, Nikon, Sony, Fujifilm, Olympus, Panasonic or Pentax camera, or a DNG from a phone. PhotoEditooo opens the full-size image the camera stored in the file, ready to edit and save as a normal photo.',
    steps: [
      'Open the editor and drop in your RAW or DNG file.',
      'Edit it if you like, for example with Image > Auto enhance.',
      'Choose File > Quick export and pick JPEG, PNG or WebP.',
    ],
    features: [
      'DNG, CR2, CR3, NEF, NRW, ARW, ORF, RW2, PEF, SRW and RAF files',
      'Opens instantly, with no large download first',
      'Levels, curves and color grading before you export',
      'Batch process converts many photos at once',
    ],
    faq: [
      {
        q: 'Is this a full RAW developer?',
        a: 'No. It opens the large preview image the camera saves inside the RAW file, so white balance and exposure are already set by the camera. You can still adjust them with the editing tools.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'pdf-to-jpg',
    name: 'PDF to JPG',
    title: 'Convert a PDF Page to JPG or PNG Online | PhotoEditooo',
    description:
      'Open a PDF in your browser, pick a page and save it as a JPG, PNG or WebP image. Edit it first if you like. Your PDF is never uploaded.',
    heading: 'Turn a PDF page into an image',
    intro:
      'Open any PDF, choose the page you need, and PhotoEditooo turns it into an image you can crop, mark up or save. It is handy for a single slide, a scanned document or a page of a brochure.',
    steps: [
      'Open the editor and drop in your PDF.',
      'Pick the page you want in the page list.',
      'Crop or edit it if you need to, then choose File > Quick export.',
    ],
    features: [
      'Choose any page of the PDF',
      'Save as JPEG, PNG or WebP',
      'Add text, arrows and highlights on top',
      'Export back to PDF for printing',
    ],
    faq: [
      {
        q: 'Can I convert several pages?',
        a: 'Open the PDF again and pick the next page. Each page opens as its own document.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'tiff-to-jpg',
    name: 'TIFF to JPG',
    title: 'Convert TIFF to JPG or PNG Online | PhotoEditooo',
    description:
      'Open TIFF and TIF images in your browser and save them as smaller JPG, PNG or WebP files, or export a TIFF for print. No upload, no install.',
    heading: 'Convert TIFF images to JPG',
    intro:
      'TIFF files from scanners and print shops are large and many sites will not take them. Open one in PhotoEditooo and save it as a JPG or WebP that is easy to share.',
    steps: [
      'Open the editor and drop in your .tif or .tiff file.',
      'Crop, resize or adjust it if you want.',
      'Choose File > Export, pick JPEG or WebP, and set the quality.',
    ],
    features: [
      'Opens TIFF and TIF files',
      'File size shown before you save',
      'Exports TIFF too, when the print shop asks for it',
      'Batch process converts many files at once',
    ],
    faq: [
      {
        q: 'Will the picture lose quality?',
        a: 'A JPEG at high quality looks the same to most eyes and is much smaller. Pick PNG if you need every pixel kept exactly.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'webp-to-jpg',
    name: 'WebP to JPG',
    title: 'Convert WebP to JPG or PNG Online | PhotoEditooo',
    description:
      'Open a WebP or AVIF image saved from the web and convert it to JPG or PNG, so it works in every app. Free, in your browser, and nothing is uploaded.',
    heading: 'Convert WebP images to JPG or PNG',
    intro:
      'Pictures saved from websites often come as WebP or AVIF, which some apps and printers cannot open. PhotoEditooo opens them and saves a JPG or PNG that works everywhere.',
    steps: [
      'Open the editor and drop in your .webp or .avif file.',
      'Edit it if you want to.',
      'Choose File > Quick export and pick JPEG or PNG.',
    ],
    features: [
      'Opens WebP, AVIF, GIF, BMP and SVG pictures',
      'PNG keeps transparent areas',
      'Export to AVIF or WebP for smaller web files',
      'Batch process converts a whole folder of pictures',
    ],
    faq: [
      {
        q: 'Can I go the other way, JPG to WebP?',
        a: 'Yes. Pick WebP in File > Export. It is usually smaller than JPEG at the same quality.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'rotate-image',
    name: 'Rotate image',
    title: 'Rotate or Flip an Image Online | PhotoEditooo',
    description:
      'Rotate a photo 90° or 180°, flip it left to right or upside down, or turn one layer by any angle. Free, in your browser, with no upload.',
    heading: 'Rotate or flip an image',
    intro:
      'Fix a sideways phone photo, mirror a selfie, or turn a single layer by exactly the angle you need. Every turn can be undone.',
    steps: [
      'Open the editor and drop in your image.',
      'Choose Image > Rotate image and pick 90° or 180°, or Flip horizontal or Flip vertical.',
      'Export as JPEG, PNG or WebP.',
    ],
    features: [
      'Rotate 90° clockwise, counterclockwise or 180°',
      'Flip horizontally or vertically',
      'Free transform turns one layer by any angle',
      'Image > Straighten levels a tilted horizon',
    ],
    faq: [
      {
        q: 'Does rotating lose quality?',
        a: 'No. Turning by 90° or 180° and flipping move the pixels without changing them.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'straighten-photo',
    name: 'Straighten photo',
    title: 'Straighten a Crooked Photo or Tilted Horizon Online | PhotoEditooo',
    description:
      'Level a tilted horizon or a crooked building in a photo, then crop away the empty corners. Free, in your browser, and your photo stays on your device.',
    heading: 'Straighten a crooked photo',
    intro:
      'A sea horizon that slopes or a wall that leans makes a good photo look off. Turn it level in PhotoEditooo, then crop so no empty corners show.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Image > Straighten and set the angle until the horizon is level.',
      'Crop away the corners and export.',
    ],
    features: [
      'Turn by small angles to level the horizon',
      'Crop tool with free, 1:1, 16:9 and 4:3 shapes',
      'Perspective and distort for leaning buildings',
      'Lens distortion filter for curved lines',
    ],
    faq: [
      {
        q: 'Can I fix a building that leans backwards?',
        a: 'Yes. Edit > Transform > Perspective and distort lets you pull the top corners until the walls stand straight.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'black-and-white-photo',
    name: 'Black and white',
    title: 'Make a Photo Black and White or Sepia Online | PhotoEditooo',
    description:
      'Turn a color photo into black and white or sepia in one click, or build your own mono look with curves and film grain. Free, in your browser, with no upload.',
    heading: 'Make a photo black and white',
    intro:
      'Black and white gives a photo a timeless feel and hides messy colors. Do it in one click, or keep one part in color by masking the effect on its own layer.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Image > Black and white, or Image > Sepia for a warm old-photo tone.',
      'Fine-tune the contrast with Image > Curves, then export.',
    ],
    features: [
      'One-click black and white and sepia',
      'Black-and-white looks in Image > Looks',
      'Film grain and vignette for an old-film feel',
      'Threshold for pure black and white with no grey',
    ],
    faq: [
      {
        q: 'Can I keep one object in color?',
        a: 'Yes. Duplicate the layer, make the top one black and white, and paint its mask away over the object you want in color.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'sharpen-image',
    name: 'Sharpen image',
    title: 'Sharpen a Blurry Photo Online | PhotoEditooo',
    description:
      'Make a soft photo look crisper with sharpen, unsharp mask and high pass, or brush sharpness onto just the eyes. Free, in your browser, with no upload.',
    heading: 'Sharpen a soft or blurry photo',
    intro:
      'A little sharpening brings back texture in eyes, hair and fabric. Sharpen the whole picture with a filter, or paint it only where it helps with the Sharpen brush.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Filter > Sharpen and pick Sharpen, Unsharp mask or High pass.',
      'Zoom to 100% to check the result, then export.',
    ],
    features: [
      'Sharpen, Unsharp mask and High pass filters',
      'Sharpen brush for just the parts that need it',
      'Detail & dehaze for clearer texture and less haze',
      'Compare before and after in the View menu',
    ],
    faq: [
      {
        q: 'Can it fix a photo that is badly out of focus?',
        a: 'Sharpening helps a slightly soft photo look crisp. It cannot bring back detail in a picture that is badly blurred.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'upscale-image',
    name: 'Upscale image',
    title: 'AI Image Upscaler: Enlarge Photos 2× or 4× Online | PhotoEditooo',
    description:
      'Make a small or blurry picture two or four times bigger with an AI upscaler that runs on your device. Sharper than a plain resize. No upload.',
    heading: 'Upscale an image with AI',
    intro:
      'A plain resize makes a small picture soft and blocky. The AI detail method in Smart upscale uses Real-ESRGAN to rebuild crisp edges and texture as it enlarges, right in your browser. A fast method is there too, for when you just need the size.',
    steps: [
      'Open the editor and drop in your image.',
      'Choose Image > Smart upscale, pick AI detail, and choose 2× or 4×.',
      'Check it at 100% zoom and export.',
    ],
    features: [
      'AI detail with Real-ESRGAN, on your device',
      'Uses your graphics chip through WebGPU when it can',
      'Fast method with Lanczos resampling and edge sharpening',
      'Transparent edges stay clean',
    ],
    faq: [
      {
        q: 'How big an image can the AI upscale?',
        a: 'Up to 1.5 megapixels in, such as 1500 × 1000, which comes out as 6000 × 4000 at 4×. Larger images use the fast method.',
      },
      {
        q: 'Is it fast?',
        a: 'With a graphics chip that supports WebGPU it takes seconds. Without one it runs on the processor, and a large image can take a few minutes.',
      },
      PRIVACY_FAQ,
    ],
  },
  {
    slug: 'add-text-to-photo',
    name: 'Add text',
    title: 'Add Text to a Photo Online with Any Font | PhotoEditooo',
    description:
      'Type on a photo with any font, color and size, add a shadow or outline, and move the text anywhere. Use your own font files too. Free, with no upload.',
    heading: 'Add text to a photo',
    intro:
      'Write a caption, a title or a price on your picture. The text stays editable on its own layer, so you can change the words, the font or the color at any time.',
    steps: [
      'Open the editor and drop in your photo.',
      'Pick the Type tool, click on the photo and type.',
      'Choose the font, size and color in the bar at the top, then export.',
    ],
    features: [
      'Editable text layers you can move and resize',
      'Load your own .ttf, .otf or .woff fonts',
      'Shadow and outline in Layer > Layer style',
      'Ready-made templates with text you can change',
    ],
    faq: [
      {
        q: 'Can I edit the text after I add it?',
        a: 'Yes. Double-click the text layer, or use Layer > Edit text, until you turn it into pixels.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'resize-image-for-instagram',
    name: 'Social media sizes',
    title: 'Resize Photos for Instagram, YouTube, WhatsApp and More | PhotoEditooo',
    description:
      'Fit a photo to Instagram posts and stories, YouTube thumbnails, X headers, LinkedIn banners and WhatsApp DPs in one click. Free, with no upload.',
    heading: 'Resize a photo for social media',
    intro:
      'Every app wants its own shape. Pick the place you are posting to and PhotoEditooo fits your photo to the right size, so nothing gets cut off in the wrong spot.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Image > Resize for social media and pick a size.',
      'Export, or use File > Export for social media.',
    ],
    features: [
      'Instagram square, portrait and story sizes',
      'YouTube thumbnail and banner, TikTok and Shorts',
      'X, Facebook and LinkedIn posts and headers',
      'WhatsApp profile photo with a round preview',
    ],
    faq: [
      {
        q: 'What size is an Instagram post?',
        a: 'A square post is 1080 × 1080 pixels and a portrait post is 1080 × 1350. Stories and reels are 1080 × 1920.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'pixelate-image',
    name: 'Pixelate image',
    title: 'Pixelate or Censor Part of an Image Online | PhotoEditooo',
    description:
      'Pixelate a face, a number plate or private text in a picture, or turn the whole image into pixel art blocks. Free, in your browser, with no upload.',
    heading: 'Pixelate part of an image',
    intro:
      'Hide a face, an address or a screen name before you share a screenshot. Select the area and pixelate only that part, or blur faces automatically.',
    steps: [
      'Open the editor and drop in your image.',
      'Select the area with the Rectangle select tool.',
      'Choose Filter > Pixelate > Mosaic, then export.',
    ],
    features: [
      'Mosaic pixelation for any selected area',
      'Edit > Blur faces finds and blurs faces for you',
      'Gaussian blur as a softer way to hide details',
      'Color halftone for a print-dot look',
    ],
    faq: [
      {
        q: 'Can someone undo the pixelation?',
        a: 'Not from the image you export: the hidden pixels are replaced. Your edit history stays in this browser only.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'red-eye-remover',
    name: 'Red eye remover',
    title: 'Remove Red Eye from Photos Online | PhotoEditooo',
    description:
      'Fix red eyes from a camera flash in one click. PhotoEditooo finds the red pupils and makes them dark again. Free, in your browser, with no upload.',
    heading: 'Remove red eye from a photo',
    intro:
      'A camera flash can turn pupils bright red. PhotoEditooo scans the photo for red-eye pixels and darkens them, so the eyes look natural again.',
    steps: [
      'Open the editor and drop in your photo.',
      'If other red things are in the picture, select just the eyes first.',
      'Choose Image > Remove red eye, then export.',
    ],
    features: [
      'Finds and fixes red pupils in one click',
      'Works only inside the selection when you make one',
      'Spot healing for other small marks',
      'Undo with Ctrl+Z if you want it back',
    ],
    faq: [
      {
        q: 'It changed something red that is not an eye. What do I do?',
        a: 'Undo, draw a selection around the eyes with the Ellipse select tool, and run it again.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'photo-filters',
    name: 'Photo filters',
    title: 'Photo Filters and Looks Online: Film, Vintage, Moody | PhotoEditooo',
    description:
      'Give a photo a new mood with ready-made looks, color grading, film grain and vignette, with a live preview before you apply. Free, with no upload.',
    heading: 'Add filters and looks to a photo',
    intro:
      'Pick a look and see it on your photo right away, then adjust the strength. For full control, color grade the shadows, midtones and highlights yourself.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Image > Looks and pick a preset with the live preview.',
      'Fine-tune with Image > Color grading and balance, then export.',
    ],
    features: [
      'Ready-made looks with a live preview',
      'Filter gallery with blur, stylize, distort and noise effects',
      'Film grain, vignette and textures',
      'Load .cube LUT files from other apps',
    ],
    faq: [
      {
        q: 'Can I use the same look on many photos?',
        a: 'Yes. Record the steps in the Actions panel and play them on the next photo.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'apply-lut-online',
    name: 'Apply LUT',
    title: 'Apply a .cube LUT to a Photo Online | PhotoEditooo',
    description:
      'Load a .cube LUT and apply its color grade to your photo, or match the colors of another picture. Free, in your browser, and nothing is uploaded.',
    heading: 'Apply a .cube LUT to a photo',
    intro:
      'Photographers and video editors share color grades as .cube LUT files. Open one in PhotoEditooo to give your photo the same look, or copy the colors from a reference picture.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Image > Color match & .cube LUT and load your .cube file.',
      'Set the strength, apply it and export.',
    ],
    features: [
      'Reads .cube LUT files',
      'Color match copies the tones of another photo',
      'Strength slider to blend the grade',
      'Works on one layer, so the original stays below',
    ],
    faq: [
      {
        q: 'Where do I get LUTs?',
        a: 'Many photographers and video editors share free .cube LUTs online. Any standard .cube file works.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'reduce-image-noise',
    name: 'Reduce noise',
    title: 'Reduce Noise and Grain in Photos Online | PhotoEditooo',
    description:
      'Clean up grainy night and low-light photos, and remove dust and scratches from old scans. Free, in your browser, and your photos stay on your device.',
    heading: 'Reduce noise in a photo',
    intro:
      'Photos taken in low light often come out grainy, and old scans pick up dust. PhotoEditooo smooths the grain while keeping the edges, and cleans up specks and scratches.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Filter > Noise and restoration > Reduce noise.',
      'For old scans, also try Dust and scratches, then export.',
    ],
    features: [
      'Reduce noise for grainy low-light photos',
      'Dust and scratches for old prints and scans',
      'Surface blur smooths skin and keeps edges',
      'Spot healing for the last few specks',
    ],
    faq: [
      {
        q: 'Will the photo look plastic?',
        a: 'Keep the strength low and compare before and after in the View menu. A little grain left in looks more natural.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'liquify-photo',
    name: 'Liquify',
    title: 'Liquify and Reshape a Photo Online | PhotoEditooo',
    description:
      'Push, pull and reshape parts of a photo with the liquify brush, freeze areas you want to keep, and reset any time. Free, in your browser, with no upload.',
    heading: 'Liquify and reshape a photo',
    intro:
      'Liquify lets you nudge a hair line, tidy a shirt or make playful warps. Freeze the parts you want to protect, then push the rest with a soft brush.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Filter > Liquify and warp, and set the brush size and pressure.',
      'Drag to reshape, apply, and export.',
    ],
    features: [
      'Brush size, density and pressure controls',
      'Freeze mask protects areas you do not want to move',
      'Mesh overlay shows what moved',
      'Reconstruct all resets the warp',
    ],
    faq: [
      {
        q: 'Can I undo one stroke?',
        a: 'Inside Liquify, Reconstruct all resets everything. After you apply, Ctrl+Z undoes the whole liquify step.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'batch-edit-photos',
    name: 'Batch edit photos',
    title: 'Batch Resize, Convert and Watermark Photos Online | PhotoEditooo',
    description:
      'Resize, convert, auto enhance and watermark many photos at once, then download them all in one ZIP file. Free, in your browser, with no upload.',
    heading: 'Edit many photos at once',
    intro:
      'Drop a whole set of photos and do the same job to all of them: shrink them for the web, turn them into JPEG or WebP, brighten them and stamp your watermark. They come back as one ZIP file.',
    steps: [
      'Open the editor and choose File > Batch process photos.',
      'Add your photos and pick the format, quality and longest edge.',
      'Turn on Auto enhance or a watermark if you want them, then download the ZIP.',
    ],
    features: [
      'Convert to WebP, JPEG or PNG',
      'Resize the longest edge to a maximum size',
      'Auto enhance every photo',
      'Stamp your saved text watermark on each one',
    ],
    faq: [
      {
        q: 'How many photos can I do at once?',
        a: 'As many as your device has memory for. Everything runs on your device, so a laptop handles more than an older phone.',
      },
      PRIVACY_FAQ,
      PRICE_FAQ,
    ],
  },
  {
    slug: 'brighten-photo',
    name: 'Brighten photo',
    title: 'Brighten a Dark Photo and Fix Colors Online | PhotoEditooo',
    description:
      'Fix a dark or dull photo with one-click auto enhance, or adjust levels, curves and color balance by hand. Free, in your browser, with no upload.',
    heading: 'Brighten a dark photo',
    intro:
      'Indoor and evening photos often come out too dark or too yellow. Auto enhance fixes most of them in one click, and levels and curves let you go further.',
    steps: [
      'Open the editor and drop in your photo.',
      'Choose Image > Auto enhance, or Image > Levels or Curves for more control.',
      'Compare before and after, then export.',
    ],
    features: [
      'One-click auto enhance and auto contrast',
      'Levels and curves for exact brightness',
      'Color grading and balance to fix yellow or blue casts',
      'Dodge and burn brushes to brighten just one part',
    ],
    faq: [
      {
        q: 'Can I brighten only the face?',
        a: 'Yes. Use the Dodge brush on the face, or select it and run Levels on just the selection.',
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
    'Free photo tools in your browser: edit PSDs, remove backgrounds and objects, crop, resize, compress, convert RAW and PDF, and add filters. No upload.',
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
body{margin:0;background:#1f1f1f;color:#d0d0d0;font:17px/1.6 Bahnschrift,"DIN Alternate","Segoe UI",system-ui,sans-serif}
a{color:#ffffff;text-underline-offset:4px}
header,main,footer{max-width:760px;margin:0 auto;padding:0 20px}
header{display:flex;align-items:center;justify-content:space-between;padding-top:20px;padding-bottom:20px}
.brand{display:flex;align-items:center;gap:10px;color:#ffffff;font-weight:600;text-decoration:none}
.brand img{width:28px;height:28px}
h1{color:#ffffff;font-size:clamp(28px,5vw,40px);line-height:1.2;margin:24px 0 12px}
h2{color:#ffffff;font-size:20px;margin:40px 0 12px}
.lead{font-size:18px;color:#d0d0d0}
.cta{display:inline-block;margin:20px 0 8px;padding:12px 22px;background:#ffffff;color:#080808;font-weight:600;text-decoration:none}
.cta:hover{background:#e2e2e2}
.cta:focus-visible,a:focus-visible{outline:2px solid #fff;outline-offset:3px}
ol,ul{padding-left:22px}
li{margin:6px 0}
details{border:1px solid #3d3d3d;padding:12px 16px;margin:10px 0;background:#181818}
summary{cursor:pointer;color:#ffffff;font-weight:500}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;padding:0;list-style:none}
.grid a{display:block;height:100%;padding:14px 16px;border:1px solid #3d3d3d;background:#181818;color:#ffffff;text-decoration:none}
.grid a:hover{border-color:#ffffff}
.grid span{display:block;margin-top:4px;color:#a6a6a6;font-size:14px}
footer{margin-top:56px;padding-top:20px;padding-bottom:40px;border-top:1px solid #3d3d3d;color:#a6a6a6;font-size:14px}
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
    <meta name="theme-color" content="#080808" />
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
    <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=3" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <style>${STYLE.trim()}</style>
${ld}
  </head>
  <body>
    <header>
      <a class="brand" href="/"><img src="/favicon.svg?v=3" alt="" width="28" height="28" />PhotoEditooo</a>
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

export function renderPrivacyPage(): string {
  const body = `      <h1>Privacy Policy</h1>
      <p class="lead">PhotoEditooo processes your photos locally in your browser by default. Signing in opens the AI tools, more file types and cloud sync. AI still runs on your device, and a project is uploaded only when you save it to the cloud.</p>
      <p>Last updated: December 25, 2026</p>

      <h2>1. Local-first image editing</h2>
      <p>When you edit images, PSDs, RAW files, or PDFs without signing in, your files never leave your device. Autosave snapshots and preferences stay in your browser's local storage (IndexedDB and localStorage) until you delete them.</p>

      <h2>2. Google / Email sign-in &amp; cloud sync</h2>
      <p>If you choose to sign in via Google OAuth or an Email magic link (powered by Supabase Auth), we receive only your basic profile information: email address, display name, and avatar URL. We use this data solely to authenticate you and isolate your synced data.</p>
      <ul>
        <li><strong>Synced settings, custom Actions &amp; saved looks:</strong> stored in a private database row protected by Row Level Security so only your account can read or update them.</li>
        <li><strong>Cloud projects:</strong> uploaded only when you explicitly choose <em>Save to cloud</em>, and stored in a private per-user storage bucket (up to 50 MB per project).</li>
      </ul>

      <h2>3. Anonymous analytics</h2>
      <p>PhotoEditooo uses cookie-free Vercel Web Analytics to count anonymous page views. We do not sell personal data, show ads, or track your photos.</p>

      <h2>4. Deleting your data</h2>
      <p>You can delete local autosave data in <strong>Settings → Autosave</strong>, delete individual cloud projects in <strong>Settings → Account &amp; sync</strong>, or email <a href="mailto:srijankumardeo777@gmail.com">srijankumardeo777@gmail.com</a> to request full account deletion.</p>

      <h2>5. Contact</h2>
      <p>Questions about privacy? Email <a href="mailto:srijankumardeo777@gmail.com">srijankumardeo777@gmail.com</a>.</p>`;
  return pageShell({
    slug: 'privacy',
    title: 'Privacy Policy — PhotoEditooo',
    description: 'How PhotoEditooo handles local files, Supabase sign-in, and cloud sync data.',
    body,
    structuredData: [],
  });
}

export function renderTermsPage(): string {
  const body = `      <h1>Terms of Service</h1>
      <p class="lead">By using PhotoEditooo, you agree to these simple terms.</p>
      <p>Last updated: December 25, 2026</p>

      <h2>1. Use of the service</h2>
      <p>PhotoEditooo is provided as a free browser-based photo editor with optional cloud sync. You retain full ownership and all rights to the images, projects, and designs you create or upload.</p>

      <h2>2. Your account &amp; content</h2>
      <p>If you sign in with Google or Email to enable cloud sync, you are responsible for keeping your account secure and for ensuring you have the right to store any files you save to the cloud. Do not upload unlawful or abusive content.</p>

      <h2>3. Acceptable use</h2>
      <p>Edit only pictures you have the right to use. You may not use PhotoEditooo to make sexual or intimate images of anyone without their consent, any sexual image of a minor, or images meant to harass or deceive people.</p>

      <h2>4. Availability &amp; warranties</h2>
      <p>The service is provided &ldquo;as is&rdquo; without warranties of any kind. Always keep local backups (export a <code>.photoeditooo</code> or PSD file) of critical work.</p>

      <h2>5. Changes &amp; contact</h2>
      <p>We may update these terms as features evolve. Questions? Contact <a href="mailto:srijankumardeo777@gmail.com">srijankumardeo777@gmail.com</a>.</p>`;
  return pageShell({
    slug: 'terms',
    title: 'Terms of Service — PhotoEditooo',
    description: 'Terms of service for using PhotoEditooo and its optional cloud sync.',
    body,
    structuredData: [],
  });
}

/** Every file the build writes for these pages, by output path. */
export function seoFiles(): Record<string, string> {
  const files: Record<string, string> = {
    [`${TOOLS_HUB.slug}.html`]: renderToolsHub(),
    'privacy.html': renderPrivacyPage(),
    'terms.html': renderTermsPage(),
    'sitemap.xml': renderSitemap(),
  };
  for (const page of TOOL_PAGES) files[`${page.slug}.html`] = renderToolPage(page);
  return files;
}
