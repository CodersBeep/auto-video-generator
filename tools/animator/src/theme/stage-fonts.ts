/** Node only: copies the bundled fonts into a staged public folder, so a render with staged pictures has them too. */
import {cpSync, existsSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {FONT_DIR} from "./fonts";

const source = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../public", FONT_DIR);

export function stageFonts(publicDir: string): void {
  if (existsSync(source)) cpSync(source, path.join(publicDir, FONT_DIR), {recursive: true});
}
