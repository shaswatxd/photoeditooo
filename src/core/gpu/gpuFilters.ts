/**
 * WebGPU versions of the slowest gallery filters (lens blur and surface blur
 * look at every pixel in a disc around each pixel). They follow the CPU
 * kernels in core/filters/Convolution.ts step for step, so results match to
 * within rounding. Anything unusual (no WebGPU, too large, device lost)
 * returns null and the caller runs the CPU version.
 */
import type { FilterId, FilterParams } from '../workers/filterJob';

/* Minimal WebGPU typings: the DOM lib this project builds with has none. */
interface GpuBuffer {
  destroy(): void;
  mapAsync(mode: number): Promise<void>;
  getMappedRange(): ArrayBuffer;
  unmap(): void;
}
interface GpuQueue {
  writeBuffer(buffer: GpuBuffer, offset: number, data: ArrayBufferView | ArrayBuffer): void;
  submit(commands: unknown[]): void;
}
interface GpuDevice {
  queue: GpuQueue;
  limits: { maxStorageBufferBindingSize: number; maxBufferSize: number };
  lost: Promise<unknown>;
  createBuffer(desc: { size: number; usage: number }): GpuBuffer;
  createShaderModule(desc: { code: string }): unknown;
  createComputePipeline(desc: unknown): { getBindGroupLayout(i: number): unknown };
  createBindGroup(desc: unknown): unknown;
  createCommandEncoder(): {
    beginComputePass(): {
      setPipeline(p: unknown): void;
      setBindGroup(i: number, g: unknown): void;
      dispatchWorkgroups(x: number, y: number): void;
      end(): void;
    };
    copyBufferToBuffer(a: GpuBuffer, ao: number, b: GpuBuffer, bo: number, size: number): void;
    finish(): unknown;
  };
}
interface GpuLike {
  requestAdapter(): Promise<{ requestDevice(): Promise<GpuDevice> } | null>;
}

// GPUBufferUsage / GPUMapMode flags (fixed by the WebGPU spec).
const USAGE = { MAP_READ: 0x0001, COPY_SRC: 0x0004, COPY_DST: 0x0008, UNIFORM: 0x0040, STORAGE: 0x0080 };
const MAP_READ = 0x0001;

export const GPU_FILTERS: ReadonlySet<FilterId> = new Set<FilterId>(['lens-blur', 'surface-blur']);

const COMMON = /* wgsl */ `
struct Params { w: u32, h: u32, r: i32, a: f32 };
@group(0) @binding(0) var<storage, read> src: array<u32>;
@group(0) @binding(1) var<storage, read_write> dst: array<u32>;
@group(0) @binding(2) var<uniform> p: Params;
fn rgba(v: u32) -> vec4<f32> {
  return vec4<f32>(f32(v & 255u), f32((v >> 8u) & 255u), f32((v >> 16u) & 255u), f32(v >> 24u));
}
fn pack(c: vec4<f32>) -> u32 {
  let q = vec4<u32>(clamp(floor(c + vec4<f32>(0.5)), vec4<f32>(0.0), vec4<f32>(255.0)));
  return q.x | (q.y << 8u) | (q.z << 16u) | (q.w << 24u);
}
`;

const LENS = COMMON + /* wgsl */ `
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x >= p.w || id.y >= p.h) { return; }
  let x = i32(id.x); let y = i32(id.y);
  let r = p.r; let rr = r * r; let hf = p.a;
  var sum = vec4<f32>(0.0); var count = 0.0;
  for (var dy = -r; dy <= r; dy++) {
    let ny = y + dy;
    if (ny < 0 || ny >= i32(p.h)) { continue; }
    for (var dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > rr) { continue; }
      let nx = x + dx;
      if (nx < 0 || nx >= i32(p.w)) { continue; }
      var c = rgba(src[u32(ny) * p.w + u32(nx)]);
      if (hf > 1.0) {
        let lum = (0.299 * c.x + 0.587 * c.y + 0.114 * c.z) / 255.0;
        if (lum > 0.7) {
          let boost = (lum - 0.7) * (hf - 1.0);
          c = vec4<f32>(min(vec3<f32>(255.0), c.xyz * (1.0 + boost)), c.w);
        }
      }
      sum += c; count += 1.0;
    }
  }
  dst[id.y * p.w + id.x] = pack(sum / max(count, 1.0));
}
`;

const SURFACE = COMMON + /* wgsl */ `
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x >= p.w || id.y >= p.h) { return; }
  let i = id.y * p.w + id.x;
  let center = rgba(src[i]);
  if (center.w == 0.0) { dst[i] = src[i]; return; }
  let x = i32(id.x); let y = i32(id.y);
  let r = p.r; let rr = r * r;
  let thresh2 = 2.0 * p.a * p.a; let radius2 = 2.0 * f32(rr);
  var sum = vec3<f32>(0.0); var wsum = 0.0;
  for (var dy = -r; dy <= r; dy++) {
    let ny = y + dy;
    if (ny < 0 || ny >= i32(p.h)) { continue; }
    for (var dx = -r; dx <= r; dx++) {
      let d2 = dx * dx + dy * dy;
      if (d2 > rr) { continue; }
      let nx = x + dx;
      if (nx < 0 || nx >= i32(p.w)) { continue; }
      let c = rgba(src[u32(ny) * p.w + u32(nx)]);
      let diff = (abs(c.x - center.x) + abs(c.y - center.y) + abs(c.z - center.z)) / 3.0;
      let wgt = exp(-f32(d2) / radius2 - diff * diff / thresh2);
      sum += c.xyz * wgt; wsum += wgt;
    }
  }
  if (wsum > 0.0) { dst[i] = pack(vec4<f32>(sum / wsum, center.w)); } else { dst[i] = src[i]; }
}
`;

let devicePromise: Promise<GpuDevice | null> | null = null;
let disabled = false;
const pipelines = new Map<string, ReturnType<GpuDevice['createComputePipeline']>>();

/** Turns the GPU path off (Settings) or back on. */
export function setGpuFiltersEnabled(enabled: boolean): void {
  disabled = !enabled;
}

function getDevice(): Promise<GpuDevice | null> {
  if (disabled) return Promise.resolve(null);
  if (!devicePromise) {
    const gpu = (globalThis.navigator as { gpu?: GpuLike } | undefined)?.gpu;
    devicePromise = (async () => {
      if (!gpu) return null;
      try {
        const adapter = await gpu.requestAdapter();
        if (!adapter) return null;
        const device = await adapter.requestDevice();
        // A lost device (driver reset, tab in background) is simply asked for again.
        void device.lost.then(() => {
          devicePromise = null;
          pipelines.clear();
        });
        return device;
      } catch {
        return null;
      }
    })();
  }
  return devicePromise;
}

/** Whether a filter will run on the GPU here (resolves after the first check). */
export async function gpuFiltersAvailable(): Promise<boolean> {
  return (await getDevice()) !== null;
}

/**
 * Runs `filter` on the GPU. Returns new pixels, or null when the GPU cannot
 * take this job (caller then runs the CPU kernel).
 */
export async function runGpuFilter(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  filter: FilterId,
  params: FilterParams = {}
): Promise<Uint8ClampedArray | null> {
  if (!GPU_FILTERS.has(filter)) return null;
  const device = await getDevice();
  if (!device) return null;
  const bytes = width * height * 4;
  if (bytes > device.limits.maxStorageBufferBindingSize || bytes > device.limits.maxBufferSize) return null;

  let r: number;
  let a: number;
  let code: string;
  if (filter === 'lens-blur') {
    r = Math.max(1, Math.min(30, Math.round(params.blurRadius ?? 6)));
    a = 1 + Math.max(0, (params.lensBrightness ?? 0) / 50);
    code = LENS;
  } else {
    r = Math.max(1, Math.min(25, Math.round(params.blurRadius ?? 5)));
    a = Math.max(1, Math.min(255, Math.round(params.surfaceThreshold ?? 25)));
    code = SURFACE;
  }

  const buffers: GpuBuffer[] = [];
  try {
    let pipeline = pipelines.get(filter);
    if (!pipeline) {
      pipeline = device.createComputePipeline({
        layout: 'auto',
        compute: { module: device.createShaderModule({ code }), entryPoint: 'main' },
      });
      pipelines.set(filter, pipeline);
    }
    const make = (size: number, usage: number) => {
      const b = device.createBuffer({ size, usage });
      buffers.push(b);
      return b;
    };
    const input = make(bytes, USAGE.STORAGE | USAGE.COPY_DST);
    const output = make(bytes, USAGE.STORAGE | USAGE.COPY_SRC);
    const read = make(bytes, USAGE.MAP_READ | USAGE.COPY_DST);
    const uniform = make(16, USAGE.UNIFORM | USAGE.COPY_DST);
    device.queue.writeBuffer(input, 0, pixels);
    const u = new ArrayBuffer(16);
    const view = new DataView(u);
    view.setUint32(0, width, true);
    view.setUint32(4, height, true);
    view.setInt32(8, r, true);
    view.setFloat32(12, a, true);
    device.queue.writeBuffer(uniform, 0, u);

    const bind = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: input } },
        { binding: 1, resource: { buffer: output } },
        { binding: 2, resource: { buffer: uniform } },
      ],
    });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bind);
    pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
    pass.end();
    encoder.copyBufferToBuffer(output, 0, read, 0, bytes);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(MAP_READ);
    const out = new Uint8ClampedArray(read.getMappedRange().slice(0));
    read.unmap();
    return out;
  } catch {
    return null;
  } finally {
    for (const b of buffers) b.destroy();
  }
}
