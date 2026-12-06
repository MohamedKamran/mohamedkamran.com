// Measured normalized extents [left, right, top, bottom] in units of scale (at refScale = 100),
// including handwritten equations & callouts, used to fit artwork and labels within the viewport.
const SKETCH_BOUNDS = {
  transformer: { left: -1.14, right: 1.08, top: -0.84, bottom: 0.86 },
  robot:       { left: -0.90, right: 1.56, top: -0.58, bottom: 0.98 },
  polar:       { left: -1.24, right: 1.06, top: -1.00, bottom: 0.98 },
  quadropic:   { left: -1.34, right: 2.14, top: -1.28, bottom: 1.50 },
  blackhole:   { left: -1.32, right: 1.12, top: -0.88, bottom: 1.08 },
  brain:       { left: -1.16, right: 1.26, top: -1.22, bottom: 1.02 },
};

const SKETCH_ORDER = ["transformer", "robot", "polar", "quadropic", "blackhole", "brain"];
const MARGIN_NOTES = [
  { text: "∇·E = ρ/ε₀",       size: 20, tilt: -0.08, opts: {} },
  { text: "repeats -> fold?", size: 20, tilt: -0.05, opts: { circle: true } },
  { text: "Σ pᵢ log pᵢ",      size: 20, tilt: 0.06,  opts: {} },
  { text: "check units!",     size: 18, tilt: -0.04, opts: { underline: true } },
  { text: "λ = h / p",        size: 19, tilt: -0.07, opts: {} },
];

// mode "flow" (long reading pages): instead of spreading six sketches over the
// whole page, keep cycling through them, alternating sides, about one per screen.
function layoutScratchpad(vw, vh, maxScroll, mode = "") {
  const mobile = vw < 760;
  const wide = vw >= 1120;
  const baseScale = Math.max(92, Math.min(142, vw * 0.102));
  const alpha = mobile ? 0.15 : wide ? 0.19 : 0.17;
  const layoutHeight = Math.max(vh + maxScroll, mobile ? 1160 : 1040);

  function placeSketch(name, desiredX, desiredY, depth, scale, zoom, opacity, pad) {
    const { left, right, top, bottom } = SKETCH_BOUNDS[name];
    const availableWidth = Math.max(0, vw - pad * 2);
    const fitZoom = Math.min(zoom, availableWidth / ((right - left) * scale));
    const size = scale * fitZoom;
    const minX = pad - left * size;
    const maxX = vw - pad - right * size;
    const minY = pad - top * size;
    const maxY = vh - pad - bottom * size + maxScroll * depth;
    const x = Math.max(minX, Math.min(maxX, desiredX));
    const y = minY >= maxY ? (minY + maxY) / 2 : Math.max(minY, Math.min(maxY, desiredY));

    // Allow room for tilt, fixed-size labels, and the ink around the model.
    const bleed = size * 0.5 + 48;
    return {
      name, x, y, depth, scale, zoom: fitZoom, opacity,
      left: left * size - bleed,
      right: right * size + bleed,
      top: top * size - bleed,
      bottom: bottom * size + bleed,
    };
  }

  if (mode === "flow" && maxScroll > vh * 2.5) {
    return layoutFlow();
  }

  function layoutFlow() {
    const pad = mobile ? 12 : wide ? 18 : 16;
    const zoom = mobile ? Math.max(0.76, Math.min(1.08, vw / 440)) : wide ? 1 : Math.max(0.84, Math.min(1.02, vw / 980));
    const scale = mobile ? 100 : baseScale;
    // On phones the sketches sit behind the text, so keep them lighter there.
    const flowAlpha = mobile ? alpha * 0.85 : alpha;
    const gap = Math.max(560, vh * (mobile ? 0.95 : 0.8)); // scroll distance between sketches
    const top = mobile ? Math.max(106, Math.min(138, vh * 0.15)) : 165;
    const sideX = (right) => mobile ? vw * (right ? 0.70 : 0.32)
      : wide ? (right ? vw - baseScale * 1.18 : baseScale * 1.1)
      : vw * (right ? 0.84 : 0.16);

    const items = [];
    for (let i = 0, s = 0; s <= maxScroll + vh * 0.25; i++, s = i * gap) {
      const right = i % 2 === 0;
      const depth = mobile ? 0.92 : right ? 0.78 : 0.84;
      const size = (mobile ? 0.94 : 1) + ((i * 7) % 5 - 2) * 0.03; // small variety as they repeat
      items.push(placeSketch(SKETCH_ORDER[i % SKETCH_ORDER.length], sideX(right), top + s * depth,
        depth, scale * size, zoom, flowAlpha * (1 + ((i * 3) % 4) * 0.03), pad));
    }

    const notes = [];
    if (vw >= 960) {
      for (let j = 0, s = gap * 0.5; s <= maxScroll + vh * 0.25; j++, s += gap * 2) {
        const right = j % 2 === 1; // opposite the sketch that just passed
        notes.push({ ...MARGIN_NOTES[j % MARGIN_NOTES.length], x: vw * (right ? 0.87 : 0.08), y: 120 + s * 0.5 + vh * 0.35, depth: 0.5 });
      }
    }
    return { items, notes, noteOpacity: flowAlpha * 0.62, mobile };
  }

  let items;
  if (mobile) {
    // Alternate sides down the page and keep parallax close to the scroll speed.
    const pad = 12;
    const zoom = Math.max(0.76, Math.min(1.08, vw / 440));
    const ref = 100;
    const topY = Math.max(106, Math.min(138, vh * 0.15));
    const botY = Math.max(topY + 860, layoutHeight - 108);
    const yAt = (f) => topY + (botY - topY) * f;

    items = [
      placeSketch("transformer", vw * 0.72, yAt(0.00), 0.90, ref, zoom * 0.96, alpha * 1.08, pad),
      placeSketch("quadropic", vw * 0.34, yAt(0.20), 0.92, ref, zoom * 0.92, alpha * 1.12, pad),
      placeSketch("robot", vw * 0.68, yAt(0.40), 0.92, ref, zoom * 0.94, alpha * 1.04, pad),
      placeSketch("brain", vw * 0.52, yAt(0.60), 0.92, ref, zoom * 1.02, alpha * 1.14, pad),
      placeSketch("blackhole", vw * 0.70, yAt(0.81), 0.92, ref, zoom * 0.96, alpha * 1.08, pad),
      placeSketch("polar", vw * 0.30, yAt(1.00), 0.90, ref, zoom * 0.92, alpha * 1.02, pad),
    ];
  } else if (!wide) {
    // Alternate between margins on tablet.
    const pad = 16;
    const zoom = Math.max(0.84, Math.min(1.02, vw / 980));
    const ySpan = layoutHeight - 140;
    items = [
      placeSketch("transformer", vw * 0.84, 150,          0.78, baseScale * 1.02, zoom, alpha * 1.06, pad),
      placeSketch("robot", vw * 0.16, ySpan * 0.24, 0.84, baseScale * 0.92, zoom, alpha * 1.00, pad),
      placeSketch("polar", vw * 0.86, ySpan * 0.46, 0.78, baseScale * 1.08, zoom, alpha * 1.00, pad),
      placeSketch("quadropic", vw * 0.16, ySpan * 0.54, 0.84, baseScale * 0.94, zoom, alpha * 1.08, pad),
      placeSketch("blackhole", vw * 0.84, ySpan * 0.78, 0.80, baseScale * 0.96, zoom, alpha * 1.04, pad),
      placeSketch("brain", vw * 0.18, ySpan * 0.88, 0.84, baseScale * 0.98, zoom, alpha * 1.12, pad),
    ];
  } else {
    // Arrange the artwork in three rows in the outer margins.
    const pad = 18;
    const leftMarginW = Math.max(180, (vw - 920) * 0.5);
    const brainZoom = Math.min(1, Math.max(0.82, (leftMarginW + 70) / 280));
    const colTop = 165;
    const colBot = vh - 135 + maxScroll * 0.84;
    const colMid = (colTop + colBot) * 0.5;
    items = [
      placeSketch("transformer", vw - baseScale * 1.18, colTop,        0.74, baseScale * 1.16, 1,         alpha * 1.08, pad),
      placeSketch("robot", baseScale * 1.08,      colTop + 40,   0.82, baseScale * 0.92, 1,         alpha * 1.04, pad),
      placeSketch("polar", vw - baseScale * 0.78, colMid,        0.76, baseScale * 1.24, 1,         alpha * 1.00, pad),
      placeSketch("quadropic", baseScale * 1.12,      colMid - 10,   0.82, baseScale * 0.98, 1,         alpha * 1.08, pad),
      placeSketch("blackhole", vw - baseScale * 1.20, colBot,        0.80, baseScale * 1.02, 1,         alpha * 1.04, pad),
      placeSketch("brain", baseScale * 1.12,      colBot,        0.84, baseScale * 1.02, brainZoom, alpha * 1.14, pad),
    ];
  }

  // A short flow page (e.g. the writing list) has no room for the middle row.
  if (mode === "flow" && !mobile && maxScroll < vh * 0.6) {
    items = items.filter((item) => item.name !== "polar" && item.name !== "quadropic");
  }

  const notes = vw < 960 ? [] : [
    { x: vw * 0.08, y: 110,      depth: 0.45, text: "∇·E = ρ/ε₀",       size: 20, tilt: -0.08, opts: {} },
    { x: vw * 0.06, y: 140,      depth: 0.45, text: "check units!",     size: 18, tilt: -0.04, opts: { underline: true } },
    { x: vw * 0.88, y: layoutHeight * 0.31, depth: 0.52, text: "Σ pᵢ log pᵢ",      size: 20, tilt: 0.06,  opts: {} },
    { x: vw * 0.10, y: layoutHeight * 0.41, depth: 0.50, text: "repeats -> fold?", size: 20, tilt: -0.05, opts: { circle: true } },
    { x: vw * 0.85, y: layoutHeight * 0.62, depth: 0.56, text: "λ = h / p",        size: 19, tilt: -0.07, opts: {} },
  ];

  return { items, notes, noteOpacity: alpha * 0.62, mobile };
}
