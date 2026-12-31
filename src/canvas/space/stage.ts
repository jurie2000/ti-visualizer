import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/** Blick beim Öffnen und bei „Übersicht“: schräg von vorn oben. */
export const VIEW = { around: 0.45, down: 0.95 };

/** Blickwinkel der Kamera, was fehlt bleibt. */
export interface View {
  around?: number;
  down?: number;
}

export interface Stage {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  sun: THREE.DirectionalLight;
  /** Zeichnet im nächsten Bild. */
  draw: () => void;
  /** Zeichnet sofort. */
  paint: () => void;
  /** Gibt die Bühne frei, danach zeichnet sie nicht mehr. */
  close: () => void;
  /** Läuft nach jedem gezeichneten Bild. */
  drawn: () => void;
  /** Läuft vor jedem Bild, wenn die Kamera schon steht. */
  before: () => void;
  /** Zeitpunkt des letzten ganzen Bilds. */
  painted: number;
  /** Die Kamera wird gerade gezogen. */
  held?: boolean;
  /** Die Wände haben sich bewegt, der Schatten ist noch alt. */
  staleShadow?: boolean;
}

/** Rückt die Mitte des Bilds um `x` und `y` Pixel, etwa in die Mitte der freien Fläche. */
export const frame = (
  { camera, gl }: Stage,
  { x, y }: { x: number; y: number },
) => {
  const { clientWidth: w, clientHeight: h } = gl.domElement;
  camera.setViewOffset(w, h, -x, -y, w, h);
};

/** Bühne mit Kamera, Licht und Steuerung; zeichnet nur bei Änderungen. `undefined` ohne WebGL. */
export function createStage(canvas: HTMLCanvasElement): Stage | undefined {
  let gl: THREE.WebGLRenderer;
  try {
    gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return undefined;
  }
  gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  gl.shadowMap.enabled = true;
  // Schatten ändern sich nur mit der Szene, Drehen und Zoomen kostet so nichts (R-12)
  gl.shadowMap.autoUpdate = false;
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.intensity = 0.55;
  sun.shadow.normalBias = 4;
  // Himmel hell, Boden etwas dunkler: Flächen ohne Sonne behalten Form
  const sky = new THREE.HemisphereLight(0xffffff, 0xb8b0a6, 2);
  scene.add(sun, sun.target, sky);
  const camera = new THREE.PerspectiveCamera(28, 1, 20, 60_000);
  const controls = new OrbitControls(camera, canvas);
  // Nicht unter den Boden schauen
  controls.maxPolarAngle = 1.35;
  controls.minDistance = 300;
  controls.maxDistance = 30_000;
  let asked = 0;
  const stage: Stage = {
    gl,
    scene,
    camera,
    controls,
    sun,
    draw: () => {
      cancelAnimationFrame(asked);
      asked = requestAnimationFrame(stage.paint);
    },
    paint: () => {
      cancelAnimationFrame(asked);
      stage.before();
      gl.render(scene, camera);
      stage.drawn();
      stage.painted = performance.now();
    },
    close: () => {
      cancelAnimationFrame(asked);
      // Umgebung und Figuren räumen erst nach der Bühne auf und wollen noch ein Bild (#627)
      stage.draw = stage.paint = () => undefined;
      controls.dispose();
      gl.dispose();
    },
    painted: 0,
    drawn: () => undefined,
    before: () => undefined,
  };
  controls.addEventListener("change", stage.draw);
  return stage;
}

/** Rechnet der Prozessor die Bilder, fehlt die Leistung für ständige Bewegung (R-23). */
export const withoutGraphicsCard = (gl: THREE.WebGLRenderer) => {
  const context = gl.getContext();
  const info = context.getExtension("WEBGL_debug_renderer_info");
  return (
    !!info &&
    /swiftshader|llvmpipe|basic render/i.test(
      String(context.getParameter(info.UNMASKED_RENDERER_WEBGL)),
    )
  );
};

/** Richtet die Sonne auf die Szene aus und zeichnet die Schatten neu. */
export function shade({ gl, sun }: Stage, { center, radius }: THREE.Sphere) {
  const { camera } = sun.shadow;
  sun.target.position.copy(center);
  sun.position
    .set(-3, 9, 5)
    .setLength(radius * 2)
    .add(center);
  camera.left = camera.bottom = -radius;
  camera.right = camera.top = radius;
  camera.near = radius / 2;
  camera.far = radius * 4;
  camera.updateProjectionMatrix();
  gl.shadowMap.needsUpdate = true;
}

/** Gibt Formen und Materialien frei. */
export function dispose(...roots: THREE.Group[]) {
  for (const root of roots)
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const mesh = o as THREE.Mesh;
      mesh.geometry.dispose();
      if (o instanceof THREE.InstancedMesh)
        (o as THREE.InstancedMesh).dispose();
      for (const m of [mesh.material].flat()) {
        if (m instanceof THREE.MeshLambertMaterial) m.map?.dispose();
        m.dispose();
      }
    });
}
