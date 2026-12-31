import { useEffect, useMemo, type RefObject } from "react";
import * as THREE from "three";
import { centreOf, type House } from "../../../engine/plan/houses";
import { NODE_SIZE } from "../../../engine/plan/sizes";
import { spaceOf, type Spot } from "../../../engine/plan/space";
import { wayOf, type Street } from "../../../engine/plan/street";
import { holds } from "../../../engine/plan/zones";
import type { Chapter, Point, Topology } from "../../../schema";
import { useCatalog, useScenario, useUi, wayShare } from "../../../store";
import { figureOf, staffOf } from "./figures";
import type { Priority } from "../landscape/life";
import type { Site } from "../site";
import { dispose, type Stage } from "../stage";
import { pathsOf, poseOf, walksOf } from "./story";

/** Räume, in denen Verwaltung statt Pflege sitzt. */
const OFFICE = /verwaltung|anmeldung|empfang|patientenaufnahme/i;

/** Figuren des Szenarios und die Kamera, die ihnen folgt (R-19). */
export function useFigures({
  stage,
  story,
  topology,
  site,
  at,
  street,
  pads,
  reduceMotion,
  steered,
  followed,
  priority,
  show,
}: {
  stage: RefObject<Stage | undefined>;
  /** Kapitel, solange das Szenario läuft. */
  story: readonly Chapter[] | undefined;
  topology: Topology;
  site: Site;
  at: (p: Point) => Spot;
  street: Street | undefined;
  /** Häuser mit Landeplatz. */
  pads: House[];
  reduceMotion: boolean;
  steered: RefObject<boolean>;
  followed: RefObject<boolean>;
  priority: RefObject<Priority>;
  show: (boxes: THREE.Box3[], closest: number) => void;
}) {
  const catalog = useCatalog((s) => s.catalog);
  const floor = useUi((s) => s.view.floor);
  const run = useScenario((s) => s.run);
  const onWay = run?.phase === "weg";
  // Figuren gehen den Weg des Kapitels, während der Aktion stehen sie am Ziel (R-19)
  const chapterAt = run?.at;
  const walks = useMemo(() => {
    if (!story || chapterAt === undefined) return [];
    const flat = spaceOf(topology.zones, 0);
    const paths = pathsOf({
      topology,
      houses: site.houses,
      at,
      street,
      wayOf: (house) => street && wayOf(house, flat, street),
      pads: floor ? [] : pads,
    });
    const needsCard = (id: string) =>
      JSON.stringify(
        catalog.actions.find((a) => a.id === id)?.requires ?? "",
      ).includes('"egk"');
    return walksOf(story, chapterAt, paths, needsCard);
  }, [story, chapterAt, topology, site, at, street, catalog, pads, floor]);
  const going = run?.since !== undefined;
  useEffect(() => {
    const s = stage.current;
    if (!s || !story) return;
    const group = new THREE.Group();
    const actors = walks.map((way) => ({ way, figure: figureOf(way.who) }));
    // Ohne Figur im Kapitel meldet `add()` einen Fehler (#627)
    for (const { figure } of actors) group.add(figure.group);
    const places = [...new Set(story.flatMap((c) => c.node ?? []))];
    places.forEach((node, i) => {
      const pc = centreOf(node, topology, NODE_SIZE);
      if (!pc) return;
      const { x, y, up } = at({ x: pc.x + 6, y: pc.y + 72 });
      const room = topology.zones.find(
        (z) => z.kind === "raum" && holds(z.area, pc),
      );
      const staff = staffOf(OFFICE.test(room?.label ?? ""), i).group;
      staff.position.set(x, up, y);
      staff.rotation.y = 1.2;
      group.add(staff);
    });
    s.scene.add(group);
    // Die Kamera zeigt immer die Strecke, auf der gerade jemand geht
    const main = walks.find(
      (w) => w.to > w.from && w.who !== "wagen" && w.who !== "heli",
    );
    let shown: number | undefined;
    const follow = (leg: number) => {
      if (leg === shown || reduceMotion || steered.current) return;
      shown = leg;
      followed.current = true;
      const points = (main?.legs[leg] ?? []).map(
        (p) => new THREE.Vector3(p.x, p.up, p.y),
      );
      show([new THREE.Box3().setFromPoints(points).expandByScalar(90)], 1300);
    };
    let moving = 0;
    const move = () => {
      const { run } = useScenario.getState();
      const share = run && !reduceMotion ? wayShare(run) : 1;
      // Vor der Trage kommt der Wagen, die Kamera wartet schon an der Straße
      if (main && onWay) follow(poseOf(main, share)?.leg ?? 0);
      priority.current = { busy: true };
      for (const { way, figure } of actors) {
        const pose = poseOf(way, share);
        if (pose && way.who === "wagen") priority.current.siren = pose;
        figure.group.visible = !!pose;
        if (!pose) continue;
        figure.group.position.set(pose.x, pose.up, pose.y);
        figure.group.rotation.set(0, pose.turn, pose.pitch ?? 0, "YXZ");
        figure.group.scale.setScalar(Math.max(pose.size, 0.001));
        figure.walk(pose.moving ? performance.now() : undefined, pose);
      }
      s.draw();
      if (share < 1 && run?.since !== undefined)
        moving = requestAnimationFrame(move);
    };
    move();
    return () => {
      cancelAnimationFrame(moving);
      priority.current = {};
      s.scene.remove(group);
      dispose(group);
      s.draw();
    };
  }, [
    story,
    walks,
    topology,
    at,
    onWay,
    going,
    reduceMotion,
    show,
    priority,
    stage,
    steered,
    followed,
  ]);
}
