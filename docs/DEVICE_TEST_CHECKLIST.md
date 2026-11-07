# Device Test Checklist — iPhone Safari + Android Chrome

Ye checklist **PhotoEditooo** ko asli phone/tablet par test karne ke liye hai. Har item ke saath likha hai
"kaise" aur "kya dikhna chahiye". Kuch bhi fail ho to neeche diye template se report kar do — main fix kar dunga.

**Target builds**

- iPhone / iPad → Safari (iOS 15, 16, 17 me se jo available ho)
- Android phone → Chrome (latest) + ek alternate browser (Firefox ya Samsung Internet) agar ho
- Desktop → Chrome + Safari (macOS) optional, bas comparison ke liye

**Test URL:** https://photoeditooo.vercel.app (ya local: `npm run dev` → phone se same Wi-Fi par laptop ka IP)

---

## 0. Pehle 2 minute

| # | Kya karein | Expected |
| :-- | :--- | :--- |
| 0.1 | Site kholo, welcome screen dekho | Logo, presets, "New Project / Open From Device" dikhe, koi console error na ho |
| 0.2 | DevTools/fetch console kholo (Android Chrome remote debugging, iOS Safari Web Inspector) | `[canvas] platform=... maxArea=... budget=...MB` line dikhe. iPhone par `platform=ios-webkit`, `maxArea=16777216` aana chahiye |
| 0.3 | Screen rotate karo (portrait ↔ landscape) | Layout bigde na, canvas fit rahe |

> iOS par `maxArea=67108864` dikhe to iOS detection fail hui hai — wo bug report karo.

## 1. Naya document + canvas limits

| # | Kya karein | Expected |
| :-- | :--- | :--- |
| 1.1 | New Project → 1080×1080 | Document khule, fit-to-screen ho |
| 1.2 | New Project → **5000×5000** (iOS) | Toast: "5000×5000 exceeds the 4096px per-side canvas limit on ios-webkit. Using 4096×4096." Document 4096×4096 khule — crash nahi |
| 1.3 | New Project → 5000×5000 (Android) | Bina warning ke 5000×5000 khule (Android/desktop ka cap 67 MP hai) |
| 1.4 | A4 Paper 2480×3508 preset | Khule, fit ho, pan/zoom smooth |

## 2. Import

| # | Kya karein | Expected |
| :-- | :--- | :--- |
| 2.1 | Phone gallery se PNG/JPG open karo | Image layer ban ke khule, toast "Loaded Image" |
| 2.2 | Bada photo (12 MP+) open karo | Ya to poora aaye, ya warning toast mile ki resize hua — **chupchaap chhota nahi hona chahiye** |
| 2.3 | PSD file open karo (agar available ho) | Layers/groups aayen, jo support nahi hai uske warnings aayen |
| 2.4 | `.photoeditooo` project open karo | Layers, masks, groups, smart filters wapas aayen |
| 2.5 | File → Open from URL (koi direct image link) | Image load ho; CORS fail ho to consent dialog aaye |
| 2.6 | Galat/corrupt file open karo | Saaf error message, pehle wala document **na** udey |

## 3. Painting (stylus + finger)

| # | Kya karein | Expected |
| :-- | :--- | :--- |
| 3.1 | Brush se stroke banao (ungli) | Stroke continuous, koi lag nahi, undo ek step me |
| 3.2 | Apple Pencil / S-Pen se halka aur zyada dabao | Halki press patli + halki, zyada press moti — pressure taper dikhe |
| 3.3 | Eraser se mitao | Erase hota hai, mask/target sahi |
| 3.4 | Brush size/opacity/hardness badlo | Turant asar |
| 3.5 | 20-30 stroke lagatar banao | UI freeze na ho, memory crash na ho |
| 3.6 | Quick Mask (Q) on karke paint karo | Mask paint hota hai, off karne par selection banti hai |

## 4. Layers, groups, masks

| # | Kya karein | Expected |
| :-- | :--- | :--- |
| 4.1 | 3-4 layers banao, visibility toggle karo | Sahi layer hide/show |
| 4.2 | Layer opacity 50% | Composite me halka dikhe |
| 4.3 | Do layers select karke group banao, group opacity 50% | **Poora group** 50% halka (har child alag se nahi) |
| 4.4 | Group blend mode = Multiply | Children ka combined result multiply ho |
| 4.5 | Group par mask lagao, mask me black paint karo | Sirf wahi hissa hide ho |
| 4.6 | Clipping mask banao (layer → clip) | Clip base ke andar hi dikhe |
| 4.7 | Edit → Distribute Horizontally (3+ layers) | Layers ke centres barabar ho jayen, undo ek step |
| 4.8 | Layer styles (shadow/stroke) lagao | Composite me dikhe |

## 5. Selections

| # | Kya karein | Expected |
| :-- | :--- | :--- |
| 5.1 | Rectangular marquee se select karo | Dashed outline |
| 5.2 | Add/subtract mode (Shift/Alt) | Selection combine ho |
| 5.3 | Feather 10px | Edge soft ho |
| 5.4 | Refine Edge | Smooth + feather apply ho, toast aaye |
| 5.5 | Save Selection → deselect → Load Selection | Selection wapas aaye |
| 5.6 | Select Subject (AI) | Pehli baar model load (thoda time), phir subject select |

## 6. Filters + smart filters

| # | Kya karein | Expected |
| :-- | :--- | :--- |
| 6.1 | Filter → Filter Gallery → Gaussian Blur → Apply | Layer par blur, undo ek step |
| 6.2 | Filter Gallery me **"Smart filter (non-destructive)"** tick karke Add Smart Filter | Button label "Add Smart Filter" ho jaye; layer par `sf 1` badge aaye |
| 6.3 | Layer par right-click → Smart Filters | Filter list dikhe, toggle/remove ka option ho |
| 6.4 | Smart filter disable karo | Original pixels wapas dikhein |
| 6.5 | Project save karke dobara open karo | Smart filter stack bacha rahe |

## 7. History / undo

| # | Kya karein | Expected |
| :-- | :--- | :--- |
| 7.1 | 10 strokes → 10 baar undo → 10 baar redo | Sahi sequence, pixels sahi |
| 7.2 | History panel se kisi purane step par jump karo | Document us state me jaye |
| 7.3 | Bade document par 30+ undo steps | App crash na ho (copy-on-write ki wajah se memory bounded rehni chahiye) |

## 8. Autosave / recovery

| # | Kya karein | Expected |
| :-- | :--- | :--- |
| 8.1 | Kuch paint karo, 25 sec ruko, tab band karo, dobara kholo | Recovery prompt aaye, restore karne par kaam wapas |
| 8.2 | Bahut bade document par autosave trigger karo (>32 MP layer pixels) | Toast: "Document is too large to autosave... Export a project file" — chupchaap fail na ho |
| 8.3 | Export karke turant tab band karo | Recovery slot bacha ho (export pe delete nahi hota) |

## 9. Export (sab formats)

| # | Kya karein | Expected |
| :-- | :--- | :--- |
| 9.1 | Export PNG | Files/Photos me khule, sahi size |
| 9.2 | Export JPEG / WebP | Khule, quality theek |
| 9.3 | **Export TIFF** | iOS Files/Photos ya desktop par open ho; 300 DPI metadata ho |
| 9.4 | **Export PDF** | Files/Preview me ek page khule, page size document ke proportion me |
| 9.5 | Export PSD | Desktop Photoshop/Photopea me khule, layers aayen |
| 9.6 | Export SVG | Browser me khule, shapes/text vector rahen |
| 9.7 | Save Project (.photoeditooo) | File download ho, dobara open ho |

> iOS par PDF export ke baad file size dekho: chhota (JPEG-compressed) hona chahiye. Bahut bada aaye to batao.

## 10. Mobile layout

| # | Kya karein | Expected |
| :-- | :--- | :--- |
| 10.1 | Toolbar me brush select karo | Size/Opacity/Hardness dikhein; extra controls zaroorat par scroll ho |
| 10.2 | Layers/panels drawer kholo | Drawer scroll ho, layer add/delete chale |
| 10.3 | Har dialog kholo (New, Image Size, Canvas Size, Text, Adjustments, Filter Gallery, Settings, About) | Screen me fit ho, buttons reachable hon, keyboard na aade |
| 10.4 | Pinch zoom, two-finger pan | Smooth, canvas bounds se bahar na jaye |
| 10.5 | Text tool se type karo | Keyboard aaye, text layer bane |

## 11. Long-session / memory

| # | Kya karein | Expected |
| :-- | :--- | :--- |
| 11.1 | 10-15 min lagatar edit (paint, filters, layers) | App slow na ho, tab crash na ho |
| 11.2 | Bahut layers (20+) wala document | Warning mile ya kaam kare — chupchaap blank canvas nahi |
| 11.3 | Background me 1 min ke liye app chhodo, wapas aao | State bachi rahe (ya recovery prompt aaye) |

---

## Report template

Copy-paste karke bhar do:

```
Device:            (e.g. iPhone 13, iOS 17.4)
Browser:           (Safari 17.4 / Chrome 128)
URL:               (prod / local)
Kahan fail hua:    (section number, e.g. 6.2)
Kya kiya:          (steps)
Kya expect kiya:   (checklist line)
Kya hua:           (actual result)
Console error:     (agar hai — [canvas] line bhi paste karo)
Screenshot/video:  (agar ho)
```

## Known caveats (pehle se pata hain)

- **Canvas limits UA se detect hote hain**, so koi unusual WebView ya desktop browser with mobile UA iOS cap
  le sakta hai (safe side, bas thoda chhota).
- **Physical iOS/Android pass abhi tak nahi hua** — yahi checklist wo gap bharegi.
- **Real hardware par memory limits alag ho sakti hain**; iOS ka 16.7 MP / ~256 MB budget conservative
  assumption hai (documented in `docs/research/2026-11-07-stability-audit.md` §3).
- PSD ke smart objects / adjustment layers still export nahi hote (warned, silently dropped nahi).
