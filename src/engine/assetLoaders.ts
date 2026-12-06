import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';

export interface LoadedAssetResult {
  name: string;
  object: THREE.Object3D;
  clips: THREE.AnimationClip[];
}

function normalizeImportedObject(obj: THREE.Object3D, targetMaxDim = 2.6) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) return;

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scaleFactor = targetMaxDim / maxDim;

  // Wrap inside a clean pivot group grounded at y = 0
  obj.scale.multiplyScalar(scaleFactor);
  obj.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(obj);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  obj.position.x -= scaledCenter.x;
  obj.position.z -= scaledCenter.z;
  obj.position.y -= scaledBox.min.y;

  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

export async function importThreeAssetFromFile(file: File): Promise<LoadedAssetResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const baseName = file.name.replace(/\.[^/.]+$/, '');
  const buffer = await file.arrayBuffer();

  if (ext === 'glb' || ext === 'gltf') {
    const loader = new GLTFLoader();
    return new Promise((resolve, reject) => {
      loader.parse(
        buffer,
        '',
        (gltf) => {
          const root = new THREE.Group();
          root.name = baseName;
          root.add(gltf.scene);
          normalizeImportedObject(gltf.scene);
          resolve({ name: baseName, object: root, clips: gltf.animations || [] });
        },
        (err) => reject(err)
      );
    });
  }

  if (ext === 'obj') {
    const text = new TextDecoder().decode(buffer);
    const obj = new OBJLoader().parse(text);
    obj.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.isMesh && (!m.material || Array.isArray(m.material))) {
        m.material = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.2 });
      }
    });
    const root = new THREE.Group();
    root.name = baseName;
    root.add(obj);
    normalizeImportedObject(obj);
    return { name: baseName, object: root, clips: [] };
  }

  if (ext === 'fbx') {
    const loader = new FBXLoader();
    const fbx = loader.parse(buffer, '');
    const root = new THREE.Group();
    root.name = baseName;
    root.add(fbx);
    normalizeImportedObject(fbx);
    return { name: baseName, object: root, clips: fbx.animations || [] };
  }

  if (ext === 'stl') {
    const geo = new STLLoader().parse(buffer);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.38, metalness: 0.25 });
    const mesh = new THREE.Mesh(geo, mat);
    const root = new THREE.Group();
    root.name = baseName;
    root.add(mesh);
    normalizeImportedObject(mesh);
    return { name: baseName, object: root, clips: [] };
  }

  if (ext === 'ply') {
    const geo = new PLYLoader().parse(buffer);
    geo.computeVertexNormals();
    const hasColors = Boolean(geo.attributes.color);
    const mat = new THREE.MeshStandardMaterial({
      color: hasColors ? '#ffffff' : '#cbd5e1',
      vertexColors: hasColors,
      roughness: 0.45,
      metalness: 0.1,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const root = new THREE.Group();
    root.name = baseName;
    root.add(mesh);
    normalizeImportedObject(mesh);
    return { name: baseName, object: root, clips: [] };
  }

  if (ext === 'svg') {
    const text = new TextDecoder().decode(buffer);
    const svgData = new SVGLoader().parse(text);
    const group = new THREE.Group();
    svgData.paths.forEach((path) => {
      const styleObj = path.userData?.style as { fill?: string } | undefined;
      const fillColor = styleObj?.fill;
      const color = fillColor && fillColor !== 'none' ? fillColor : '#f59e0b';
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.35,
        metalness: 0.15,
        side: THREE.DoubleSide,
      });
      const shapes = SVGLoader.createShapes(path);
      shapes.forEach((shape) => {
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth: 8,
          bevelEnabled: true,
          bevelThickness: 1,
          bevelSize: 0.8,
          bevelSegments: 2,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.scale.y = -1; // Flip SVG Y axis
        group.add(mesh);
      });
    });
    const root = new THREE.Group();
    root.name = baseName;
    root.add(group);
    normalizeImportedObject(group);
    return { name: baseName, object: root, clips: [] };
  }

  throw new Error(`Format file .${ext} tidak didukung. Gunakan GLB, GLTF, OBJ, FBX, STL, PLY, atau SVG.`);
}

export async function importThreeAssetFromUrl(url: string): Promise<LoadedAssetResult> {
  const cleanUrl = url.trim();
  if (!cleanUrl) throw new Error('URL aset tidak boleh kosong.');

  const res = await fetch(cleanUrl);
  if (!res.ok) throw new Error(`Gagal mengunduh aset (HTTP ${res.status}).`);
  const blob = await res.blob();
  const filename = cleanUrl.split('/').pop()?.split('?')[0] || 'asset.glb';
  const file = new File([blob], filename);
  return importThreeAssetFromFile(file);
}

export async function exportObjectAsGLB(object: THREE.Object3D, filename: string): Promise<void> {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      object,
      (result) => {
        const blob =
          result instanceof ArrayBuffer
            ? new Blob([result], { type: 'model/gltf-binary' })
            : new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
        downloadBlob(blob, `${filename}.glb`);
        resolve();
      },
      (error) => reject(error),
      { binary: true }
    );
  });
}

export function exportObjectAsOBJ(object: THREE.Object3D, filename: string): void {
  const exporter = new OBJExporter();
  const text = exporter.parse(object);
  downloadBlob(new Blob([text], { type: 'text/plain' }), `${filename}.obj`);
}

export function exportObjectAsSTL(object: THREE.Object3D, filename: string): void {
  const exporter = new STLExporter();
  const result = exporter.parse(object, { binary: true }) as DataView;
  const copy = new Uint8Array(result.byteLength);
  copy.set(new Uint8Array(result.buffer, result.byteOffset, result.byteLength));
  downloadBlob(new Blob([copy], { type: 'application/octet-stream' }), `${filename}.stl`);
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
