// Собирает программу для Windows: папка с программой и один файл-установщик. Нужен NSIS (makensis).
import { cpSync, rmSync, readFileSync, existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const D = dirname(fileURLToPath(import.meta.url)), app = JSON.parse(readFileSync(join(D, "app/package.json"), "utf8"));
cpSync(join(D, "../cloudflare/src/index.js"), join(D, "app/live.mjs")); // та же проверка лотов, что в Cloudflare
if (!process.argv.includes("--prepare")) {
  const { packager } = await import("@electron/packager"), { flipFuses, FuseVersion, FuseV1Options: F } = await import("@electron/fuses");
  const { devDependencies: { electron } } = JSON.parse(readFileSync(join(D, "package.json"), "utf8"));
  rmSync(join(D, "dist"), { recursive: true, force: true });
  const [out] = await packager({ dir: join(D, "app"), out: join(D, "dist"), name: "PriceStalzone", platform: "win32", arch: "x64", electronVersion: electron, asar: true, prune: false, icon: join(D, "icon.ico"), appVersion: app.version, appCopyright: "mag-2000v", win32metadata: { CompanyName: "mag-2000v", FileDescription: "Прайс STALZONE", ProductName: "Прайс STALZONE", OriginalFilename: "PriceStalzone.exe" } });
  await flipFuses(join(out, "PriceStalzone.exe"), { version: FuseVersion.V1, [F.RunAsNode]: false, [F.EnableNodeOptionsEnvironmentVariable]: false, [F.EnableNodeCliInspectArguments]: false, [F.OnlyLoadAppFromAsar]: true });
  for (const f of readdirSync(join(out, "locales"))) if (!/^(ru|en-US|uk|nl)\.pak$/.test(f)) rmSync(join(out, "locales", f));
  const exe = process.env.MAKENSIS || (existsSync("C:/Program Files (x86)/NSIS/makensis.exe") ? "C:/Program Files (x86)/NSIS/makensis.exe" : "makensis"), flag = process.platform === "win32" ? "/" : "-";
  execFileSync(exe, [`${flag}INPUTCHARSET`, "UTF8", `${flag}V2`, `${flag}DVERSION=${app.version}`, `${flag}DSRC=${out}`, `${flag}DSEP=${process.platform === "win32" ? "\\" : "/"}`, `${flag}DOUT=${join(D, "dist", "PriceStalzone-Setup.exe")}`, join(D, "installer.nsi")], { stdio: "inherit" });
  console.log("Готово: desktop/dist/PriceStalzone-Setup.exe");
}
