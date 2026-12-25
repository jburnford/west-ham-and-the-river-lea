// House types north of the sewer: cottages, plain and bayed terraces, tall terraces, semi-detached pairs, the double-fronted
// villas of the Woodgrange Estate, and shops. scripts/north_houses.py chooses the type of each house from the five-foot plan.
// Forms follow the council's appraisals of Forest Gate and Woodgrange. Sources: scenes/west-ham-north/SOURCES.md.
export function houseTypes({ kit, materials: m, lite, name }) {
  const { tint, batch, quad, bar, frame, slate, iron, red, trim, glass, dark } = kit,
    tri = (material, a, b, c) => batch.triangle(material, a, b, c);
  const shades = (list) => list.map((c) => tint(m.brick, c)),
    bricks = [
      shades(['#94866d', '#877962', '#a09179']),
      shades(['#b5ab90', '#aaa088', '#bdb299']),
      shades(['#94604c', '#8a5644', '#9d6a55']),
    ],
    curtain = tint(m.window, '#8d938c'),
    doors = ['#3d4a3b', '#4a3329', '#2f3a45', '#5a4632', '#41563f'].map((c) => tint(m.wood, c)),
    paint = ['#3b2f2a', '#2c3a33', '#4a2b28', '#2b3442'].map((c) => tint(m.wood, c)),
    awning = tint(m.wood, '#a9a08a'),
    fence = tint(m.wood, '#94866f'),
    tile = tint(m.roof, '#7c5547'),
    hedge = tint(m.ground, '#4c5a38'),
    green = tint(m.iron, '#3f5247'),
    lead = tint(m.iron, '#7b7f80');

  function house(h, n) {
    const at = frame(h.at, [Math.cos(h.turn), Math.sin(h.turn)], h.y),
      wall = bricks[h.brick][Math.abs(Math.round(h.at[0] / 41) + Math.round(h.at[1] / 67)) % 3],
      dressing = h.trim ? trim : red,
      [w0, w1] = h.u,
      [f, b] = h.v,
      low = h.foot - h.y,
      { eaves, floors, kind } = h,
      villa = kind === 'villa',
      storey = (eaves - 0.35) / floors;
    // The body of the house, less the wing at its side.
    const u0 = w0 + (h.wing?.[0] === 0 ? h.wing[1] : 0),
      u1 = w1 - (h.wing?.[0] === 1 ? h.wing[1] : 0),
      w = u1 - u0,
      mid = (f + b) / 2,
      ridge = eaves + (b - f) * (villa ? 0.33 : 0.3),
      open = h.open.map((o) => o || villa); // a villa stands above the wings at both its sides
    const pane = (material, a0, a1, y0, y1, d, s) => quad(material, at(a0, y0, d + s * 0.04), at(a1, y0, d + s * 0.04), at(a1, y1, d + s * 0.04), at(a0, y1, d + s * 0.04)); // prettier-ignore
    const sash = (a, y, d, s, wide = 0.95, tall = 1.55, dressed = h.trim && s < 0) => {
      if (lite) return pane(glass, a - wide / 2, a + wide / 2, y, y + tall, d, s);
      if (dressed) pane(trim, a - wide / 2 - 0.13, a + wide / 2 + 0.13, y - 0.16, y + tall + 0.2, d, s);
      else if (s < 0) pane(dressing, a - wide / 2 - 0.1, a + wide / 2 + 0.1, y + tall, y + tall + 0.17, d, s);
      pane((n + Math.round(a)) % 3 ? glass : curtain, a - wide / 2, a + wide / 2, y, y + tall, d, s * 2);
      pane(trim, a - wide / 2, a + wide / 2, y + tall * 0.48, y + tall * 0.54, d, s * 3);
    };

    /* Walls and roof */
    quad(wall, at(u0, low, f), at(u1, low, f), at(u1, eaves, f), at(u0, eaves, f));
    quad(wall, at(u0, low, b), at(u1, low, b), at(u1, eaves, b), at(u0, eaves, b));
    const inset = h.hip.map((hip, k) => (hip && open[k] ? Math.min(w * 0.45, (b - f) * 0.42) : 0)),
      r0 = u0 + inset[0],
      r1 = u1 - inset[1],
      o = 0.24,
      e0 = u0 - (inset[0] ? o : 0),
      e1 = u1 + (inset[1] ? o : 0);
    open.forEach((is, k) => {
      // Where another house adjoins, only the top of the wall: its roof may be lower.
      const u = k ? u1 : u0,
        y0 = is ? low : eaves - 2.4;
      quad(wall, at(u, y0, f), at(u, y0, b), at(u, eaves, b), at(u, eaves, f));
      const e = k ? e1 : e0;
      if (inset[k]) tri(slate, at(e, eaves - 0.1, f - o), at(e, eaves - 0.1, b + o), at(k ? r1 : r0, ridge, mid));
      else tri(wall, at(u, eaves, f), at(u, eaves, b), at(u, ridge, mid));
    });
    for (const e of [f - o, b + o]) quad(slate, at(e0, eaves - 0.1, e), at(e1, eaves - 0.1, e), at(r1, ridge, mid), at(r0, ridge, mid)); // prettier-ignore
    if (!lite) {
      if (h.trim || kind === 'shop') at.block(trim, u0, u1, eaves - 0.34, eaves - 0.1, f - 0.2, f);
      if (h.trim && !h.shop) pane(dressing, u0, u1, storey + 0.32, storey + 0.5, f, -1.2);
      if (kind === 'plain' || kind === 'cottage')
        // Party walls stand above the slates of the older rows.
        for (const e of [f - o, b + o]) quad(trim, at(u0 - 0.12, eaves + 0.16, e), at(u0 + 0.12, eaves + 0.16, e), at(u0 + 0.12, ridge + 0.26, mid), at(u0 - 0.12, ridge + 0.26, mid)); // prettier-ignore
    }

    /* Chimneys: at each side of a villa, on the party wall of the rest */
    const back = h.rear ? (h.rear[0] + h.rear[1]) / 2 : n % 2 ? 1 : -1,
      side = back > (u0 + u1) / 2 ? 1 : -1;
    const stack = (a, d, y0, y1, deep) => {
      at.block(wall, a - 0.24, a + 0.24, y0, y1, d - deep, d + deep);
      if (lite) return;
      at.block(dressing, a - 0.3, a + 0.3, y1 - 0.28, y1 - 0.12, d - deep - 0.06, d + deep + 0.06);
      for (const q of [-0.5, 0.5]) at.block(red, a - 0.1, a + 0.1, y1, y1 + 0.42, d + q * deep - 0.1, d + q * deep + 0.1); // prettier-ignore
    };
    if (villa)
      for (const a of [u0 + 0.26, u1 - 0.26]) for (const d of lite ? [mid] : [f + (b - f) * 0.27, b - (b - f) * 0.27]) stack(a, d, eaves - 0.3, ridge + 0.7, 0.5); // prettier-ignore
    else stack(side > 0 ? u1 - 0.24 : u0 + 0.24, mid, inset[side > 0 ? 1 : 0] ? eaves : ridge - 0.9, ridge + 1.15, 0.6);

    /* The service wing: lower, and set back from the front */
    if (h.wing) {
      const [k, wide] = h.wing,
        a0 = k ? u1 : u0 - wide,
        a1 = k ? u1 + wide : u0,
        wf = f + 1.3,
        top = eaves * 0.68;
      for (const d of [wf, b]) quad(wall, at(a0, low, d), at(a1, low, d), at(a1, top, d), at(a0, top, d));
      const out = k ? a1 : a0;
      if (h.open[k]) quad(wall, at(out, low, wf), at(out, low, b), at(out, top, b), at(out, top, wf));
      const wm = (wf + b) / 2,
        peak = top + (b - wf) * 0.26;
      for (const e of [wf - 0.2, b + 0.2]) quad(slate, at(a0, top - 0.08, e), at(a1, top - 0.08, e), at(a1, peak, wm), at(a0, peak, wm)); // prettier-ignore
      if (h.open[k]) tri(wall, at(out, top, wf), at(out, top, b), at(out, peak, wm));
      if (wide > 1.4) sash((a0 + a1) / 2, 0.9, wf, -1, 0.8, 1.3);
      if (wide > 1.4 && !lite) sash((a0 + a1) / 2, 3.1, wf, -1, 0.8, 1.05);
    }

    /* The street front */
    const bays = h.shop ? [] : h.bays.map(([a, z, d]) => [Math.max(a, u0), Math.min(z, u1), Math.max(d, f - 1.2)]).filter(([a, z]) => z - a > 1.1), // prettier-ignore
      gaps = [];
    let from = u0;
    for (const [a, z] of bays) {
      gaps.push([from, a]);
      from = z;
    }
    gaps.push([from, u1]);
    const wide = gaps.reduce((p, q) => (q[1] - q[0] > p[1] - p[0] ? q : p));
    let door;
    if (villa) door = (u0 + u1) / 2;
    else if (bays.length)
      door = wide[0] === u0 ? Math.min(u0 + 0.8, (wide[0] + wide[1]) / 2) : wide[1] === u1 ? Math.max(u1 - 0.8, (wide[0] + wide[1]) / 2) : (wide[0] + wide[1]) / 2; // prettier-ignore
    else door = side > 0 ? u0 + 0.8 : u1 - 0.8;
    if (h.shop) {
      const p = paint[(n + Math.round(h.at[0] / 9)) % 4];
      pane(p, u0 + 0.05, u1 - 0.05, 0, 3.2, f, -2);
      pane(glass, u0 + 0.35, u1 - 1.4, 0.75, 2.45, f, -3);
      pane(doors[n % 5], u1 - 1.2, u1 - 0.35, 0.05, 2.3, f, -3);
      if (!lite) pane(trim, u0 + 0.2, u1 - 0.2, 2.66, 3.05, f, -3);
      if (n % 4) quad(awning, at(u0 + 0.2, 2.6, f - 0.1), at(u1 - 0.2, 2.6, f - 0.1), at(u1 - 0.2, 2.05, f - 1.6), at(u0 + 0.2, 2.05, f - 1.6)); // prettier-ignore
    } else {
      if (h.trim && !lite) pane(trim, door - 0.66, door + 0.66, 0, 2.86, f, -1);
      pane(doors[n % 5], door - 0.45, door + 0.45, 0.1, 2.15, f, -2);
      pane(glass, door - 0.45, door + 0.45, 2.22, 2.66, f, -2);
      if (!h.trim && !lite) pane(red, door - 0.55, door + 0.55, 2.7, 2.88, f, -1);
      for (const [a, z, d] of bays) bay(a, z, d);
      // Ground-floor rooms without a bay.
      const rooms = villa ? [(u0 + door) / 2 - 0.15, (u1 + door) / 2 + 0.15] : bays.length ? [] : [(u0 + u1) / 2 + (door < (u0 + u1) / 2 ? 1 : -1) * w * 0.2]; // prettier-ignore
      for (const a of rooms) if (!bays.some(([p, q]) => a > p - 0.4 && a < q + 0.4)) sash(a, 0.9, f, -1, villa ? 1.35 : 1); // prettier-ignore
    }
    const count = villa || w > 7.4 ? 3 : w > 4.2 ? 2 : 1;
    for (let k = 1; k < floors; k++)
      for (let i = 0; i < count; i++) {
        const a = villa ? [(u0 + door) / 2 - 0.15, door, (u1 + door) / 2 + 0.15][i] : u0 + ((i + 0.5) * w) / count;
        if (k === 1 && h.bayFloors > 1 && bays.some(([p, q]) => a > p - 0.5 && a < q + 0.5)) continue;
        sash(a, k * storey + 0.82, f, -1, kind === 'cottage' ? 0.8 : 0.95, Math.min(1.6, storey - 1.25));
      }
    if (!lite || floors < 3) sash((u0 + u1) / 2 - side * w * 0.22, storey + 0.75, b, 1, 0.85, 1.4);

    function bay(a, z, front) {
      const cant = Math.min(0.5, (z - a) * 0.24),
        plan = [[a, f], [a + cant, front], [z - cant, front], [z, f]], // prettier-ignore
        top = h.bayFloors > 1 ? 2 * storey + 0.1 : 2.95;
      for (let i = 0; i < 3; i++) {
        const [[pa, pd], [qa, qd]] = [plan[i], plan[i + 1]];
        quad(wall, at(pa, low, pd), at(qa, low, qd), at(qa, top, qd), at(pa, top, pd));
        const mix = (t, y, s) => at(pa + (qa - pa) * t, y, pd + (qd - pd) * t - s);
        if (i !== 1 && lite) continue;
        for (let k = 0; k < h.bayFloors; k++) {
          const y = k * storey + 0.85,
            to = Math.min(y + 1.7, (k + 1) * storey - 0.3);
          if (!lite) quad(dressing, mix(0.04, y - 0.12, 0.03), mix(0.96, y - 0.12, 0.03), mix(0.96, to + 0.2, 0.03), mix(0.04, to + 0.2, 0.03)); // prettier-ignore
          quad(glass, mix(0.13, y, 0.06), mix(0.87, y, 0.06), mix(0.87, to, 0.06), mix(0.13, to, 0.06));
        }
      }
      const e = 0.18,
        up = h.gablet ? 0 : 0.65,
        lid = [[a - e, f], [a + cant - e, front - e], [z - cant + e, front - e], [z + e, f]], // prettier-ignore
        roof = h.bayFloors > 1 && n % 2 ? lead : slate;
      if (h.gablet) {
        // A small gable of its own over a two-storey bay, running back into the roof.
        const c = (a + z) / 2,
          peak = Math.min(ridge - 0.2, top + (z - a) * 0.52),
          deep = Math.min(mid, f + ((peak - eaves) / (ridge - eaves)) * (mid - f));
        quad(wall, at(a + cant, top - 0.02, front), at(z - cant, top - 0.02, front), at(z, top, f), at(a, top, f));
        tri(tile, at(a, top, front + 0.02), at(z, top, front + 0.02), at(c, peak, front + 0.02));
        for (const [p, s] of [[a, -e], [z, e]]) quad(slate, at(p + s, top - 0.14, front - 0.2), at(c, peak + 0.04, front - 0.2), at(c, peak + 0.04, deep), at(p + s, top - 0.14, f + 0.4)); // prettier-ignore
        return;
      }
      const cap = [[a + 0.5, f], [z - 0.5, f]]; // prettier-ignore
      quad(roof, at(lid[1][0], top, lid[1][1]), at(lid[2][0], top, lid[2][1]), at(cap[1][0], top + up, f), at(cap[0][0], top + up, f)); // prettier-ignore
      tri(roof, at(lid[0][0], top, f), at(lid[1][0], top, lid[1][1]), at(cap[0][0], top + up, f));
      tri(roof, at(lid[2][0], top, lid[2][1]), at(lid[3][0], top, f), at(cap[1][0], top + up, f));
    }

    /* Porch or glazed veranda */
    if (h.porch === 'veranda') {
      const d = f - Math.max(1.6, ...bays.map((q) => f - q[2] + 0.35)),
        p0 = u0 + 0.15,
        p1 = u1 - 0.15;
      quad(lead, at(p0, 2.62, d), at(p1, 2.62, d), at(p1, 3.08, f), at(p0, 3.08, f));
      if (!lite) {
        quad(trim, at(p0, 2.36, d), at(p1, 2.36, d), at(p1, 2.62, d), at(p0, 2.62, d));
        for (let k = 0; k < 5; k++) {
          const a = p0 + (k * (p1 - p0)) / 4;
          bar(green, at(a, low, d), at(a, 2.5, d), 0.045);
        }
      }
    } else if (h.porch && !h.shop && !lite) {
      at.block(trim, door - 0.85, door + 0.85, 2.76, 2.98, f - 0.95, f);
      if (kind === 'semi' || villa) {
        for (const a of [door - 0.72, door + 0.72]) bar(trim, at(a, low, f - 0.8), at(a, 2.76, f - 0.8), 0.1);
        at.block(trim, door - 0.8, door + 0.8, low, 0.02, f - 1.3, f);
      }
    }

    /* Back addition and yard */
    if (h.rear) {
      const [a0, a1, end] = h.rear,
        tall = (a1 - a0) * (end - b) > 9 ? eaves * (floors > 2 ? 0.66 : 0.83) : 2.5,
        s = side > 0 ? [a0, a1] : [a1, a0]; // open side first, then the party side
      quad(wall, at(a0, low, end), at(a1, low, end), at(a1, tall, end), at(a0, tall, end));
      for (const u of [a0, a1]) quad(wall, at(u, low, b), at(u, low, end), at(u, tall, end), at(u, tall, b));
      tri(wall, at(s[0], tall, end), at(s[1], tall, end), at(s[1], tall + 0.8, end));
      quad(slate, at(s[0], tall - 0.05, b), at(s[0], tall - 0.05, end + 0.1), at(s[1], tall + 0.85, end + 0.1), at(s[1], tall + 0.85, b)); // prettier-ignore
      if (!lite && a1 - a0 > 1.5) sash((a0 + a1) / 2, tall > 4 ? 3.1 : 1, end, 1, 0.75, 1.2);
    }
    if (h.yard > 1.5 && !lite) {
      const run = (a0, d0, a1, d1) => quad(fence, at(a0, low, d0), at(a1, low, d1), at(a1, 1.55, d1), at(a0, 1.55, d0));
      run(w0, b + 0.05, w0, b + h.yard);
      if (h.open[1]) run(w1, b + 0.05, w1, b + h.yard);
      run(w0, b + h.yard, w1, b + h.yard);
    }

    /* The front garden: a dwarf wall and rails, and a hedge behind them where the garden is deep */
    const d = f - h.forecourt,
      clear = Math.min(f, ...bays.map((q) => q[2]));
    if (h.forecourt && d < clear - 0.25) {
      const deep = h.forecourt > 2.6,
        gate = door + 0.55 < w1 ? [door - 0.5, door + 0.5] : [w1 - 1, w1];
      for (const [a, z] of [
        [w0, gate[0]],
        [gate[1], w1],
      ]) {
        // prettier-ignore
        if (z - a < 0.25) continue;
        if (lite) {
          if (deep) at.block(hedge, a, z, low, 1.05, d + 0.15, d + 0.6);
          else quad(wall, at(a, low, d), at(z, low, d), at(z, 0.5, d), at(a, 0.5, d));
          continue;
        }
        at.block(wall, a, z, low, 0.45, d - 0.11, d + 0.11);
        bar(iron, at(a, 0.92, d), at(z, 0.92, d), 0.025);
        for (let k = a + 0.12; k < z; k += deep ? 0.6 : 0.36) quad(iron, at(k, 0.45, d), at(k + 0.035, 0.45, d), at(k + 0.035, 1.02, d), at(k, 1.02, d)); // prettier-ignore
        if (deep) at.block(hedge, a, z, low, 1.12 + (n % 3) * 0.12, d + 0.2, d + 0.75);
      }
      if (!lite) {
        for (const a of gate) at.block(dressing, a - 0.17, a + 0.17, low, 1.15, d - 0.17, d + 0.17);
        for (const u of h.open[1] ? [w0, w1] : [w0])
          if (deep) at.block(hedge, u - 0.2, u + 0.2, low, 0.95, d + 0.6, f - 0.3);
          else quad(wall, at(u, low, d), at(u, low, f), at(u, 0.75, f), at(u, 0.75, d));
      }
    }
  }

  /* ---------- Towers, spires and turrets ---------- */
  const facing = {
    stone: tint(m.stone, '#8f8b7e'),
    flint: tint(m.stone, '#6f6e6a'),
    pale: tint(m.stone, '#b9b19c'),
    brick: bricks[0][0],
    redbrick: bricks[2][0],
  };
  function tower({ kind, at: [x, z], side, height: H, spire, material, turn, y }) {
    const at = frame([x, z], [Math.cos(turn), Math.sin(turn)], y),
      wall = facing[material],
      cap = ['pale', 'stone'].includes(material) && kind !== 'dome' ? facing.pale : slate,
      r = side / 2;
    const round = (k, sides, q, h) => { const a = ((k + 0.5) / sides) * Math.PI * 2; return at(Math.cos(a) * q, h, Math.sin(a) * q); }; // prettier-ignore
    const prism = (mat, sides, q0, h0, q1, h1) => {
      for (let k = 0; k < sides; k++) quad(mat, round(k, sides, q0, h0), round(k + 1, sides, q0, h0), round(k + 1, sides, q1, h1), round(k, sides, q1, h1)); // prettier-ignore
    };
    const cone = (mat, sides, q, h0, h1) => { for (let k = 0; k < sides; k++) tri(mat, round(k, sides, q, h0), round(k + 1, sides, q, h0), at(0, h1, 0)); }; // prettier-ignore
    // The same opening in all four faces: a tall slot with a pointed head.
    const opening = (c, wide, h0, h1, mat = dark) => {
      for (const s of [-1, 1])
        for (const f of [(a, h) => at(a, h, s * (r + 0.05)), (a, h) => at(s * (r + 0.05), h, a)]) {
          quad(mat, f(c - wide / 2, h0), f(c + wide / 2, h0), f(c + wide / 2, h1), f(c - wide / 2, h1));
          tri(mat, f(c - wide / 2, h1), f(c + wide / 2, h1), f(c, h1 + wide * 0.8));
        }
    };
    const band = (h, out = 0.18, deep = 0.35) => at.block(trim, -r - out, r + out, h, h + deep, -r - out, r + out);
    if (kind === 'lantern') {
      prism(wall, 8, r * 1.08, -0.5, r * 1.08, H - 3);
      prism(trim, 8, r * 1.2, H - 3.2, r * 1.2, H - 2.9);
      prism(dark, 8, r * 0.86, H - 3, r * 0.86, H);
      for (let k = 0; k < 8; k++) bar(wall, round(k, 8, r, H - 3), round(k, 8, r, H), 0.14);
      return cone(slate, 8, r * 1.25, H, H + spire);
    }
    if (kind === 'cone') {
      prism(wall, 14, r, -0.5, r, H);
      for (const h of [4.2, 7.6, 11]) prism(trim, 14, r + 0.12, h, r + 0.12, h + 0.3);
      for (let k = 0; k < 14; k += 2) for (const h of [5, 8.4, 11.8]) quad(glass, round(k + 0.15, 14, r + 0.05, h), round(k + 0.85, 14, r + 0.05, h), round(k + 0.85, 14, r + 0.05, h + 1.9), round(k + 0.15, 14, r + 0.05, h + 1.9)); // prettier-ignore
      return cone(slate, 14, r + 0.35, H, H + spire);
    }
    if (kind === 'bellcote') {
      at.block(wall, -r * 0.45, r * 0.45, H - spire * 1.6, H + 1.6, -r, r);
      for (const s of [-1, 1]) for (const d of side > 2 ? [-r / 2, r / 2] : [0]) quad(dark, at(s * (r * 0.45 + 0.04), H - 0.6, d - r * 0.28), at(s * (r * 0.45 + 0.04), H - 0.6, d + r * 0.28), at(s * (r * 0.45 + 0.04), H + 1.2, d + r * 0.28), at(s * (r * 0.45 + 0.04), H + 1.2, d - r * 0.28)); // prettier-ignore
      for (const s of [-1, 1]) quad(trim, at(-r * 0.55, H + 1.5, s * (r + 0.15)), at(r * 0.55, H + 1.5, s * (r + 0.15)), at(r * 0.55, H + spire + 1, 0), at(-r * 0.55, H + spire + 1, 0)); // prettier-ignore
      for (const a of [-r * 0.45, r * 0.45])
        tri(wall, at(a, H + 1.6, -r), at(a, H + 1.6, r), at(a, H + spire + 0.95, 0));
      return;
    }
    at.block(wall, -r, r, -0.5, H, -r, r);
    if (!lite && kind !== 'striped') for (const h of [H * 0.36, H * 0.66]) band(h);
    if (H > 11 && kind !== 'striped') for (const c of side > 5 ? [-r * 0.42, r * 0.42] : [0]) opening(c, side > 5 ? r * 0.42 : r * 0.7, H * 0.7, H * 0.86); // prettier-ignore
    if (kind === 'dome') {
      // The clock stage, then an octagon and dome with a cupola and vane.
      band(H - 0.3, 0.4, 0.5);
      const drum = spire * 0.25;
      prism(wall, 8, r * 0.95, H, r * 0.95, H + drum);
      let q = r * 1.02,
        h = H + drum;
      for (let k = 1; k <= 4; k++) {
        const a = (k / 4) * Math.PI * 0.46,
          q1 = r * 1.02 * Math.cos(a),
          h1 = H + drum + spire * 0.42 * Math.sin(a);
        prism(lead, 12, q, h, q1, h1);
        [q, h] = [q1, h1];
      }
      prism(trim, 8, r * 0.24, h - 0.1, r * 0.24, h + spire * 0.17);
      cone(lead, 8, r * 0.32, h + spire * 0.17, H + spire);
      bar(iron, at(0, H + spire, 0), at(0, H + spire + 1.2, 0), 0.05);
    } else if (kind === 'battlements') {
      for (const s of [-1, 1])
        for (let k = 0; k < 4; k++) {
          const a = -r + ((k + 0.25) * side) / 4;
          at.block(wall, a, a + side / 8, H, H + spire, s > 0 ? r - 0.4 : -r, s > 0 ? r : -r + 0.4);
          at.block(wall, s > 0 ? r - 0.4 : -r, s > 0 ? r : -r + 0.4, H, H + spire, a, a + side / 8);
        }
      quad(lead, at(-r, H, -r), at(r, H, -r), at(r, H, r), at(-r, H, r));
    } else if (kind === 'striped') {
      // Emmanuel's broach spire: tiles in two colours.
      const rows = 7;
      for (let k = 0; k < rows; k++) {
        const q = (i) => r * 1.12 * (1 - i / rows);
        prism(
          k % 2 ? tile : slate,
          8,
          q(k),
          H + (k * spire) / rows,
          Math.max(0.01, q(k + 1)),
          H + ((k + 1) * spire) / rows
        );
      }
    } else if (kind === 'spire' || kind === 'pinnacled') {
      band(H - 0.25, 0.25, 0.4);
      cone(cap, 8, r * 1.04, H, H + spire);
      const tall = kind === 'pinnacled' ? Math.min(6, spire * 0.6) : 2.2;
      for (const a of [-r + 0.35, r - 0.35])
        for (const d of [-r + 0.35, r - 0.35]) {
          at.block(wall, a - 0.35, a + 0.35, H, H + tall * 0.5, d - 0.35, d + 0.35);
          const c = [[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]].map(([p, q]) => at(a + p, H + tall * 0.5, d + q)); // prettier-ignore
          c.forEach((p, i) => tri(cap, p, c[(i + 1) % 4], at(a, H + tall, d)));
        }
      bar(iron, at(0, H + spire, 0), at(0, H + spire + 1, 0), 0.05);
    } else {
      // A low tower or pavilion roof.
      const e = r + 0.35,
        c = [[-e, -e], [e, -e], [e, e], [-e, e]].map(([a, d]) => at(a, H, d)); // prettier-ignore
      c.forEach((p, i) => tri(slate, p, c[(i + 1) % 4], at(0, H + spire, 0)));
    }
  }
  return { house, tower, label: `${name} — houses` };
}
