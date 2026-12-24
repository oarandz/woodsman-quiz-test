// Closest To • one scale for all the pins, one lane per player for legibility.
const fmt = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const number = value => fmt.format(value);

function el(parent, tag, cls, label) {
  const item = document.createElement(tag);
  item.className = "plot-" + cls;
  if (label !== undefined) item.textContent = label;
  parent.append(item);
  return item;
}

function bounds(numbers) {
  if (!numbers.length) return [0, 100];
  const lo = Math.min(...numbers), hi = Math.max(...numbers);
  const spread = Math.max(4, hi - lo, Math.abs(hi) * .1);
  const order = 10 ** Math.floor(Math.log10(spread / 4));
  const gap = Math.max(1, Math.ceil(spread / 4 / order) * order);
  const start = Math.floor((lo - spread * .13) / gap) * gap;
  const end = Math.ceil((hi + spread * .13) / gap) * gap;
  const left = lo >= 0 ? Math.max(0, start) : start;
  return [left, Math.max(left + 4, end)];
}

export function plot(root, {
  entries, actual, unit, me, playSound, stopSound,
  onFinish, revealed = false, onReady
}) {
  actual = Number(actual);
  const people = entries.map(p => ({ ...p, guess: Number(p.guess) }))
    .filter(p => Number.isFinite(p.guess)).sort((a, b) => a.guess - b.guess || a.name.localeCompare(b.name, "en-GB"));
  const guesses = people.map(p => p.guess);
  const nearest = Math.min(...guesses.map(g => Math.abs(g - actual)));
  const winners = people.filter(p => Math.abs(p.guess - actual) === nearest);
  // Initial tick values MUST depend exclusively on guesses.
  const initial = bounds(guesses);
  const final = actual > initial[1] || actual < initial[0]
    ? bounds([...guesses, actual]) : initial;
  let frame, running = false, disposed = false;
  let min, max;
  const pct = g => (g - min) / (max - min) * 100;

  root.replaceChildren();
  const box = el(root, "section", "box");
  box.setAttribute("aria-label", "Closest To number line");
  const top = el(box, "div", "top");
  const result = el(top, "div", "result");
  const caption = el(result, "div", "caption", "Correct answer");
  const counter = el(result, "div", "counter", "? ? ?");
  const suffix = el(result, "div", "unit");
  // The host supplies its own controls when listening for onReady.
  const button = onReady ? null : el(top, "button", "action", "Reveal answer");
  if (button) button.type = "button";
  const callout = el(box, "div", "callout");
  callout.setAttribute("role", "status");
  callout.setAttribute("aria-atomic", "true");

  const graph = el(box, "div", "graph");
  if (people.length > 4) {
    graph.tabIndex = 0;
    graph.setAttribute("role", "region");
    graph.setAttribute("aria-label", "Player guesses. Scroll to see all players.");
  }
  const header = el(graph, "div", "head");
  el(header, "div", "count", people.length + (people.length === 1 ? " guess" : " guesses"));
  const scale = el(header, "div", "scale");
  scale.setAttribute("aria-hidden", "true");
  const ticks = [0, .25, .5, .75, 1].map(frac => {
    const tick = el(scale, "span", "tick");
    tick.style.left = 100 * frac + "%";
    return tick;
  });
  const ruler = el(scale, "div", "ruler");
  el(ruler, "span", "needle");
  const pins = new Map();
  const rows = el(graph, "div", "rows");
  rows.setAttribute("role", "list");
  const lanes = people.map(p => {
    const mine = p.name === me;
    const row = el(rows, "div", "row");
    row.setAttribute("role", "listitem");
    row.classList.toggle("plot-me", mine);
    const label = el(row, "div", "label");
    el(label, "span", "name", p.name);
    if (mine) el(label, "span", "you", "You");
    const points = el(label, "div", "points");
    const lane = el(row, "div", "lane");
    el(lane, "div", "gap");
    const pin = el(lane, "div", "pin");
    const value = el(pin, "span", "value", number(p.guess));
    row.setAttribute("aria-label", p.name + (mine ? ", you" : "") + ", " + number(p.guess));
    el(label, "div", "compact", number(p.guess)).setAttribute("aria-hidden", "true");
    if (value.textContent.length > 7) value.classList.add("plot-long");
    if (!pins.has(p.guess)) {
      const dot = el(ruler, "span", "dot");
      dot.title = "";
      pins.set(p.guess, dot);
    }
    const dot = pins.get(p.guess);
    if (mine) dot.classList.add("plot-me");
    dot.title += (dot.title ? ", " : "") + p.name + " · " + number(p.guess);
    return {p, row, pin, points};
  });
  if (!people.length) el(graph, "div", "empty", "Nobody submitted a guess for this one.");

  function position([low, high]) {
    min = low;
    max = high;
    scale.classList.toggle("plot-wide", Math.max(Math.abs(min), Math.abs(max)) >= 100000);
    ticks.forEach((tick, i) => {
      tick.textContent = number(Math.round(min + i * (max - min) / 4));
    });
    for (const [guess, dot] of pins) dot.style.left = pct(guess) + "%";
    for (const {p, row, pin} of lanes) {
      const x = pct(p.guess);
      row.style.setProperty("--plot-x", x + "%");
      pin.classList.toggle("plot-left", x > 50);
    }
  }

  function spotlight(x, n) {
    box.style.setProperty("--plot-light", x + "%");
    counter.textContent = number(n);
  }

  function stop() {
    cancelAnimationFrame(frame);
    running = false;
    stopSound?.();
  }

  function showResult() {
    position(final);
    spotlight(pct(actual), actual);
    caption.textContent = "Correct answer";
    suffix.textContent = unit || "";
    box.dataset.phase = "done";
    if (button) button.textContent = "Replay reveal";
    counter.removeAttribute("aria-hidden");
    const summary = winners.length
      ? (nearest === 0 ? "Spot on" : "Closest") + " · " + winners.map(p => p.name).join(" & ")
        + (nearest === 0 ? "" : " · " + number(nearest) + " away")
      : "";
    callout.textContent = summary;
    callout.setAttribute("aria-label", [number(actual), unit, summary].filter(Boolean).join(" "));
    for (const {p, row, points} of lanes) {
      const distance = Math.abs(p.guess - actual);
      row.classList.toggle("plot-winner", distance === nearest);
      points.textContent = (distance === 0 ? "Exact" : number(distance) + " off") +
        " · " + number(p.points) + (Number(p.points) === 1 ? " pt" : " pts");
      row.setAttribute("aria-label", [p.name, number(p.guess), points.textContent].join(", "));
    }
  }

  function finish() {
    if (!running || disposed) return;
    running = false;
    showResult();
    onFinish?.();
  }

  function start() {
    if (!disposed && box.dataset.phase === "ready") run();
  }

  function skip() {
    if (disposed || !running) return;
    cancelAnimationFrame(frame);
    stopSound?.();
    finish();
  }

  function replay() {
    if (disposed || box.dataset.phase !== "done") return;
    stopSound?.();
    run();
  }

  function toggle() {
    if (running) skip();
    else if (box.dataset.phase === "done") replay();
    else start();
  }

  function run() {
    running = true;
    box.dataset.phase = "running";
    counter.setAttribute("aria-hidden", "true");
    caption.textContent = "Finding the answer";
    if (button) button.textContent = "Skip reveal";
    callout.textContent = "";
    callout.removeAttribute("aria-label");
    suffix.textContent = "";
    for (const {row, points, p} of lanes) {
      row.setAttribute("aria-label", p.name + ", " + number(p.guess));
      row.classList.remove("plot-winner");
      points.textContent = "";
    }
    position(initial);
    spotlight(0, min);
    counter.style.animation = callout.style.animation = "";
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return;
    }
    // Sound is optional. The visual reveal never depends on an autoplay grant.
    try { Promise.resolve(playSound?.()).catch(() => {}); } catch {}
    const startTime = performance.now();
    let expanded = false;
    function draw(now) {
      if (!running || disposed) return;
      const t = Math.max(0, (now - startTime) / 10000);
      if (t >= 1) return finish();
      // Two sweeps, then slow into the answer on the last beat.
      if (t >= .6 && !expanded && final !== initial) {
        expanded = true;
        position(final);
      }
      const x = t < .72
        ? 50 - 50 * Math.cos(t / .72 * 4 * Math.PI)
        : pct(actual) * (1 - Math.pow(1 - (t - .72) / .28, 1.65));
      spotlight(x, Math.round(min + (max - min) * x / 100));
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
  }

  box.dataset.phase = "ready";
  if (revealed) {
    // Re-enter an already revealed question without a new completion event.
    counter.style.animation = callout.style.animation = "none";
    showResult();
  } else {
    position(initial);
  }
  button?.addEventListener("click", toggle);
  onReady?.({ start, skip, replay });
  return () => {
    if (disposed) return;
    disposed = true;
    button?.removeEventListener("click", toggle);
    stop();
    box.remove();
  };
}
