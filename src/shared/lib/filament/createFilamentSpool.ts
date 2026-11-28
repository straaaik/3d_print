import * as THREE from 'three';

/** A solid reusable spool with rounded ventilation slots and fine filament windings. */
export function createFilamentSpool(): THREE.Group {
  const spool = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: '#d4d0c4', roughness: 0.48, metalness: 0.02 });
  const coreMaterial = new THREE.MeshStandardMaterial({ color: '#79766c', roughness: 0.65 });
  frame.name = 'Spool_Frame';
  coreMaterial.name = 'Spool_Core';
  const filament = new THREE.MeshStandardMaterial({ color: '#a7b5a4', roughness: 0.55, metalness: 0 });
  filament.name = 'Filament_Windings';

  const flange = new THREE.Shape();
  flange.absarc(0, 0, 1, 0, Math.PI * 2, false);
  const bore = new THREE.Path();
  bore.absarc(0, 0, 0.24, 0, Math.PI * 2, true);
  flange.holes.push(bore);
  for (let index = 0; index < 12; index++) {
    const angle = index * Math.PI / 6;
    const slot = new THREE.Path();
    slot.absellipse(Math.cos(angle) * 0.64, Math.sin(angle) * 0.64, 0.205, 0.075, 0, Math.PI * 2, true, angle);
    flange.holes.push(slot);
  }
  const flangeGeometry = new THREE.ExtrudeGeometry(flange, {
    depth: 0.055, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 36,
  });
  for (const z of [-0.505, 0.45]) {
    const plate = new THREE.Mesh(flangeGeometry, frame);
    plate.position.z = z;
    spool.add(plate);
  }

  const core = new THREE.Shape();
  core.absarc(0, 0, 0.3, 0, Math.PI * 2, false);
  const coreHole = new THREE.Path();
  coreHole.absarc(0, 0, 0.235, 0, Math.PI * 2, true);
  core.holes.push(coreHole);
  const hub = new THREE.Mesh(new THREE.ExtrudeGeometry(core, { depth: 0.95, bevelEnabled: false, curveSegments: 48 }), coreMaterial);
  hub.position.z = -0.475;
  spool.add(hub);

  const woundShape = new THREE.Shape();
  woundShape.absarc(0, 0, 0.86, 0, Math.PI * 2, false);
  const woundBore = new THREE.Path();
  woundBore.absarc(0, 0, 0.3, 0, Math.PI * 2, true);
  woundShape.holes.push(woundBore);
  const winding = new THREE.Mesh(new THREE.ExtrudeGeometry(woundShape, { depth: 0.86, bevelEnabled: false, curveSegments: 64 }), filament);
  winding.position.z = -0.43;
  spool.add(winding);
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(0.86, 0.0055, 4, 128), filament, 52);
  const transform = new THREE.Matrix4();
  for (let index = 0; index < 52; index++) {
    transform.makeTranslation(0, 0, -0.42 + index * 0.84 / 51);
    rings.setMatrixAt(index, transform);
  }
  rings.instanceMatrix.needsUpdate = true;
  spool.add(rings);

  const rimGeometry = new THREE.TorusGeometry(0.985, 0.012, 6, 128);
  const hubGeometry = new THREE.TorusGeometry(0.275, 0.027, 8, 64);
  for (const z of [-0.515, 0.515]) {
    const rim = new THREE.Mesh(rimGeometry, coreMaterial);
    const hubRing = new THREE.Mesh(hubGeometry, frame);
    rim.position.z = hubRing.position.z = z;
    spool.add(rim, hubRing);
  }
  spool.rotation.y = -Math.PI / 2;
  return spool;
}
