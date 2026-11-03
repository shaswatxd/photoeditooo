import { Layer } from '../Layer';
import { BlendMode } from '../../types/editor';

export interface SerializedLayer {
  name: string;
  width: number;
  height: number;
  visible: boolean;
  locked: boolean;
  opacity: number;
  blendMode: BlendMode;
  x: number;
  y: number;
  dataUrl?: string;
}

export interface SerializedProject {
  name: string;
  width: number;
  height: number;
  layers: SerializedLayer[];
  version: string;
}

export class ProjectSerializer {
  public static serialize(project: {
    name: string;
    width: number;
    height: number;
    layers: Layer[];
  }): string {
    const serializedLayers: SerializedLayer[] = project.layers.map((layer) => {
      let dataUrl: string | undefined;
      try {
        if (typeof layer.canvas.toDataURL === 'function') {
          dataUrl = layer.canvas.toDataURL('image/png');
        }
      } catch {
        // Mock canvas fallback
      }

      return {
        name: layer.name,
        width: layer.width,
        height: layer.height,
        visible: layer.visible,
        locked: layer.locked,
        opacity: layer.opacity,
        blendMode: layer.blendMode,
        x: layer.x,
        y: layer.y,
        dataUrl,
      };
    });

    const data: SerializedProject = {
      name: project.name,
      width: project.width,
      height: project.height,
      layers: serializedLayers,
      version: '1.0.0',
    };

    return JSON.stringify(data, null, 2);
  }

  public static async deserialize(
    jsonString: string
  ): Promise<{ name: string; width: number; height: number; layers: Layer[] }> {
    const data: SerializedProject = JSON.parse(jsonString);

    const loadedLayers: Layer[] = [];
    for (const sLayer of data.layers) {
      const layer = new Layer({
        name: sLayer.name,
        width: sLayer.width,
        height: sLayer.height,
        visible: sLayer.visible,
        locked: sLayer.locked,
        opacity: sLayer.opacity,
        blendMode: sLayer.blendMode,
        x: sLayer.x,
        y: sLayer.y,
      });

      if (sLayer.dataUrl && typeof Image !== 'undefined') {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            layer.ctx.drawImage(img, 0, 0);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = sLayer.dataUrl!;
        });
      }

      loadedLayers.push(layer);
    }

    return {
      name: data.name,
      width: data.width,
      height: data.height,
      layers: loadedLayers,
    };
  }

  public static downloadProject(
    project: { name: string; width: number; height: number; layers: Layer[] }
  ): void {
    const json = this.serialize(project);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `${project.name}.photopea.json`;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
