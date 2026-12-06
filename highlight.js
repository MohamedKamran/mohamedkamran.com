// Sweep the highlighter across each .key phrase as it scrolls into view.
// On the homepage, wait until the intro and entrance have finished.
(() => {
  const keys = [...document.querySelectorAll(".key")];
  if (!keys.length || !("IntersectionObserver" in window)) {
    keys.forEach((el) => el.classList.add("is-drawn"));
    return;
  }

  const root = document.documentElement;
  const entering = () => root.classList.contains("is-intro") || root.classList.contains("is-entering");
  let queue = [];
  let timer;

  // Phrases that come into view together are drawn one after another.
  const flush = () => {
    if (entering()) return;
    queue.forEach((el, i) => {
      el.style.transitionDelay = `${i * 160}ms`;
      el.classList.add("is-drawn");
    });
    queue = [];
  };

  const schedule = (delay) => {
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        queue.push(entry.target);
      }
      if (queue.length) schedule(120);
    },
    { rootMargin: "0px 0px -12% 0px" }
  );
  keys.forEach((el) => observer.observe(el));

  // Once the entrance ends, give the sections a moment to fade in, then draw.
  new MutationObserver(() => {
    if (!entering() && queue.length) schedule(700);
  }).observe(root, { attributes: true, attributeFilter: ["class"] });
})();
