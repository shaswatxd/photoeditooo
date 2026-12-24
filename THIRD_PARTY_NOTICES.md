# Third-party notices

PhotoEditooo ships or downloads on first use the following third-party components.

## Libraries

| Component | Used for | Licence |
|---|---|---|
| [LibRaw](https://www.libraw.org/), via [libraw-wasm](https://github.com/ybouane/LibRaw-Wasm) | Image > Develop RAW, and opening RAW files without a usable preview | LibRaw: LGPL-2.1 or CDDL-1.0 (dual). libraw-wasm wrapper: ISC |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | Running the AI models below | MIT |
| [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) | People, skin, face and click segmentation | Apache-2.0 |
| [DINish](https://github.com/playbeing/dinish) | Font of the interface | OFL-1.1 |
| [IBM Plex Sans](https://github.com/IBM/plex) | Font used in templates and watermarks | OFL-1.1 |

LibRaw is used unmodified, as a separate WebAssembly module loaded at run time. Its
source code is available from https://www.libraw.org/ and the WebAssembly build from
https://github.com/ybouane/LibRaw-Wasm.

## Models (in `public/models`)

| Model | Used for | Licence |
|---|---|---|
| MI-GAN | Remove object | MIT (`MIGAN-LICENSE.txt`) |
| Real-ESRGAN `realesr-general-x4v3` | Smart upscale, AI detail | BSD-3-Clause (`REALESRGAN-LICENSE.txt`) |
| Depth Anything V2 Small | Select sky, Depth blur | Apache-2.0 (`DEPTH-ANYTHING-V2-LICENSE.txt`) |
| MediaPipe selfie, multiclass, DeepLab v3, BlazeFace, Magic Touch | Segmentation and face detection | Apache-2.0 |
