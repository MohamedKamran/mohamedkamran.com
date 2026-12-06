(() => {
  const canvas = document.getElementById("scratchpad");
  if (!canvas) return;

  function notifyReady() {
    canvas.classList.add("is-drawn");
    canvas.dispatchEvent(new Event("scratchpad:ready", { bubbles: true }));
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    notifyReady();
    return;
  }

  const sheet = document.querySelector(".sheet");
  // The text column the sketches fade behind: the homepage intro, or the first column on other pages.
  const prose = document.querySelector(".intro .main-col") || document.querySelector(".sheet .main-col");
  const scrollingElement = document.scrollingElement || document.documentElement;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const ink = createScratchpadInk(ctx);
  const drawings = createScratchpadDrawings(ctx, ink);

  // Each sketch is rendered into its own offscreen sprite. Scrolling only moves
  // sprites around (a few drawImage calls); the expensive path drawing happens
  // when the slow ambient drift or pointer tilt has actually changed the art.
  const ambientInterval = 1000 / 12; // the drift moves ~1-3px/s: sub-pixel steps at 12fps
  const tiltInterval = 1000 / 30; // tilt is eased, so 30fps re-renders read as continuous
  const tiltEpsilon = 0.003;
  const frameBudget = 5; // ms of sprite re-rendering per frame, beyond the first
  const preload = 240; // px beyond the viewport to keep sprites warm

  let frameId = null;
  let timerId = null;
  let layoutDirty = true;
  let composeDirty = true;
  let firstDraw = true;
  let lastFrameTime = null;
  let animationTime = 0;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let maxScroll = 0;
  let contentHeight = 0;
  let scene;
  let sprites = [];
  let noteSprites = [];
  let pointerX = 0;
  let pointerY = 0;
  let smoothX = 0;
  let smoothY = 0;
  let scrollY = window.scrollY;
  let smoothScroll = scrollY;

  function makeCanvas() {
    const c = document.createElement("canvas");
    return { canvas: c, ctx: c.getContext("2d") };
  }

  function sizeCanvas(c, w, h) {
    const pw = Math.max(1, Math.ceil(w * dpr));
    const ph = Math.max(1, Math.ceil(h * dpr));
    if (c.canvas.width !== pw || c.canvas.height !== ph) {
      c.canvas.width = pw;
      c.canvas.height = ph;
    } else {
      c.ctx.setTransform(1, 0, 0, 1, 0, 0);
      c.ctx.clearRect(0, 0, pw, ph);
    }
    c.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function releaseSprite(sprite) {
    if (!sprite.ready) return;
    sprite.ready = false;
    sprite.canvas.width = sprite.canvas.height = 0; // free the backing store
  }

  function updateLayout() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    contentHeight = scrollingElement.scrollHeight;
    maxScroll = Math.max(0, contentHeight - scrollingElement.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }

    layoutDirty = false;
    composeDirty = true;
    scene = layoutScratchpad(width, height, maxScroll, canvas.dataset.layout);
    if (!width || !height) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    sprites.forEach(releaseSprite);
    sprites = scene.items.map((item, i) => {
      const reuse = sprites[i] || makeCanvas();
      return Object.assign(reuse, {
        item,
        w: Math.ceil(item.right - item.left),
        h: Math.ceil(item.bottom - item.top),
        ready: false,
        time: 0,
        tiltX: 0,
        tiltY: 0,
      });
    });

    noteSprites = scene.notes.map((note, index) => buildNoteSprite(note, index));
    updateProseMask();
  }

  // Notes never change shape, so draw each one once per layout.
  function buildNoteSprite(note, index) {
    const sprite = makeCanvas();
    sprite.ctx.font = `${note.size}px ${HAND_FONT}`;
    const textWidth = sprite.ctx.measureText(note.text).width;
    const pad = 36;
    const w = textWidth * 1.25 + pad * 2;
    const h = note.size * 2 + pad * 2;
    const ox = textWidth * 0.12 + pad;
    const oy = h / 2;
    sizeCanvas(sprite, w, h);
    ink.setContext(sprite.ctx);
    ink.handText(note.text, ox, oy, note.size, note.tilt, mulberry32(909 + index), INK_DARK, scene.noteOpacity, note.opts);
    ink.setContext(ctx);
    return { ...sprite, note, w, h, ox, oy };
  }

  // The text column fades the sketches behind it. A CSS mask is composited on
  // the GPU instead of a full-canvas destination-out fill every frame.
  function updateProseMask() {
    let mask = "none";
    if (!scene.mobile && prose) {
      const { left, right } = prose.getBoundingClientRect();
      const fade = 72;
      const start = left - fade;
      const end = right + fade;
      const mid = (start + end) / 2;
      mask = `linear-gradient(to right, #000 ${start}px, rgba(0,0,0,0.52) ${left}px, rgba(0,0,0,0.42) ${mid}px, rgba(0,0,0,0.52) ${right}px, #000 ${end}px)`;
    }
    canvas.style.webkitMaskImage = mask;
    canvas.style.maskImage = mask;
  }

  function renderSprite(sprite, time, tiltX, tiltY) {
    const { item } = sprite;
    sizeCanvas(sprite, sprite.w, sprite.h);
    const c = sprite.ctx;
    const draw = drawings[item.name];
    drawings.setContext(c);
    if (item.zoom === 1) {
      draw(-item.left, -item.top, item.scale, time, tiltX, tiltY, item.opacity);
    } else {
      c.translate(-item.left, -item.top);
      c.scale(item.zoom, item.zoom);
      draw(0, 0, item.scale, time, tiltX, tiltY, item.opacity);
    }
    drawings.setContext(ctx);
    sprite.ready = true;
    sprite.time = time;
    sprite.tiltX = tiltX;
    sprite.tiltY = tiltY;
  }

  const snap = (v) => Math.round(v * dpr) / dpr;

  function compose() {
    ctx.clearRect(0, 0, width, height);
    for (const s of noteSprites) {
      const y = s.note.y - smoothScroll * s.note.depth;
      if (y + s.h < 0 || y - s.h > height) continue;
      ctx.drawImage(s.canvas, snap(s.note.x - s.ox), snap(y - s.oy), s.canvas.width / dpr, s.canvas.height / dpr);
    }
    for (const s of sprites) {
      if (!s.ready) continue;
      const y = s.item.y - smoothScroll * s.item.depth;
      if (y + s.item.bottom < 0 || y + s.item.top > height) continue;
      ctx.drawImage(s.canvas, snap(s.item.x + s.item.left), snap(y + s.item.top), s.canvas.width / dpr, s.canvas.height / dpr);
    }
  }

  // Bring sprites up to date, most urgent first, within a small time budget.
  function refreshSprites(time, tiltX, tiltY, force) {
    const due = [];
    for (const s of sprites) {
      if (!s.item.zoom) continue;
      const y = s.item.y - smoothScroll * s.item.depth;
      const onScreen = y + s.item.bottom >= 0 && y + s.item.top <= height;
      const near = y + s.item.bottom >= -preload && y + s.item.top <= height + preload;
      if (!near) {
        releaseSprite(s);
        continue;
      }
      if (!s.ready) {
        due.push({ s, urgency: onScreen ? 3 : 1 });
        continue;
      }
      if (!onScreen) continue;
      const age = (time - s.time) * 1000;
      const tiltOff = age >= tiltInterval &&
        (Math.abs(s.tiltX - tiltX) > tiltEpsilon || Math.abs(s.tiltY - tiltY) > tiltEpsilon);
      const stale = age >= ambientInterval;
      if (force || tiltOff || stale) due.push({ s, urgency: tiltOff ? 2 : 1 + (time - s.time) });
    }
    if (!due.length) return false;

    due.sort((a, b) => b.urgency - a.urgency);
    const start = performance.now();
    let changed = false;
    for (let i = 0; i < due.length; i++) {
      const { s, urgency } = due[i];
      // Missing on-screen sprites and forced redraws always render; the rest share the budget.
      if (i > 0 && !force && urgency < 3 && performance.now() - start > frameBudget) break;
      renderSprite(s, time, tiltX, tiltY);
      changed = true;
    }
    return changed;
  }

  function requestFrame() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (frameId === null && !document.hidden) {
      frameId = requestAnimationFrame(render);
    }
  }

  // When nothing is moving, sleep until the next ambient tick instead of spinning rAF.
  function scheduleIdle(delay) {
    if (frameId !== null || timerId !== null || document.hidden) return;
    timerId = setTimeout(() => {
      timerId = null;
      requestFrame();
    }, delay);
  }

  function render(now) {
    frameId = null;
    if (layoutDirty) updateLayout();
    if (!width || !height) return;

    // Time-based easing keeps input response consistent across refresh rates.
    const elapsed = lastFrameTime === null ? 1000 / 60 : Math.min(now - lastFrameTime, 50);
    lastFrameTime = now;
    const reduced = motion.matches;
    const targetScroll = Math.max(0, Math.min(maxScroll, scrollY));
    const scrolling = !reduced && Math.abs(targetScroll - smoothScroll) > 0.15;
    const tilting = !reduced && !scene.mobile &&
      (Math.abs(pointerX - smoothX) > 0.001 || Math.abs(pointerY - smoothY) > 0.001);

    if (!reduced) animationTime += elapsed * 0.001;

    const ease = 1 - Math.exp(-elapsed / 90);
    const prevScroll = smoothScroll;
    smoothScroll = scrolling ? smoothScroll + (targetScroll - smoothScroll) * ease : targetScroll;
    smoothX = tilting ? smoothX + (pointerX - smoothX) * ease : pointerX;
    smoothY = tilting ? smoothY + (pointerY - smoothY) * ease : pointerY;

    const progress = maxScroll ? smoothScroll / maxScroll : 0;
    const time = reduced ? 0 : animationTime;
    const tiltX = reduced ? 0 : scene.mobile ? Math.sin(progress * Math.PI * 2) * 0.55 : smoothX;
    const tiltY = reduced ? 0 : scene.mobile ? (progress - 0.5) * 0.5 : smoothY;

    const forced = composeDirty && firstDraw;
    const spritesChanged = refreshSprites(time, tiltX, tiltY, forced);
    if (composeDirty || spritesChanged || smoothScroll !== prevScroll) {
      compose();
      composeDirty = false;
      if (firstDraw) {
        firstDraw = false;
        notifyReady();
      }
    }

    if (reduced) return;
    if (scrolling || tilting || sprites.some((s) => s.item.zoom && !s.ready && isNear(s))) {
      requestFrame();
    } else {
      // Next ambient refresh: when the oldest visible sprite comes due.
      let oldest = Infinity;
      for (const s of sprites) if (s.ready && isOnScreen(s)) oldest = Math.min(oldest, s.time);
      const wait = oldest === Infinity ? ambientInterval : ambientInterval - (animationTime - oldest) * 1000;
      if (wait <= 8) requestFrame();
      else scheduleIdle(wait);
    }
  }

  function isOnScreen(s) {
    const y = s.item.y - smoothScroll * s.item.depth;
    return y + s.item.bottom >= 0 && y + s.item.top <= height;
  }

  function isNear(s) {
    const y = s.item.y - smoothScroll * s.item.depth;
    return y + s.item.bottom >= -preload && y + s.item.top <= height + preload;
  }

  function invalidateLayout() {
    layoutDirty = true;
    composeDirty = true;
    requestFrame();
  }

  // Resizes fire constantly on phones as the browser toolbar slides in and out.
  // The canvas is sized to the large viewport so its size doesn't change then:
  // only rebuild when something the layout depends on actually did.
  function checkLayout() {
    if (layoutDirty) return;
    if (canvas.clientWidth !== width || canvas.clientHeight !== height ||
        Math.abs(scrollingElement.scrollHeight - contentHeight) > 1) {
      invalidateLayout();
    }
  }

  function updateScroll() {
    scrollY = window.scrollY;
    requestFrame();
  }

  function resetPointer() {
    pointerX = 0;
    pointerY = 0;
    if (!motion.matches) requestFrame();
  }

  window.addEventListener("resize", checkLayout);
  window.addEventListener("afterprint", invalidateLayout);
  window.addEventListener("scroll", updateScroll, { passive: true });
  window.addEventListener("pointermove", (event) => {
    if (!width || !height || scene.mobile || motion.matches || event.pointerType === "touch") return;
    pointerX = (event.clientX / width - 0.5) * 2;
    pointerY = (event.clientY / height - 0.5) * 2;
    requestFrame();
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", resetPointer);
  window.addEventListener("blur", resetPointer);

  if (typeof ResizeObserver !== "undefined" && sheet) {
    new ResizeObserver(checkLayout).observe(sheet, { box: "border-box" });
  }

  if (document.fonts) {
    const refreshFonts = () => {
      ink.clearTextWidths();
      invalidateLayout();
    };
    document.fonts.ready.then(refreshFonts);
    document.fonts.addEventListener("loadingdone", refreshFonts);
  }

  motion.addEventListener("change", () => {
    lastFrameTime = null;
    resetPointer();
    invalidateLayout();
  });

  document.addEventListener("visibilitychange", () => {
    lastFrameTime = null;
    if (document.hidden) {
      if (frameId !== null) cancelAnimationFrame(frameId);
      if (timerId !== null) clearTimeout(timerId);
      frameId = timerId = null;
      return;
    }
    scrollY = window.scrollY;
    requestFrame();
  });

  // Let the page paint before drawing the decorative canvas.
  frameId = requestAnimationFrame(() => {
    frameId = null;
    requestFrame();
  });
})();
