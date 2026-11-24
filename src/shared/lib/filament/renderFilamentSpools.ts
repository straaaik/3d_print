import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createFilamentSpool } from './createFilamentSpool';
import { spoolPreviewKey, type PhysicalSpoolStyle } from './spoolStyles';

const frameStyles: Record<PhysicalSpoolStyle, { frame: string; core: string; roughness: number; metalness: number }> = {
  ivory3d: { frame: '#d4d0c4', core: '#79766c', roughness: 0.48, metalness: 0.02 },
  graphite3d: { frame: '#343735', core: '#151714', roughness: 0.38, metalness: 0.08 },
  kraft3d: { frame: '#b99b73', core: '#7f684c', roughness: 1, metalness: 0 },
};

/** One disposable WebGL scene supplies cached previews to every card design. */
export async function renderFilamentSpools(colors: readonly string[], styles: readonly PhysicalSpoolStyle[] = ['ivory3d', 'graphite3d', 'kraft3d']): Promise<Record<string, string>> {
  const model = createFilamentSpool();
  let renderer: THREE.WebGLRenderer | undefined;
  let environment: THREE.WebGLRenderTarget | undefined;
  let generator: THREE.PMREMGenerator | undefined;
  const room = new RoomEnvironment();
  const previews: Record<string, string> = {};
  let complete = false;

  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(512, 512);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;

    const scene = new THREE.Scene();
    generator = new THREE.PMREMGenerator(renderer);
    environment = generator.fromScene(room, 0.04);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.75;

    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    model.position.sub(bounds.getCenter(new THREE.Vector3()));
    scene.add(model);

    const windingMaterials = new Set<THREE.MeshStandardMaterial>();
    const frameMaterials = new Set<THREE.MeshStandardMaterial>();
    const coreMaterials = new Set<THREE.MeshStandardMaterial>();
    model.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material instanceof THREE.MeshStandardMaterial && material.name === 'Filament_Windings') {
          windingMaterials.add(material);
        }
        if (material instanceof THREE.MeshStandardMaterial && material.name === 'Spool_Frame') frameMaterials.add(material);
        if (material instanceof THREE.MeshStandardMaterial && material.name === 'Spool_Core') coreMaterials.add(material);
      }
    });

    const scale = Math.max(size.x, size.y, size.z);
    const halfView = scale * 0.58;
    const camera = new THREE.OrthographicCamera(-halfView, halfView, halfView, -halfView, 0.01, 10);
    camera.position.set(-1.8 * scale, 1.05 * scale, 2.8 * scale);
    camera.lookAt(0, 0, 0);
    const key = new THREE.DirectionalLight('#fff4e4', 1.6);
    key.position.set(-2, 3, 4);
    const rim = new THREE.DirectionalLight('#ffffff', 1.8);
    rim.position.set(3, 1, -2);
    scene.add(key, rim);

    for (const style of styles) {
      const surface = frameStyles[style];
      frameMaterials.forEach(material => { material.color.set(surface.frame); material.roughness = surface.roughness; material.metalness = surface.metalness; });
      coreMaterials.forEach(material => { material.color.set(surface.core); material.roughness = surface.roughness; });
      for (const color of new Set(colors)) {
        windingMaterials.forEach(material => material.color.set(color));
        renderer.render(scene, camera);
        const blob = await new Promise<Blob>((resolve, reject) => {
          renderer!.domElement.toBlob(value => value ? resolve(value) : reject(new Error('Spool preview encoding failed')), 'image/png');
        });
        // A short shared URL avoids copying a large data URI into hundreds of image elements.
        previews[spoolPreviewKey(style, color)] = URL.createObjectURL(blob);
      }
    }
    complete = true;
    return previews;
  } finally {
    if (!complete) Object.values(previews).forEach(url => URL.revokeObjectURL(url));
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    model.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      if (object instanceof THREE.InstancedMesh) object.dispose();
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
    environment?.dispose();
    generator?.dispose();
    room.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
  }
}
