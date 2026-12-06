const INK_BLUE = [20, 50, 134];  // classic ballpoint blue
const INK_DARK = [24, 24, 26];   // dark gel pen / graphite
const HAND_FONT = '"Reenie Beanie", "Bradley Hand", "Segoe Print", cursive';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createScratchpadInk(initialCtx) {
  // Swappable so sketches can be rendered into cached offscreen sprites.
  let ctx = initialCtx;
  const textWidths = new Map();

  function inkStyle(ink, alpha) {
    return `rgba(${ink[0]}, ${ink[1]}, ${ink[2]}, ${alpha.toFixed(3)})`;
  }

  function penLine(a, b, rand, ink, alpha, width = 1.05, passes = 1, jitter = 1.15) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return;
    const nx = -dy / len;
    const ny = dx / len;
    const segs = Math.max(3, Math.min(14, Math.ceil(len / 20)));

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let pass = 0; pass < passes; pass++) {
      ctx.beginPath();
      const over = (rand() - 0.32) * Math.min(4.2, len * 0.065);
      ctx.moveTo(
        a.x - (dx / len) * over + (rand() - 0.5) * jitter,
        a.y - (dy / len) * over + (rand() - 0.5) * jitter
      );
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const bow = Math.sin(t * Math.PI) * (rand() - 0.5) * jitter * 2.0;
        ctx.lineTo(
          a.x + dx * t + nx * bow + (rand() - 0.5) * jitter * 0.65,
          a.y + dy * t + ny * bow + (rand() - 0.5) * jitter * 0.65
        );
      }
      ctx.lineTo(
        b.x + (dx / len) * over + (rand() - 0.5) * jitter,
        b.y + (dy / len) * over + (rand() - 0.5) * jitter
      );
      ctx.strokeStyle = inkStyle(ink, alpha * (pass === 0 ? 1 : 0.5));
      ctx.lineWidth = width * (pass === 0 ? 1 : 0.76);
      ctx.stroke();
    }
  }

  function penPath(pts, rand, ink, alpha, width = 1.05, closed = false, jitter = 0.9, dash = null) {
    if (pts.length < 2) return;
    ctx.save();
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const ox = (rand() - 0.5) * jitter;
      const oy = (rand() - 0.5) * jitter;
      if (i === 0) ctx.moveTo(p.x + ox, p.y + oy);
      else ctx.lineTo(p.x + ox, p.y + oy);
    }
    if (closed) {
      const p0 = pts[0];
      ctx.lineTo(p0.x + (rand() - 0.5) * jitter * 2.2, p0.y + (rand() - 0.5) * jitter * 2.2);
    }
    ctx.strokeStyle = inkStyle(ink, alpha);
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
  }

  function penArrow(a, b, rand, ink, alpha, width = 1.05) {
    penLine(a, b, rand, ink, alpha, width, 1, 0.95);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const head = 7.5;
    penLine(
      b,
      { x: b.x - Math.cos(ang - 0.46) * head, y: b.y - Math.sin(ang - 0.46) * head },
      rand, ink, alpha, width * 0.9, 1, 0.5
    );
    penLine(
      b,
      { x: b.x - Math.cos(ang + 0.42) * head, y: b.y - Math.sin(ang + 0.42) * head },
      rand, ink, alpha, width * 0.9, 1, 0.5
    );
  }

  function handText(text, x, y, size, tilt, rand, ink, alpha, opts = {}) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt + (rand() - 0.5) * 0.035);
    ctx.font = `${size}px ${HAND_FONT}`;
    ctx.fillStyle = inkStyle(ink, alpha);
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, 0);

    if (!opts.underline && !opts.circle && !opts.scratchOut) {
      ctx.restore();
      return;
    }

    const key = size + ":" + text;
    let w = textWidths.get(key);
    if (w === undefined) {
      w = ctx.measureText(text).width;
      textWidths.set(key, w);
    }

    if (opts.underline) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        pts.push({ x: (w * i) / 8 + (rand() - 0.5) * 2, y: size * 0.34 + (rand() - 0.5) * 2.2 });
      }
      penPath(pts, rand, ink, alpha * 0.82, 0.9, false, 0.5);
    }

    if (opts.circle) {
      const pts = [];
      const rx = w * 0.58 + 7;
      const ry = size * 0.44 + 4;
      const cx = w * 0.48;
      for (let i = 0; i <= 22; i++) {
        const a = (i / 20) * Math.PI * 2;
        pts.push({
          x: cx + Math.cos(a) * rx + (rand() - 0.5) * 2.4,
          y: Math.sin(a) * ry + (rand() - 0.5) * 1.9,
        });
      }
      penPath(pts, rand, ink, alpha * 0.78, 0.95, false, 0.6);
    }

    if (opts.scratchOut) {
      const pts = [];
      const steps = Math.max(9, Math.floor(w / 5.5));
      for (let i = 0; i <= steps; i++) {
        pts.push({
          x: -3 + ((w + 6) * i) / steps,
          y: (i % 2 === 0 ? -1 : 1) * (size * 0.22 + rand() * 3.8),
        });
      }
      penPath(pts, rand, ink, alpha * 0.92, 1.05, false, 0.8);
    }
    ctx.restore();
  }

  function drawPenTestCoil(cx, cy, rand, ink, alpha, len = 44) {
    const pts = [];
    for (let i = 0; i <= len; i++) {
      const t = i * 0.56;
      pts.push({
        x: cx + i * 0.92 + Math.cos(t) * (5 + (i % 5)),
        y: cy + Math.sin(t * 1.15) * (6.5 + rand() * 3.8),
      });
    }
    penPath(pts, rand, ink, alpha * 0.85, 0.95, false, 0.4);
  }

  function smoothStroke(pts, ink, alpha, width, closed = false, dash = null) {
    const n = pts.length;
    if (n < 2 || alpha <= 0.002) return;
    ctx.save();
    if (dash) ctx.setLineDash(dash);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (closed) {
      ctx.moveTo((pts[n - 1].x + pts[0].x) / 2, (pts[n - 1].y + pts[0].y) / 2);
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const q = pts[(i + 1) % n];
        ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
      }
    } else {
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < n - 1; i++) {
        const p = pts[i];
        const q = pts[i + 1];
        ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
      }
      ctx.lineTo(pts[n - 1].x, pts[n - 1].y);
    }
    ctx.strokeStyle = inkStyle(ink, alpha);
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
  }

  // A pencil stroke from a to b with baked jitter j: bowed, overshooting, sometimes gone over twice.
  function roughSeg(a, b, j, ink, alpha, width) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.8 || alpha <= 0.002) return;
    const ux = dx / len, uy = dy / len;
    const over = Math.min(3.2, len * 0.12);
    const bow = j.bow * Math.min(3.5, len * 0.14);
    const draw = (ox, oy, al, wd, bowK) => {
      const sx = a.x - ux * j.o0 * over + ox, sy = a.y - uy * j.o0 * over + oy;
      const ex = b.x + ux * j.o1 * over + ox, ey = b.y + uy * j.o1 * over + oy;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo((sx + ex) / 2 - uy * bow * bowK, (sy + ey) / 2 + ux * bow * bowK, ex, ey);
      ctx.strokeStyle = inkStyle(ink, al);
      ctx.lineWidth = wd;
      ctx.stroke();
    };
    ctx.lineCap = "round";
    draw(0, 0, alpha, width, 1);
    if (j.twice) draw(j.dx * 2.2, j.dy * 2.2, alpha * 0.45, width * 0.7, -0.6);
  }

  function smoothArrowHead(from, tip, ink, alpha, width, size = 7.5) {
    const ang = Math.atan2(tip.y - from.y, tip.x - from.x);
    smoothStroke(
      [
        { x: tip.x - Math.cos(ang - 0.45) * size, y: tip.y - Math.sin(ang - 0.45) * size },
        tip,
        { x: tip.x - Math.cos(ang + 0.45) * size, y: tip.y - Math.sin(ang + 0.45) * size },
      ],
      ink, alpha, width
    );
  }

  return {
    inkStyle, penLine, penPath, penArrow, handText, drawPenTestCoil,
    smoothStroke, roughSeg, smoothArrowHead,
    clearTextWidths: () => textWidths.clear(),
    setContext: (next) => { ctx = next; },
  };
}
