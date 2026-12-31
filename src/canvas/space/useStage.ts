import { useCallback, useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import { fitBoxes, freeArea } from "./frame";
import type { buildShell } from "./shell";
import { createStage, frame, VIEW, type Stage, type View } from "./stage";

export const FLY_MS = 450;

/** Bühne mit Kamera: anlegen, fliegen und Elemente einpassen. */
export function useStage({
  canvas,
  built,
  shell,
  chosen,
  reduceMotion,
  onFail,
}: {
  canvas: RefObject<HTMLCanvasElement | null>;
  /** Inhalt der Szene, füllt der Szenenaufbau. */
  built: RefObject<THREE.Group | undefined>;
  shell: RefObject<ReturnType<typeof buildShell> | undefined>;
  /** Deckkraft nach gewähltem Gebäude oder Stockwerk (R-5). */
  chosen: (id: string) => number;
  reduceMotion: boolean;
  /** Ohne WebGL gibt es keine Bühne. */
  onFail: (failed: true) => void;
}) {
  const stageRef = useRef<Stage>(undefined);
  /** Fliegt die Kamera um das Ziel; ohne Angabe bleibt der jeweilige Wert. */
  const flight = useRef(0);
  const fly = useCallback(
    (to: {
      around?: number;
      down?: number;
      distance?: number;
      target?: THREE.Vector3;
      /** Bildmitte neben der Mitte der Fläche, in Pixeln. */
      middle?: { x: number; y: number };
    }) => {
      const s = stageRef.current;
      if (!s) return;
      const { camera, controls } = s;
      const from = new THREE.Spherical().setFromVector3(
        camera.position.clone().sub(controls.target),
      );
      const start = controls.target.clone();
      const target = to.target ?? start;
      const { offsetX = 0, offsetY = 0 } = camera.view ?? {};
      const turn = (to.around ?? from.theta) - from.theta;
      // Auf dem kürzeren Weg herum
      const around = Math.atan2(Math.sin(turn), Math.cos(turn));
      const begun = performance.now();
      cancelAnimationFrame(flight.current);
      const step = () => {
        const p = reduceMotion
          ? 1
          : Math.min((performance.now() - begun) / FLY_MS, 1);
        const k = 1 - (1 - p) ** 3;
        controls.target.lerpVectors(start, target, k);
        camera.position
          .setFromSpherical(
            new THREE.Spherical(
              THREE.MathUtils.lerp(from.radius, to.distance ?? from.radius, k),
              THREE.MathUtils.lerp(from.phi, to.down ?? from.phi, k),
              from.theta + around * k,
            ),
          )
          .add(controls.target);
        if (to.middle)
          frame(s, {
            x: THREE.MathUtils.lerp(-offsetX, to.middle.x, k),
            y: THREE.MathUtils.lerp(-offsetY, to.middle.y, k),
          });
        controls.update();
        s.draw();
        if (p < 1) flight.current = requestAnimationFrame(step);
      };
      step();
    },
    [reduceMotion],
  );

  /** Passt Kästen in die freie Fläche ein. */
  const show = useCallback(
    (boxes: THREE.Box3[], closest: number, view: View = {}) => {
      const s = stageRef.current;
      if (!s) return;
      const free = freeArea(s.gl.domElement);
      if (boxes.length === 0 || free.w <= 0 || free.h <= 0) return;
      const { theta, phi } = new THREE.Spherical().setFromVector3(
        s.camera.position.clone().sub(s.controls.target),
      );
      const to = {
        around: theta,
        // Aus flachem Winkel verdecken die Räume einander
        down: Math.min(phi, VIEW.down),
        ...view,
      };
      const half = THREE.MathUtils.degToRad(s.camera.fov / 2);
      const { target, distance } = fitBoxes(
        boxes,
        to,
        Math.tan(half) / (s.gl.domElement.clientHeight / 2),
        free,
      );
      fly({
        ...to,
        target,
        distance: Math.max(closest, distance),
        middle: free,
      });
    },
    [fly],
  );
  /** Passt die Elemente ein, die `shown` nennt. */
  const fit = useCallback(
    (shown: (id: string) => boolean, closest: number, view?: View) => {
      show(
        [
          ...(built.current?.children ?? []),
          ...(shell.current?.group.children ?? []),
        ]
          .filter((o) => shown(String(o.userData["id"])))
          .map((o) => new THREE.Box3().setFromObject(o))
          .filter((b) => !b.isEmpty()),
        closest,
        view,
      );
    },
    [show, built, shell],
  );
  /** Wer selbst dreht oder zoomt, behält die Kamera bis zur „Übersicht“ oder zum Ende der Simulation (R-9). */
  const steeredRef = useRef(false);
  /** Alles Kräftige einpassen. */
  const overview = useCallback(
    (view?: View) => {
      steeredRef.current = false;
      fit((id) => chosen(id) === 1, 900, view);
    },
    [fit, chosen],
  );

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const s = createStage(el);
    if (!s) {
      onFail(true);
      return;
    }
    stageRef.current = s;
    s.camera.position.setFromSpherical(
      new THREE.Spherical(5000, VIEW.down, VIEW.around),
    );
    const stopFlight = () => {
      cancelAnimationFrame(flight.current);
    };
    // Ein Klick ohne Bewegung übernimmt die Kamera nicht
    let before = { at: s.camera.position.clone(), steered: false };
    const grab = () => {
      stopFlight();
      before = { at: s.camera.position.clone(), steered: steeredRef.current };
      steeredRef.current = true;
      s.held = true;
    };
    // Beim Ziehen genügt Pixeldichte 1, das spart auf hochauflösenden Geräten den Großteil der Zeit (#575).
    // Erst mit der Bewegung, denn der Wechsel leert die Fläche und ein Klick zeichnet nicht neu
    const soften = () => {
      if (s.held && s.gl.getPixelRatio() > 1) s.gl.setPixelRatio(1);
    };
    const letGo = () => {
      s.held = false;
      const full = Math.min(window.devicePixelRatio, 2);
      const soft = s.gl.getPixelRatio() !== full;
      if (soft) s.gl.setPixelRatio(full);
      if (soft || s.staleShadow) s.draw();
      if (before.at.equals(s.camera.position))
        steeredRef.current = before.steered;
    };
    s.controls.addEventListener("start", grab);
    s.controls.addEventListener("change", soften);
    s.controls.addEventListener("end", letGo);
    const size = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      s.gl.setSize(w, h, false);
      const { view } = s.camera;
      frame(s, view ? { x: -view.offsetX, y: -view.offsetY } : freeArea(el));
      // `setSize` leert die Fläche, im nächsten Bild wäre es zu spät (#544)
      s.paint();
    });
    size.observe(el);
    return () => {
      stopFlight();
      size.disconnect();
      s.controls.dispose();
      s.gl.dispose();
      stageRef.current = undefined;
    };
  }, [canvas, onFail]);

  const angle = () => stageRef.current?.controls.getAzimuthalAngle() ?? 0;
  const turnBy = (angleBy: number) => {
    steeredRef.current = true;
    fly({ around: angle() + angleBy });
  };
  const nearer = (factor: number) => {
    const s = stageRef.current;
    if (!s) return;
    steeredRef.current = true;
    const now = s.controls.getDistance();
    fly({ distance: THREE.MathUtils.clamp(now * factor, 300, 30_000) });
  };
  return {
    stageRef,
    steeredRef,
    angle,
    show,
    fit,
    overview,
    turnBy,
    nearer,
  };
}
