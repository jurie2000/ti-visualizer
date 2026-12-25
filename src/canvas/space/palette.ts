import { colorOf } from "./build";

/** Dunkles Farbschema: In der 3D-Ansicht ist es dann Abend (R-16). */
export const isDark = () =>
  colorOf("var(--color-bg)").getHSL({ h: 0, s: 0, l: 0 }).l < 0.5;
