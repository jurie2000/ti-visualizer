import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { colorOf } from "./build";

/** Hebt Elemente der Szene hervor: Körper mit Umriss, Kabel dicker. Gibt die Rücknahme zurück. */
export function mark(scene: THREE.Group, picked: (id: string) => boolean) {
  const color = colorOf("var(--tiv-focus)");
  const outline = new THREE.Group();
  const undo: (() => void)[] = [];
  for (const mesh of scene.children) {
    if (!(mesh instanceof THREE.Mesh) || !picked(String(mesh.userData["id"])))
      continue;
    const { geometry, material } = mesh as THREE.Mesh;
    if (material instanceof LineMaterial) {
      const before = material.color.clone();
      material.color.copy(color);
      material.linewidth += 3;
      undo.push(() => {
        material.color.copy(before);
        material.linewidth -= 3;
      });
      continue;
    }
    const shape = new THREE.EdgesGeometry(geometry);
    const paint = new THREE.LineBasicMaterial({ color });
    const lines = new THREE.LineSegments(shape, paint);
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
