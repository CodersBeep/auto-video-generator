// Conservative SVG geometry bounds for the lineup. Bézier control points bound their curves.
type Point = [number, number];
type Matrix = [number, number, number, number, number, number];
const identity: Matrix = [1, 0, 0, 1, 0, 0];
const number = /[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?/gi;
const tokens = /[a-df-z]|[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?/gi;
const sizes: Record<string, number> = {M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7};
const numbers = (value: string) => (value.match(number) ?? []).map(Number);

function pathPoints(d: string): Point[] {
  const values = d.match(tokens) ?? [];
  const points: Point[] = [];
  let current: Point = [0, 0], start = current, command = "", previous = "", control = current;
  for (let i = 0; i < values.length;) {
    if (/^[a-z]$/i.test(values[i])) command = values[i++];
    const type = command.toUpperCase();
    if (type === "Z") {
      current = start;
      previous = type;
      command = "";
      continue;
    }
    const count = sizes[type];
    if (!count || i + count > values.length) throw new Error(`Unsupported SVG path: ${d}`);
    const v = values.slice(i, i + count).map(Number);
    if (v.some(x => !Number.isFinite(x))) throw new Error(`Invalid SVG path: ${d}`);
    i += count;
    const [x, y] = command === type ? [0, 0] : current;
    const pair = (index: number): Point => [x + v[index], y + v[index + 1]];
    const reflect: Point = [2 * current[0] - control[0], 2 * current[1] - control[1]];
    const end: Point = type === "H" ? [x + v[0], current[1]] : type === "V" ? [current[0], y + v[0]] : pair(count - 2);
    if (type === "C") points.push(pair(0), pair(2));
    if (type === "Q" || type === "S") points.push(pair(0));
    if (type === "S" && ["S", "C"].includes(previous) || type === "T" && ["Q", "T"].includes(previous)) points.push(reflect);
    if (type === "A") {
      // A circle enclosing the (possibly rescaled and rotated) ellipse gives a safe arc bound.
      const smaller = Math.min(Math.abs(v[0]), Math.abs(v[1]));
      const larger = Math.max(Math.abs(v[0]), Math.abs(v[1]));
      const chord = Math.hypot(end[0] - current[0], end[1] - current[1]);
      const radius = smaller ? larger * Math.max(1, chord / (2 * smaller)) : 0;
      const mx = (current[0] + end[0]) / 2, my = (current[1] + end[1]) / 2;
      points.push([mx - 2 * radius, my - 2 * radius], [mx - 2 * radius, my + 2 * radius],
        [mx + 2 * radius, my - 2 * radius], [mx + 2 * radius, my + 2 * radius]);
    }
    control = type === "C" ? pair(2) : type === "S" || type === "Q" ? pair(0)
      : type === "T" && ["Q", "T"].includes(previous) ? reflect : current;
    points.push(end);
    current = end;
    previous = type;
    if (type === "M") {
      start = end;
      command = command === type ? "L" : "l";
    }
  }
  return points;
}

function multiply([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix {
  return [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
}

function transform(value: string): Matrix {
  let matrix = identity;
  for (const [, name, args] of value.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const [x, y, z] = numbers(args);
    const angle = x * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
    let local: Matrix;
    switch (name) {
      case "translate": local = [1, 0, 0, 1, x, y ?? 0]; break;
      case "scale": local = [x, 0, 0, y ?? x, 0, 0]; break;
      case "rotate": local = y === undefined ? [c, s, -s, c, 0, 0]
        : [c, s, -s, c, y - c * y + s * z, z - s * y - c * z]; break;
      case "skewX": local = [1, 0, Math.tan(angle), 1, 0, 0]; break;
      case "matrix": local = numbers(args) as Matrix; break;
      default: throw new Error(`Unsupported SVG transform: ${name}`);
    }
    matrix = multiply(matrix, local);
  }
  return matrix;
}

export function svgBounds(svg: string) {
  const stack = [{matrix: identity, ignored: false, stroke: "none", width: 1}];
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const [tag, close, name, attributes] of svg.matchAll(/<(\/?)([\w-]+)\b([^<>]*)>/g)) {
    if (close) {
      stack.pop();
      continue;
    }
    const attr = Object.fromEntries([...attributes.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
    const parent = stack.at(-1)!;
    const matrix = multiply(parent.matrix, transform(attr.transform ?? ""));
    const ignored = parent.ignored || ["defs", "title", "desc"].includes(name) || attr.opacity === "0";
    const stroke = attr.stroke ?? parent.stroke, width = Number(attr["stroke-width"] ?? parent.width);
    if (!tag.endsWith("/>")) stack.push({matrix, ignored, stroke, width});
    if (ignored) continue;
    const n = (key: string) => Number(attr[key] ?? 0);
    const box = (x: number, y: number, w: number, h: number): Point[] =>
      [[x, y], [x + w, y], [x, y + h], [x + w, y + h]];
    let points: Point[] = [];
    switch (name) {
      case "g": case "svg": break;
      case "path": points = pathPoints(attr.d); break;
      case "rect": points = box(n("x"), n("y"), n("width"), n("height")); break;
      case "circle": case "ellipse": {
        const rx = n(name === "circle" ? "r" : "rx"), ry = n(name === "circle" ? "r" : "ry");
        points = box(n("cx") - rx, n("cy") - ry, 2 * rx, 2 * ry);
        break;
      }
      case "line": points = [[n("x1"), n("y1")], [n("x2"), n("y2")]]; break;
      case "polygon": case "polyline": {
        const coords = numbers(attr.points);
        for (let i = 0; i < coords.length; i += 2) points.push([coords[i], coords[i + 1]]);
        break;
      }
      default: throw new Error(`Unsupported SVG element: ${name}`);
    }
    const [a, b, c, d, e, f] = matrix;
    const pad = stroke === "none" ? 0 : width / 2;
    const px = pad * Math.hypot(a, c), py = pad * Math.hypot(b, d);
    for (const [x, y] of points) {
      const sx = a * x + c * y + e, sy = b * x + d * y + f;
      left = Math.min(left, sx - px);
      right = Math.max(right, sx + px);
      top = Math.min(top, sy - py);
      bottom = Math.max(bottom, sy + py);
    }
  }
  return {left, top, right, bottom};
}
