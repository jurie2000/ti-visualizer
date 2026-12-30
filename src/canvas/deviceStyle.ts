import {
  Building2,
  Calculator,
  Cloud,
  CreditCard,
  DoorOpen,
  FlaskConical,
  FolderOpen,
  Globe,
  KeyRound,
  Layers,
  Mail,
  MessageSquare,
  Monitor,
  Network,
  Nfc,
  Pill,
  Router,
  ScanLine,
  Server,
  ShieldCheck,
  Tablet,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import type { OwnColor, Tone, Zone, ZoneKind } from "../schema";

/** Größe eines Geräteknotens in Flusskoordinaten (auch Anfangswert vor dem Messen). */
export const NODE_SIZE = { width: 148, height: 44 } as const;

/** Platz links neben einem Grundriss für den Namen des Stockwerks (B-1). */
export const FLOOR_NAME_WIDTH = 140;
/** Platz über einem Gebäude für seinen Namen (B-18), Schriftgröße in zone.css. */
export const BUILDING_NAME_HEIGHT = 80;
/** Platz rechts neben einem Grundriss für die Verweise am Steigschacht (B-8), Breite auch in zone.css. */
export const LINKS_WIDTH = 300;
/** Seite des Treppenhauses oder Fahrstuhls, der rechts oben am Stockwerk steht (B-15), auch in zone.css. */
export const ACCESS_SIZE = 120;

/** Katalog-Icon-ID (`deviceTypes[].icon`) auf das Symbol. */
export const ICONS: Record<string, LucideIcon> = {
  screen: Monitor,
  cloud: Cloud,
  server: Server,
  scan: ScanLine,
  flask: FlaskConical,
  tablet: Tablet,
  mail: Mail,
  chat: MessageSquare,
  card: CreditCard,
  key: KeyRound,
  term: Calculator,
  nfc: Nfc,
  sw: Network,
  wrouter: Router,
  router: Router,
  wifi: Wifi,
  shield: ShieldCheck,
  gate: DoorOpen,
  globe: Globe,
  layers: Layers,
  folder: FolderOpen,
  pill: Pill,
};

export const FALLBACK_ICON: LucideIcon = Server;

/** Kategorie-ID im Katalog auf den Token-Namen in `tokens.css` (`--tiv-cat-…`). */
const CAT_TOKEN: Record<string, string> = {
  zentral: "central",
  versicherte: "insured",
};

export const categoryColor = (id: string) =>
  `var(--tiv-cat-${CAT_TOKEN[id] ?? id})`;

/** Farbtoken je Standardfarbe einer Zone (#556). */
export const TONE_TOKEN: Record<Tone, string> = {
  sage: "--color-accent-2",
  accent: "--color-accent",
  neutral: "--color-neutral-600",
  blue: "--tiv-cat-primary",
  teal: "--tiv-cat-network",
  olive: "--tiv-cat-lan",
  gold: "--tiv-cat-card",
  rust: "--tiv-cat-central",
  pink: "--tiv-cat-terminal",
  violet: "--tiv-cat-ti2",
  slate: "--tiv-cat-computer",
  red: "--tiv-zone-red",
  sky: "--tiv-cat-service",
};
export const KIND_ICON: Record<ZoneKind, LucideIcon> = {
  raum: DoorOpen,
  stockwerk: Layers,
  gebaeude: Building2,
};
export const isOwn = (tone: Zone["tone"]): tone is OwnColor =>
  tone.startsWith("#");
/** Farbe einer Zone als CSS-Wert: Standardfarbe oder eigene. */
export const zoneColor = (tone: Zone["tone"]) =>
  isOwn(tone) ? tone : `var(${TONE_TOKEN[tone]})`;

/** MIME-Typ, mit dem die Palette den Gerätetyp beim Ziehen an die Canvas übergibt. */
export const DRAG_TYPE = "application/x-tiv-device";
