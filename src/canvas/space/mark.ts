import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { colorOf } from "./build";

/** Hebt Elemente der Szene hervor: Körper mit Umriss, Kabel dicker. `extra` nennt je Element die zusätzliche Breite in Pixeln, 0 ohne Hervorhebung. Gibt die Rücknahme zurück. */
export function mark(scene: THREE.Group, extra: (id: string) => number) {
  const color = colorOf("var(--tiv-focus)");
  const outline = new THREE.Group();
  const undo: (() => void)[] = [];
  for (const mesh of scene.children) {
    if (!(mesh instanceof THREE.Mesh)) continue;
    const width = extra(String(mesh.userData["id"]));
    if (width === 0) continue;
    const { geometry, material } = mesh as THREE.Mesh;
    if (material instanceof LineMaterial) {
      const before = material.color.clone();
      material.color.copy(color);
      material.linewidth += width;
      undo.push(() => {
        material.color.copy(before);
        material.linewidth -= width;
      });
      continue;
    }
    // Runde Flächen bekommen keine Linien, nur echte Kanten
    const shape = new THREE.EdgesGeometry(geometry, 30);
    const paint = new THREE.LineBasicMaterial({ color });
    const lines = new THREE.LineSegments(shape, paint);
    // Eine neu gebaute Szene ist hier noch nicht gezeichnet
    mesh.updateMatrixWorld();
    lines.applyMatrix4(mesh.matrixWorld);
    outline.add(lines);
    undo.push(() => {
      shape.dispose();
      paint.dispose();
    });
  }
  // Neben der Gruppe, damit Klicks und Einpassen den Umriss nicht treffen
  scene.parent?.add(outline);
  return () => {
    outline.removeFromParent();
    for (const u of undo) u();
  };
}
