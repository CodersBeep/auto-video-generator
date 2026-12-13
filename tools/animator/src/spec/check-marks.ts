import {readFileSync} from "node:fs";
import {markProblems} from "../documentary/mark-geometry";
import {resolveTheme, type Theme} from "../theme/themes";
import {Clip, Photo} from "./schema";

type Input = {theme: Parameters<typeof resolveTheme>[0]; scenes: {
  id: string; duration: number; kind: "photo" | "clip"; media: unknown;
}[]};

const input: Input = JSON.parse(readFileSync(0, "utf8"));
const theme: Theme = resolveTheme(input.theme);
const problems = input.scenes.flatMap(({id, duration, kind, media}) => {
  const parsed = (kind === "photo" ? Photo : Clip).safeParse(media);
  const issues = parsed.success ? markProblems(parsed.data, theme.spacing, duration)
    : parsed.error.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`);
  return issues.map(issue => `beat ${id}: ${issue}`);
});
console.log(JSON.stringify(problems));
