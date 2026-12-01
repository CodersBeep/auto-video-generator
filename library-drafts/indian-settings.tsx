// Drafts for tools/animator/src/world: IndianPalace goes in indoor.tsx (uses Room and Window there),
// HinduTemple in outdoor.tsx (uses the kit's Layer, Sky, Clouds, Ridge, Ground, Tree).

/** A cusped (multifoil) arch, the shape of Rajput and Mughal doorways: centred on x, springing at y. */
function cuspedArch(x: number, top: number, bottom: number, w: number) {
  const h = w / 2, lobe = w * 0.16;
  return `M${x - h} ${bottom} L${x - h} ${top + w * 0.45}
    Q${x - h} ${top + w * 0.2} ${x - h + lobe} ${top + w * 0.22} Q${x - h + lobe * 1.2} ${top + w * 0.02} ${x - lobe * 0.9} ${top + w * 0.06}
    Q${x - lobe * 0.4} ${top - w * 0.08} ${x} ${top - w * 0.16} Q${x + lobe * 0.4} ${top - w * 0.08} ${x + lobe * 0.9} ${top + w * 0.06}
    Q${x + h - lobe * 1.2} ${top + w * 0.02} ${x + h - lobe} ${top + w * 0.22} Q${x + h} ${top + w * 0.2} ${x + h} ${top + w * 0.45}
    L${x + h} ${bottom} Z`;
}

export function IndianPalace(props: SettingProps) {
  const {p, t} = props;
  const wall = mix(p.cloth.saffron, p.bone, 0.62);
  const trim = mix(p.cloth.saffron, p.clay, 0.45);
  const deepTeal = mix(p.deep, p.jade, 0.3);
  const marigold = [p.cloth.saffron, p.cloth.yellow, p.cloth.orange];
  return (
    <Room {...props} wall={wall} floor={mix(p.bone, p.clay, 0.25)} floorLines={mix(p.clay, p.shadow, 0.3)}
      back={<>
        {/* Arcade: three cusped arches, the middle one a doorway onto the sky, the outer two latticed screens. */}
        {[[260, 200], [640, 260], [1020, 200]].map(([x, w], i) => (
          <g key={x}>
            <path d={cuspedArch(x, 150, 560, w + 40)} fill={trim} />
            {i === 1
              ? <path d={cuspedArch(x, 168, 560, w)} fill="url(#window-sky)" />
              : <>
                  <path d={cuspedArch(x, 168, 520, w)} fill={deepTeal} />
                  {/* Jali: a lattice of small lozenges over the window. */}
                  {Array.from({length: 9}, (_, r) => Array.from({length: 7}, (_, c) => (
                    <path key={`${r}-${c}`} transform={`translate(${x - w / 2 + 16 + c * ((w - 32) / 6)} ${206 + r * 34})`}
                      d="M0 -9 L7 0 L0 9 L-7 0 Z" fill={mix(wall, p.bone, 0.4)} opacity={0.85} />
                  )))}
                </>}
          </g>
        ))}
        {/* Pillars between the arches, with lotus capitals. */}
        {[450, 830].map((x) => (
          <g key={x}>
            <rect x={x - 18} y={140} width={36} height={420} fill={mix(wall, p.bone, 0.35)} />
            <rect x={x + 4} y={140} width={14} height={420} fill={mix(wall, p.shadow, 0.18)} />
            <path d={`M${x - 34} 150 Q${x} 110 ${x + 34} 150 Z`} fill={trim} />
          </g>
        ))}
        {/* Toran: a marigold garland swagged across the doorway, swaying a little. */}
        <path d={`M500 150 Q640 ${205 + 3 * Math.sin(t * 1.5)} 780 150`} stroke={p.cloth.green} strokeWidth={3} fill="none" />
        {Array.from({length: 15}, (_, i) => {
          const u = i / 14, x = 500 + u * 280, y = 150 + 4 * (55 + 3 * Math.sin(t * 1.5)) * u * (1 - u);
          return <circle key={i} cx={x} cy={y + 6} r={7} fill={marigold[i % 3]} />;
        })}
        {/* Brass lamps hanging on chains, flames flickering. */}
        {[150, 1130].map((x, i) => (
          <g key={x}>
            <path d={`M${x} 60 L${x} 250`} stroke={mix(p.cloth.gold, p.shadow, 0.3)} strokeWidth={2} />
            <path d={`M${x - 22} 250 Q${x} 280 ${x + 22} 250 Z`} fill={p.cloth.gold} />
            <ellipse cx={x} cy={244 - 2 * Math.sin(t * 11 + i)} rx={5} ry={9 + 2 * Math.sin(t * 13 + i)} fill={p.cloth.yellow} />
          </g>
        ))}
      </>}
      onFloor={<>
        {/* A patterned rug: a border and a central medallion. */}
        <path fill={p.cloth.red} d="M500 576 L780 576 L980 760 L300 760 Z" opacity={0.92} />
        <path fill="none" stroke={p.cloth.gold} strokeWidth={6} d="M520 590 L760 590 L940 750 L340 750 Z" opacity={0.8} />
        <ellipse cx={640} cy={665} rx={110} ry={34} fill={deepTeal} opacity={0.85} />
      </>} />
  );
}

export function HinduTemple({p, time, t, cam, children}: SettingProps) {
  const ground = 600;
  const warm = time === "dusk" || time === "dawn";
  const stone = warm ? mix(p.clay, p.honey, 0.35) : mix(p.clay, p.bone, 0.35);
  const shade = mix(stone, p.shadow, 0.4);
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="temple" /><Clouds p={p} t={t} /></Layer>
      <Layer cam={cam} depth={0.2}>
        <Ridge seed="temple-hills" base={470} height={70} colour={p.mist} />
      </Layer>
      <Layer cam={cam} depth={0.45}>
        {/* Shikhara: the curved tower over the sanctum, stacked in bands, with a ribbed amalaka and a pot finial. */}
        <g transform="translate(700 0)">
          {Array.from({length: 7}, (_, i) => {
            const w = 230 - i * 26, y = 470 - i * 44;
            return <g key={i}>
              <path d={`M${-w / 2} ${y} Q${-w / 2 + 8} ${y - 46} ${-w / 2 + 14} ${y - 44} L${w / 2 - 14} ${y - 44}
                Q${w / 2 - 8} ${y - 46} ${w / 2} ${y} Z`} fill={i % 2 ? shade : stone} />
              <rect x={-6} y={y - 44} width={12} height={44} fill={mix(stone, p.shadow, 0.55)} opacity={0.6} />
            </g>;
          })}
          <ellipse cx={0} cy={150} rx={44} ry={16} fill={shade} />
          <path d="M-14 136 Q0 100 14 136 Z" fill={p.cloth.gold} />
          {/* Saffron flag on the finial, fluttering. */}
          <path d="M0 100 L0 52" stroke={p.night} strokeWidth={3} />
          <path fill={p.cloth.saffron} d={`M0 54 L${46 + 4 * Math.sin(t * 5)} ${62 + 3 * Math.sin(t * 6)} L0 76 Z`} />
        </g>
        {/* Mandapa: the pillared porch in front of the sanctum, under a stepped roof. */}
        <path d="M430 330 L970 330 L940 300 L460 300 Z" fill={shade} />
        <rect x={440} y={330} width={520} height={26} fill={stone} />
        {[470, 560, 650, 750, 840, 930].map((x) => (
          <g key={x}>
            <rect x={x - 14} y={356} width={28} height={216} fill={stone} />
            <rect x={x + 3} y={356} width={11} height={216} fill={shade} opacity={0.7} />
            <rect x={x - 20} y={356} width={40} height={10} fill={shade} />
          </g>
        ))}
        <rect x={600} y={400} width={200} height={172} fill={mix(p.night, stone, 0.25)} />
        {/* Temple bell hanging in the doorway, swinging slowly. */}
        <g transform={`rotate(${6 * Math.sin(t * 1.6)} 700 368)`}>
          <path d="M700 368 L700 398" stroke={p.night} strokeWidth={2} />
          <path d="M686 420 Q686 396 700 396 Q714 396 714 420 Z" fill={p.cloth.gold} />
        </g>
        {/* Steps up to the porch. */}
        {[0, 1, 2].map((i) => <rect key={i} x={420 - i * 20} y={572 + i * 10} width={560 + i * 40} height={10} fill={i % 2 ? shade : stone} />)}
      </Layer>
      <Layer cam={cam} depth={0.7}>
        <Tree x={180} base={600} size={1.1} p={p} kind="broad" t={t} seed="temple-banyan" />
        <Tree x={1180} base={600} size={0.9} p={p} kind="palm" t={t} seed="temple-palm" />
      </Layer>
      <Layer cam={cam} depth={1}><Ground y={ground} colour={mix(p.bone, p.clay, 0.3)} p={p} /></Layer>
      {children}
    </>
  );
}

// Registry entries:
//   indoor:  "indian-palace": {ground: 620, eras: ["ancient", "medieval"], description: "Indian palace hall with
//            cusped arches, latticed jali windows, a marigold garland, brass lamps and a rug", Draw: IndianPalace}
//   outdoor: "hindu-temple": {ground: 600, eras: ["ancient", "medieval", "modern"], description: "Hindu temple
//            courtyard with a tall shikhara tower, a pillared porch, a bell and a saffron flag", Draw: HinduTemple}
