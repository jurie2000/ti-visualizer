import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** Angabe fürs Impressum (#629), ohne git (Quellcode als Archiv) nur die Nummer. */
export function appVersion(): string {
  const cargo = readFileSync(
    new URL("../src-tauri/Cargo.toml", import.meta.url),
    "utf8",
  );
  const version = `Version ${/^version = "(.+)"/m.exec(cargo)?.[1] ?? "?"}`;
  try {
    const stand = execFileSync(
      "git",
      [
        "log",
        "-1",
        "--abbrev=7",
        "--date=format:%d.%m.%Y",
        "--format=%cd (%h)",
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    return `${version} · Stand ${stand}`;
  } catch {
    return version;
  }
}
