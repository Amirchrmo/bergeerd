import { useCallback, useEffect, useRef, useState } from "react";
import { Heart, Pause, Play, RotateCcw, Sparkles, Trophy, Zap } from "lucide-react";
import { LAYER_SPECS, LayerDefs } from "@/themes/ember/components/burger/layerArt";
import type { LayerKind } from "@/themes/ember/lib/burgerLayers";
import { toPersianDigits } from "@/core/format";
import { cn } from "@/lib/utils";

/* ============================================================
   "برگرساز" — Burger builder, an arcade catching game.

   Ingredients fall from the sky; slide the bun (drag, mouse or arrow
   keys) to catch them and the burger grows layer by layer. A golden
   top bun finishes the burger for a big bonus. Junk (a fly, a bone,
   an old shoe) costs a life and knocks the top layer off. Catching in
   a row builds a combo multiplier; everything speeds up over time.

   The falling items and the score pops are moved imperatively every
   frame (no React render per frame); React only re-renders when
   something is caught, missed or the game changes state.
   ============================================================ */

/* ---------------- world ---------------- */
const W = 360;
const H = 480;
/** Centre line of the bottom bun's top face. */
const BASE_Y = 448;
const PLAYER_S = 0.44;
const ITEM_S = 0.3;
const CATCH_HALF = 54;
const MAX_FILLINGS = 12;
const MAX_LIVES = 3;
const BEST_KEY = "bergeerd_builder_best";
const SVG_NS = "http://www.w3.org/2000/svg";

const GOOD: LayerKind[] = [
  "patty",
  "patty",
  "cheddar",
  "lettuce",
  "tomato",
  "onion",
  "pickles",
  "bacon",
  "jalapeno",
  "mushroom",
  "chicken",
  "smokedCheese",
  "caramelOnion",
];
const JUNK = ["🪰", "🦴", "👟"];

type ItemType =
  | { t: "good"; layer: LayerKind }
  | { t: "junk"; glyph: number }
  | { t: "bun" }
  | { t: "life" };

interface Faller {
  type: ItemType;
  x: number;
  y: number;
  vy: number;
  rot: number;
  vr: number;
  el: SVGGElement;
}

interface Pop {
  el: SVGTextElement;
  x: number;
  y: number;
  age: number;
}

interface Engine {
  time: number;
  spawnIn: number;
  px: number;
  targetX: number;
  keyDir: number;
  items: Faller[];
  pops: Pop[];
  stack: LayerKind[];
  score: number;
  combo: number;
  lives: number;
  served: number;
  bunFalling: boolean;
}

type Status = "idle" | "playing" | "paused" | "over";

interface Hud {
  score: number;
  combo: number;
  lives: number;
  served: number;
}

const newEngine = (): Engine => ({
  time: 0,
  spawnIn: 0.6,
  px: W / 2,
  targetX: W / 2,
  keyDir: 0,
  items: [],
  pops: [],
  stack: [],
  score: 0,
  combo: 0,
  lives: MAX_LIVES,
  served: 0,
  bunFalling: false,
});

const multiplier = (combo: number) => Math.min(5, 1 + Math.floor(combo / 5));

/** Gap between a layer's line and the one under it, in the stack. */
const step = (k: LayerKind) => Math.max(LAYER_SPECS[k].t, 8) * PLAYER_S;

/** Line offsets (≤ 0, relative to BASE_Y) of each filling, bottom up. */
function stackLines(stack: LayerKind[]): number[] {
  const lines: number[] = [];
  let line = 0;
  for (const k of stack) {
    line -= step(k);
    lines.push(line);
  }
  return lines;
}

/** Where a falling item lands: just above the stack's top face. */
const catchY = (stack: LayerKind[]) => {
  const lines = stackLines(stack);
  return BASE_Y + (lines.length ? lines[lines.length - 1] : 0) - 6;
};

const symId = (k: string) => `gm-sym-${k}`;
const gid = (n: string) => `gm-${n}`;

/** Moves the player's burger to x. */
function placeAt(el: SVGGElement | null, x: number) {
  el?.setAttribute("transform", `translate(${x.toFixed(1)} ${BASE_Y})`);
}

function readBest(): number {
  try {
    const v = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

/* ============================================================ */

const GameSection = () => {
  const [status, setStatus] = useState<Status>("idle");
  const [hud, setHud] = useState<Hud>({ score: 0, combo: 0, lives: MAX_LIVES, served: 0 });
  const [stack, setStack] = useState<LayerKind[]>([]);
  const [best, setBest] = useState(0);
  const [newRecord, setNewRecord] = useState(false);
  const [serving, setServing] = useState<{ key: number; x: number; layers: LayerKind[] } | null>(
    null,
  );

  const eng = useRef<Engine>(newEngine());
  const arenaRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<SVGGElement>(null);
  const popsRef = useRef<SVGGElement>(null);
  const playerRef = useRef<SVGGElement>(null);

  useEffect(() => setBest(readBest()), []);

  useEffect(() => placeAt(playerRef.current, W / 2), []);

  /* ---------------- start / pause ---------------- */
  const start = useCallback(() => {
    itemsRef.current?.replaceChildren();
    popsRef.current?.replaceChildren();
    eng.current = newEngine();
    placeAt(playerRef.current, W / 2);
    setStack([]);
    setHud({ score: 0, combo: 0, lives: MAX_LIVES, served: 0 });
    setNewRecord(false);
    setServing(null);
    setStatus("playing");
  }, []);

  // Pause when the board scrolls away or the tab is hidden.
  useEffect(() => {
    if (status !== "playing") return;
    const pause = () => setStatus((s) => (s === "playing" ? "paused" : s));
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) pause();
      },
      { threshold: 0.35 },
    );
    if (arenaRef.current) io.observe(arenaRef.current);
    const onVis = () => document.hidden && pause();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [status]);

  /* ---------------- keyboard ---------------- */
  useEffect(() => {
    if (status !== "playing") return;
    const held = new Set<string>();
    const sync = () => {
      // RTL page, but arrows mean screen directions.
      eng.current.keyDir =
        (held.has("ArrowRight") || held.has("d") ? 1 : 0) -
        (held.has("ArrowLeft") || held.has("a") ? 1 : 0);
    };
    const down = (e: KeyboardEvent) => {
      if (!["ArrowLeft", "ArrowRight", "a", "d"].includes(e.key)) return;
      e.preventDefault();
      held.add(e.key);
      sync();
    };
    const up = (e: KeyboardEvent) => {
      held.delete(e.key);
      sync();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      eng.current.keyDir = 0;
    };
  }, [status]);

  /* ---------------- pointer ---------------- */
  const onPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (status !== "playing") return;
    if (e.pointerType !== "mouse" && e.type === "pointermove" && e.buttons === 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    eng.current.targetX = ((e.clientX - r.left) / r.width) * W;
  };

  /* ---------------- game loop ---------------- */
  useEffect(() => {
    if (status !== "playing") return;
    const e = eng.current;
    const itemsLayer = itemsRef.current!;
    const popsLayer = popsRef.current!;
    let raf = 0;
    let last = performance.now();

    const sync = () =>
      setHud({ score: e.score, combo: e.combo, lives: e.lives, served: e.served });

    const pop = (text: string, x: number, y: number, color: string, size = 22) => {
      const el = document.createElementNS(SVG_NS, "text");
      el.textContent = text;
      el.setAttribute("text-anchor", "middle");
      el.setAttribute("fill", color);
      el.setAttribute("font-size", String(size));
      el.setAttribute("font-family", "Rezvan, Vazirmatn, sans-serif");
      el.setAttribute("stroke", "rgba(40,0,0,0.55)");
      el.setAttribute("stroke-width", "3");
      el.setAttribute("paint-order", "stroke");
      popsLayer.appendChild(el);
      e.pops.push({ el, x, y, age: 0 });
    };

    const shake = () => {
      const a = arenaRef.current;
      if (!a) return;
      a.classList.remove("animate-shake");
      void a.offsetWidth; // restart the animation
      a.classList.add("animate-shake");
      try {
        navigator.vibrate?.(70);
      } catch {
        /* unsupported */
      }
    };

    const spawn = () => {
      const fill = e.stack.length;
      let type: ItemType;
      const bunChance = fill >= 4 ? 0.1 + fill * 0.035 : 0;
      if (!e.bunFalling && (fill >= MAX_FILLINGS || Math.random() < bunChance)) {
        type = { t: "bun" };
        e.bunFalling = true;
      } else if (e.lives < MAX_LIVES && Math.random() < 0.03) {
        type = { t: "life" };
      } else if (Math.random() < Math.min(0.36, 0.16 + e.time * 0.004)) {
        type = { t: "junk", glyph: Math.floor(Math.random() * JUNK.length) };
      } else {
        type = { t: "good", layer: GOOD[Math.floor(Math.random() * GOOD.length)] };
      }

      const g = document.createElementNS(SVG_NS, "g");
      const use = document.createElementNS(SVG_NS, "use");
      if (type.t === "good" || type.t === "bun") {
        const kind: LayerKind = type.t === "bun" ? "bunTop" : type.layer;
        const spec = LAYER_SPECS[kind];
        const s = type.t === "bun" ? ITEM_S * 1.15 : ITEM_S;
        const h = (spec.top + spec.bottom + 8) * s;
        use.setAttribute("href", `#${symId(kind)}`);
        use.setAttribute("x", String(-120 * s));
        use.setAttribute("y", String(-h / 2));
        use.setAttribute("width", String(240 * s));
        use.setAttribute("height", String(h));
        if (type.t === "bun") g.setAttribute("filter", `url(#${gid("glow")})`);
      } else {
        const sym = type.t === "life" ? "life" : `junk${type.glyph}`;
        use.setAttribute("href", `#${symId(sym)}`);
        use.setAttribute("x", "-24");
        use.setAttribute("y", "-24");
        use.setAttribute("width", "48");
        use.setAttribute("height", "48");
      }
      g.appendChild(use);
      itemsLayer.appendChild(g);

      const speed = 150 + Math.min(e.time * 3.4, 210);
      e.items.push({
        type,
        x: 36 + Math.random() * (W - 72),
        y: -30,
        vy: speed * (type.t === "bun" ? 0.85 : 0.9 + Math.random() * 0.25),
        rot: (Math.random() - 0.5) * 40,
        vr: (Math.random() - 0.5) * (type.t === "good" ? 90 : 220),
        el: g,
      });
    };

    const caught = (it: Faller) => {
      const y = catchY(e.stack) - 18;
      switch (it.type.t) {
        case "good": {
          e.combo++;
          const pts = 10 * multiplier(e.combo);
          e.score += pts;
          if (e.stack.length < MAX_FILLINGS) e.stack = [...e.stack, it.type.layer];
          pop(`+${toPersianDigits(pts)}`, e.px, y, "#FFE38A");
          if (e.combo > 0 && e.combo % 5 === 0)
            pop(`کمبو ×${toPersianDigits(multiplier(e.combo))}`, W / 2, H * 0.4, "#ffffff", 30);
          break;
        }
        case "bun": {
          e.bunFalling = false;
          e.combo++;
          const layers = e.stack;
          const pts = (30 + layers.length * 20) * multiplier(e.combo);
          e.score += pts;
          e.served++;
          pop(`برگر کامل! +${toPersianDigits(pts)}`, W / 2, H * 0.36, "#FFC531", 30);
          setServing({ key: performance.now(), x: e.px, layers });
          e.stack = [];
          break;
        }
        case "junk": {
          e.lives--;
          e.combo = 0;
          e.stack = e.stack.slice(0, -1);
          pop("اَه!", e.px, y, "#ff8a8a", 28);
          shake();
          break;
        }
        case "life": {
          e.lives = Math.min(MAX_LIVES, e.lives + 1);
          pop("+❤", e.px, y, "#ff9aa2", 26);
          break;
        }
      }
      setStack(e.stack);
      sync();
      if (e.lives <= 0) {
        const record = e.score > readBest();
        if (record) {
          try {
            localStorage.setItem(BEST_KEY, String(e.score));
          } catch {
            /* ignore */
          }
          setBest(e.score);
        }
        setNewRecord(record);
        setStatus("over");
      }
    };

    const missed = (it: Faller) => {
      if (it.type.t === "bun") e.bunFalling = false;
      if (it.type.t === "good" || it.type.t === "bun") {
        if (e.combo > 0) {
          e.combo = 0;
          sync();
        }
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      e.time += dt;

      // player
      if (e.keyDir) e.targetX += e.keyDir * 430 * dt;
      const half = 120 * PLAYER_S;
      e.targetX = Math.min(W - half, Math.max(half, e.targetX));
      e.px += (e.targetX - e.px) * Math.min(1, dt * 16);
      placeAt(playerRef.current, e.px);

      // spawning
      e.spawnIn -= dt;
      if (e.spawnIn <= 0) {
        spawn();
        e.spawnIn = Math.max(0.4, 1.05 - e.time * 0.011) * (0.75 + Math.random() * 0.5);
      }

      // falling items
      const landY = catchY(e.stack);
      for (let i = e.items.length - 1; i >= 0; i--) {
        const it = e.items[i];
        const prevY = it.y;
        it.y += it.vy * dt;
        it.rot += it.vr * dt;
        it.el.setAttribute(
          "transform",
          `translate(${it.x.toFixed(1)} ${it.y.toFixed(1)}) rotate(${it.rot.toFixed(1)})`,
        );
        const crossed = prevY < landY && it.y >= landY;
        if (crossed && Math.abs(it.x - e.px) < CATCH_HALF) {
          it.el.remove();
          e.items.splice(i, 1);
          caught(it);
          if (e.lives <= 0) return; // the effect cleanup stops the loop
        } else if (it.y > H + 40) {
          it.el.remove();
          e.items.splice(i, 1);
          missed(it);
        }
      }

      // score pops
      for (let i = e.pops.length - 1; i >= 0; i--) {
        const p = e.pops[i];
        p.age += dt;
        p.el.setAttribute("x", p.x.toFixed(1));
        p.el.setAttribute("y", (p.y - p.age * 46).toFixed(1));
        p.el.setAttribute("opacity", String(Math.max(0, 1 - p.age / 0.9)));
        if (p.age > 0.9) {
          p.el.remove();
          e.pops.splice(i, 1);
        }
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [status]);

  // Clear the "served" burger once it has flown away.
  useEffect(() => {
    if (!serving) return;
    const t = setTimeout(() => setServing(null), 950);
    return () => clearTimeout(t);
  }, [serving]);

  const mult = multiplier(hud.combo);

  return (
    <section id="entertainment" className="relative scroll-mt-24 overflow-hidden py-20">
      {/* bg accents */}
      <div className="bg-dots absolute inset-0 opacity-30" />
      <div className="absolute left-1/2 top-24 h-96 w-96 -translate-x-1/2 rounded-full bg-primary/25 blur-3xl" />

      <div className="container relative mx-auto px-4">
        {/* Heading */}
        <div className="reveal mb-8 text-center">
          <span className="glass mb-3 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-body text-xs text-white">
            <Sparkles className="h-3.5 w-3.5 text-gold" />
            تا سفارشت آماده شه
          </span>
          <h2 className="font-display text-5xl text-cream md:text-6xl">
            <span className="text-gradient-fire">برگرساز</span>
          </h2>
          <p className="mx-auto mt-4 max-w-md font-body text-sm leading-7 text-muted-foreground">
            مواد از آسمون می‌ریزن! نونت رو جابه‌جا کن، لایه‌ها رو بگیر و برگرت رو
            بلند کن. نون رویی طلایی که اومد بگیرش تا برگر کامل بشه. از مگس و
            استخون و کفش دوری کن!
          </p>
        </div>

        <div className="reveal reveal-scale mx-auto max-w-md">
          <div className="glass-dark rounded-[2rem] p-3 md:p-4">
            {/* HUD */}
            <div className="mb-3 flex items-center gap-2">
              <Chip>
                <Trophy className="h-4 w-4 text-gold" />
                <span className="font-display text-xl leading-none text-white">
                  {toPersianDigits(hud.score)}
                </span>
              </Chip>
              <Chip className={cn(mult > 1 ? "text-gold" : "text-white/50")}>
                <Zap className="h-4 w-4" />
                <span key={mult} className="animate-pop font-display text-lg leading-none">
                  ×{toPersianDigits(mult)}
                </span>
              </Chip>
              <Chip className="mr-auto" aria-label={`${hud.lives} جان`}>
                {Array.from({ length: MAX_LIVES }, (_, i) => (
                  <Heart
                    key={i}
                    className={cn(
                      "h-4 w-4 transition-all duration-300",
                      i < hud.lives ? "fill-primary text-primary" : "scale-75 text-white/25",
                    )}
                  />
                ))}
              </Chip>
            </div>

            {/* Arena */}
            <div
              ref={arenaRef}
              role="application"
              aria-label="بازی برگرساز: با کشیدن انگشت، ماوس یا کلیدهای جهت نون رو جابه‌جا کن"
              onPointerDown={(e) => {
                if (status === "playing") e.currentTarget.setPointerCapture(e.pointerId);
                onPointer(e);
              }}
              onPointerMove={onPointer}
              className={cn(
                "relative aspect-[3/4] select-none overflow-hidden rounded-[1.5rem] border border-white/10",
                "bg-[radial-gradient(90%_60%_at_50%_100%,hsl(359_93%_43%/0.55),transparent_70%),linear-gradient(180deg,hsl(20_20%_10%),hsl(10_30%_6%))]",
                status === "playing" ? "cursor-none touch-none" : "touch-pan-y",
              )}
            >
              <div className="halftone pointer-events-none absolute inset-0 opacity-25" />

              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="absolute inset-0 h-full w-full overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <LayerDefs id={gid} />
                  <filter id={gid("glow")} x="-50%" y="-50%" width="200%" height="200%">
                    <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#FFC531" floodOpacity="0.95" />
                  </filter>
                  {(Object.keys(LAYER_SPECS) as LayerKind[]).map((k) => {
                    const spec = LAYER_SPECS[k];
                    return (
                      <symbol
                        key={k}
                        id={symId(k)}
                        viewBox={`0 ${-spec.top - 4} 240 ${spec.top + spec.bottom + 8}`}
                        overflow="visible"
                      >
                        {spec.render(gid)}
                      </symbol>
                    );
                  })}
                  {[...JUNK.map((g, i) => [`junk${i}`, g]), ["life", "❤️"]].map(([id, glyph]) => (
                    <symbol key={id} id={symId(id)} viewBox="-32 -32 64 64" overflow="visible">
                      <circle r="28" fill={id === "life" ? "#ff4d6d" : "#000"} opacity={id === "life" ? 0.25 : 0.35} />
                      <text fontSize="40" textAnchor="middle" dominantBaseline="central">
                        {glyph}
                      </text>
                    </symbol>
                  ))}
                </defs>

                {/* floor glow */}
                <ellipse cx={W / 2} cy={H - 8} rx={W * 0.55} ry={22} fill="hsl(359 93% 50% / 0.25)" />

                {/* the burger being built */}
                <g ref={playerRef}>
                  <StackArt layers={stack} />
                </g>

                {/* a finished burger flying off */}
                {serving && (
                  <g key={serving.key} transform={`translate(${serving.x} ${BASE_Y})`}>
                    <g className="gm-serve">
                      <StackArt layers={serving.layers} withTop />
                    </g>
                  </g>
                )}

                <g ref={itemsRef} />
                <g ref={popsRef} />
              </svg>

              {/* Overlays */}
              {status !== "playing" && (
                <div className="absolute inset-0 grid place-items-center bg-black/35 p-6">
                  <div className="glass animate-pop w-full max-w-[17rem] rounded-3xl p-5 text-center text-white">
                    {status === "idle" && (
                      <>
                        <p className="font-display text-3xl">آماده‌ای؟</p>
                        <ul className="mt-3 space-y-1.5 font-body text-xs leading-6 text-white/85">
                          <li>👆 انگشت یا ماوس رو بکش تا نون جابه‌جا شه</li>
                          <li>🍔 لایه‌ها رو بگیر، کمبو بساز</li>
                          <li>✨ نون طلایی = برگر کامل و امتیاز بزرگ</li>
                          <li>🪰 🦴 👟 = از دست دادن جان</li>
                        </ul>
                      </>
                    )}
                    {status === "paused" && <p className="font-display text-3xl">مکث</p>}
                    {status === "over" && (
                      <>
                        <p className="font-display text-3xl">
                          {newRecord ? "🏆 رکورد جدید!" : "تموم شد!"}
                        </p>
                        <p className="mt-2 font-display text-5xl text-gold">
                          {toPersianDigits(hud.score)}
                        </p>
                        <p className="mt-2 font-body text-xs text-white/80">
                          {toPersianDigits(hud.served)} برگر کامل · بهترین:{" "}
                          {toPersianDigits(Math.max(best, hud.score))}
                        </p>
                      </>
                    )}
                    <button
                      onClick={() => (status === "paused" ? setStatus("playing") : start())}
                      className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand px-7 py-3 font-body text-sm font-bold text-white shadow-glow transition-transform hover:scale-105 active:scale-95"
                    >
                      {status === "paused" ? (
                        <Play className="h-4 w-4" />
                      ) : (
                        <RotateCcw className="h-4 w-4" />
                      )}
                      {status === "idle" ? "شروع بازی" : status === "paused" ? "ادامه" : "دوباره"}
                    </button>
                  </div>
                </div>
              )}

              {status === "playing" && (
                <button
                  onClick={() => setStatus("paused")}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label="مکث"
                  className="glass absolute left-3 top-3 grid h-9 w-9 place-items-center rounded-full text-white"
                >
                  <Pause className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between px-1 font-body text-xs text-white/60">
              <span>🍔 برگر کامل: {toPersianDigits(hud.served)}</span>
              <span>بهترین امتیاز: {toPersianDigits(best)}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/** The bottom bun with the caught fillings (and optionally the top bun). */
function StackArt({ layers, withTop = false }: { layers: LayerKind[]; withTop?: boolean }) {
  const lines = stackLines(layers);
  const all: [LayerKind, number][] = [["bunBottom", 0], ...layers.map((k, i): [LayerKind, number] => [k, lines[i]])];
  if (withTop) {
    const topLine = (lines.length ? lines[lines.length - 1] : 0) - step("bunTop");
    all.push(["bunTop", topLine]);
  }
  return (
    <>
      {all.map(([k, line], i) => {
        const spec = LAYER_SPECS[k];
        const h = (spec.top + spec.bottom + 8) * PLAYER_S;
        return (
          <use
            key={i}
            href={`#${symId(k)}`}
            x={-120 * PLAYER_S}
            y={line - (spec.top + 4) * PLAYER_S}
            width={240 * PLAYER_S}
            height={h}
          />
        );
      })}
    </>
  );
}

function Chip({
  children,
  className,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      className={cn("glass flex items-center gap-1.5 rounded-full px-3 py-1.5", className)}
    >
      {children}
    </div>
  );
}

export default GameSection;
