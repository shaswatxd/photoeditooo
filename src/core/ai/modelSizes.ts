/**
 * Uncompressed size of each file in /public/models. The live server compresses
 * these and sends no Content-Length, so progress percent is worked out from here.
 * A test fails if a model file changes without this being updated.
 */
export const MODEL_BYTES: Record<string, number> = {
  'blaze_face_short_range.tflite': 229746,
  'selfie_multiclass_256x256.tflite': 16371837,
  'selfie_segmenter.tflite': 249537,
  'selfie_segmenter.onnx': 457897,
  'deeplab_v3.tflite': 2780176,
  'magic_touch.tflite': 6227884,
  'migan.onnx': 29546882,
  'realesrgan-x4.onnx': 4866394,
  'depth_anything_v2_small_int8.onnx': 27258801,
  'depth_anything_v2_small_fp16.onnx': 49642442,
};
