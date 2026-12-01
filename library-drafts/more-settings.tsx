// Drafts: Kitchen goes in indoor.tsx (Room, Window); Fields, Fort and LaunchPad in outdoor.tsx (kit pieces).

export function Kitchen(props: SettingProps & {era?: string}) {
  const {p, t} = props;
  // Settings do not know the era, so the kitchen is a timeless one: a tiled counter, shelves of pots, a window,
  // and a hearth with a hanging pot. The oven prop carries the era (dome oven or stove).
  const tile = mix(p.bone, p.mist, 0.35);
  return (
    <Room {...props} wall={mix(p.bone, p.honey, 0.2)} floor={mix(p.clay, p.bone, 0.45)} floorLines={mix(p.clay, p.shadow, 0.25)}
      back={<>
        <Window x={980} y={150} w={200} h={180} frame={wood(p)} />
        {/* Backsplash tiles along the counter. */}
        {Array.from({length: 14}, (_, i) => Array.from({length: 3}, (_, r) => (
          <rect key={`${i}-${r}`} x={60 + i * 62} y={380 + r * 40} width={58} height={36} fill={r % 2 === i % 2 ? tile : mix(tile, p.jade, 0.15)} />
        )))}
        <rect x={40} y={500} width={900} height={60} fill={wood(p)} />
        <rect x={40} y={492} width={900} height={12} fill={mix(wood(p), p.bone, 0.3)} />
        {/* Shelves with pots and jars. */}
        {[170, 270].map((y, s) => <g key={y}>
          <rect x={80} y={y} width={420} height={10} fill={wood(p)} />
          {[110, 190, 270, 350, 430].map((x, i) => (i + s) % 2
            ? <path key={x} fill={p.clay} d={`M${x - 20} ${y} Q${x - 24} ${y - 34} ${x} ${y - 38} Q${x + 24} ${y - 34} ${x + 20} ${y} Z`} />
            : <rect key={x} x={x - 16} y={y - 34} width={32} height={34} rx={4} fill={mix(p.jade, p.bone, 0.3)} />)}
        </g>)}
        {/* Hearth corner: a pot hanging over a low fire, steam rising. */}
        <rect x={600} y={150} width={260} height={30} fill={mix(p.stone, p.shadow, 0.2)} />
        <path d="M730 180 L730 300" stroke={p.ink} strokeWidth={3} />
        <path fill={p.ink} d="M694 300 L766 300 Q770 350 730 352 Q690 350 694 300 Z" />
        {[0, 1, 2].map((i) => {
          const rise = (t * 26 + i * 30) % 90;
          return <circle key={i} cx={730 + 8 * Math.sin(t * 2 + i)} cy={290 - rise} r={8 + rise * 0.12} fill={p.bone} opacity={0.4 * (1 - rise / 90)} />;
        })}
      </>} />
  );
}

export function Fields({p, time, t, cam, children}: SettingProps) {
  const ground = 600;
  const crop = mix(p.honey, p.cloth.olive, 0.35);
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="fields" /><Clouds p={p} t={t} /></Layer>
      <Layer cam={cam} depth={0.2}><Ridge seed="fields-hills" base={470} height={60} colour={p.mist} /></Layer>
      <Layer cam={cam} depth={0.4}>
        {/* Patchwork of fields up the slope, and a farmhouse. */}
        {[[-200, 470, crop], [320, 470, mix(p.jade, p.honey, 0.3)], [820, 470, crop]].map(([x, y, c], i) => (
          <path key={i} fill={c as string} d={`M${x} ${y} L${(x as number) + 540} ${(y as number) - 10} L${(x as number) + 600} 540 L${(x as number) - 40} 545 Z`} />
        ))}
        <g transform="translate(980 470)">
          <rect x={-50} y={-50} width={100} height={50} fill={p.bone} />
          <path fill={p.clay} d="M-62 -48 L0 -92 L62 -48 Z" />
          <rect x={-10} y={-30} width={20} height={30} fill={wood(p)} />
        </g>
      </Layer>
      <Layer cam={cam} depth={0.75}>
        {/* Rows of standing crop in the near field, rippling in the wind. */}
        {Array.from({length: 4}, (_, r) => (
          <g key={r}>{Array.from({length: 40}, (_, i) => {
            const x = -300 + i * 50 + r * 25, base = 560 + r * 12, sway = 3 * Math.sin(t * 1.6 + i * 0.4 + r);
            return <path key={i} d={`M${x} ${base} L${x + sway} ${base - 40}`} stroke={crop} strokeWidth={4} strokeLinecap="round" />;
          })}</g>
        ))}
        {/* A wooden fence along the field edge. */}
        <path d="M-300 590 L1600 590 M-300 572 L1600 572" stroke={wood(p)} strokeWidth={5} />
        {Array.from({length: 30}, (_, i) => <rect key={i} x={-300 + i * 70} y={556} width={8} height={44} fill={wood(p)} />)}
      </Layer>
      <Layer cam={cam} depth={1}><Ground y={ground} colour={mix(p.clay, p.honey, 0.35)} lines={mix(p.clay, p.shadow, 0.3)} p={p} /></Layer>
      {children}
    </>
  );
}

export function Fort({p, time, t, cam, children}: SettingProps) {
  const ground = 600;
  const stone = mix(p.stone, p.honey, 0.15), shade = mix(stone, p.shadow, 0.4);
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="fort" /><Clouds p={p} t={t} /></Layer>
      <Layer cam={cam} depth={0.2}><Ridge seed="fort-hills" base={480} height={90} colour={p.mist} sharp /></Layer>
      <Layer cam={cam} depth={0.5}>
        {/* A frontier wall with crenellations, two towers and a gate. */}
        <rect x={-300} y={330} width={1900} height={260} fill={stone} />
        {Array.from({length: 40}, (_, i) => <rect key={i} x={-300 + i * 48} y={306} width={28} height={26} fill={stone} />)}
        {Array.from({length: 7}, (_, r) => <path key={r} d={`M-300 ${360 + r * 34} L1600 ${360 + r * 34}`} stroke={shade} strokeWidth={2} opacity={0.4} />)}
        {[460, 820].map((x) => <g key={x}>
          <rect x={x - 60} y={230} width={120} height={360} fill={stone} />
          <rect x={x + 10} y={230} width={50} height={360} fill={shade} opacity={0.5} />
          {[0, 1, 2].map((i) => <rect key={i} x={x - 60 + i * 44} y={206} width={30} height={26} fill={stone} />)}
          <rect x={x - 8} y={290} width={16} height={34} fill={p.ink} />
        </g>)}
        <path fill={p.ink} d="M570 590 L570 450 Q640 390 710 450 L710 590 Z" />
        <path fill={wood(p)} d="M582 590 L582 455 Q640 404 698 455 L698 590 Z" />
        {/* Banners on the towers. */}
        {[460, 820].map((x, i) => <path key={x} fill={i ? p.deep : p.cloth.red}
          d={`M${x - 12} 120 L${x + 46 + 4 * Math.sin(t * 4 + i)} ${130 + 3 * Math.sin(t * 5)} L${x - 12} 152 Z`} />)}
        {[460, 820].map((x) => <path key={x} d={`M${x - 12} 206 L${x - 12} 116`} stroke={p.ink} strokeWidth={3} />)}
      </Layer>
      <Layer cam={cam} depth={1}><Ground y={ground} colour={mix(p.clay, p.stone, 0.45)} p={p} /></Layer>
      {children}
    </>
  );
}

export function LaunchPad({p, time, t, cam, children}: SettingProps) {
  const ground = 600;
  const steel = mix(p.stone, p.bone, 0.2), red = p.cloth.red;
  return (
    <>
      <Layer cam={cam} depth={0}><Sky p={p} time={time} t={t} id="launch" /><Clouds p={p} t={t} count={3} /></Layer>
      <Layer cam={cam} depth={0.15}>
        <rect x={-300} y={500} width={1900} height={40} fill={mix(p.jade, p.mist, 0.5)} />
      </Layer>
      <Layer cam={cam} depth={0.45}>
        {/* Service tower: a red lattice gantry with walkways, beside the pad. */}
        <rect x={860} y={60} width={90} height={540} fill="none" stroke={red} strokeWidth={8} />
        {Array.from({length: 11}, (_, i) => (
          <g key={i}>
            <path d={`M860 ${60 + i * 49} L950 ${109 + i * 49} M950 ${60 + i * 49} L860 ${109 + i * 49}`} stroke={red} strokeWidth={4} />
            {i % 3 === 0 && <rect x={780} y={60 + i * 49} width={80} height={8} fill={red} />}
          </g>
        ))}
        {/* The concrete pad and flame trench, with distant lights. */}
        <rect x={300} y={540} width={700} height={60} fill={mix(steel, p.shadow, 0.15)} />
        <path fill={p.ink} d="M520 600 L560 560 L740 560 L780 600 Z" opacity={0.8} />
        {[120, 1180].map((x, i) => <g key={x}>
          <path d={`M${x} 600 L${x} 380`} stroke={steel} strokeWidth={6} />
          <circle cx={x} cy={378} r={8} fill={p.cloth.yellow} opacity={0.6 + 0.4 * Math.sin(t * 3 + i)} />
        </g>)}
      </Layer>
      <Layer cam={cam} depth={1}><Ground y={ground} colour={mix(steel, p.bone, 0.3)} p={p} /></Layer>
      {children}
    </>
  );
}

// Registry entries:
//   indoor:  kitchen: {ground: 620, eras: ALL, description: "kitchen with a counter, shelves of pots, a window and a
//            hearth with a steaming pot", Draw: Kitchen}
//   outdoor: fields: {ground: 600, eras: ancient..modern, description: "farm fields of standing crops with a fence
//            and a farmhouse", Draw: Fields}
//            fort: {ground: 600, eras: ["ancient", "medieval"], description: "frontier fort: a stone wall with towers,
//            banners and a gate", Draw: Fort}
//            "launch-pad": {ground: 600, eras: ["modern", "future"], description: "rocket launch pad with a red
//            service tower", Draw: LaunchPad}
