const SKETCH_FOCAL_LENGTH = 4.4;

function rotatePitchFirst(rx, ry, rz) {
  const cosX = Math.cos(rx), sinX = Math.sin(rx);
  const cosY = Math.cos(ry), sinY = Math.sin(ry);
  const cosZ = Math.cos(rz), sinZ = Math.sin(rz);

  return ([x, y, z]) => {
    const y1 = y * cosX - z * sinX;
    const z1 = y * sinX + z * cosX;
    const x2 = x * cosY + z1 * sinY;
    return [x2 * cosZ - y1 * sinZ, x2 * sinZ + y1 * cosZ, -x * sinY + z1 * cosY];
  };
}

function rotateYawFirst(rx, ry, rz = 0) {
  const cosX = Math.cos(rx), sinX = Math.sin(rx);
  const cosY = Math.cos(ry), sinY = Math.sin(ry);
  const cosZ = Math.cos(rz), sinZ = Math.sin(rz);

  return ([x, y, z]) => {
    const x1 = x * cosY + z * sinY;
    const z1 = -x * sinY + z * cosY;
    const y2 = y * cosX - z1 * sinX;
    return [x1 * cosZ - y2 * sinZ, x1 * sinZ + y2 * cosZ, y * sinX + z1 * cosX];
  };
}

function createProjector(rotate, scale, cx, cy) {
  return (point) => {
    const [x, y, z] = rotate(point);
    const p = SKETCH_FOCAL_LENGTH / (SKETCH_FOCAL_LENGTH + z);
    return { x: cx + x * scale * p, y: cy + y * scale * p, z, p };
  };
}

function createScratchpadDrawings(initialCtx, ink) {
  let ctx = initialCtx;
  const {
    inkStyle, penLine, penPath, penArrow, handText, drawPenTestCoil,
    smoothStroke, roughSeg, smoothArrowHead,
  } = ink;

  // =========================================================================
  // 1. 3D TRANSFORMER & MULTI-HEAD CAUSAL ATTENTION (opening top-right)
  //    Hand-sketched 3D Q/K/V projection slabs, stacked multi-head causal
  //    attention tensor (with ballpoint-shaded weights & -∞ upper mask),
  //    token-to-token attention arcs, and residual skip loop — baked jitter.
  // =========================================================================
  let transformerModel;

  function buildTransformerModel() {
    const rand = mulberry32(505);
    const roughJ = () => ({
      bow: rand() - 0.5, o0: rand() - 0.3, o1: rand() - 0.3,
      dx: rand() - 0.5, dy: rand() - 0.5, twice: rand() < 0.55,
    });

    // Baked jitter for the 3 Q/K/V 3D slabs (each has 4 front edges + 4 back/bevel + 4 internal row lines).
    const slabs = [
      { label: "V", z:  0.26, blue: false, alpha: 0.68 },
      { label: "K", z: -0.04, blue: false, alpha: 0.82 },
      { label: "Q", z: -0.34, blue: true,  alpha: 1.12 },
    ].map((s) => ({
      ...s,
      edges: Array.from({ length: 10 }, roughJ),
      rows: Array.from({ length: 4 }, roughJ),
      bevelHatches: Array.from({ length: 5 }, (_, i) => ({
        f: (i + 0.5) / 5 + (rand() - 0.5) * 0.06,
        j: roughJ(),
      })),
    }));

    // 5x5 causal attention weights (rows sum to 1; upper triangle masked to -∞).
    const n = 5;
    const weights = [
      [1.00, 0.00, 0.00, 0.00, 0.00],
      [0.34, 0.66, 0.00, 0.00, 0.00],
      [0.58, 0.12, 0.30, 0.00, 0.00],
      [0.18, 0.48, 0.10, 0.24, 0.00],
      [0.42, 0.08, 0.32, 0.06, 0.12],
    ];

    // Multi-head stack: back-to-front (h3, h2, h1).
    const heads = [
      { label: "h₃", z:  0.24, ox: 0.12, oy: -0.10, alpha: 0.36, front: false },
      { label: "h₂", z:  0.06, ox: 0.06, oy: -0.05, alpha: 0.58, front: false },
      { label: "h₁", z: -0.12, ox: 0.00, oy:  0.00, alpha: 1.18, front: true  },
    ].map((h) => ({
      ...h,
      frame: Array.from({ length: 4 }, roughJ),
      gridV: Array.from({ length: n - 1 }, roughJ),
      gridH: Array.from({ length: n - 1 }, roughJ),
    }));

    // Baked diagonal ballpoint scribble strokes inside each causal cell (density scales with weight).
    const cellHatches = [];
    const maskSlashes = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (c > r) {
          maskSlashes.push({ r, c, j: roughJ() });
        } else {
          const w = weights[r][c];
          const count = w > 0.55 ? 5 : w > 0.30 ? 4 : w > 0.15 ? 3 : 2;
          const strokes = [];
          for (let k = 0; k < count; k++) {
            const t0 = (k + 0.45) / (count + 0.1) + (rand() - 0.5) * 0.08;
            strokes.push({ t0: Math.max(0.08, Math.min(0.92, t0)), j: roughJ() });
          }
          cellHatches.push({ r, c, w, strokes });
        }
      }
    }

    // Helper: bake a hand-wobbled 3D curved arc from control points.
    function wobbledCurve(p0, pc, p1, steps = 14, wob = 0.012) {
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, u = 1 - t;
        const x = u * u * p0[0] + 2 * u * t * pc[0] + t * t * p1[0];
        const y = u * u * p0[1] + 2 * u * t * pc[1] + t * t * p1[1];
        const z = u * u * p0[2] + 2 * u * t * pc[2] + t * t * p1[2];
        const edgeFade = Math.sin(t * Math.PI);
        pts.push([
          x + (rand() - 0.5) * wob * edgeFade,
          y + (rand() - 0.5) * wob * edgeFade,
          z + (rand() - 0.5) * wob * edgeFade,
        ]);
      }
      return pts;
    }

    // Token-to-token self-attention arcs above the front head (col indices 0..4).
    const gx0 = -0.02, gy0 = -0.40, gSize = 0.82;
    const cell = gSize / n;
    const tokX = (col) => gx0 + (col + 0.5) * cell;
    const tokY = gy0 - 0.07;
    const tokZ = -0.12;
    const attnArcs = [
      { from: 4, to: 0, h: 0.25, w: 0.95 },
      { from: 4, to: 2, h: 0.17, w: 0.72 },
      { from: 3, to: 1, h: 0.15, w: 0.62 },
      { from: 2, to: 0, h: 0.14, w: 0.54 },
      { from: 1, to: 0, h: 0.09, w: 0.42 },
    ].map((a) => ({
      w: a.w,
      pts: wobbledCurve(
        [tokX(a.from), tokY, tokZ],
        [(tokX(a.from) + tokX(a.to)) * 0.5, tokY - a.h, tokZ - 0.04],
        [tokX(a.to), tokY, tokZ],
        14, 0.011
      ),
    }));

    // Routing curves: Q & K -> dot-product node -> h1, V -> output, residual skip underneath.
    const routeQ = wobbledCurve([-0.46, -0.22, -0.34], [-0.28, -0.26, -0.22], [-0.15, -0.14, -0.12], 12, 0.012);
    const routeK = wobbledCurve([-0.46, -0.04, -0.04], [-0.30, -0.06, -0.08], [-0.15, -0.11, -0.12], 12, 0.012);
    const routeDotToM = wobbledCurve([-0.10, -0.12, -0.12], [-0.06, -0.12, -0.12], [-0.02, -0.12, -0.12], 6, 0.006);
    const routeV = wobbledCurve([-0.46,  0.14,  0.26], [-0.20,  0.46,  0.14], [ 0.46,  0.48, -0.08], 16, 0.014);
    const routeSkip = wobbledCurve([-0.76, 0.28, -0.16], [-0.12, 0.78, 0.02], [0.68, 0.56, -0.08], 18, 0.015);
    const routeOut = wobbledCurve([0.56, 0.44, -0.12], [0.64, 0.49, -0.10], [0.68, 0.53, -0.08], 8, 0.008);

    // Hand-drawn imperfect circles for dot-product (·) and residual add (+) nodes.
    function makeNodeRing(steps = 16) {
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2.08;
        const r = 1 + (rand() - 0.5) * 0.14;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return pts;
    }
    const dotRing = makeNodeRing();
    const addRing = makeNodeRing();

    return {
      n, gx0, gy0, gSize, cell, tokY, tokZ,
      slabs, heads, cellHatches, maskSlashes, attnArcs,
      routeQ, routeK, routeDotToM, routeV, routeSkip, routeOut,
      dotRing, addRing,
    };
  }

  function drawTransformer(cx, cy, scale, t, mx, my, baseAlpha) {
    const T = transformerModel ??= buildTransformerModel();
    const rand = mulberry32(505);
    const rx = 0.34 + my * 0.13 + Math.cos(t * 0.23) * 0.035;
    const ry = -0.38 + mx * 0.17 + Math.sin(t * 0.2) * 0.045;
    const rz = 0.03;
    const P = createProjector(rotatePitchFirst(rx, ry, rz), scale, cx, cy);

    // 1) Left: 3D hand-sketched Q / K / V projection slabs (back-to-front: V → K → Q)
    const sx0 = -0.96, sy0 = -0.38, sx1 = -0.48, sy1 = 0.20, slabD = 0.065;
    for (const s of T.slabs) {
      const ink = s.blue ? INK_BLUE : INK_DARK;
      const a = baseAlpha * s.alpha;
      const z0 = s.z, z1 = s.z + slabD;
      const f = [P([sx0, sy0, z0]), P([sx1, sy0, z0]), P([sx1, sy1, z0]), P([sx0, sy1, z0])];
      const b = [P([sx0, sy0, z1]), P([sx1, sy0, z1]), P([sx1, sy1, z1]), P([sx0, sy1, z1])];

      // Subtle translucent wash on front face + darker side bevel
      ctx.save();
      ctx.beginPath();
      f.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = inkStyle(ink, a * (s.blue ? 0.09 : 0.05));
      ctx.fill();
      ctx.restore();

      // Visible top & right 3D bevel edges
      roughSeg(f[0], b[0], s.edges[4], ink, a * 0.65, 0.82);
      roughSeg(f[1], b[1], s.edges[5], ink, a * 0.72, 0.85);
      roughSeg(f[2], b[2], s.edges[6], ink, a * 0.65, 0.82);
      roughSeg(b[0], b[1], s.edges[7], ink, a * 0.58, 0.80);
      roughSeg(b[1], b[2], s.edges[8], ink, a * 0.62, 0.82);
      for (const bh of s.bevelHatches) {
        const yH = sy0 + (sy1 - sy0) * bh.f;
        roughSeg(P([sx1, yH, z0]), P([sx1, yH, z1]), bh.j, ink, a * 0.45, 0.72);
      }

      // Internal token row strokes inside the projection matrix
      for (let r = 0; r < 4; r++) {
        const yR = sy0 + ((r + 1) / 5) * (sy1 - sy0);
        roughSeg(P([sx0 + 0.05, yR, z0]), P([sx1 - 0.05, yR, z0]), s.rows[r], ink, a * 0.34, 0.72);
      }

      // Front outline with baked hand-drawn bow & overshoot
      for (let i = 0; i < 4; i++) {
        roughSeg(f[i], f[(i + 1) % 4], s.edges[i], ink, a, s.blue ? 1.15 : 0.96);
      }
      handText(s.label, f[0].x - 16, f[0].y + 8, 22, -0.05, rand, s.blue ? INK_BLUE : INK_DARK, a * 1.12);
    }

    // 2) Stacked 3D Multi-Head Attention Tensor (back heads h3, h2 behind front hero h1)
    const { n, gx0, gy0, gSize, cell } = T;
    // Faint dashed tensor-stack depth connectors from back head h3 to front head h1
    const hBack = T.heads[0], hFront = T.heads[2];
    [
      [gx0, gy0],
      [gx0 + gSize, gy0],
      [gx0 + gSize, gy0 + gSize],
    ].forEach(([cx3, cy3]) => {
      smoothStroke(
        [P([cx3 + hBack.ox, cy3 + hBack.oy, hBack.z]), P([cx3 + hFront.ox, cy3 + hFront.oy, hFront.z])],
        INK_DARK, baseAlpha * 0.36, 0.78, false, [3, 4]
      );
    });

    for (const h of T.heads) {
      const x0 = gx0 + h.ox, y0 = gy0 + h.oy, z = h.z;
      const x1 = x0 + gSize, y1 = y0 + gSize;
      const corners = [P([x0, y0, z]), P([x1, y0, z]), P([x1, y1, z]), P([x0, y1, z])];
      const ink = h.front ? INK_BLUE : INK_DARK;
      const a = baseAlpha * h.alpha;

      // Translucent backing wash so front head clearly separates from back heads
      ctx.save();
      ctx.beginPath();
      corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = h.front ? "rgba(243, 243, 240, 0.52)" : inkStyle(INK_DARK, a * 0.06);
      ctx.fill();
      ctx.restore();

      if (h.front) {
        // Shaded causal lower-left cells (soft cobalt tint + hand-drawn diagonal pen hatching)
        for (const ch of T.cellHatches) {
          const cxA = x0 + ch.c * cell + 0.018;
          const cyA = y0 + ch.r * cell + 0.018;
          const cxB = x0 + (ch.c + 1) * cell - 0.018;
          const cyB = y0 + (ch.r + 1) * cell - 0.018;
          const quad = [P([cxA, cyA, z]), P([cxB, cyA, z]), P([cxB, cyB, z]), P([cxA, cyB, z])];
          ctx.save();
          ctx.beginPath();
          quad.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.closePath();
          ctx.fillStyle = inkStyle(INK_BLUE, baseAlpha * (0.06 + ch.w * 0.24));
          ctx.fill();
          ctx.restore();

          for (const st of ch.strokes) {
            // Diagonal stroke across the cell at parameter t0 in (0, 1)
            const u = st.t0 * 2;
            const p0 = u <= 1
              ? P([cxA, cyA + (cyB - cyA) * u, z])
              : P([cxA + (cxB - cxA) * (u - 1), cyB, z]);
            const p1 = u <= 1
              ? P([cxA + (cxB - cxA) * u, cyA, z])
              : P([cxB, cyA + (cyB - cyA) * (u - 1), z]);
            roughSeg(p0, p1, st.j, INK_BLUE, baseAlpha * (0.42 + ch.w * 0.72), 0.78 + ch.w * 0.3);
          }
        }

        // Upper-right causal mask: delicate diagonal cross-out ticks
        for (const ms of T.maskSlashes) {
          const cxA = x0 + ms.c * cell + 0.045;
          const cyA = y0 + ms.r * cell + 0.045;
          const cxB = x0 + (ms.c + 1) * cell - 0.045;
          const cyB = y0 + (ms.r + 1) * cell - 0.045;
          roughSeg(P([cxA, cyB, z]), P([cxB, cyA, z]), ms.j, INK_DARK, baseAlpha * 0.28, 0.72);
        }

        // Internal 5x5 grid lines (hand-drawn roughSeg)
        for (let i = 1; i < n; i++) {
          roughSeg(P([x0 + cell * i, y0, z]), P([x0 + cell * i, y1, z]), h.gridV[i - 1], INK_DARK, baseAlpha * 0.56, 0.78);
          roughSeg(P([x0, y0 + cell * i, z]), P([x1, y0 + cell * i, z]), h.gridH[i - 1], INK_DARK, baseAlpha * 0.56, 0.78);
        }

        // Tiny "-∞" tucked inside upper-right masked cell
        const infP = P([x0 + 3.45 * cell, y0 + 0.72 * cell, z]);
        handText("-∞", infP.x - 4, infP.y + 4, 15, -0.05, rand, INK_DARK, baseAlpha * 0.82);
      } else {
        // Subtle 2-line interior grid hint on back heads so they read as matrices
        for (let i = 1; i <= 2; i++) {
          const f = i / 3;
          roughSeg(P([x0 + gSize * f, y0, z]), P([x0 + gSize * f, y1, z]), h.gridV[i], INK_DARK, a * 0.45, 0.68);
          roughSeg(P([x0, y0 + gSize * f, z]), P([x1, y0 + gSize * f, z]), h.gridH[i], INK_DARK, a * 0.45, 0.68);
        }
      }

      // Outer frame (confident rough pen edges)
      for (let i = 0; i < 4; i++) {
        roughSeg(corners[i], corners[(i + 1) % 4], h.frame[i], ink, a, h.front ? 1.2 : 0.85);
      }
      // Subtle head index tag peeking off the upper-right corner
      handText(h.label, corners[1].x + 5, corners[1].y + 4, h.front ? 17 : 15, -0.04, rand, ink, a * 0.95);
    }

    // 3) Token-to-token self-attention arcs floating above the front head
    for (let c = 0; c < n; c++) {
      const tp = P([gx0 + (c + 0.5) * cell, T.tokY, T.tokZ]);
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = inkStyle(INK_BLUE, baseAlpha * 1.1);
      ctx.fill();
    }
    for (const arc of T.attnArcs) {
      const pts = arc.pts.map((pt) => P(pt));
      smoothStroke(pts, INK_BLUE, baseAlpha * (0.42 + arc.w * 0.86), 0.76 + arc.w * 0.55);
      if (arc.w > 0.68) {
        smoothStroke(
          pts.map((p) => ({ x: p.x + 0.7, y: p.y - 0.6 })),
          INK_BLUE, baseAlpha * 0.38, 0.72
        );
      }
      smoothArrowHead(pts[pts.length - 3], pts[pts.length - 1], INK_BLUE, baseAlpha * (0.52 + arc.w * 0.75), 0.9, 5.2);
    }

    // 4) Curved hand-drawn routing paths (Q, K -> · -> h1; V -> output; residual skip -> +)
    const drawRoute = (pts3, ink, alpha, width, dash = null, arrow = true) => {
      const pts = pts3.map((pt) => P(pt));
      smoothStroke(pts, ink, alpha, width, false, dash);
      if (arrow) smoothArrowHead(pts[pts.length - 3], pts[pts.length - 1], ink, alpha, width, 6);
    };
    drawRoute(T.routeQ, INK_BLUE, baseAlpha * 0.98, 0.98);
    drawRoute(T.routeK, INK_DARK, baseAlpha * 0.76, 0.88);
    drawRoute(T.routeDotToM, INK_BLUE, baseAlpha * 0.92, 0.95);
    drawRoute(T.routeV, INK_DARK, baseAlpha * 0.74, 0.88);
    drawRoute(T.routeOut, INK_BLUE, baseAlpha * 0.88, 0.92, null, false);
    drawRoute(T.routeSkip, INK_DARK, baseAlpha * 0.78, 0.92, [4, 4]);

    // Tiny hand-drawn circled dot-product (·) and residual addition (+) nodes
    const drawNode = (pt3, ring, symbol, ink, alpha) => {
      const c = P(pt3);
      const r = 7.5;
      smoothStroke(ring.map(([ux, uy]) => ({ x: c.x + ux * r, y: c.y + uy * r })), ink, alpha, 0.95);
      handText(symbol, c.x - (symbol === "+" ? 4 : 2.5), c.y + 4, 18, 0, rand, ink, alpha * 1.15);
    };
    drawNode([-0.125, -0.125, -0.12], T.dotRing, "·", INK_BLUE, baseAlpha * 1.1);
    drawNode([0.72, 0.56, -0.08], T.addRing, "+", INK_DARK, baseAlpha * 1.02);

    // 5) Handwritten Transformer equations & notebook marginalia (kept within top-right bounds)
    handText("softmax(QKᵀ / √dₖ) V", cx - scale * 1.04, cy - scale * 0.82, 22, -0.04, rand, INK_BLUE, baseAlpha * 1.24);
    handText("x + Attn(x)", cx + scale * 0.04, cy + scale * 0.82, 19, 0.02, rand, INK_DARK, baseAlpha * 0.98);
    handText("O(n²) ??", cx - scale * 0.98, cy + scale * 0.50, 20, -0.06, rand, INK_BLUE, baseAlpha * 1.08, { underline: true });
    handText("RNN hₜ", cx - scale * 0.96, cy - scale * 0.56, 18, -0.08, rand, INK_DARK, baseAlpha * 0.74, { scratchOut: true });
    drawPenTestCoil(cx - scale * 1.04, cy + scale * 0.74, rand, INK_BLUE, baseAlpha * 0.68, 36);
  }

  // =========================================================================
  // 2. 3D ROBOT ARM & KINEMATICS MATRICES (SE(3) + JACOBIAN IK)
  // =========================================================================
  function drawRobotArm(cx, cy, scale, t, mx, my, baseAlpha) {
    const rand = mulberry32(252);
    const rx = 0.34 + my * 0.14 + Math.sin(t * 0.21) * 0.04;
    const ry = 0.42 + mx * 0.18 + Math.cos(t * 0.18) * 0.05;
    const rz = -0.04;
    const P = createProjector(rotatePitchFirst(rx, ry, rz), scale, cx, cy);

    // Helper: draw a rough 3D mechanical link bar (dual parallel rails + end caps)
    function drawLink(a3, b3, thickness, ink, alpha) {
      const a = P(a3);
      const b = P(b3);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * thickness;
      const ny = (dx / len) * thickness;
      const a1 = { x: a.x + nx, y: a.y + ny };
      const a2 = { x: a.x - nx, y: a.y - ny };
      const b1 = { x: b.x + nx * 0.78, y: b.y + ny * 0.78 };
      const b2 = { x: b.x - nx * 0.78, y: b.y - ny * 0.78 };
      penLine(a1, b1, rand, ink, alpha, 1.1, 1, 0.85);
      penLine(a2, b2, rand, ink, alpha, 1.1, 1, 0.85);
      // Faint centerline axis (kinematic bone)
      penPath([a, b], rand, INK_BLUE, alpha * 0.55, 0.8, false, 0.5, [4, 4]);
    }

    // Helper: hand-drawn circular joint actuator
    function drawJoint(pt3, rPx, ink, alpha) {
      const c = P(pt3);
      const r = rPx * c.p;
      const pts = [];
      for (let i = 0; i <= 16; i++) {
        const a = (i / 14) * Math.PI * 2;
        pts.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
      }
      penPath(pts, rand, ink, alpha * 1.15, 1.15, false, 0.6);
      ctx.beginPath();
      ctx.arc(c.x, c.y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = inkStyle(ink, alpha * 1.2);
      ctx.fill();
      return c;
    }

    // Rotary base pedestal (3D elliptical cylinder at bottom-left)
    const bx = -0.68, by = 0.34, bz = 0.0;
    const baseTop = [];
    const baseBot = [];
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      baseTop.push(P([bx + Math.cos(a) * 0.28, by, bz + Math.sin(a) * 0.28]));
      baseBot.push(P([bx + Math.cos(a) * 0.32, by + 0.14, bz + Math.sin(a) * 0.32]));
    }
    penPath(baseTop, rand, INK_DARK, baseAlpha * 0.95, 1.0, true, 0.75);
    penPath(baseBot, rand, INK_DARK, baseAlpha * 0.7, 0.9, true, 0.75);
    penLine(P([bx - 0.28, by, bz]), P([bx - 0.32, by + 0.14, bz]), rand, INK_DARK, baseAlpha * 0.85, 0.95);
    penLine(P([bx + 0.28, by, bz]), P([bx + 0.32, by + 0.14, bz]), rand, INK_DARK, baseAlpha * 0.85, 0.95);

    // Base rotation arc theta_1
    const spin1 = [];
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI + 0.3 + (i / 12) * 2.5;
      spin1.push(P([bx + Math.cos(a) * 0.38, by + 0.07, bz + Math.sin(a) * 0.38]));
    }
    penPath(spin1, rand, INK_BLUE, baseAlpha * 0.95, 0.9, false, 0.45);
    penArrow(spin1[spin1.length - 2], spin1[spin1.length - 1], rand, INK_BLUE, baseAlpha * 0.95, 0.85);

    // Forward kinematics joint angles (subtle gentle 3D breathing)
    const q1 = 0.22 + Math.sin(t * 0.35) * 0.05;
    const q2 = -1.08 + Math.sin(t * 0.42) * 0.06; // shoulder pitch
    const q3 = 1.24 + Math.cos(t * 0.38) * 0.07;  // elbow pitch
    const L1 = 0.78;
    const L2 = 0.68;

    const j0 = [bx, by - 0.06, bz];
    const j1 = [
      j0[0] + Math.cos(q2) * Math.cos(q1) * L1,
      j0[1] + Math.sin(q2) * L1,
      j0[2] + Math.cos(q2) * Math.sin(q1) * L1,
    ];
    const q23 = q2 + q3;
    const j2 = [
      j1[0] + Math.cos(q23) * Math.cos(q1) * L2,
      j1[1] + Math.sin(q23) * L2,
      j1[2] + Math.cos(q23) * Math.sin(q1) * L2,
    ];

    // Draw mechanical links & joints
    drawLink(j0, j1, 6.2, INK_DARK, baseAlpha * 1.05);
    drawLink(j1, j2, 4.6, INK_DARK, baseAlpha * 1.02);
    const pJ0 = drawJoint(j0, 8.5, INK_BLUE, baseAlpha * 1.1);
    const pJ1 = drawJoint(j1, 7.2, INK_BLUE, baseAlpha * 1.1);
    const pJ2 = drawJoint(j2, 5.2, INK_BLUE, baseAlpha * 1.05);

    // Parallel 2-finger gripper (end-effector) extending from wrist j2
    const dir = [Math.cos(q23) * Math.cos(q1), Math.sin(q23), Math.cos(q23) * Math.sin(q1)];
    const perp = [-Math.sin(q23) * 0.09, Math.cos(q23) * 0.09, 0];
    const gBaseA = [j2[0] + perp[0], j2[1] + perp[1], j2[2]];
    const gBaseB = [j2[0] - perp[0], j2[1] - perp[1], j2[2]];
    const gTipA = [gBaseA[0] + dir[0] * 0.22, gBaseA[1] + dir[1] * 0.22, gBaseA[2] + dir[2] * 0.22];
    const gTipB = [gBaseB[0] + dir[0] * 0.22, gBaseB[1] + dir[1] * 0.22, gBaseB[2] + dir[2] * 0.22];
    penLine(P(gBaseA), P(gBaseB), rand, INK_BLUE, baseAlpha * 1.05, 1.05);
    penLine(P(gBaseA), P(gTipA), rand, INK_BLUE, baseAlpha * 1.15, 1.15);
    penLine(P(gBaseB), P(gTipB), rand, INK_BLUE, baseAlpha * 1.15, 1.15);

    // Local end-effector coordinate triad (x_e, y_e, z_e) & target crosshair
    const target3 = [j2[0] + dir[0] * 0.34, j2[1] + dir[1] * 0.34 + 0.08, j2[2] + dir[2] * 0.34];
    const tPt = P(target3);
    penArrow(P(j2), P([j2[0] + 0.24, j2[1], j2[2]]), rand, INK_BLUE, baseAlpha * 0.72, 0.8);
    penArrow(P(j2), P([j2[0], j2[1] - 0.24, j2[2]]), rand, INK_BLUE, baseAlpha * 0.72, 0.8);
    penLine({ x: tPt.x - 5, y: tPt.y }, { x: tPt.x + 5, y: tPt.y }, rand, INK_BLUE, baseAlpha * 0.9, 0.9);
    penLine({ x: tPt.x, y: tPt.y - 5 }, { x: tPt.x, y: tPt.y + 5 }, rand, INK_BLUE, baseAlpha * 0.9, 0.9);

    // Joint angle labels
    handText("θ₁", pJ0.x - 36, pJ0.y + 18, 19, -0.05, rand, INK_BLUE, baseAlpha * 1.1);
    handText("θ₂", pJ0.x + 12, pJ0.y - 16, 19, 0.04, rand, INK_BLUE, baseAlpha * 1.1);
    handText("θ₃", pJ1.x - 4, pJ1.y - 18, 19, -0.04, rand, INK_BLUE, baseAlpha * 1.1);
    handText("p(x,y,z)", pJ2.x + 18, pJ2.y - 12, 18, -0.05, rand, INK_DARK, baseAlpha * 0.95);

    // Hand-drawn SE(3) homogeneous transformation matrix & Jacobian IK equations
    const mx0 = cx - scale * 0.88;
    const my0 = cy + scale * 0.62;
    handText("T =", mx0, my0 + 14, 21, -0.03, rand, INK_BLUE, baseAlpha * 1.2);

    // Hand-drawn left & right square brackets [  ]
    const bl = mx0 + 30;
    const br = mx0 + 114;
    penPath([{ x: bl + 6, y: my0 - 4 }, { x: bl, y: my0 - 4 }, { x: bl, y: my0 + 34 }, { x: bl + 6, y: my0 + 34 }], rand, INK_BLUE, baseAlpha * 1.05, 1.0, false, 0.5);
    penPath([{ x: br - 6, y: my0 - 4 }, { x: br, y: my0 - 4 }, { x: br, y: my0 + 34 }, { x: br - 6, y: my0 + 34 }], rand, INK_BLUE, baseAlpha * 1.05, 1.0, false, 0.5);

    handText("R(θ)   p", bl + 10, my0 + 6, 19, -0.02, rand, INK_DARK, baseAlpha * 1.12);
    handText("0      1", bl + 16, my0 + 25, 19, 0.02, rand, INK_DARK, baseAlpha * 1.05);

    // Differential kinematics & pseudoinverse IK (scratching out singular J^-1!)
    handText("ẋ = J(q) q̇", mx0 + 128, my0 + 4, 21, -0.04, rand, INK_BLUE, baseAlpha * 1.2, { circle: true });
    handText("Δq = J⁺ Δx", mx0 + 124, my0 + 30, 20, 0.03, rand, INK_DARK, baseAlpha * 1.08);
    handText("J⁻¹", mx0 + 206, my0 + 28, 18, -0.08, rand, INK_DARK, baseAlpha * 0.82, { scratchOut: true });
  }

  // =========================================================================
  // 3. LARGE SCULPTURAL 3D POLAR / SPHERICAL SYSTEM (mid-right edge bleed)
  // =========================================================================
  function drawPolar(cx, cy, scale, t, mx, my, baseAlpha) {
    const rand = mulberry32(101);
    const rx = 0.86 + my * 0.16 + Math.sin(t * 0.24) * 0.04;
    const ry = -0.38 + mx * 0.2 + Math.cos(t * 0.19) * 0.05;
    const rz = -0.16;
    const P = createProjector(rotatePitchFirst(rx, ry, rz), scale, cx, cy);

    [0.28, 0.56, 0.84, 1.12].forEach((r, idx) => {
      const ring = [];
      const steps = 46;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        ring.push(P([Math.cos(a) * r, Math.sin(a) * r, 0]));
      }
      penPath(ring, rand, INK_BLUE, baseAlpha * (idx === 3 ? 1.05 : 0.55), idx === 3 ? 1.18 : 0.82, true, 1.05);
    });

    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const rIn = k % 3 === 0 ? 1.04 : 1.08;
      penLine(
        P([Math.cos(a) * rIn, Math.sin(a) * rIn, 0]),
        P([Math.cos(a) * 1.14, Math.sin(a) * 1.14, 0]),
        rand, INK_DARK, baseAlpha * (k % 3 === 0 ? 0.65 : 0.35), 0.75, 1, 0.45
      );
    }

    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      penLine(P([0, 0, 0]), P([Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0]), rand, INK_DARK, baseAlpha * 0.36, 0.72, 1, 0.8);
    }

    penArrow(P([0, 0, -0.75]), P([0, 0, 1.05]), rand, INK_DARK, baseAlpha * 0.7, 0.95);
    [0.65, 2.22].forEach((az, idx) => {
      const arc = [];
      for (let i = 0; i <= 26; i++) {
        const phi = (i / 26) * Math.PI;
        arc.push(P([Math.sin(phi) * 0.84 * Math.cos(az), Math.sin(phi) * 0.84 * Math.sin(az), Math.cos(phi) * 0.84]));
      }
      penPath(arc, rand, INK_BLUE, baseAlpha * (idx === 0 ? 0.62 : 0.34), 0.85, false, 0.9, [4, 4]);
    });

    const tip = [0.84 * Math.cos(0.65), 0.84 * Math.sin(0.65), 0.56];
    const projXY = [0.84 * Math.cos(0.65), 0.84 * Math.sin(0.65), 0];
    penArrow(P([0, 0, 0]), P(tip), rand, INK_BLUE, baseAlpha * 1.28, 1.4);
    penPath([P(tip), P(projXY)], rand, INK_DARK, baseAlpha * 0.55, 0.8, false, 0.5, [3, 3]);
    penLine(P([0, 0, 0]), P(projXY), rand, INK_BLUE, baseAlpha * 0.75, 0.95);

    const thetaArc = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * 0.65;
      thetaArc.push(P([Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0]));
    }
    penPath(thetaArc, rand, INK_BLUE, baseAlpha * 1.1, 1.05, false, 0.6);

    const tip2 = P(tip);
    const th2 = P([0.48 * Math.cos(0.32), 0.48 * Math.sin(0.32), 0]);
    handText("(r, θ, φ)", tip2.x - 62, tip2.y - 16, 23, -0.09, rand, INK_BLUE, baseAlpha * 1.2);
    handText("θ", th2.x - 2, th2.y + 6, 22, 0.05, rand, INK_BLUE, baseAlpha * 1.15);
    handText("x = r cos θ", cx - scale * 1.06, cy + scale * 0.58, 21, -0.05, rand, INK_DARK, baseAlpha * 1.05);
    handText("dA = r dr dθ", cx - scale * 0.98, cy + scale * 0.84, 22, 0.03, rand, INK_BLUE, baseAlpha * 1.15, { circle: true });
    handText("r² dθ", cx - scale * 1.12, cy + scale * 0.34, 19, -0.07, rand, INK_DARK, baseAlpha * 0.82, { scratchOut: true });
  }

  // =========================================================================
  // 4. 3D MOMENT OF INERTIA OF A SOLID EXTRUDED QUADROPIC "Q" (HEIGHT h)
  //    Contours traced from quadropic.com/icon.svg (simplified, y-down, R = 1),
  //    extruded along z. Geometry, lighting and the pencil scribble all live in
  //    object space with jitter baked once at load, so it turns without flicker.
  //    I_z and I_x are integrated exactly from the drawn contours (Green's theorem).
  // =========================================================================
  let quadropicModel;

  function buildQuadropicModel() {
    const OUTER = [
      [-0.033,-0.999], [-0.086,-0.979], [-0.433,-0.741], [-0.7,-0.572], [-0.746,-0.526], [-0.766,-0.478], [-0.766,0.419], [-0.752,0.447],
      [-0.719,0.473], [-0.658,0.473], [-0.594,0.453], [-0.573,0.403], [-0.58,0.392], [-0.58,-0.352], [-0.572,-0.392], [-0.551,-0.435],
      [-0.493,-0.485], [-0.085,-0.773], [-0.029,-0.793], [0.045,-0.786], [0.085,-0.76], [0.086,-0.715], [0.023,-0.74], [-0.029,-0.74],
      [-0.072,-0.727], [-0.38,-0.501], [-0.414,-0.485], [-0.426,-0.468], [-0.48,-0.438], [-0.514,-0.403], [-0.539,-0.334], [-0.539,0.379],
      [-0.525,0.426], [-0.479,0.478], [-0.141,0.68], [-0.133,0.693], [-0.036,0.741], [0.037,0.74], [0.078,0.721], [0.086,0.76],
      [0.011,0.793], [-0.071,0.78], [-0.542,0.487], [-0.638,0.507], [-0.713,0.535], [-0.733,0.563], [-0.733,0.59], [-0.725,0.606],
      [-0.678,0.64], [-0.547,0.707], [-0.54,0.72], [-0.408,0.786], [-0.4,0.8], [-0.267,0.866], [-0.26,0.88], [-0.222,0.894],
      [-0.058,0.993], [-0.003,1], [0.045,0.992], [0.215,0.894], [0.262,0.88], [0.28,0.88], [0.298,0.9], [0.314,0.953],
      [0.349,0.987], [0.387,1], [0.486,1], [0.532,0.979], [0.56,0.936], [0.559,0.884], [0.52,0.776], [0.52,0.727],
      [0.72,0.612], [0.766,0.533], [0.766,-0.478], [0.744,-0.528], [0.679,-0.586], [0.521,-0.681], [0.073,-0.979], [0.022,-0.999],
    ];
    const INNER = [
      [-0.025,-0.926], [-0.104,-0.894], [-0.406,-0.692], [-0.414,-0.66], [-0.401,-0.643], [-0.367,-0.647], [-0.319,-0.687], [-0.295,-0.694],
      [-0.072,-0.846], [-0.028,-0.859], [0.033,-0.857], [0.064,-0.846], [0.421,-0.607], [0.6,-0.499], [0.645,-0.453], [0.664,-0.406],
      [0.663,0.466], [0.646,0.512], [0.606,0.554], [0.569,0.566], [0.558,0.58], [0.522,0.586], [0.495,0.573], [0.448,0.449],
      [0.448,0.391], [0.47,0.32], [0.47,-0.247], [0.459,-0.292], [0.415,-0.344], [0.086,-0.559], [0.022,-0.586], [-0.034,-0.587],
      [-0.085,-0.566], [-0.419,-0.346], [-0.452,-0.313], [-0.472,-0.272], [-0.48,-0.168], [-0.477,0.304], [-0.474,0.342], [-0.452,0.386],
      [-0.42,0.42], [-0.049,0.626], [0.009,0.633], [0.069,0.606], [0.11,0.601], [0.144,0.613], [0.172,0.641], [0.199,0.724],
      [0.199,0.771], [0.18,0.793], [0.044,0.866], [-0.021,0.874], [-0.072,0.86], [-0.127,0.82], [-0.213,0.78], [-0.22,0.767],
      [-0.26,0.753], [-0.267,0.74], [-0.305,0.726], [-0.374,0.682], [-0.406,0.682], [-0.412,0.713], [-0.392,0.733], [-0.135,0.873],
      [-0.093,0.906], [-0.042,0.926], [0.011,0.927], [0.1,0.894], [0.107,0.88], [0.205,0.833], [0.246,0.8], [0.245,0.757],
      [0.186,0.596], [0.207,0.488], [0.24,0.447], [0.323,0.433], [0.373,0.437], [0.399,0.448], [0.426,0.482], [0.466,0.618],
      [0.496,0.646], [0.533,0.645], [0.62,0.6], [0.628,0.587], [0.651,0.58], [0.692,0.533], [0.705,0.492], [0.706,0.44],
      [0.706,-0.435], [0.692,-0.479], [0.639,-0.533], [0.321,-0.734], [0.212,-0.814], [0.167,-0.834], [0.08,-0.899], [0.036,-0.92],
    ];

    const H = 0.3; // extrusion height h, in units of R
    const rand = mulberry32(606);

    // Soften corners with a small quadratic fillet; remember sharp corners for ribs.
    function fillet(src, radius, steps) {
      const pts = [];
      const corners = [];
      for (let i = 0; i < src.length; i++) {
        const p = src[i];
        const a = src[(i - 1 + src.length) % src.length];
        const b = src[(i + 1) % src.length];
        const ax = a[0] - p[0], ay = a[1] - p[1];
        const bx = b[0] - p[0], by = b[1] - p[1];
        const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
        const turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb))));
        if (turn < 0.35) {
          pts.push(p);
          continue;
        }
        const d = Math.min(radius, la * 0.4, lb * 0.4);
        const p1 = [p[0] + (ax / la) * d, p[1] + (ay / la) * d];
        const p2 = [p[0] + (bx / lb) * d, p[1] + (by / lb) * d];
        for (let s = 0; s <= steps; s++) {
          const t = s / steps, u = 1 - t;
          if (s === steps / 2 && turn > 0.8) corners.push(pts.length);
          pts.push([
            u * u * p1[0] + 2 * u * t * p[0] + t * t * p2[0],
            u * u * p1[1] + 2 * u * t * p[1] + t * t * p2[1],
          ]);
        }
      }
      return { pts, corners };
    }

    // Material is left of the outer contour (positive area); the counter runs the other way.
    const outer = fillet(OUTER.slice().reverse(), 0.03, 2);
    const inner = fillet(INNER, 0.03, 2);

    // Exact area moments of the region (outer minus counter) via Green's theorem.
    let A = 0, Sx = 0, Sy = 0, Ixx = 0, Iyy = 0;
    for (const c of [outer.pts, inner.pts]) {
      for (let i = 0; i < c.length; i++) {
        const [x0, y0] = c[i];
        const [x1, y1] = c[(i + 1) % c.length];
        const k = x0 * y1 - x1 * y0;
        A += k / 2;
        Sx += ((x0 + x1) * k) / 6;
        Sy += ((y0 + y1) * k) / 6;
        Ixx += ((x0 * x0 + x0 * x1 + x1 * x1) * k) / 12; // ∬ x² dA
        Iyy += ((y0 * y0 + y0 * y1 + y1 * y1) * k) / 12; // ∬ y² dA
      }
    }
    const cx = Sx / A;
    const cy = Sy / A;
    const x2 = Ixx / A - cx * cx; // ⟨x²⟩ about the centroid
    const y2 = Iyy / A - cy * cy; // ⟨y²⟩ about the centroid

    // Baked hand-drawn wobble: bow, overshoot and a second sketchy pass per stroke.
    const roughJitter = () => ({
      bow: rand() - 0.5, o0: rand() - 0.3, o1: rand() - 0.3,
      dx: rand() - 0.5, dy: rand() - 0.5, twice: rand() < 0.55,
    });
    for (const c of [outer, inner]) {
      c.wob = c.pts.map(() => [rand() - 0.5, rand() - 0.5, rand() - 0.5, rand() - 0.5]);
      c.ribJ = c.pts.map(roughJitter);
    }

    // Wall hatching stations at fixed arc-length, each with baked pencil jitter.
    function stations(c, spacing) {
      const list = [];
      let carry = spacing * 0.5;
      for (let i = 0; i < c.length; i++) {
        const [x0, y0] = c[i];
        const [x1, y1] = c[(i + 1) % c.length];
        const len = Math.hypot(x1 - x0, y1 - y0);
        let s = carry;
        while (s < len) {
          const j = (spacing * 0.35) / len;
          list.push({
            edge: i,
            ff: Math.max(0, Math.min(1, s / len + (rand() - 0.5) * j)),
            fb: Math.max(0, Math.min(1, s / len + (rand() - 0.5) * j * 2)),
            a: 0.65 + rand() * 0.35,
            j: roughJitter(),
          });
          s += spacing;
        }
        carry = s - len;
      }
      return list;
    }

    // Front-face scribble: one continuous diagonal zig-zag plus looser graphite strokes.
    const zig = [];
    let dir = 1;
    for (let d = -1.5; d <= 1.5; d += 0.048) {
      const j = (rand() - 0.5) * 0.035;
      zig.push([d * 0.74 - 0.78 * dir + (rand() - 0.5) * 0.04, d * 0.66 + 0.78 * dir + j]);
      zig.push([d * 0.74 + 0.78 * dir + (rand() - 0.5) * 0.04, d * 0.66 - 0.78 * dir - j]);
      dir *= -1;
    }
    const strokes = [];
    for (let k = 0; k < 22; k++) {
      const sy = -0.95 + (k / 21) * 1.9 + (rand() - 0.5) * 0.05;
      const ey = sy + (rand() - 0.5) * 0.25;
      const sx = -0.95 + (rand() - 0.5) * 0.12;
      const ex = 0.95 + (rand() - 0.5) * 0.12;
      const bow = (rand() - 0.5) * 0.06;
      strokes.push({
        pts: [[sx, sy], [(sx + ex) / 2, (sy + ey) / 2 + bow], [ex, ey]],
        a: 0.35 + rand() * 0.3,
      });
    }

    // Upper-left outer corner, where the h dimension is drawn.
    let hAnchor = outer.pts[0];
    for (const p of outer.pts) {
      if (Math.hypot(p[0] + 0.77, p[1] + 0.5) < Math.hypot(hAnchor[0] + 0.77, hAnchor[1] + 0.5)) hAnchor = p;
    }

    // Vertical centerline crossings along u = cx, sorted top-to-bottom.
    // Even pairs [2k, 2k+1] pass through solid material; odd pairs [2k+1, 2k+2] cross open air.
    const axisCrossings = [];
    for (const c of [outer.pts, inner.pts]) {
      for (let i = 0; i < c.length; i++) {
        const [x0, y0] = c[i];
        const [x1, y1] = c[(i + 1) % c.length];
        if ((x0 <= cx && x1 > cx) || (x1 <= cx && x0 > cx)) {
          axisCrossings.push(y0 + ((cx - x0) / (x1 - x0)) * (y1 - y0));
        }
      }
    }
    axisCrossings.sort((a, b) => a - b);

    return {
      H, outer, inner, cx, cy,
      kz: x2 + y2,
      kx: y2,
      ky: x2,
      outerStations: stations(outer.pts, 0.04),
      innerStations: stations(inner.pts, 0.04),
      zig, strokes, hAnchor, axisCrossings,
    };
  }

  function drawQuadropicInertia(cx, cy, scale, t, mx, my, baseAlpha) {
    const Q = quadropicModel ??= buildQuadropicModel();
    const rx = 0.44 + my * 0.12 + Math.sin(t * 0.21) * 0.03;
    const ry = -0.46 + mx * 0.22 + Math.cos(t * 0.18) * 0.05;
    const S = 0.68;       // model → scene units
    const yOff = -0.04;
    const zF = -(Q.H * S) / 2; // front face (towards the viewer)
    const zB = (Q.H * S) / 2;  // back face
    // Spin around the vertical y-axis first, then pitch the camera down by rx
    // so the vertical rotation spindle stays strictly vertical while the Q turns on it.
    const rotQ = rotateYawFirst(rx, ry);
    const projQ = createProjector(rotQ, scale, cx, cy);
    const projSpindle = createProjector(rotateYawFirst(rx, 0), scale, cx, cy);
    const toScene = (u, v, z) => [(u - Q.cx) * S, (v - Q.cy) * S + yOff, z];
    const ptQ = (u, v, z) => projQ(toScene(u, v, z));
    const clamp01 = (x) => Math.max(0, Math.min(1, x));

    // Light from upper-left-front, in view space.
    const L = [-0.48, -0.62, -0.62];
    const lLen = Math.hypot(L[0], L[1], L[2]);

    function analyse(contour) {
      const pts = contour.pts;
      const n = pts.length;
      const front = pts.map(([u, v]) => ptQ(u, v, zF));
      const back = pts.map(([u, v]) => ptQ(u, v, zB));
      const walls = [];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const [u0, v0] = pts[i];
        const [u1, v1] = pts[j];
        const len = Math.hypot(u1 - u0, v1 - v0) || 1;
        const nr = rotQ([(v1 - v0) / len, -(u1 - u0) / len, 0]);
        const mid = rotQ(toScene((u0 + u1) / 2, (v0 + v1) / 2, 0));
        const view = [-mid[0], -mid[1], -SKETCH_FOCAL_LENGTH - mid[2]];
        const vLen = Math.hypot(view[0], view[1], view[2]);
        const facing = (nr[0] * view[0] + nr[1] * view[1] + nr[2] * view[2]) / vLen;
        const lit = (nr[0] * L[0] + nr[1] * L[1] + nr[2] * L[2]) / lLen;
        walls.push({ i, j, depth: mid[2], vis: clamp01(facing * 6), lit });
      }
      return { front, back, walls, corners: contour.corners, n, model: contour };
    }

    const outer = analyse(Q.outer);
    const inner = analyse(Q.inner);
    const hits = Q.axisCrossings;
    const vTop = hits[0];
    const vBot = hits[hits.length - 1];

    // 1) Hidden back outline + vertical spindle emerging below the Q and crossing open interior gaps
    smoothStroke(outer.back, INK_DARK, baseAlpha * 0.2, 0.8, true, [3, 5]);
    smoothStroke(
      [ptQ(Q.cx, vBot, 0), ptQ(Q.cx, vBot + 0.56, 0)],
      INK_DARK, baseAlpha * 1.15, 1.3
    );
    for (let k = 1; k + 1 < hits.length; k += 2) {
      smoothStroke(
        [ptQ(Q.cx, hits[k], 0), ptQ(Q.cx, hits[k + 1], 0)],
        INK_DARK, baseAlpha * 1.05, 1.2
      );
    }

    // 2) Side walls of height h: lit wash + ballpoint hatching along the extrusion, far to near
    const walls = [
      ...outer.walls.map((w) => ({ ...w, c: outer })),
      ...inner.walls.map((w) => ({ ...w, c: inner })),
    ].filter((w) => w.vis > 0.001);
    walls.sort((a, b) => b.depth - a.depth);

    for (const w of walls) {
      const { front: f, back: b } = w.c;
      const dark = 0.5 - 0.5 * w.lit; // 0 = facing the light, 1 = facing away
      ctx.beginPath();
      ctx.moveTo(f[w.i].x, f[w.i].y);
      ctx.lineTo(f[w.j].x, f[w.j].y);
      ctx.lineTo(b[w.j].x, b[w.j].y);
      ctx.lineTo(b[w.i].x, b[w.i].y);
      ctx.closePath();
      ctx.fillStyle = inkStyle(INK_DARK, baseAlpha * w.vis * (0.06 + 0.18 * dark));
      ctx.fill();
    }

    ctx.lineCap = "round";
    for (const [c, list] of [[outer, Q.outerStations], [inner, Q.innerStations]]) {
      for (const s of list) {
        const w = c.walls[s.edge];
        if (w.vis <= 0.001) continue;
        const dark = 0.5 - 0.5 * w.lit;
        const f0 = c.front[w.i], f1 = c.front[w.j];
        const b0 = c.back[w.i], b1 = c.back[w.j];
        roughSeg(
          { x: f0.x + (f1.x - f0.x) * s.ff, y: f0.y + (f1.y - f0.y) * s.ff },
          { x: b0.x + (b1.x - b0.x) * s.fb, y: b0.y + (b1.y - b0.y) * s.fb },
          s.j, INK_DARK, baseAlpha * w.vis * s.a * (0.18 + 0.36 * dark), 0.75 + s.a * 0.35
        );
      }
    }

    // 3) Back edges of visible walls, silhouette ribs and corner ribs
    for (const c of [outer, inner]) {
      const wob = c.model.wob;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const pass of [0, 1]) {
        const k = pass ? 2 : 0;
        const amp = pass ? 2.0 : 1.3;
        for (const w of c.walls) {
          if (w.vis <= 0.001) continue;
          const a = c.back[w.i], b = c.back[w.j];
          ctx.beginPath();
          ctx.moveTo(a.x + wob[w.i][k] * amp, a.y + wob[w.i][k + 1] * amp);
          ctx.lineTo(b.x + wob[w.j][k] * amp, b.y + wob[w.j][k + 1] * amp);
          ctx.strokeStyle = inkStyle(INK_DARK, baseAlpha * w.vis * (pass ? 0.28 : 0.55));
          ctx.lineWidth = pass ? 0.75 : 1.0;
          ctx.stroke();
        }
      }
      for (let k = 0; k < c.n; k++) {
        const prev = c.walls[(k - 1 + c.n) % c.n].vis;
        const cur = c.walls[k].vis;
        const rib = Math.abs(prev - cur);
        if (rib > 0.02) roughSeg(c.front[k], c.back[k], c.model.ribJ[k], INK_DARK, baseAlpha * 0.7 * rib, 1.0);
      }
      for (const k of c.corners) {
        const v = Math.min(c.walls[k].vis, c.walls[(k - 1 + c.n) % c.n].vis);
        if (v > 0.02) roughSeg(c.front[k], c.back[k], c.model.ribJ[k], INK_DARK, baseAlpha * 0.38 * v, 0.9);
      }
    }

    // 4) Front face: blue wash + object-space ballpoint hatching clipped to the Q
    ctx.save();
    ctx.beginPath();
    outer.front.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    inner.front.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.clip("evenodd");
    ctx.fillStyle = inkStyle(INK_BLUE, baseAlpha * 0.2);
    ctx.fillRect(cx - scale * 1.6, cy - scale * 1.6, scale * 3.2, scale * 3.2);

    // Pass 1: continuous diagonal zig-zag ballpoint scribble (baked in object space)
    const at = ([u, v]) => ptQ(Q.cx + u, Q.cy + v, zF);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    Q.zig.forEach((uv, i) => {
      const p = at(uv);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = inkStyle(INK_BLUE, baseAlpha * 0.9);
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Pass 2: looser graphite counter-strokes, like pencil shading over the ink
    for (const st of Q.strokes) {
      smoothStroke(st.pts.map(at), INK_DARK, baseAlpha * st.a, 0.85);
    }
    ctx.restore();

    // 5) Front contours: a confident pass plus a lighter offset pass, like a ballpoint going over twice
    smoothStroke(outer.front, INK_BLUE, baseAlpha * 1.38, 1.45, true);
    smoothStroke(inner.front, INK_BLUE, baseAlpha * 1.2, 1.15, true);
    const nudge = (pts, dx, dy) => pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    smoothStroke(nudge(outer.front, 0.9, 0.6), INK_DARK, baseAlpha * 0.5, 0.8, true);
    smoothStroke(nudge(inner.front, -0.6, 0.7), INK_DARK, baseAlpha * 0.38, 0.75, true);

    // 6) Height "h" dimension at the upper-left corner
    const [hu, hv] = Q.hAnchor;
    const hF = ptQ(hu, hv, zF), hB = ptQ(hu, hv, zB);
    const hOffF = ptQ(hu * 1.3, hv * 1.3, zF), hOffB = ptQ(hu * 1.3, hv * 1.3, zB);
    smoothStroke([hF, hOffF], INK_DARK, baseAlpha * 0.55, 0.78, false, [3, 3]);
    smoothStroke([hB, hOffB], INK_DARK, baseAlpha * 0.55, 0.78, false, [3, 3]);
    smoothStroke([hOffF, hOffB], INK_BLUE, baseAlpha * 1.15, 1.0);
    smoothArrowHead(hOffB, hOffF, INK_BLUE, baseAlpha * 1.15, 1.0, 6.5);
    smoothArrowHead(hOffF, hOffB, INK_BLUE, baseAlpha * 1.15, 1.0, 6.5);
    handText("h", (hOffF.x + hOffB.x) * 0.5 - 17, (hOffF.y + hOffB.y) * 0.5 - 8, 23, -0.06,
      mulberry32(611), INK_BLUE, baseAlpha * 1.3);

    // 7) Vertical spindle piercing top-to-bottom through the centroid, with horizontal spin ring ω
    for (let k = 0; k + 1 < hits.length; k += 2) {
      smoothStroke(
        [ptQ(Q.cx, hits[k], 0), ptQ(Q.cx, hits[k + 1], 0)],
        INK_DARK, baseAlpha * 0.52, 0.95, false, [3, 4]
      );
    }

    const axisStart = ptQ(Q.cx, vTop, 0);
    const axisTip = ptQ(Q.cx, vTop - 0.72, 0);
    const yRing = (vTop - 0.42 - Q.cy) * S + yOff;
    const RING_R = 0.21;
    const ringPt = (a) => projSpindle([Math.cos(a) * RING_R, yRing, Math.sin(a) * RING_R]);

    // Back half of spin ring (passes behind the vertical spindle)
    const spinBack = [];
    for (let i = 0; i <= 16; i++) {
      spinBack.push(ringPt((0.28 + (i / 16) * 0.72) * Math.PI));
    }
    smoothStroke(spinBack, INK_BLUE, baseAlpha * 0.85, 1.15);

    // Upper vertical spindle rising out of the top wall
    smoothStroke([axisStart, axisTip], INK_DARK, baseAlpha * 1.2, 1.3);
    smoothArrowHead(axisStart, axisTip, INK_DARK, baseAlpha * 1.25, 1.3, 9);
    ctx.beginPath();
    ctx.arc(axisStart.x, axisStart.y, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = inkStyle(INK_DARK, baseAlpha * 1.25);
    ctx.fill();

    // Front half of spin ring (sweeps left-to-right in front of the spindle by right-hand rule)
    const spinFront = [];
    for (let i = 0; i <= 20; i++) {
      spinFront.push(ringPt((1.0 + (i / 20) * 0.9) * Math.PI));
    }
    smoothStroke(spinFront, INK_BLUE, baseAlpha * 1.35, 1.25);
    smoothArrowHead(spinFront[spinFront.length - 4], spinFront[spinFront.length - 1], INK_BLUE, baseAlpha * 1.35, 1.2, 8);

    // ω beside the top arrow tip
    handText("ω", axisTip.x + 12, axisTip.y + 4, 30, -0.06,
      mulberry32(612), INK_BLUE, baseAlpha * 1.5);

    // 8) The inertia, computed from the shape above (not hand-waved)
    const dx = cx - scale * 0.96;
    const dy = cy + scale * 1.2;  // below the lower spindle
    handText(`I_y = M (${Q.ky.toFixed(2)} R² + h²/12)`, dx, dy, 21, -0.02,
      mulberry32(613), INK_BLUE, baseAlpha * 1.28, { circle: true });
    handText(`I_z = ρh ∬_Q (x² + y²) dA = ${Q.kz.toFixed(2)} MR²`, dx + 4, dy + 30, 20, 0.02,
      mulberry32(614), INK_BLUE, baseAlpha * 1.15);
    handText("½ MR²", cx + scale * 0.5, cy - scale * 0.78, 18, 0.08,
      mulberry32(615), INK_DARK, baseAlpha * 0.78, { scratchOut: true });
  }

  // =========================================================================
  // 5. 3D BLACK HOLE & CURVED SPACETIME (HAND-DRAWN GRAVITY WELL + HORIZON)
  //    Loose ballpoint-sketched spacetime grid plunging into a Flamm funnel,
  //    continuous pen-scribbled event horizon, swirling lensed accretion arcs,
  //    bent photon geodesic, tilted light cone, and GR time-dilation notes.
  // =========================================================================
  let blackHoleModel;

  function buildBlackHoleModel() {
    const rand = mulberry32(303);
    const R_THROAT = 0.22;
    const HALF = 0.94;

    const roughJ = () => ({
      bow: rand() - 0.5, o0: rand() - 0.3, o1: rand() - 0.3,
      dx: rand() - 0.5, dy: rand() - 0.5, twice: rand() < 0.6,
    });

    // Smooth Flamm-like spacetime embedding depth (y-down: deeper well = larger +y).
    function wellY(r) {
      const dr = Math.max(0, r - R_THROAT);
      return -0.26 + 0.82 / (1 + Math.pow(dr / 0.26, 1.55));
    }

    // Loose hand-sketched 7x7 square spacetime grid (natural uneven ends & baked pen wobble).
    const gridLines = [];
    const coords = [-0.90, -0.60, -0.30, 0, 0.30, 0.60, 0.90];
    const samples = 28;

    function addGridLine(isXConst, cVal, isEdge) {
      const overA = (rand() - 0.45) * 0.09;
      const overB = (rand() - 0.45) * 0.09;
      const drift = (rand() - 0.5) * 0.025;
      const bow = (rand() - 0.5) * 0.035;
      let seg = [];
      for (let i = 0; i <= samples; i++) {
        const f = i / samples;
        const u = -(HALF + overA) + f * (HALF * 2 + overA + overB);
        const cWob = cVal + drift + Math.sin(f * Math.PI) * bow;
        const x = isXConst ? cWob : u;
        const z = isXConst ? u : cWob;
        const r = Math.hypot(x, z);
        if (r >= R_THROAT * 1.05) {
          const jx = (rand() - 0.5) * 0.024;
          const jy = (rand() - 0.5) * 0.020;
          const jz = (rand() - 0.5) * 0.024;
          seg.push([x + jx, wellY(r) + jy, z + jz]);
        } else if (seg.length >= 2) {
          gridLines.push({ pts: seg, edge: isEdge, twice: isEdge || rand() < 0.3 });
          seg = [];
        } else {
          seg = [];
        }
      }
      if (seg.length >= 2) gridLines.push({ pts: seg, edge: isEdge, twice: isEdge || rand() < 0.3 });
    }
    coords.forEach((c, idx) => {
      const isEdge = idx === 0 || idx === coords.length - 1;
      addGridLine(true, c, isEdge);
      addGridLine(false, c, isEdge);
    });

    // Loose hand-sketched funnel contour loops & shaded-side slope hatching down the throat.
    function makeLooseLoop(r, turns = 1.08, wob = 0.022, yOff = 0) {
      const pts = [];
      const steps = 34;
      const startA = rand() * Math.PI * 2;
      const ecc = 1 + (rand() - 0.5) * 0.07;
      for (let i = 0; i <= steps; i++) {
        const a = startA + (i / steps) * Math.PI * 2 * turns;
        const rr = r * (1 + Math.sin(a * 2 + startA) * 0.03) + (rand() - 0.5) * wob;
        pts.push([
          Math.cos(a) * rr * ecc,
          wellY(Math.max(R_THROAT, rr)) + yOff + (rand() - 0.5) * wob * 0.7,
          Math.sin(a) * rr,
        ]);
      }
      return pts;
    }

    const throatLoops = [
      makeLooseLoop(R_THROAT, 1.12, 0.016, 0),
      makeLooseLoop(R_THROAT * 1.04, 0.92, 0.020, -0.02),
    ];
    const photonLoop = makeLooseLoop(0.37, 1.04, 0.018, 0);

    // Sketchy contour shading strokes tucked along the shaded inner-right throat wall.
    const funnelHatches = [];
    for (let i = 0; i < 16; i++) {
      const a = -0.35 + (i / 15) * 1.95 + (rand() - 0.5) * 0.08;
      const r0 = R_THROAT + 0.01 + rand() * 0.03;
      const r1 = r0 + 0.12 + rand() * 0.14;
      funnelHatches.push({
        p0: [Math.cos(a) * r0, wellY(r0), Math.sin(a) * r0],
        p1: [Math.cos(a + 0.04) * r1, wellY(r1), Math.sin(a + 0.04) * r1],
        j: roughJ(),
        a: 0.32 + rand() * 0.30,
      });
    }

    // Bent photon geodesic curving past the gravity well (with organic hand wobble).
    const geodesic = [];
    for (let i = 0; i <= 26; i++) {
      const s = -1.04 + (i / 26) * 2.08;
      const z = -0.44 + 0.24 * Math.exp(-s * s * 2.1) - 0.14 * Math.tanh(s * 1.1) - 0.14;
      const r = Math.hypot(s, z);
      geodesic.push([
        s + (rand() - 0.5) * 0.018,
        wellY(Math.max(r, R_THROAT * 1.25)) - 0.04 + (rand() - 0.5) * 0.016,
        z + (rand() - 0.5) * 0.018,
      ]);
    }

    // Event horizon hand-sketched imperfect double-pass rims (normalized unit circle).
    function makeWobbleRim(turns = 1.06, wob = 0.065) {
      const pts = [];
      const steps = 28;
      const a0 = rand() * Math.PI * 2;
      for (let i = 0; i <= steps; i++) {
        const a = a0 + (i / steps) * Math.PI * 2 * turns;
        const r = 1 + Math.sin(a * 3 + a0) * 0.025 + (rand() - 0.5) * wob;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return pts;
    }
    const rimPrimary = makeWobbleRim(1.10, 0.06);
    const rimEcho = makeWobbleRim(0.95, 0.09);

    // Continuous rapid ballpoint zig-zag scribble inside the black hole shadow (two passes).
    function makeDiskScribble(ang, spacing, overshoot) {
      const pts = [];
      const ca = Math.cos(ang), sa = Math.sin(ang);
      let dir = 1;
      for (let d = -0.92; d <= 0.92; d += spacing) {
        const half = Math.sqrt(Math.max(0.01, 1 - d * d)) + (rand() - 0.45) * overshoot;
        const a0 = -half * dir + (rand() - 0.5) * 0.08;
        const a1 = half * dir + (rand() - 0.5) * 0.08;
        const d0 = d + (rand() - 0.5) * 0.05;
        const d1 = d + (rand() - 0.5) * 0.05;
        pts.push([ca * a0 - sa * d0, sa * a0 + ca * d0]);
        pts.push([ca * a1 - sa * d1, sa * a1 + ca * d1]);
        dir *= -1;
      }
      return pts;
    }
    const shadowZig1 = makeDiskScribble(-0.62, 0.135, 0.07);
    const shadowZig2 = makeDiskScribble(0.84, 0.19, 0.06);

    // Swirling hand-drawn accretion disk strokes (slightly eccentric, uneven radii & loose ends).
    const diskBack = [];
    const diskFront = [];
    const diskSpecs = [
      { r: 0.28, y: 0.00, a0: -0.05, a1: 1.06, wob: 0.018, alpha: 0.95, w: 1.15 },
      { r: 0.35, y: 0.01, a0:  0.08, a1: 0.96, wob: 0.024, alpha: 0.72, w: 0.95 },
      { r: 0.44, y: -0.01, a0: -0.02, a1: 1.02, wob: 0.030, alpha: 0.52, w: 0.82 },
      { r: 0.31, y: 0.01, a0:  0.15, a1: 0.88, wob: 0.026, alpha: 0.44, w: 0.78 },
    ];
    for (const sp of diskSpecs) {
      const back = [];
      const front = [];
      const ecc = 1 + (rand() - 0.5) * 0.09;
      for (let i = 0; i <= 18; i++) {
        const a = (sp.a0 + (i / 18) * (sp.a1 - sp.a0)) * Math.PI;
        const rr = sp.r + (rand() - 0.5) * sp.wob;
        back.push([Math.cos(a) * rr * ecc, sp.y + (rand() - 0.5) * 0.016, Math.sin(a) * rr]);
      }
      const f0 = 0.96 + (rand() - 0.5) * 0.12;
      const f1 = 2.04 + (rand() - 0.5) * 0.14;
      for (let i = 0; i <= 20; i++) {
        const a = (f0 + (i / 20) * (f1 - f0)) * Math.PI;
        const rr = sp.r * (0.98 + (i / 20) * 0.05) + (rand() - 0.5) * sp.wob;
        front.push([Math.cos(a) * rr * ecc, sp.y + (rand() - 0.5) * 0.016, Math.sin(a) * rr]);
      }
      diskBack.push({ pts: back, alpha: sp.alpha, w: sp.w });
      diskFront.push({ pts: front, alpha: sp.alpha * 1.32, w: sp.w * 1.12 });
    }

    // Expressive hand-drawn gravitationally lensed upper halo swoops (normalized to bhR).
    const haloStrokes = [1.18, 1.32, 1.44].map((rMul, idx) => {
      const pts = [];
      const aStart = Math.PI * (1.03 + (rand() - 0.5) * 0.10);
      const aSpan = Math.PI * (0.90 + (rand() - 0.5) * 0.14);
      for (let i = 0; i <= 18; i++) {
        const a = aStart + (i / 18) * aSpan;
        const r = rMul + (rand() - 0.5) * (0.07 + idx * 0.03);
        pts.push([Math.cos(a) * r, Math.sin(a) * r * (0.92 + (rand() - 0.5) * 0.06)]);
      }
      return { pts, alpha: 1.12 - idx * 0.34, w: 1.12 - idx * 0.18 };
    });

    const coneJ = [roughJ(), roughJ(), roughJ(), roughJ()];

    return {
      R_THROAT, wellY, gridLines, throatLoops, photonLoop, funnelHatches,
      geodesic, rimPrimary, rimEcho, shadowZig1, shadowZig2,
      diskBack, diskFront, haloStrokes, coneJ,
    };
  }

  function drawBlackHole(cx, cy, scale, t, mx, my, baseAlpha) {
    const BH = blackHoleModel ??= buildBlackHoleModel();
    const rand = mulberry32(303);
    const rx = 0.54 + my * 0.14 + Math.sin(t * 0.20) * 0.035;
    const ry = 0.22 + mx * 0.20 + t * 0.022;
    const rz = -0.05;
    const P = createProjector(rotateYawFirst(rx, ry, rz), scale, cx, cy);
    const projectHorizon = createProjector(rotateYawFirst(rx, 0, rz), scale, cx, cy);
    const nudge = (pts, dx, dy) => pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));

    // 1) Loose hand-sketched 3D spacetime gravity well grid + shaded funnel slope
    for (const seg of BH.gridLines) {
      const proj = seg.pts.map((pt) => P(pt));
      smoothStroke(proj, INK_DARK, baseAlpha * (seg.edge ? 0.62 : 0.46), seg.edge ? 0.96 : 0.82);
      if (seg.twice) {
        smoothStroke(nudge(proj, 1.1, 0.8), INK_DARK, baseAlpha * 0.22, 0.72);
      }
    }
    for (const h of BH.funnelHatches) {
      roughSeg(P(h.p0), P(h.p1), h.j, INK_DARK, baseAlpha * h.a, 0.78);
    }
    smoothStroke(BH.photonLoop.map((pt) => P(pt)), INK_BLUE, baseAlpha * 0.60, 0.84, false, [4, 5]);
    BH.throatLoops.forEach((loop, i) => {
      smoothStroke(loop.map((pt) => P(pt)), INK_DARK, baseAlpha * (i === 0 ? 0.88 : 0.42), i === 0 ? 1.05 : 0.8);
    });

    // 2) Bent light geodesic curving past the gravity well (gravitational lensing)
    const geoPts = BH.geodesic.map((pt) => P(pt));
    smoothStroke(geoPts, INK_BLUE, baseAlpha * 0.96, 1.02, false, [5, 4]);
    smoothArrowHead(geoPts[geoPts.length - 4], geoPts[geoPts.length - 1], INK_BLUE, baseAlpha * 0.96, 1.02, 6.5);

    // 3) Hand-sketched tilted spacetime light cone perched on the curved left slope
    const lcX = -0.64, lcZ = -0.14;
    const lcY = BH.wellY(Math.hypot(lcX, lcZ));
    const lcApex = P([lcX, lcY, lcZ]);
    const lcTilt = 0.28;
    const lcH = 0.25, lcR = 0.115;
    const lcTopC = [lcX + Math.sin(lcTilt) * lcH, lcY - Math.cos(lcTilt) * lcH, lcZ];
    const lcRing = [];
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI * 2.08;
      const w = 1 + Math.sin(a * 3) * 0.05;
      const ox = Math.cos(a) * lcR * w * Math.cos(lcTilt);
      const oy = Math.cos(a) * lcR * w * Math.sin(lcTilt);
      const oz = Math.sin(a) * lcR * w;
      lcRing.push(P([lcTopC[0] + ox, lcTopC[1] + oy, lcTopC[2] + oz]));
    }
    roughSeg(lcApex, lcRing[0], BH.coneJ[0], INK_BLUE, baseAlpha * 0.92, 0.92);
    roughSeg(lcApex, lcRing[9], BH.coneJ[1], INK_BLUE, baseAlpha * 0.92, 0.92);
    // Faint sketch shading inside the tilted light cone
    roughSeg(lcApex, lcRing[3], BH.coneJ[2], INK_BLUE, baseAlpha * 0.34, 0.72);
    roughSeg(lcApex, lcRing[6], BH.coneJ[3], INK_BLUE, baseAlpha * 0.28, 0.70);
    smoothStroke(lcRing, INK_BLUE, baseAlpha * 0.92, 0.92);
    const lcAxisTip = P([lcTopC[0] + 0.03, lcTopC[1] - 0.05, lcTopC[2]]);
    smoothStroke([lcApex, lcAxisTip], INK_DARK, baseAlpha * 0.74, 0.78, false, [2, 3]);

    // 4) Hand-scribbled Event Horizon + swirling accretion disk & lensed halo
    const bhY = -0.10;
    const bhCenter = projectHorizon([0, bhY, 0]);
    const bhR = 0.19 * scale * bhCenter.p;

    // Back swoops of equatorial accretion disk (behind shadow)
    for (const s of BH.diskBack) {
      smoothStroke(s.pts.map(([x, y, z]) => projectHorizon([x, bhY + y, z])), INK_BLUE, baseAlpha * s.alpha, s.w);
    }

    // Expressive hand-sketched gravitationally lensed upper halo strokes
    for (const h of BH.haloStrokes) {
      smoothStroke(
        h.pts.map(([ux, uy]) => ({ x: bhCenter.x + ux * bhR, y: bhCenter.y + uy * bhR })),
        INK_BLUE, baseAlpha * h.alpha, h.w
      );
    }

    // Event Horizon shadow: faint wash + continuous rapid ballpoint zig-zag scribble (clipped loosely)
    const rimPtsA = BH.rimPrimary.map(([ux, uy]) => ({ x: bhCenter.x + ux * bhR, y: bhCenter.y + uy * bhR }));
    const rimPtsB = BH.rimEcho.map(([ux, uy]) => ({ x: bhCenter.x + ux * bhR, y: bhCenter.y + uy * bhR }));
    ctx.save();
    ctx.beginPath();
    rimPtsA.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = inkStyle(INK_DARK, baseAlpha * 0.28);
    ctx.fill();
    ctx.clip();
    smoothStroke(
      BH.shadowZig1.map(([ux, uy]) => ({ x: bhCenter.x + ux * bhR, y: bhCenter.y + uy * bhR })),
      INK_DARK, baseAlpha * 1.15, 1.15
    );
    smoothStroke(
      BH.shadowZig2.map(([ux, uy]) => ({ x: bhCenter.x + ux * bhR, y: bhCenter.y + uy * bhR })),
      INK_DARK, baseAlpha * 0.72, 0.92
    );
    ctx.restore();
    // Confident double-pass hand-sketched horizon rim
    smoothStroke(rimPtsA, INK_DARK, baseAlpha * 1.35, 1.32);
    smoothStroke(rimPtsB, INK_DARK, baseAlpha * 0.56, 0.85);

    // Front swoops of equatorial accretion disk (in front of shadow)
    for (const s of BH.diskFront) {
      smoothStroke(s.pts.map(([x, y, z]) => projectHorizon([x, bhY + y, z])), INK_BLUE, baseAlpha * s.alpha, s.w);
    }

    // 5) General Relativity & Spacetime notebook annotations
    const rsStart = { x: bhCenter.x + bhR * 1.95, y: bhCenter.y - bhR * 1.65 };
    const rsEnd = { x: bhCenter.x + bhR * 0.88, y: bhCenter.y - bhR * 0.82 };
    smoothStroke([rsStart, { x: (rsStart.x + rsEnd.x) * 0.52 + 3, y: rsStart.y + 5 }, rsEnd], INK_BLUE, baseAlpha * 0.92, 0.88);
    smoothArrowHead(rsStart, rsEnd, INK_BLUE, baseAlpha * 0.92, 0.88, 5.5);
    handText("r_s", rsStart.x + 4, rsStart.y + 2, 20, -0.05, rand, INK_BLUE, baseAlpha * 1.25);

    handText("r_s = 2GM / c²", cx - scale * 0.98, cy - scale * 0.74, 22, -0.05, rand, INK_BLUE, baseAlpha * 1.28, { circle: true });
    handText("dτ = dt √(1 - r_s/r)", cx - scale * 0.86, cy + scale * 0.82, 21, 0.03, rand, INK_BLUE, baseAlpha * 1.18);
    handText("G_μν = 8πG/c⁴ T_μν", cx - scale * 0.78, cy + scale * 1.06, 20, -0.02, rand, INK_DARK, baseAlpha * 1.04);
    handText("F = GMm/r²", cx + scale * 0.14, cy + scale * 0.56, 18, 0.07, rand, INK_DARK, baseAlpha * 0.76, { scratchOut: true });
  }

  // =========================================================================
  // 6. 3D ANATOMICAL NOTEBOOK BRAIN (CORTICO-BASAL GANGLIA HABIT LOOP)
  //    Sculpted lateral cortex on a curved 3D hemisphere dome, smooth Catmull-Rom
  //    gyri/sulci, nautilus-folia cerebellum, pons/medulla, and translucent cobalt
  //    subcortical habit loop — with baked object-space ink wobble (no flicker).
  // =========================================================================
  let brainModel;

  function buildBrainModel() {
    const rand = mulberry32(808);

    // Smooth centripetal-ish Catmull-Rom spline sampler with subtle baked hand wobble.
    function spline(ctrl, segs = 6, closed = false, wobAmp = 0.005) {
      const n = ctrl.length;
      const pts = [];
      const get = (i) => (closed ? ctrl[((i % n) + n) % n] : ctrl[Math.max(0, Math.min(n - 1, i))]);
      const spans = closed ? n : n - 1;
      for (let i = 0; i < spans; i++) {
        const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
        const steps = i === spans - 1 && !closed ? segs : segs;
        for (let s = 0; s < steps; s++) {
          const t = s / segs, t2 = t * t, t3 = t2 * t;
          const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
          const y = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
          pts.push([x + (rand() - 0.5) * wobAmp, y + (rand() - 0.5) * wobAmp]);
        }
      }
      if (!closed) {
        const last = ctrl[n - 1];
        pts.push([last[0] + (rand() - 0.5) * wobAmp, last[1] + (rand() - 0.5) * wobAmp]);
      }
      return pts;
    }

    // 3D hemispherical dome height z(x, y): rim hugs z ≈ -0.05, lateral convexity bulges toward viewer.
    function domeZ(x, y) {
      const nx = x / 0.90;
      const ny = (y + 0.16) / 0.62;
      const r2 = nx * nx + ny * ny;
      return -0.05 - 0.30 * Math.sqrt(Math.max(0, 1 - Math.min(1, r2)));
    }
    const lift = (pts, zOff = 0) => pts.map(([x, y]) => [x, y, domeZ(x, y) + zOff]);

    // Sculpted lateral cortex silhouette: frontal pole, orbital tuck, temporal lobe,
    // pre-occipital notch, occipital pole, parietal crown.
    const cortex = spline([
      [-0.88,  0.02], // frontal pole
      [-0.85, -0.22],
      [-0.69, -0.48], // prefrontal curve
      [-0.38, -0.68],
      [ 0.00, -0.75], // superior crown
      [ 0.38, -0.68],
      [ 0.68, -0.48], // parietal-occipital arch
      [ 0.85, -0.20],
      [ 0.87,  0.05], // occipital pole
      [ 0.74,  0.22],
      [ 0.50,  0.22], // pre-occipital notch above cerebellum
      [ 0.28,  0.28],
      [ 0.00,  0.35], // temporal base
      [-0.30,  0.35],
      [-0.46,  0.27], // temporal pole
      [-0.44,  0.17], // Sylvian stem notch
      [-0.61,  0.21], // orbital frontal underside
      [-0.80,  0.16],
    ], 5, true, 0.005);

    // Subtle secondary sketchy pass offset in object space (like reinforcing ink with a fine pen).
    const cortexEcho = cortex.map(([x, y]) => [x + (rand() - 0.5) * 0.018, y + (rand() - 0.5) * 0.018]);

    // Flowing anatomical sulci draped on the 3D hemisphere dome.
    const primarySulci = [
      // Sylvian (lateral) fissure + ascending posterior branch
      [[-0.44, 0.17], [-0.27, 0.12], [-0.06, 0.03], [0.16, -0.06], [0.33, -0.15]],
      [[ 0.16, -0.06], [0.22, -0.19], [0.28, -0.26]],
      // Central sulcus (Rolando) meandering down-forward from crown
      [[ 0.07, -0.72], [0.02, -0.55], [-0.03, -0.38], [-0.08, -0.21], [-0.14, -0.07]],
    ].map((c) => lift(spline(c, 5, false, 0.004)));

    const gyriSulci = [
      // Frontal lobe gyri (superior, middle, inferior)
      [[-0.17, -0.66], [-0.23, -0.49], [-0.30, -0.34], [-0.24, -0.19]],
      [[-0.62, -0.42], [-0.45, -0.46], [-0.35, -0.36], [-0.44, -0.24], [-0.60, -0.22]],
      [[-0.78, -0.14], [-0.64, -0.09], [-0.50, -0.13], [-0.41, -0.03], [-0.56,  0.04], [-0.74,  0.02]],
      [[-0.50, -0.56], [-0.38, -0.54], [-0.30, -0.60]],
      [[-0.72,  0.11], [-0.58,  0.12], [-0.48,  0.08]],
      // Parietal & occipital gyri
      [[ 0.25, -0.64], [ 0.19, -0.47], [ 0.28, -0.34], [ 0.17, -0.23]],
      [[ 0.50, -0.52], [ 0.39, -0.42], [ 0.45, -0.27], [ 0.36, -0.16]],
      [[ 0.68, -0.34], [ 0.56, -0.24], [ 0.62, -0.09], [ 0.47, -0.04]],
      [[ 0.78, -0.11], [ 0.66,  0.02], [ 0.72,  0.13], [ 0.56,  0.14]],
      [[ 0.44, -0.07], [ 0.36,  0.04], [ 0.46,  0.12]],
      // Temporal lobe sulci (parallel undulating folds under Sylvian)
      [[-0.36,  0.23], [-0.17,  0.20], [ 0.03,  0.14], [ 0.22,  0.07], [ 0.37,  0.06]],
      [[-0.25,  0.30], [-0.04,  0.26], [ 0.16,  0.20], [ 0.33,  0.17]],
    ].map((c) => lift(spline(c, 5, false, 0.004)));

    // Delicate directional engraving hatches tucked along lower occipital/temporal rim
    // and frontal underside for sculpted chiaroscuro volume.
    const hatches = [];
    const hatchRegions = [
      // Occipital lower-back shadow
      { n: 10, x0: 0.52, y0: 0.17, x1: 0.80, y1: -0.06, dx: -0.055, dy: -0.045 },
      // Temporal underside shadow
      { n: 11, x0: -0.34, y0: 0.31, x1: 0.22, y1: 0.25, dx: -0.025, dy: -0.055 },
      // Frontal underside shadow
      { n: 6, x0: -0.78, y0: 0.13, x1: -0.52, y1: 0.17, dx: 0.02, dy: -0.045 },
    ];
    for (const r of hatchRegions) {
      for (let i = 0; i < r.n; i++) {
        const f = i / Math.max(1, r.n - 1);
        const bx = r.x0 + (r.x1 - r.x0) * f + (rand() - 0.5) * 0.015;
        const by = r.y0 + (r.y1 - r.y0) * f + (rand() - 0.5) * 0.012;
        const len = 0.72 + rand() * 0.42;
        const p0 = [bx, by, domeZ(bx, by)];
        const p1 = [bx + r.dx * len, by + r.dy * len, domeZ(bx + r.dx * len, by + r.dy * len)];
        hatches.push({ p0, p1, a: 0.30 + rand() * 0.26 });
      }
    }

    // Cerebellum tucked smoothly under the occipital notch, with curved fanning folia.
    const cereb = spline([
      [0.29, 0.30], [0.51, 0.23], [0.72, 0.26],
      [0.78, 0.40], [0.68, 0.56], [0.48, 0.61],
      [0.32, 0.53], [0.26, 0.40],
    ], 5, true, 0.004);

    const folia = [];
    for (let k = 0; k < 8; k++) {
      const f = (k + 0.6) / 8.2;
      const sx = 0.30 + Math.sin(f * Math.PI) * 0.04;
      const sy = 0.32 + f * 0.21;
      const ex = 0.72 - Math.abs(f - 0.46) * 0.14;
      const ey = 0.27 + f * 0.28;
      const mx = (sx + ex) * 0.52;
      const my = (sy + ey) * 0.5 + (f - 0.45) * 0.075;
      folia.push(spline([[sx, sy], [mx, my], [ex, ey]], 4, false, 0.003));
    }

    // Brainstem: smooth rounded pons bulge tapering into medulla oblongata.
    const stemFront = spline([[0.03, 0.34], [0.00, 0.44], [0.07, 0.55], [0.12, 0.70], [0.14, 0.86]], 5, false, 0.003);
    const stemBack  = spline([[0.27, 0.42], [0.28, 0.56], [0.27, 0.72], [0.28, 0.86]], 5, false, 0.003);
    const ponsLines = [
      spline([[0.03, 0.41], [0.13, 0.43], [0.23, 0.42]], 4, false, 0.002),
      spline([[0.03, 0.47], [0.14, 0.49], [0.24, 0.47]], 4, false, 0.002),
      spline([[0.07, 0.53], [0.16, 0.54], [0.25, 0.52]], 4, false, 0.002),
    ];

    // Subcortical habit loop inside the brain volume (z ≈ +0.02..+0.06, real 3D parallax!).
    // 1) Basal Ganglia (graceful caudate/striatum C-arch)
    const basalGanglia = spline([
      [-0.27, -0.05], [-0.24, -0.21], [-0.06, -0.31], [0.14, -0.26],
      [ 0.25, -0.10], [ 0.22,  0.03], [ 0.14, -0.01], [0.14, -0.11],
      [ 0.03, -0.19], [-0.11, -0.15], [-0.17, -0.03],
    ], 4, true, 0.003);

    const bgHatch = [];
    for (let k = 0; k < 7; k++) {
      const a = -2.45 + k * 0.34;
      const r0 = 0.14, r1 = 0.24;
      bgHatch.push([
        [0.01 + Math.cos(a) * r0, -0.05 + Math.sin(a) * r0 * 0.92, 0.03],
        [0.01 + Math.cos(a + 0.12) * r1, -0.05 + Math.sin(a + 0.12) * r1 * 0.92, 0.03],
      ]);
    }

    // 2) Thalamus (smooth almond relay core inside the arch)
    const thalamus = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      thalamus.push([
        0.02 + Math.cos(a) * 0.125 + (rand() - 0.5) * 0.003,
        0.01 + Math.sin(a) * 0.078 + (rand() - 0.5) * 0.003,
      ]);
    }

    // 3) Hippocampus (graceful seahorse curl sweeping into medial temporal lobe)
    const hippocampus = spline([
      [-0.10, 0.17], [0.02, 0.23], [0.16, 0.20], [0.25, 0.10],
      [ 0.24, 0.02], [0.18, 0.09], [0.09, 0.14], [-0.03, 0.13],
    ], 4, false, 0.003);

    // 4) Smooth curved circuit routing paths
    const routePfcBg = spline([[-0.60, -0.18], [-0.44, -0.20], [-0.27, -0.15]], 5, false, 0.002);
    const routeBgMot = spline([[ 0.04, -0.28], [ 0.09, -0.44], [ 0.05, -0.60]], 5, false, 0.002);
    const routeReplay = spline([[-0.08, 0.18], [-0.34, 0.13], [-0.56, 0.00], [-0.66, -0.12]], 5, false, 0.002);

    return {
      cortex, cortexEcho, primarySulci, gyriSulci, hatches,
      cereb, folia, stemFront, stemBack, ponsLines,
      basalGanglia, bgHatch, thalamus, hippocampus,
      routePfcBg, routeBgMot, routeReplay,
    };
  }

  function drawBrain(cx, cy, scale, t, mx, my, baseAlpha) {
    const B = brainModel ??= buildBrainModel();
    const rand = mulberry32(808);
    const rx = 0.20 + my * 0.13 + Math.sin(t * 0.22) * 0.035;
    const ry = -0.34 + mx * 0.18 + Math.cos(t * 0.18) * 0.045;
    const rz = -0.03;
    const P = createProjector(rotatePitchFirst(rx, ry, rz), scale, cx, cy);

    // 1) Far contralateral hemisphere (delicate dashed depth silhouette behind in 3D)
    const farCortex = B.cortex.map(([x, y]) => P([x * 0.94 + 0.07, y * 0.94 - 0.05, 0.30]));
    smoothStroke(farCortex, INK_DARK, baseAlpha * 0.26, 0.85, true, [4, 5]);

    // 2) Brainstem (pons + medulla) & cerebellum behind the main lateral cortex rim
    const stemF = B.stemFront.map(([x, y]) => P([x, y, 0.02]));
    const stemB = B.stemBack.map(([x, y]) => P([x, y, 0.04]));
    smoothStroke(stemF, INK_DARK, baseAlpha * 0.92, 1.1);
    smoothStroke(stemB, INK_DARK, baseAlpha * 0.88, 1.05);
    for (const pl of B.ponsLines) {
      smoothStroke(pl.map(([x, y]) => P([x, y, 0.01])), INK_DARK, baseAlpha * 0.40, 0.72);
    }

    const cerebPts = B.cereb.map(([x, y]) => P([x, y, -0.03]));
    ctx.save();
    ctx.beginPath();
    cerebPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = inkStyle(INK_DARK, baseAlpha * 0.07);
    ctx.fill();
    ctx.restore();
    smoothStroke(cerebPts, INK_DARK, baseAlpha * 0.96, 1.08, true);
    for (const f of B.folia) {
      smoothStroke(f.map(([x, y]) => P([x, y, -0.04])), INK_DARK, baseAlpha * 0.48, 0.76);
    }

    // 3) Translucent graphite vellum wash across the lateral hemisphere
    const frontCortex = B.cortex.map(([x, y]) => P([x, y, -0.05]));
    ctx.save();
    ctx.beginPath();
    frontCortex.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = inkStyle(INK_DARK, baseAlpha * 0.045);
    ctx.fill();
    ctx.restore();

    // 4) Subcortical habit-loop circuit nestled inside the 3D brain volume (cobalt ballpoint)
    const bgPts = B.basalGanglia.map(([x, y]) => P([x, y, 0.03]));
    ctx.save();
    ctx.beginPath();
    bgPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = inkStyle(INK_BLUE, baseAlpha * 0.13);
    ctx.fill();
    ctx.clip();
    for (const [a, b] of B.bgHatch) {
      smoothStroke([P(a), P(b)], INK_BLUE, baseAlpha * 0.56, 0.78);
    }
    ctx.restore();
    smoothStroke(bgPts, INK_BLUE, baseAlpha * 1.25, 1.18, true);

    const thalPts = B.thalamus.map(([x, y]) => P([x, y, 0.05]));
    smoothStroke(thalPts, INK_BLUE, baseAlpha * 0.82, 0.9, true);

    const hippoPts = B.hippocampus.map(([x, y]) => P([x, y, 0.05]));
    smoothStroke(hippoPts, INK_BLUE, baseAlpha * 1.15, 1.08);

    // Smooth curved circuit routing arcs (PFC -> Basal Ganglia -> Motor, Hippocampus ⇢ PFC)
    const r1 = B.routePfcBg.map(([x, y], i, a) => P([x, y, -0.14 + (i / (a.length - 1)) * 0.17]));
    smoothStroke(r1, INK_BLUE, baseAlpha * 1.08, 1.02);
    smoothArrowHead(r1[r1.length - 3], r1[r1.length - 1], INK_BLUE, baseAlpha * 1.08, 1.0, 6.5);

    const r2 = B.routeBgMot.map(([x, y], i, a) => P([x, y, 0.03 - (i / (a.length - 1)) * 0.20]));
    smoothStroke(r2, INK_BLUE, baseAlpha * 1.0, 0.98);
    smoothArrowHead(r2[r2.length - 3], r2[r2.length - 1], INK_BLUE, baseAlpha * 1.0, 0.98, 6.5);

    const r3 = B.routeReplay.map(([x, y], i, a) => P([x, y, 0.05 - (i / (a.length - 1)) * 0.22]));
    smoothStroke(r3, INK_BLUE, baseAlpha * 0.78, 0.88, false, [3, 4]);
    smoothArrowHead(r3[r3.length - 3], r3[r3.length - 1], INK_BLUE, baseAlpha * 0.78, 0.88, 6);

    // 5) 3D lateral cortex folds (primary fissures confident, secondary gyri delicate) + engraving hatches
    for (const h of B.hatches) {
      smoothStroke([P(h.p0), P(h.p1)], INK_DARK, baseAlpha * h.a, 0.72);
    }
    for (const sq of B.gyriSulci) {
      smoothStroke(sq.map((pt) => P(pt)), INK_DARK, baseAlpha * 0.56, 0.86);
    }
    for (const sq of B.primarySulci) {
      smoothStroke(sq.map((pt) => P(pt)), INK_DARK, baseAlpha * 0.86, 1.04);
    }

    // 6) Sculpted double-pass ink contour of the lateral cortex (confident stroke + fine echo)
    smoothStroke(frontCortex, INK_DARK, baseAlpha * 1.18, 1.32, true);
    const echoCortex = B.cortexEcho.map(([x, y]) => P([x, y, -0.05]));
    smoothStroke(echoCortex, INK_DARK, baseAlpha * 0.36, 0.78, true);

    // 7) Clean curved leader callouts & handwritten notebook annotations (compact & margin-safe)
    const leader = (pts, ink, alpha) => {
      const sp = pts.map((pt) => P(pt));
      smoothStroke(sp, ink, alpha, 0.85);
      smoothArrowHead(sp[sp.length - 2], sp[sp.length - 1], ink, alpha, 0.85, 5.5);
    };

    const pfcPt = P([-0.74, -0.78, -0.08]);
    leader([[-0.74, -0.68, -0.08], [-0.70, -0.52, -0.14], [-0.62, -0.36, -0.18]], INK_DARK, baseAlpha * 0.84);
    handText("PFC (plan)", pfcPt.x - 40, pfcPt.y - 4, 18, -0.05, rand, INK_DARK, baseAlpha * 1.08);

    const bgPt = P([0.24, -0.96, 0]);
    leader([[0.18, -0.86, 0], [0.12, -0.56, 0.01], [0.06, -0.30, 0.03]], INK_BLUE, baseAlpha * 0.96);
    handText("basal ganglia", bgPt.x - 32, bgPt.y - 10, 20, -0.03, rand, INK_BLUE, baseAlpha * 1.24, { circle: true });
    handText("(habit cache)", bgPt.x - 18, bgPt.y + 12, 17, 0.02, rand, INK_BLUE, baseAlpha * 1.04);

    const hipPt = P([-0.54, 0.62, 0]);
    leader([[-0.38, 0.56, 0], [-0.20, 0.42, 0.03], [-0.04, 0.24, 0.05]], INK_BLUE, baseAlpha * 0.86);
    handText("hippocampus", hipPt.x - 56, hipPt.y + 8, 18, 0.03, rand, INK_BLUE, baseAlpha * 1.12);

    const cerPt = P([0.66, 0.72, 0]);
    leader([[0.66, 0.64, 0], [0.64, 0.56, -0.02], [0.60, 0.48, -0.04]], INK_DARK, baseAlpha * 0.80);
    handText("cerebellum", cerPt.x - 28, cerPt.y + 10, 18, -0.04, rand, INK_DARK, baseAlpha * 0.98);

    handText("amygdala?", cx - scale * 0.96, cy + scale * 0.34, 17, -0.07, rand, INK_DARK, baseAlpha * 0.74, { scratchOut: true });
    handText("cortico-striatal loop", cx - scale * 0.46, cy + scale * 0.94, 18, 0.02, rand, INK_DARK, baseAlpha * 0.96, { underline: true });
  }


  return {
    transformer: drawTransformer,
    robot: drawRobotArm,
    polar: drawPolar,
    quadropic: drawQuadropicInertia,
    blackhole: drawBlackHole,
    brain: drawBrain,
    setContext(next) {
      ctx = next;
      ink.setContext(next);
    },
  };
}
