import { useEffect, useMemo, useRef, type RefObject } from "react";
import { ACCESS_SIZE } from "../../../engine/plan/sizes";
import { spaceOf } from "../../../engine/plan/space";
import { printOf, wayOf, type Street } from "../../../engine/plan/street";
import type { Catalog, Environment, Topology } from "../../../schema";
import type { Theme } from "../../../store";
import { cableRoutes } from "../cables";
import type { Priority } from "./life";
import type { SceneryModel } from "./roads";
import { buildScenery } from "./scenery";
import type { Site } from "../site";
import { dispose, withoutGraphicsCard, type Stage } from "../stage";

const GROW_MS = 700;
/** Menschen und Autos bewegen sich mit höchstens 30 Bildern je Sekunde (R-23). */
const LIFE_MS = 32;
/** Braucht ein Bild im Schnitt länger, fehlt die Grafikleistung und alle bleiben stehen (R-23). */
const TOO_SLOW_MS = 125;
/** Darunter läuft es flüssig, auch wenn der Browser im Stromsparmodus nur 30 Bilder zeigt. */
const SLOW_MS = 50;

/** Umgebung der Häuser (R-18) samt Wachsen und Leben darin (R-23). */
export function useScenery({
  stage,
  stored,
  settled,
  street,
  showZones,
  catalog,
  environment,
  reduceMotion,
  theme,
}: {
  stage: RefObject<Stage | undefined>;
  stored: Topology;
  /** Häuser und Geräte an ihrem festen Platz, ohne Vorschau beim Ziehen (R-16). */
  settled: Site;
  street: Street | undefined;
  showZones: boolean;
  catalog: Catalog;
  environment: Environment;
  reduceMotion: boolean;
  theme: Theme;
}) {
  // Als Text, damit nur baut, was die Umgebung ändert, nicht jede Karte oder jedes Token
  const around = useMemo(() => {
    const flat = spaceOf(stored.zones, 0);
    const model: SceneryModel = {
      prints: [
        ...settled.houses.map((h) => printOf(h, flat, ACCESS_SIZE)),
        // Zonen im Freien sind Flächen auf dem Boden
        ...(showZones ? stored.zones : []).flatMap(({ kind, area }) =>
          kind
            ? []
            : [
                {
                  l: area.x,
                  r: area.x + area.w,
                  t: area.y,
                  b: area.y + area.h,
                },
              ],
        ),
      ],
      street,
      ways: street ? settled.houses.map((h) => wayOf(h, flat, street)) : [],
      devices: settled.devices.map(({ x, y }) => ({ x, y })),
      lines: cableRoutes(stored, catalog, flat).map(({ points }) =>
        points.map(({ x, z }) => ({ x, y: z })),
      ),
    };
    return JSON.stringify(model);
  }, [stored, settled, street, catalog, showZones]);
  /** Rettungswagen und Figuren des Szenarios haben Vorrang (R-23). */
  const priority = useRef<Priority>({});
  const grown = useRef(false);
  useEffect(() => {
    const s = stage.current;
    if (!s || environment === "ohne") {
      grown.current = false;
      return;
    }
    const { group, move } = buildScenery(
      JSON.parse(around) as SceneryModel,
      environment,
    );
    s.scene.add(group);
    // Wächst aus dem Boden
    const begun = performance.now();
    let growing = 0;
    const grow = () => {
      // Ein Umbau lässt sie nicht neu wachsen
      const p =
        reduceMotion || grown.current
          ? 1
          : Math.min((performance.now() - begun) / GROW_MS, 1);
      if (p === 1) grown.current = true;
      group.scale.y = Math.max(1 - (1 - p) ** 3, 0.001);
      s.gl.shadowMap.needsUpdate = true;
      s.draw();
      if (p < 1) growing = requestAnimationFrame(grow);
    };
    grow();
    let alive = 0;
    let last = performance.now();
    let tick = last;
    let drew = false;
    let cost = 0;
    const live = () => {
      const now = performance.now();
      // Der Abstand zum nächsten Bild zeigt, was das letzte gekostet hat,
      // gedeckelt, sonst zählte ein verdeckter Tab
      if (drew) cost += (Math.min(now - tick, 250) - cost) * 0.15;
      tick = now;
      drew = false;
      if (cost > TOO_SLOW_MS) return;
      alive = requestAnimationFrame(live);
      // Langsame Geräte behalten so drei Viertel der Zeit für alles andere
      if (now - last < Math.max(LIFE_MS, cost > SLOW_MS ? cost * 4 : 0)) return;
      drew = true;
      // In kleinen Schritten, sonst liefen Autos ineinander
      for (let left = Math.min((now - last) / 1000, 0.5); left > 0; left -= 0.1)
        move(Math.min(left, 0.1), priority.current);
      last = now;
      // Dreht sich die Kamera, zeigt schon deren Bild den neuen Stand. Die Namen bleiben sonst stehen
      if (now - s.painted > LIFE_MS) s.gl.render(s.scene, s.camera);
    };
    if (!reduceMotion && !withoutGraphicsCard(s.gl)) live();
    return () => {
      cancelAnimationFrame(alive);
      cancelAnimationFrame(growing);
      s.scene.remove(group);
      dispose(group);
      s.gl.shadowMap.needsUpdate = true;
      s.draw();
    };
  }, [stage, environment, around, reduceMotion, theme]);
  return priority;
}
