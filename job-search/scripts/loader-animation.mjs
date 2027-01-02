// Draws the loading animation: a person with the Joblessly bag climbs a staircase that never ends.
// The view climbs with them, so they stay in the middle while the stairs pass underneath.
// Every pose is worked out here once and written as plain CSS keyframes, so feet stay planted on the steps and nothing runs in JavaScript.
// After a change, run: node scripts/loader-animation.mjs
import { writeFileSync } from "node:fs";

/** Seconds per step. One full stride is two steps. */
const P = 0.56;
/** Sizes below are in the person's own units. S turns them into the drawing's. */
const S = 0.82, RUN = 25, RISE = 13.5;
const GROUND = 113, TORSO = 70, THIGH = 21, SHIN = 17.5, SOLE = 6.8, TOE = 9;
const X = 126, Y = 122;
/** A foot lands AHEAD steps in front of the body and stays down for STANCE steps of the climb. */
const AHEAD = 0.72, STANCE = 1.1, HEEL = 26, LIFT = 4;
/** From the front edge of a step to the ankle standing on it. */
const ON_TREAD = 9;
const HIP = 34;

const clamp = (k) => Math.max(0, Math.min(1, k)), ease = (k) => k * k * (3 - 2 * k);
const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
/** The ankle when the heel is up and the toe still touches. */
const onToe = (p) => ({ x: TOE * (1 - Math.cos(rad(p))) + SOLE * Math.sin(rad(p)), y: -TOE * Math.sin(rad(p)) + SOLE * (1 - Math.cos(rad(p))) });

/** Where a foot is, measured from the point under the body. y grows downwards. */
function foot(t) {
  const u = (((t + AHEAD) % 2) + 2) % 2;
  const at = (gone) => ({ x: (AHEAD - gone) * RUN, y: -(AHEAD - gone) * RISE });
  if (u <= STANCE) {
    const pitch = HEEL * ease(clamp((u - 0.75) / (STANCE - 0.75)));
    const p = at(u), up = onToe(pitch);
    return { x: p.x + up.x, y: p.y + up.y, pitch };
  }
  // In the air it moves two steps up, measured from the step it left. It rises first, then goes forward, so the toe clears the next edge.
  const k = (u - STANCE) / (2 - STANCE), from = at(u), up = onToe(HEEL);
  const forward = ease(k ** 1.25), rise = ease(1 - (1 - k) ** 1.9);
  return {
    x: from.x + up.x + (2 * RUN - up.x) * forward,
    y: from.y + up.y - (2 * RISE + up.y) * rise - LIFT * Math.sin(Math.PI * k) ** 1.5,
    pitch: HEEL * (1 - ease(clamp(k * 1.5))) - 5 * Math.sin(Math.PI * k) * k,
  };
}

/** Two straight bones from the origin to (x, y), with the knee forward. */
function legTo(x, y) {
  const d = Math.min(Math.hypot(x, y), THIGH + SHIN - 0.05), dir = Math.atan2(-x, y);
  const a = Math.acos((THIGH ** 2 + d ** 2 - SHIN ** 2) / (2 * THIGH * d)), b = Math.acos((THIGH ** 2 + SHIN ** 2 - d ** 2) / (2 * THIGH * SHIN));
  return [deg(dir - a), deg(Math.PI - b)];
}

function pose(t) {
  const bob = 0.9 * Math.cos(2 * Math.PI * (t - 0.12));
  const leg = (f) => {
    const [a, b] = legTo(f.x, HIP + f.y - bob);
    return [a, b, -(a + b) + f.pitch];
  };
  const sw = Math.cos(Math.PI * (t + 0.28));
  return { body: GROUND - SOLE - TORSO - HIP + bob, A: leg(foot(t)), B: leg(foot(t + 1)), back: [-24 * sw - 2, -22 - 9 * sw], front: [15 * sw + 1, -9 - 5 * sw], bag: -(16 * sw - 8) * 0.25 + 7 * Math.cos(Math.PI * (t - 0.02)), head: -1 + 1.4 * Math.cos(2 * Math.PI * (t - 0.3)) };
}

/** A check, so a change can't push a shoe through a step. Returns how far the closest sole point is above the stairs. */
export function clearance() {
  let least = Infinity;
  for (let t = 0; t < 2; t += 0.01) {
    const f = foot(t);
    for (const along of [-4.4, 2, TOE]) {
      const c = Math.cos(rad(f.pitch)), s = Math.sin(rad(f.pitch));
      const x = f.x + along * c - SOLE * s, y = f.y - SOLE + along * s + SOLE * c;
      const n = Math.floor((x + ON_TREAD) / RUN + t + 1e-6);
      least = Math.min(least, -(n - t) * RISE - y);
    }
  }
  return least;
}

const FRAMES = 40;
const r = (v) => +v.toFixed(2);
const frames = (name, f) => `@keyframes ${name}{${Array.from({ length: FRAMES + 1 }, (_, i) => `${r((i / FRAMES) * 100)}%{transform:${f(pose((i / FRAMES) * 2))}}`).join("")}}`;
const rot = (v) => `rotate(${r(v)}deg)`;
const parts = { body: (p) => `translate(0,${r(p.body)}px)`, ta: (p) => rot(p.A[0]), sa: (p) => rot(p.A[1]), fa: (p) => rot(p.A[2]), tb: (p) => rot(p.B[0]), sb: (p) => rot(p.B[1]), fb: (p) => rot(p.B[2]), ub: (p) => rot(p.back[0]), lb: (p) => rot(p.back[1]), uf: (p) => rot(p.front[0]), lf: (p) => rot(p.front[1]), bag: (p) => rot(p.bag), head: (p) => rot(p.head) };
const css = `
.st *{transform-box:view-box}
.st-steps{animation:st-steps ${P}s linear infinite}
${Object.keys(parts).map((k) => `.st-${k}{animation:st-${k} ${P * 2}s linear infinite}`).join("")}
@keyframes st-steps{to{transform:translate(${r(-RUN * S)}px,${r(RISE * S)}px)}}
${Object.entries(parts).map(([k, f]) => frames("st-" + k, f)).join("\n")}
@media (prefers-reduced-motion:reduce){.st *{animation-play-state:paused!important}}
`;

const leg = (k, c, shoe) => `<g transform="translate(0 70)"><g class="st-t${k}"><path d="M-5.6 -3h11.2l-1 24h-9z" fill="${c}" stroke="${c}" stroke-width="1.6"/><g transform="translate(0 21)"><g class="st-s${k}"><circle r="5.3" fill="${c}"/><path d="M-4.4 0h8.8l-1 17.5h-6.8z" fill="${c}" stroke="${c}" stroke-width="1.6"/><g transform="translate(0 17.5)"><g class="st-f${k}"><path d="M-4.4 -1.2h8l1.1 2.6c4.6.5 6.3 1.6 6.3 4v1.4h-15.4z" fill="${shoe}"/></g></g></g></g></g></g>`;
const arm = (u, l, skin, sleeve, inner = "") => `<g transform="translate(0 39)"><g class="st-${u}"><path d="M-3.5 -1.5h7l-.9 15.5h-5.2z" fill="${skin}" stroke="${skin}" stroke-width="1.2"/><path d="M-4.5 -2.3h9l-.5 8.5h-8z" fill="${sleeve}" stroke="${sleeve}" stroke-width="1.7"/><g transform="translate(0 14)"><g class="st-${l}"><circle r="3.6" fill="${skin}"/><path d="M-2.9 0h5.8l-.7 11.5h-4.4z" fill="${skin}" stroke="${skin}" stroke-width="1.2"/><ellipse cx=".6" cy="13" rx="3.1" ry="3.5" fill="${skin}"/>${inner}</g></g></g></g>`;
const bag = `<g transform="translate(.6 14)"><g class="st-bag"><g transform="translate(-16 -3.6)"><path d="M11.5 9V6.8A2.8 2.8 0 0 1 14.3 4h3.4a2.8 2.8 0 0 1 2.8 2.8V9" fill="none" stroke="var(--color-ink)" stroke-width="2.6" stroke-linecap="round"/><rect x="2.5" y="8.5" width="27" height="20" rx="6" fill="var(--color-brand)"/><circle cx="16" cy="16" r="3.6" fill="var(--color-on-brand)"/><path d="M9.6 26.2c.6-3.6 3.2-5.6 6.4-5.6s5.8 2 6.4 5.6" fill="var(--color-on-brand)"/></g></g></g>`;

/** The stairs, one step longer than the picture at both ends, so the loop never shows a gap. */
const w = RUN * S, h = RISE * S;
const stairs = Array.from({ length: 16 }, (_, i) => i - 7).map((n) => ({ x: r(X + n * w - ON_TREAD * S), y: r(Y - n * h) }));
const outline = stairs.map((s, i) => `${i ? "V" : "M"}${i ? "" : `${s.x} `}${s.y}H${r(s.x + w)}`).join("");
const svg = () => `<svg class="st" viewBox="0 0 264 176" aria-hidden="true">
<g class="st-steps"><path d="${outline}V260H${stairs[0].x}z" fill="var(--st-stairs)"/>
<path d="${stairs.map((s) => `M${s.x} ${s.y}v${r(h)}`).join("")}" stroke="var(--st-riser)" stroke-width="2"/>
<path d="${stairs.map((s) => `M${r(s.x - 1.5)} ${s.y}h${r(w + 1.5)}`).join("")}" stroke="var(--st-tread)" stroke-width="3" stroke-linecap="round"/></g>
<g transform="translate(${X} ${Y}) scale(${S}) translate(0 -${GROUND})" stroke-linecap="round" stroke-linejoin="round"><g class="st-body">
${arm("ub", "lb", "#d9a07c", "#d68f26")}${leg("b", "#27344a", "var(--st-shoe)")}
<rect x="-8.6" y="60" width="17.2" height="15" rx="6" fill="#33435e"/>
${leg("a", "#3a4a66", "var(--color-ink)")}
<g transform="rotate(5 0 70)"><path d="M-9.2 41c0-4.6 3.9-7 9.2-7s9.2 2.4 9.2 7l-.9 25.5c0 3.2-3.6 4.2-8.3 4.2s-8.3-1-8.3-4.2z" fill="#f2a83b"/>
<rect x="-2.6" y="27" width="6.4" height="9" rx="2.4" fill="#e2a982"/><g transform="translate(0 29)"><g class="st-head"><g transform="translate(0 -29)"><ellipse cx="1.6" cy="20.5" rx="8" ry="8.8" fill="#f0b895"/><path d="M-6.9 19.6C-8 11.4-2.2 7.6 3.6 7.9c5.6.3 8.4 4 7.7 8.6-1.4-2.8-4.2-4.4-7.6-4.1-3.6.3-6.4 2.5-7 5.9-.3 1.7-.7 3.4-1.7 1.3z" fill="#3b2a20"/><path d="M-6.6 17.4c-1.8 3.4-1.4 7.6 1.2 10.2l2.2-2.8c-1.6-2-1.8-4.6-.6-7.2z" fill="#3b2a20"/><ellipse cx=".2" cy="21.6" rx="1.7" ry="2.2" fill="#e2a982"/><circle cx="6.4" cy="19.6" r="1.15" fill="#1d1d1d"/><path d="M4.6 16.6q2.1-1.2 4.2 0" fill="none" stroke="#3b2a20" stroke-width="1.1"/><path d="M3.4 24.4q2.6 2.3 4.6.1" fill="none" stroke="#a5503f" stroke-width="1.2"/></g></g></g>
${arm("uf", "lf", "#f0b895", "#f2a83b", bag)}</g></g></g></svg>`;

const jsx = svg()
  .replaceAll("class=", "className=")
  .replace(/\b(stroke-width|stroke-linecap|stroke-linejoin)=/g, (m) => m.replace(/-(\w)/g, (_, c) => c.toUpperCase()))
  .replace('aria-hidden="true"', "aria-hidden");
const here = (file) => new URL(`../components/${file}`, import.meta.url);
const note = "Made by scripts/loader-animation.mjs. Change it there.";
if (clearance() < -0.6) throw new Error(`A shoe goes ${r(-clearance())} into the stairs.`);
writeFileSync(here("loader-scene.tsx"), `// ${note}\nexport const LoaderScene = () => (\n  ${jsx.replaceAll("\n", "\n    ")}\n);\n`);
writeFileSync(here("loader-scene.css"), `/* ${note} */\n${css.trim()}\n`);
console.log("closest a shoe gets to the stairs:", r(clearance()));
