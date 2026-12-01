// Drafts for tools/animator/src/world/library.tsx, in its `prop(height, description, Draw, extra)` form.
// Helpers there: wood(p), gold(p), shade(p, colour, amount), mix, Flame, OLD / NEW / ALL era lists.

  // Kitchen and food.
  oven: prop(120, "oven for baking: a clay dome oven when ancient or medieval, a kitchen stove when modern",
    ({p, era, open, t}) => {
      const door = open("door");
      if (NEW.includes(era)) {
        const body = mix(p.bone, p.stone, 0.35);
        return <g>
          <rect x={-60} y={-120} width={120} height={120} rx={6} fill={body} />
          <rect x={-60} y={-120} width={120} height={18} fill={shade(p, body, 0.25)} />
          {[-34, -12, 12, 34].map((x) => <circle key={x} cx={x} cy={-111} r={4} fill={p.ink} />)}
          {/* Door window: dark, warming to an orange glow when the door opens. */}
          <rect x={-46} y={-90} width={92} height={70} rx={6} fill={mix(p.ink, p.cloth.orange, 0.15 + 0.6 * door)} />
          <rect x={-40} y={-96} width={80} height={5} rx={2} fill={p.stone} />
        </g>;
      }
      const clay = mix(p.clay, p.honey, 0.25);
      return <g>
        <path fill={clay} d="M-70 0 C-74 -70 -40 -118 0 -118 C40 -118 74 -70 70 0 Z" />
        <path fill={shade(p, clay, 0.3)} d="M20 0 C40 -40 48 -90 0 -118 C40 -118 74 -70 70 0 Z" opacity={0.6} />
        {/* Fire mouth: always glowing a little, brighter with the door open. */}
        <path fill={p.ink} d="M-30 0 L-30 -40 Q0 -64 30 -40 L30 0 Z" />
        <Flame x={0} y={-6} size={0.7 + 0.5 * door} t={t} p={p} />
        <rect x={-34 - 40 * door} y={-44} width={68} height={44} fill={wood(p)} opacity={1 - door} />
      </g>;
    }, {parts: {door: {x: 0, y: -40}}}),
  bowl: prop(26, "bowl (of food or dough)", ({p}) => <g>
    <ellipse cx={0} cy={-22} rx={30} ry={7} fill={mix(p.bone, p.honey, 0.4)} />
    <path fill={p.clay} d="M-32 -22 Q-28 4 0 4 Q28 4 32 -22 Z" />
    <path fill={shade(p, p.clay, 0.3)} d="M8 2 Q28 0 32 -22 L24 -22 Q20 -4 8 2 Z" opacity={0.6} />
  </g>),
  plate: prop(10, "plate", ({p}) => <g>
    <ellipse cx={0} cy={-4} rx={30} ry={7} fill={p.bone} />
    <ellipse cx={0} cy={-5} rx={20} ry={4} fill={mix(p.bone, p.stone, 0.3)} />
  </g>),
  feast: prop(40, "platter heaped with food for a feast", ({p}) => <g>
    <ellipse cx={0} cy={-4} rx={70} ry={12} fill={gold(p)} />
    {[[-36, 0, p.cloth.orange], [-12, -6, p.honey], [14, -4, p.cloth.red], [38, 0, p.jade], [0, -18, p.cloth.yellow]]
      .map(([x, y, c], i) => <circle key={i} cx={x as number} cy={(y as number) - 16} r={16} fill={c as string} />)}
    <path fill={mix(p.honey, p.clay, 0.4)} d="M-60 -10 Q-62 -30 -42 -30 Q-24 -30 -26 -10 Z" />
  </g>),
  modak: prop(24, "modak: a sweet dumpling (Ganesha's favourite), or a plate of them", ({p}) => <g>
    {[-22, 0, 22].map((x, i) => (
      <path key={x} transform={`translate(${x} ${i === 1 ? -6 : 0})`} fill={mix(p.bone, p.honey, 0.35)}
        d="M-11 0 Q-14 -10 -6 -16 Q0 -26 0 -26 Q0 -26 6 -16 Q14 -10 11 0 Z" />
    ))}
    {[-22, 0, 22].map((x, i) => <path key={x} d={`M${x} ${i === 1 ? -30 : -24} L${x} ${i === 1 ? -10 : -4}`}
      stroke={shade(p, p.bone, 0.25)} strokeWidth={1.5} />)}
  </g>),

  // Farm.
  wheat: prop(70, "sheaf of wheat", ({p, t}) => <g>
    {[-14, -6, 2, 10, 18].map((x, i) => {
      const lean = (x / 3) + 2 * Math.sin(t * 1.2 + i);
      return <g key={x}>
        <path d={`M${x * 0.3} 0 L${x + lean} -56`} stroke={mix(p.honey, p.olive ?? p.jade, 0.3)} strokeWidth={2.5} />
        <ellipse cx={x + lean} cy={-62} rx={4} ry={10} fill={p.honey} transform={`rotate(${lean * 2} ${x + lean} -62)`} />
      </g>;
    })}
    <rect x={-10} y={-28} width={20} height={6} fill={p.clay} />
  </g>),
  hoe: prop(110, "farming hoe", ({p}) => <g>
    <path d="M-4 0 L10 -108" stroke={wood(p)} strokeWidth={6} strokeLinecap="round" />
    <path fill={p.stone} d="M-24 -2 L4 -12 L6 0 Z" />
  </g>),
  sheep: prop(60, "sheep", ({p, t}) => {
    const step = Math.sin(t * 2) * 1.5;
    return <g>
      {[-22, -8, 10, 24].map((x, i) => <rect key={x} x={x - 3} y={-24 + (i % 2 ? step : -step)} width={6} height={24} fill={p.ink} />)}
      {[[-20, -36], [0, -42], [20, -36], [-8, -30], [12, -30]].map(([x, y], i) =>
        <circle key={i} cx={x} cy={y} r={15} fill={p.bone} />)}
      <ellipse cx={38} cy={-40} rx={10} ry={12} fill={p.ink} />
      <ellipse cx={30} cy={-48} rx={6} ry={3} fill={p.ink} transform="rotate(-30 30 -48)" />
    </g>;
  }),

  // Space.
  lander: prop(200, "lunar landing module on four legs, with a ladder", ({p}) => {
    const foil = p.cloth.gold, body = mix(p.stone, p.bone, 0.4);
    return <g>
      {[[-90, 0, -50, -70], [90, 0, 50, -70]].map(([x1, y1, x2, y2], i) =>
        <g key={i}><path d={`M${x1} ${y1} L${x2} ${y2}`} stroke={p.stone} strokeWidth={6} />
          <ellipse cx={x1} cy={0} rx={16} ry={4} fill={p.stone} /></g>)}
      <path fill={foil} d="M-70 -70 L70 -70 L60 -120 L-60 -120 Z" />
      <path fill={body} d="M-50 -120 L50 -120 L40 -190 L-30 -200 L-50 -170 Z" />
      <rect x={-12} y={-170} width={24} height={20} fill={p.ink} />
      {[0, 1, 2, 3].map((i) => <rect key={i} x={-74} y={-64 + i * 14} width={18} height={3} fill={p.stone} />)}
    </g>;
  }, {eras: ["modern", "future"]}),
  flag: prop(150, "flag on a pole", ({p, t}) => <g>
    <path d="M0 0 L0 -150" stroke={p.stone} strokeWidth={4} />
    <path fill={p.cloth.red} d={`M0 -148 L${70 + 4 * Math.sin(t * 4)} ${-138 + 3 * Math.sin(t * 5)} L${66 + 4 * Math.sin(t * 4 + 1)} -104 L0 -108 Z`} />
  </g>),
