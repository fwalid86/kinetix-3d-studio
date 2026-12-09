import * as THREE from 'three';

const SOFTWARE_GL_REGEX = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;

let cachedIsSoftwareGl: boolean | null = null;

export function isSoftwareWebGLRendererString(gpuRenderer: string): boolean {
  return SOFTWARE_GL_REGEX.test(gpuRenderer);
}

export interface WebGLProbeCapabilities {
  available: boolean;
  isSoftwareGl: boolean;
  reason?: string;
}

/**
 * Probes WebGL2 availability and GPU renderer string without calling
 * WEBGL_lose_context.loseContext(), so Chrome never counts the probe as a
 * page-caused context loss. Never caches `available: false` so user retries
 * always re-check live browser availability.
 */
export function probeWebGLCapabilities(
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined
): WebGLProbeCapabilities {
  if (!doc) {
    return { available: false, isSoftwareGl: true, reason: 'Document unavailable.' };
  }
  try {
    const probeCanvas = doc.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl = probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null;
    if (!gl) {
      probeCanvas.width = 0;
      probeCanvas.height = 0;
      return {
        available: false,
        isSoftwareGl: cachedIsSoftwareGl ?? true,
        reason:
          'WebGL2 context could not be created (WebGL may be blocked by the browser after context loss or unavailable).',
      };
    }
    let isSw = cachedIsSoftwareGl;
    if (isSw === null) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) ?? '');
      isSw = isSoftwareWebGLRendererString(gpu);
      cachedIsSoftwareGl = isSw;
    }
    probeCanvas.width = 0;
    probeCanvas.height = 0;
    return { available: true, isSoftwareGl: isSw };
  } catch (err) {
    return {
      available: false,
      isSoftwareGl: cachedIsSoftwareGl ?? true,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

export interface SafeWebGLRendererResult<T> {
  renderer: T | null;
  usedFallback: boolean;
  errorMessage: string | null;
}

export function createWebGLRendererWithFallback<T>(
  createFn: (opts: THREE.WebGLRendererParameters) => T,
  isSoftwareGl: boolean
): SafeWebGLRendererResult<T> {
  const attempts: THREE.WebGLRendererParameters[] = [
    {
      antialias: !isSoftwareGl,
      powerPreference: isSoftwareGl ? 'default' : 'high-performance',
      preserveDrawingBuffer: true,
    },
    {
      antialias: false,
      powerPreference: 'default',
      preserveDrawingBuffer: true,
      failIfMajorPerformanceCaveat: false,
    },
    {
      antialias: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
      failIfMajorPerformanceCaveat: false,
    },
  ];

  let lastError: string | null = null;
  for (let i = 0; i < attempts.length; i++) {
    try {
      const renderer = createFn(attempts[i]);
      return {
        renderer,
        usedFallback: i > 0,
        errorMessage: null,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    renderer: null,
    usedFallback: true,
    errorMessage: lastError ?? 'WebGL context could not be created.',
  };
}

export function isWebGLContextLost(
  gl: { isContextLost?: () => boolean } | null | undefined
): boolean {
  if (!gl) return true;
  if (typeof gl.isContextLost === 'function') {
    try {
      return Boolean(gl.isContextLost());
    } catch {
      return true;
    }
  }
  return false;
}

function disposeMaterialAndTextures(mat: THREE.Material) {
  const rec = mat as unknown as Record<string, unknown>;
  for (const key of Object.keys(rec)) {
    const val = rec[key];
    if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
      (val as THREE.Texture).dispose();
    }
  }
  mat.dispose();
}

export function disposeThreeSceneSubtree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      geometries.add(mesh.geometry);
    }
    const m = mesh.material;
    if (Array.isArray(m)) {
      m.forEach((item) => {
        if (item) materials.add(item);
      });
    } else if (m) {
      materials.add(m);
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => disposeMaterialAndTextures(m));
}
