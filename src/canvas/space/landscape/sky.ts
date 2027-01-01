import * as THREE from "three";
import type { Point } from "../../../schema";
import { colorOf, isDark } from "../palette";
import { hash } from "./nature";

const CLOUDS = 26;
const PUFFS = 7;
/** Bogenmaß je Sekunde, um die Mitte der Häuser. */
const DRIFT = 0.003;

/** Himmel und Wolken hinter der Umgebung (R-24). `reach`: halbe Breite des Geländes. */
export function buildSky(middle: Point, reach: number, half: number) {
  const dark = isDark();
  const clouds = cloudsOf(middle, reach, half, dark);
  return {
    parts: [backdropOf(middle, reach, dark), clouds],
    drift: (seconds: number) => {
      clouds.rotation.y += DRIFT * seconds;
    },
  };
}

/**
 * Füllt das Bild hinter allem: unter dem Rand des Geländes in der Farbe der Fläche,
 * darüber der Himmel. Echte Höhenwinkel reichten nicht, die Kamera blickt immer nach unten.
 */
function backdropOf(middle: Point, reach: number, dark: boolean) {
  const day = ["#e8eef0", "#b7d6ee", "#6fa8dc"];
  const night = ["#18203a", "#1f2b4d", "#0e1530"];
  const [haze, mid, top] = (dark ? night : day).map((c) => new THREE.Color(c));
  const uniforms = {
    size: { value: new THREE.Vector2() },
    pixels: { value: new THREE.Vector2() },
    /** Rand des Geländes, CSS-Pixel von unten. */
    horizon: { value: 0 },
    turn: { value: 0 },
    night: { value: Number(dark) },
    base: { value: colorOf("var(--color-bg)") },
    haze: { value: haze },
    mid: { value: mid },
    top: { value: top },
  };
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader:
        "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `
        uniform vec2 size, pixels;
        uniform float horizon, turn, night;
        uniform vec3 base, haze, mid, top;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        void main() {
          vec2 p = gl_FragCoord.xy / pixels * size;
          float above = p.y - horizon;
          float t = above / max(420.0, size.y - horizon);
          vec3 color = mix(base, haze, smoothstep(0.0, 0.12, t));
          color = mix(color, mid, smoothstep(0.12, 0.4, t));
          color = mix(color, top, smoothstep(0.4, 1.0, t));
          vec2 star = vec2(p.x + turn, above) / 9.0;
          if (night > 0.5 && above > 40.0 && hash(floor(star)) > 0.985)
            color = mix(color, vec3(0.8), 1.0 - smoothstep(0.08, 0.16, length(fract(star) - 0.5)));
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  const look = new THREE.Vector3();
  const edge = new THREE.Vector3();
  sky.onBeforeRender = (gl, _scene, camera) => {
    gl.getSize(uniforms.size.value);
    gl.getDrawingBufferSize(uniforms.pixels.value);
    camera.getWorldDirection(look);
    uniforms.turn.value = Math.atan2(look.x, look.z) * 900;
    // Wo das Gelände in Blickrichtung ausläuft
    edge
      .set(look.x, 0, look.z)
      .setLength(reach * 0.85)
      .add(new THREE.Vector3(middle.x, 0, middle.y))
      .project(camera);
    uniforms.horizon.value = ((edge.y + 1) / 2) * uniforms.size.value.y;
  };
  sky.name = "sky";
  sky.renderOrder = -1000;
  sky.frustumCulled = false;
  return sky;
}

/** Flache Wolken im Ring hinter dem Gelände, tief genug, dass sie Eigenes nie verdecken. */
function cloudsOf(middle: Point, reach: number, half: number, dark: boolean) {
  const material = new THREE.MeshLambertMaterial({
    color: dark ? 0x59617a : 0xffffff,
    emissive: dark ? 0x000000 : 0x8a8f94,
    flatShading: true,
  });
  // Wolken diesseits der Mitte fehlen, sie schwebten sonst herausgezoomt vor den Häusern
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      vec4 cloud = modelViewMatrix * instanceMatrix[3];
      vec4 centre = viewMatrix * vec4(modelMatrix[3].xyz, 1.0);
      if (cloud.z > centre.z) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`,
    );
  };
  const clouds = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    material,
    CLOUDS * PUFFS,
  );
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < CLOUDS; i++) {
    const a = ((i + hash(i, 1, 51) * 0.8) / CLOUDS) * Math.PI * 2;
    const far = reach * (1.15 + hash(i, 2, 51) * 0.35);
    const height = (far - half) * (0.04 + hash(i, 3, 51) * 0.11);
    const size = 260 + hash(i, 4, 51) * 300;
    const facing = new THREE.Quaternion().setFromAxisAngle(up, Math.PI / 2 - a);
    for (let j = 0; j < PUFFS; j++) {
      const r = size * (j === 0 ? 1 : 0.45 + hash(i, j, 52) * 0.4);
      const place = new THREE.Vector3(
        j === 0 ? 0 : (j - 3.5) * size * 0.55,
        j === 0 ? size * 0.15 : size * (hash(i, j, 53) * 0.25 - 0.12),
        (hash(i, j, 54) - 0.5) * size * 0.6,
      )
        .applyQuaternion(facing)
        .add(new THREE.Vector3(Math.cos(a) * far, height, Math.sin(a) * far));
      clouds.setMatrixAt(
        i * PUFFS + j,
        new THREE.Matrix4().compose(
          place,
          facing,
          new THREE.Vector3(r, r * 0.55, r * 0.8),
        ),
      );
    }
  }
  clouds.name = "clouds";
  clouds.position.set(middle.x, 0, middle.y);
  clouds.frustumCulled = false;
  return clouds;
}
