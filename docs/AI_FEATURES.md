# AI Features — Status and Policy

Last updated: 2026-11-07

## Current status: not implemented

PhotoEditooo ships **no AI features** in this revision. There is no background removal, subject selection,
object detection, inpainting, upscaling, sky replacement, generative fill or generative expand.

This is deliberate rather than an omission of documentation:

- The application still targets a **zero-mandatory-cloud** model. Nobody is asked for an API key, and no image
  is uploaded for processing.
- No model runtime (ONNX Runtime Web, TensorFlow.js, WebGPU compute) is bundled, so there is no dead code or
  download prompt pretending that AI is available.
- No UI control advertises an AI capability that does not exist. The selection tools are labelled as what they
  are: tolerance-based magic wand, polygon lasso, rectangular/elliptical marquee. None of them is presented as
  object detection or "AI select".

## What was explicitly *not* done

| Feature | Why not |
| :--- | :--- |
| Background removal | Requires a segmentation model (e.g. U²-Net / RMBG). Adds 5–50 MB of weights plus a runtime; needs licence review and a real fallback path. |
| Select Subject / Object Selection | Same model class as above; a colour-threshold shortcut would be a mislabel, which the project rules forbid. |
| Content-aware fill / object removal | Requires inpainting (patch-match or a diffusion model). A blur/median hack would be dishonest. |
| Image upscaling | Requires a super-resolution model; bilinear upscale is already available through Image Size and is labelled as resampling. |
| Generative Fill / Expand | Cloud-only capability for practical quality; conflicts with the local-only model. |

## If AI features are added later

The following requirements are recorded so a future implementation stays honest:

1. **Local-first.** Prefer ONNX Runtime Web with WebGPU, falling back to WASM, and finally to a clear
   "not supported on this device" message.
2. **Lazy loading.** Models must load on first use, with visible download progress, byte size and memory
   estimate, and must never block editor startup.
3. **Cancellation.** Every expensive job needs a cancel path that leaves the document unchanged.
4. **Licence review.** Record the model licence and attribution in this file before shipping.
5. **Opt-in only.** Any external inference must be disclosed with the endpoint, the data sent and the
   retention policy, and must be off by default.
6. **No mislabelling.** A threshold/edge operation must never be described as AI or object detection.
7. **Graceful degradation.** If the model is unavailable, the manual tools (magic wand, lasso, refine selection
   via feather/expand/contract) remain the documented fallback.

## What exists today that helps without AI

- Magic wand with tolerance and contiguous/non-contiguous modes, plus add/subtract/intersect modes.
- Selection refinement: feather, smooth, expand, contract, border.
- Colour Range selection.
- Layer masks, clipping masks and quick-mask painting for manual cut-outs.
- Spot healing (boundary texture sampling) and clone stamp for removal work.
