// Draws the SVGs used in README.md. Run: node build.mjs
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";

const USER = "AliBakhshandeh";
const W = 840;
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,monospace";
const THEMES = {
  light: {
    night: false,
    ink: "#12284a",
    sky: ["#a9dcf5", "#d8effa", "#ffe3c2"],
    hills: "#b4d3de",
    sea: ["#7cc3de", "#4fa9cd", "#3793ba"],
    rock: "#7d8ba0",
    hull: "#23406b",
    card: ["#d3edf9", "#fdeedb"],
    pulse: "#d93f31",
    water: ["#c9eaf6", "#a3d8ec"],
    foam: "#ffffff",
    plank: ["#e2b27c", "#b98350", "#9a693c"],
    post: "#7d5430",
    langs: ["#1f5fc4", "#12284a", "#d93f31", "#ffffff"],
  },
  dark: {
    night: true,
    ink: "#f6f1e7",
    sky: ["#0e1638", "#2a2a63", "#b4566a"],
    hills: "#241f4d",
    sea: ["#27376f", "#1c2a5c", "#131e47"],
    rock: "#171c3c",
    hull: "#0c1330",
    card: ["#141d47", "#2f2c66"],
    pulse: "#ff7a68",
    water: ["#111a40", "#1d2c62"],
    foam: "#5f78c4",
    plank: ["#a87449", "#7a5130", "#5b3b22"],
    post: "#4a2f1b",
    langs: ["#7db4ff", "#ffc04d", "#ff7a68", "#f3ead8"],
  },
};

async function get(url, headers = {}) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res;
}

const api = async (path) => {
  const token = process.env.GITHUB_TOKEN;
  return (await get(`https://api.github.com${path}`, token ? { authorization: `Bearer ${token}` } : {})).json();
};

// shortcut: reads GitHub's public calendar HTML, switch to the GraphQL API if the markup changes
async function getDays() {
  const html = await (await get(`https://github.com/users/${USER}/contributions`)).text();
  const counts = new Map(
    [...html.matchAll(/<tool-tip[^>]*for="([\w-]+)"[^>]*>([\d,]+|No) contribution/g)].map((m) => [
      m[1],
      m[2] === "No" ? 0 : Number(m[2].replaceAll(",", "")),
    ]),
  );
  const days = [...html.matchAll(/data-date="([\d-]+)" id="([\w-]+)"/g)]
    .map(([, date, id]) => ({ date, count: counts.get(id) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  // A markup change must fail the run, so the last good chart stays published.
  assert(days.length > 360 && days.every((d) => Number.isInteger(d.count)), "contribution calendar did not parse");
  return days;
}

async function getLanguages() {
  const repos = (await api(`/users/${USER}/repos?per_page=100`)).filter((r) => !r.fork);
  const totals = {};
  for (const langs of await Promise.all(repos.map((r) => api(`/repos/${USER}/${r.name}/languages`)))) {
    for (const [name, bytes] of Object.entries(langs)) totals[name] = (totals[name] ?? 0) + bytes;
  }
  delete totals.HTML; // all of it is a generated Playwright report, not written code
  const sum = Object.values(totals).reduce((a, b) => a + b, 0);
  assert(sum > 0, "no languages found");
  const top = Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, bytes]) => ({ name, share: bytes / sum }));
  const other = 1 - top.reduce((a, l) => a + l.share, 0);
  return other > 0.0005 ? [...top, { name: "Other", share: other }] : top;
}

// "v1.2.0, 1,136 downloads last month". npm has no download count for a package in its first days.
async function getPackage(name) {
  const { version } = await (await get(`https://registry.npmjs.org/${name}/latest`)).json();
  const res = await fetch(`https://api.npmjs.org/downloads/point/last-month/${name}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok && res.status !== 404) throw new Error(`${res.status} from npm downloads of ${name}`);
  const downloads = res.ok ? (await res.json()).downloads : 0;
  return `v${version}${downloads ? `, ${downloads.toLocaleString("en")} downloads last month` : " on npm"}`;
}

const BOXES = ["#ff7a68", "#ffc04d", "#46cdb9", "#7db4ff", "#f3ead8"];
const BOX_INK = "#10182f";

const svg = (w, h, label, defs, css, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${label}">
<defs><clipPath id="panel"><rect width="${w}" height="${h}" rx="18"/></clipPath>${defs}</defs>
<style>
text{font-family:${SANS}}.mono{font-family:${MONO}}
@media (prefers-reduced-motion:no-preference){
.wave{animation:flow 7s linear infinite}.wave.slow{animation-duration:11s}.wave.fast{animation-duration:5s}
${css}
}
@keyframes flow{to{transform:translateX(-120px)}}
</style>
<g clip-path="url(#panel)">
${body}
</g>
</svg>
`;

const gradient = (id, stops) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join("")}</linearGradient>`;

// One period is 120px, the distance the flow animation moves.
const wave = (w, h, y, fill, cls = "") => {
  let d = `M-60 ${y}`;
  for (let x = -60; x < w + 180; x += 120) d += "q30 -9 60 0t60 0";
  return `<path class="wave ${cls}" d="${d}V${h}H-60z" fill="${fill}"/>`;
};

function hero(c) {
  const H = 420;
  const rows = [
    ["TypeScript", "React", "Next.js", "Tailwind", "Node.js"],
    ["Storybook", "Zustand", "MUI", "Docker"],
  ];
  const cargo = rows
    .flatMap((row, r) =>
      row.map((name, i) => {
        const x = 78 + i * 99;
        const y = 281 - r * 33;
        const n = r * 5 + i;
        return `<g class="drop" style="animation-delay:${(0.3 + n * 0.14).toFixed(2)}s"><rect x="${x}" y="${y}" width="96" height="31" rx="2" fill="${BOXES[(i + r * 2) % 5]}"/><path d="M${x + 4} ${y + 4}v23M${x + 92} ${y + 4}v23" stroke="${BOX_INK}" stroke-opacity=".3" stroke-width="2"/><text class="mono" x="${x + 48}" y="${y + 21}" font-size="13.5" font-weight="700" fill="${BOX_INK}" text-anchor="middle">${name}</text></g>`;
      }),
    )
    .join("");

  const stars = c.night
    ? Array.from({ length: 34 }, (_, i) => {
        const x = (i * 197 + 31) % W;
        const y = (i * 71 + 13) % 210;
        return `<circle class="star" style="animation-delay:${-(i % 7) * 0.6}s" cx="${x}" cy="${y}" r="${1 + (i % 3) * 0.4}" fill="#fff" opacity=".7"/>`;
      }).join("")
    : `<g fill="#fff" opacity=".75"><path class="cloud" d="M560 196h120a17 17 0 0 0 0-34 32 32 0 0 0-60-12 24 24 0 0 0-42 14 16 16 0 0 0-18 32z"/><path class="cloud" style="animation-delay:-9s" d="M20 226h90a13 13 0 0 0 0-26 24 24 0 0 0-45-9 18 18 0 0 0-31 10 12 12 0 0 0-14 25z"/></g>`;

  const orb = c.night
    ? `<path d="M676 50a28 28 0 1 0 24 40a24 24 0 0 1-24-40z" fill="#fff3d6"/>`
    : `<circle cx="655" cy="86" r="34" fill="#ffd166"/><circle class="glow" cx="655" cy="86" r="50" fill="#ffd166" opacity=".3"/>`;

  return svg(
    W,
    H,
    "Ali Bakhshandeh, senior front-end engineer in Tehran. A cargo ship in a harbour carries TypeScript, React, Next.js, Tailwind, Node.js, Storybook, Zustand, MUI and Docker.",
    gradient("sky", c.sky) +
      `<linearGradient id="beam" x1="1" x2="0"><stop stop-color="#fff0b8" stop-opacity=".75"/><stop offset="1" stop-color="#fff0b8" stop-opacity="0"/></linearGradient>`,
    `.star{animation:twinkle 4s ease-in-out infinite}.cloud{animation:drift 26s ease-in-out infinite alternate}
.glow{transform-origin:655px 86px;animation:glow 5s ease-in-out infinite alternate}
.beam{transform-origin:762px 158px;animation:beam 9s ease-in-out infinite alternate}
.ship{transform-origin:330px 340px;animation:bob 6s ease-in-out infinite alternate}
.drop{animation:drop .6s cubic-bezier(.3,1.3,.5,1) backwards}
.smoke{transform-box:fill-box;transform-origin:center;animation:smoke 5s ease-out infinite}
@keyframes twinkle{50%{opacity:.15}}
@keyframes drift{to{transform:translateX(60px)}}
@keyframes glow{to{transform:scale(1.2)}}
@keyframes beam{from{transform:rotate(-24deg)}to{transform:rotate(-8deg)}}
@keyframes bob{from{transform:translate(-6px,2px) rotate(-.7deg)}to{transform:translate(16px,-4px) rotate(.7deg)}}
@keyframes drop{from{transform:translateY(-90px);opacity:0}}
@keyframes smoke{0%{transform:none;opacity:.5}100%{transform:translate(-46px,-46px) scale(2);opacity:0}}`,
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>${stars}${orb}
<path d="M0 322l70-34 60 20 90-46 80 40 70-24 90 44 80-32 90 34 70-26 140 40v60H0z" fill="${c.hills}"/>
${c.night ? `<path class="beam" d="M762 158L150 78V250z" fill="url(#beam)"/>` : ""}
<text x="40" y="92" font-size="66" font-weight="800" letter-spacing="-2" fill="${c.ink}">Ali Bakhshandeh</text>
<text x="42" y="130" font-size="23" font-weight="500" fill="${c.ink}">Senior front-end engineer, Tehran</text>
${wave(W, H, 338, c.sea[0], "slow")}
<path d="M690 352q20-34 72-34t90 30v40H690z" fill="${c.rock}"/>
<path d="M744 176h36l10 146h-56z" fill="#fff6ea"/><path d="M741.5 212h41l2.2 32h-45.4zM737 278h50l2.2 32h-54.4z" fill="#ef5b4c"/>
<rect x="738" y="168" width="48" height="8" rx="2" fill="#2b3357"/><rect x="748" y="146" width="28" height="22" fill="#ffe08a"/><path d="M743 146l19-17 19 17z" fill="#ef5b4c"/>
<g class="ship">
<circle class="smoke" cx="612" cy="196" r="8" fill="#fff" opacity="0"/><circle class="smoke" style="animation-delay:-2.5s" cx="612" cy="196" r="8" fill="#fff" opacity="0"/>
<rect x="602" y="204" width="20" height="34" fill="#ef5b4c"/><rect x="602" y="212" width="20" height="7" fill="#fff6ea"/>
<rect x="580" y="236" width="62" height="78" rx="4" fill="#fff6ea"/><path d="M588 248h12v11h-12zM605 248h12v11h-12zM622 248h12v11h-12zM588 270h12v11h-12zM605 270h12v11h-12zM622 270h12v11h-12z" fill="${c.night ? "#ffc04d" : "#3c6e96"}"/>
${cargo}
<path d="M44 312h624l-34 66H84z" fill="${c.hull}"/><path d="M58 340h596l-6 11H64z" fill="#ef5b4c"/>
</g>
${wave(W, H, 362, c.sea[1])}${wave(W, H, 390, c.sea[2], "fast")}`,
  );
}

function card(c, { title, lines, label, css, art, npm }) {
  const w = 412;
  const h = 316;
  return svg(
    w,
    h,
    label,
    gradient("sky", c.card),
    css,
    `<rect width="${w}" height="${h}" fill="url(#sky)"/>
${art}
<text x="24" y="176" font-size="32" font-weight="800" letter-spacing="-.8" fill="${c.ink}">${title}</text>
${lines.map((l, i) => `<text x="24" y="${205 + i * 24}" font-size="18.5" fill="${c.ink}">${l}</text>`).join("")}
<text class="mono" x="24" y="259" font-size="15" fill="${c.ink}">${npm}</text>
${wave(w, h, 288, c.sea[1], "slow")}${wave(w, h, 300, c.sea[2])}`,
  );
}

const pulse = (c, npm) =>
  card(c, {
    npm,
    title: "pulsewharf",
    lines: ["Finds why your page is slow,", "and tells you how to fix it."],
    label: "pulsewharf: finds why your page is slow, and tells you how to fix it.",
    css: `.beat{stroke-dasharray:110 590;animation:beat 3.2s linear infinite}
@keyframes beat{from{stroke-dashoffset:110}to{stroke-dashoffset:-590}}`,
    art: ["opacity=\".28\"", "class=\"beat\""]
      .map((a) => `<path ${a} d="M0 84h92l12-16 12 16h22l14 22 24-82 24 98 16-38h40l12-16 12 16h132" pathLength="700" fill="none" stroke="${c.pulse}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`)
      .join(""),
  });

const log = (c, npm) =>
  card(c, {
    npm,
    title: "logwharf",
    lines: ["One logger for server and browser.", "Secrets never reach the log."],
    label: "logwharf: one logger for server and browser. Secrets never reach the log.",
    css: `.l{animation:line 9s infinite both}.hide{transform-origin:102px 0;animation:hide 9s infinite both}
@keyframes line{0%{opacity:0;transform:translateY(8px)}5%,94%{opacity:1;transform:none}100%{opacity:0}}
@keyframes hide{0%,34%{transform:scaleX(0)}42%,100%{transform:none}}`,
    art: `<rect x="24" y="22" width="364" height="112" rx="10" fill="#10182f"/>
<g class="mono" font-size="16"><g class="l"><text class="mono" x="40" y="51" fill="#ff7a68">error</text><text class="mono" x="102" y="51" fill="#e8edf7">[client] payment failed</text></g>
<g class="l" style="animation-delay:.6s"><text class="mono" x="40" y="83" fill="#9fb0d0">token</text><text class="mono" x="102" y="83" fill="#e8edf7">eyJhbGciOiJIUzI1</text><g class="hide" style="animation-delay:.6s"><rect x="100" y="66" width="164" height="24" rx="4" fill="#ffc04d"/><text class="mono" x="110" y="83" font-weight="700" fill="${BOX_INK}">[REDACTED]</text></g></g>
<g class="l" style="animation-delay:1.2s"><text class="mono" x="40" y="115" fill="#46cdb9">sent</text><text class="mono" x="102" y="115" fill="#e8edf7">to Grafana Loki</text></g></g>`,
  });

const ABOUT = [
  "I have spent more than seven years building React and Next.js",
  "products, mostly in fintech and healthcare: trading and wallet flows,",
  "custom charts, real-time chat, design systems, and sign-in with",
  "Keycloak. I like clear architecture and pages that load fast. Outside",
  "work I build open-source tools for logging and web performance.",
];

// The introduction, with a message in a bottle floating below it.
function about(c) {
  const H = 290;
  return svg(
    W,
    H,
    ABOUT.join(" "),
    gradient("sky", c.card),
    `.line{animation:line .6s ease-out backwards}
.bottle{transform-origin:690px 236px;animation:bottle 4.5s ease-in-out infinite alternate}
@keyframes line{from{opacity:0;transform:translateY(12px)}}
@keyframes bottle{from{transform:translate(-14px,3px) rotate(-7deg)}to{transform:translate(12px,-5px) rotate(6deg)}}`,
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>
${ABOUT.map((l, i) => `<text class="line" style="animation-delay:${(0.2 + i * 0.18).toFixed(2)}s" x="38" y="${56 + i * 34}" font-size="22.5" fill="${c.ink}">${l}</text>`).join("")}
${wave(W, H, 238, c.sea[0], "slow")}
<g class="bottle"><path d="M640 220h72q8 0 14 6l18 0v18h-18q-6 6-14 6h-72q-8 0-8-8v-14q0-8 8-8z" fill="#46cdb9" stroke="${c.ink}" stroke-width="2.5"/><rect x="744" y="227" width="12" height="16" rx="2" fill="#a5673a"/><rect x="646" y="227" width="54" height="16" rx="3" fill="#fff6ea"/><path d="M653 232h38M653 238h26" stroke="${BOX_INK}" stroke-width="2"/></g>
${wave(W, H, 255, c.sea[1])}${wave(W, H, 272, c.sea[2], "fast")}`,
  );
}

// Signal flags on a rope between two masts.
function numbers(c) {
  const H = 250;
  const flags = [
    ["7+", "years of front-end", "engineering"],
    ["70%+", "better Lighthouse", "and Web Vitals"],
    ["40%", "less page-load", "time"],
    ["72K+", "participants in a", "World Cup game"],
  ];
  return svg(
    W,
    H,
    flags.map((f) => f.join(" ")).join(", "),
    gradient("sky", c.card),
    `.flag{transform-box:fill-box;transform-origin:0 0;animation:fly 3.4s ease-in-out infinite alternate}
.boat{animation:sail 38s linear infinite}
@keyframes fly{from{transform:skewY(-1.6deg)}to{transform:skewY(1.8deg) scaleX(.975)}}
@keyframes sail{from{transform:translateX(-80px)}to{transform:translateX(900px)}}`,
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>
<path d="M0 34Q420 58 ${W} 34" fill="none" stroke="${c.ink}" stroke-width="3"/>
${flags
  .map(([n, a, b], i) => {
    const x = 30 + i * 200;
    return `<g class="flag" style="animation-delay:${-i * 0.9}s"><path d="M${x} 42h180l-14 64 14 64H${x}z" fill="${BOXES[i]}"/><text x="${x + 16}" y="98" font-size="46" font-weight="800" letter-spacing="-1.5" fill="${BOX_INK}">${n}</text><text x="${x + 17}" y="126" font-size="17" font-weight="500" fill="${BOX_INK}">${a}</text><text x="${x + 17}" y="148" font-size="17" font-weight="500" fill="${BOX_INK}">${b}</text></g>`;
  })
  .join("")}
${wave(W, H, 208, c.sea[0], "slow")}
<g class="boat"><path d="M30 178v34" stroke="${c.ink}" stroke-width="3"/><path d="M33 178l26 28H33zM27 184v22H10z" fill="#fff6ea"/><path d="M4 210h56l-10 16H14z" fill="#ef5b4c"/></g>
${wave(W, H, 220, c.sea[1])}${wave(W, H, 234, c.sea[2], "fast")}`,
  );
}

const SKILLS = {
  Interface: ["React", "Next.js", "TypeScript", "Tailwind", "MUI", "Storybook"],
  "State and data": ["Redux", "Zustand", "React Query", "WebSocket", "SignalR"],
  Performance: ["Web Vitals", "Lighthouse", "Code splitting", "Service workers", "PWA"],
  "Back end": ["Node.js", "NestJS", "Express", "MongoDB", "MySQL"],
  Tooling: ["Docker", "CI/CD", "Git", "Keycloak", "NextAuth.js"],
};

// A container yard: one stack per kind of skill, under a moving crane.
function skills(c) {
  const H = 420;
  const quay = 336;
  const stacks = Object.entries(SKILLS)
    .map(([kind, names], i) => {
      const x = 38 + i * 154;
      const boxes = names
        .map((name, n) => {
          const y = quay - (n + 1) * 33;
          return `<g class="drop" style="animation-delay:${(0.2 + i * 0.12 + n * 0.16).toFixed(2)}s"><rect x="${x}" y="${y}" width="148" height="31" rx="2" fill="${BOXES[(i + n * 2) % 5]}"/><path d="M${x + 4} ${y + 4}v23M${x + 144} ${y + 4}v23" stroke="${BOX_INK}" stroke-opacity=".3" stroke-width="2"/><text class="mono" x="${x + 74}" y="${y + 21}" font-size="14.5" font-weight="700" fill="${BOX_INK}" text-anchor="middle">${name}</text></g>`;
        })
        .join("");
      return `${boxes}<text x="${x + 74}" y="${quay + 27}" font-size="18" font-weight="700" fill="${BOX_INK}" text-anchor="middle">${kind}</text>`;
    })
    .join("");
  return svg(
    W,
    H,
    Object.entries(SKILLS).map(([kind, names]) => `${kind}: ${names.join(", ")}`).join(". "),
    gradient("sky", c.card),
    `.drop{animation:drop .6s cubic-bezier(.3,1.3,.5,1) backwards}
.trolley{animation:travel 16s ease-in-out infinite alternate}
.load{animation:hoist 4s ease-in-out infinite alternate}
@keyframes drop{from{transform:translateY(-120px);opacity:0}}
@keyframes travel{from{transform:translateX(200px)}to{transform:translateX(660px)}}
@keyframes hoist{to{transform:translateY(16px)}}`,
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>
<text x="38" y="54" font-size="30" font-weight="800" letter-spacing="-.8" fill="${c.ink}">What I work with</text>
<path d="M22 78v${quay - 78}M818 78v${quay - 78}M10 78h820" stroke="#ef5b4c" stroke-width="8" stroke-linecap="round" fill="none"/>
<g class="trolley" transform="translate(400)"><rect width="56" height="16" y="70" rx="3" fill="${c.ink}"/><g class="load"><path d="M28 70v32M6 114l22-14 22 14" stroke="${c.ink}" stroke-width="2.5" fill="none"/><rect x="-6" y="113" width="68" height="26" rx="2" fill="#ffc04d"/></g></g>
<rect y="${quay}" width="${W}" height="42" fill="#d9a56f"/><rect y="${quay}" width="${W}" height="5" fill="#fff6ea" opacity=".5"/>
${stacks}
${wave(W, H, 386, c.sea[1], "slow")}${wave(W, H, 402, c.sea[2])}`,
  );
}

// Icons are drawn in a 48 by 48 box.
const BOOK = `<path d="M4 8q10-5 20 1 10-6 20-1v32q-10-5-20 1-10-6-20-1z" fill="#fff6ea"/><path d="M24 9v32" stroke="${BOX_INK}" stroke-width="2"/>`;
const LINKS = {
  portfolio: ["Portfolio", `<circle cx="24" cy="24" r="21" fill="#fff6ea" stroke="${BOX_INK}" stroke-width="3"/><path d="M33 15l-5 13-13 5 5-13z" fill="#ef5b4c"/><circle cx="24" cy="24" r="2.5" fill="${BOX_INK}"/>`],
  linkedin: ["LinkedIn", `<rect x="4" y="4" width="40" height="40" rx="7" fill="#fff6ea"/><path d="M12 20h6v17h-6zM22 20h6v2.5q2-3 6-3 6 0 6 8V37h-6v-8.5q0-4-3-4t-3 4V37h-6z" fill="${BOX_INK}"/><circle cx="15" cy="14" r="3.5" fill="${BOX_INK}"/>`],
  "pulsewharf-docs": ["pulsewharf docs", `${BOOK}<path d="M8 25h7l3-8 5 15 5-11 3 4h9" fill="none" stroke="#d93f31" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`],
  "logwharf-docs": ["logwharf docs", `${BOOK}<path d="M9 17h9M9 24h10M9 31h7M30 17h9M30 24h7M30 31h9" stroke="#1f5fc4" stroke-width="3" stroke-linecap="round"/>`],
};

const link = (c, [name, icon], i) =>
  svg(
    200,
    132,
    name,
    "",
    `.float{transform-origin:100px 40px;animation:float 3.6s ${-i * 0.9}s ease-in-out infinite alternate}@keyframes float{from{transform:translateY(-2px) rotate(-4deg)}to{transform:translateY(4px) rotate(4deg)}}`,
    `<rect width="200" height="132" fill="${BOXES[i]}"/>
<g class="float"><g transform="translate(76 14)">${icon}</g></g>
<text x="100" y="92" font-size="21" font-weight="700" letter-spacing="-.3" fill="${BOX_INK}" text-anchor="middle">${name}</text>
${wave(200, 132, 112, c.sea[1], "slow")}${wave(200, 132, 121, c.sea[2])}`,
  );

// A pier seen from above: 7 spots deep, one column per week, one stack of containers per day.
function activity(c, days, langs) {
  const H = 470;
  const weeks = Math.ceil(days.length / 7);
  const A = [690 / weeks, -190 / weeks];
  const B = [8, 6];
  const at = (w, d, z = 0) => [40 + w * A[0] + d * B[0], 338 + w * A[1] + d * B[1] - z];
  const poly = (points, fill, extra = "") => `<path d="M${points.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L")}z" fill="${fill}"${extra}/>`;
  const line = (p, q) => `M${p.map((n) => n.toFixed(1)).join(" ")}L${q.map((n) => n.toFixed(1)).join(" ")}`;

  const total = days.reduce((a, d) => a + d.count, 0);
  const max = Math.max(...days.map((d) => d.count), 1);
  const best = days.findIndex((d) => d.count === max);

  let posts = "";
  for (let w = 1; w < weeks; w += 6) {
    const [x, y] = at(w, 7);
    posts += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="7" height="24" fill="${c.post}"/>`;
  }
  const deck =
    posts +
    poly([at(0, 7), at(weeks, 7), at(weeks, 7, -9), at(0, 7, -9)], c.plank[1]) +
    poly([at(0, 0), at(0, 7), at(0, 7, -9), at(0, 0, -9)], c.plank[2]) +
    poly([at(0, 0), at(weeks, 0), at(weeks, 7), at(0, 7)], c.plank[0]) +
    `<path d="${Array.from({ length: weeks - 1 }, (_, i) => line(at(i + 1, 0), at(i + 1, 7))).join("")}${Array.from({ length: 6 }, (_, i) => line(at(0, i + 1), at(weeks, i + 1))).join("")}" stroke="${c.plank[2]}" stroke-width=".8" opacity=".55"/>`;

  const LAYER = 11;
  let stacks = "";
  for (let w = weeks - 1; w >= 0; w--) {
    for (let d = 0; d < 7; d++) {
      const count = days[w * 7 + d]?.count;
      if (!count) continue;
      const height = Math.max((count / max) * 121, 7);
      let boxes = "";
      for (let z = 0, n = w + d; z < height - 0.01; z += LAYER, n++) {
        const top = Math.min(z + LAYER, height);
        const color = BOXES[n % 5];
        const side = [at(w, d, z), at(w, d + 1, z), at(w, d + 1, top), at(w, d, top)];
        const front = [at(w, d + 1, z), at(w + 1, d + 1, z), at(w + 1, d + 1, top), at(w, d + 1, top)];
        boxes += poly(side, color) + poly(side, BOX_INK, ` opacity=".42"`) + poly(front, color) + poly(front, BOX_INK, ` opacity=".16"`);
        if (top === height) boxes += poly([at(w, d, top), at(w + 1, d, top), at(w + 1, d + 1, top), at(w, d + 1, top)], color);
      }
      stacks += `<g class="stack" style="animation-delay:${(w * 0.03).toFixed(2)}s,${(3 + w * 0.05).toFixed(2)}s">${boxes}</g>`;
    }
  }

  const angle = (Math.atan2(A[1], A[0]) * 180) / Math.PI;
  let last = -9;
  let months = "";
  for (let w = 1; w < weeks - 1; w++) {
    const date = days[w * 7].date;
    if (date.slice(5, 7) === days[(w - 1) * 7].date.slice(5, 7) || w - last < 4) continue;
    last = w;
    const [x, y] = at(w, 7, -44);
    const name = new Date(date).toLocaleString("en", { month: "short", timeZone: "UTC" });
    months += `<text transform="translate(${(x + 10).toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)})" font-size="16" fill="${c.ink}">${name}</text>`;
  }

  const [bx, by] = at(Math.floor(best / 7), best % 7, 121);
  const bestDate = new Date(days[best].date).toLocaleString("en", { month: "short", day: "numeric", timeZone: "UTC" });
  const callout = `<text x="${(bx - 12).toFixed(1)}" y="${(by + 8).toFixed(1)}" font-size="18" font-weight="600" fill="${c.ink}" text-anchor="end">${max} on ${bestDate}</text>`;

  const pct = (s) => (s < 0.01 ? "&lt;1%" : `${Math.round(s * 100)}%`);
  const LX = 470;
  const LW = 330;
  let x = LX;
  const bar = langs.map((l, i) => {
    const w = Math.max(l.share * LW, 4);
    const out = `<rect x="${x.toFixed(1)}" y="378" width="${w.toFixed(1)}" height="12" rx="2" fill="${c.langs[i]}"/>`;
    x += w + 2;
    return out;
  });
  const legend = langs.map((l, i) => {
    const lx = LX + (i % 2) * 170;
    const ly = 416 + Math.floor(i / 2) * 26;
    return `<rect x="${lx}" y="${ly - 12}" width="12" height="12" rx="3" fill="${c.langs[i]}"/><text x="${lx + 20}" y="${ly}" font-size="17" fill="${c.ink}">${l.name} ${pct(l.share)}</text>`;
  });

  const ripples = Array.from({ length: 26 }, (_, i) => {
    const rx = (i * 173 + 20) % W;
    const ry = (i * 97 + 24) % H;
    return `<path class="ripple" style="animation-delay:${-(i % 9) * 0.8}s" d="M${rx} ${ry}q7 -5 14 0t14 0" />`;
  }).join("");

  return svg(
    W,
    H,
    `${total} contributions in the last year, at most ${max} in one day. Languages: ${langs.map((l) => `${l.name} ${pct(l.share)}`).join(", ")}.`,
    gradient("water", c.water),
    `.ripple{animation:ripple 7s ease-in-out infinite}
.stack{animation:land .7s cubic-bezier(.3,1.3,.5,1) backwards,hop 9s ease-in-out infinite}
@keyframes ripple{50%{transform:translateX(26px);opacity:.1}}
@keyframes land{from{transform:translateY(-120px);opacity:0}}
@keyframes hop{0%,8%,100%{transform:none}4%{transform:translateY(-12px)}}`,
    `<rect width="${W}" height="${H}" fill="url(#water)"/><g fill="none" stroke="${c.foam}" stroke-width="2" stroke-linecap="round" opacity=".45">${ripples}</g>
<text x="38" y="96" font-size="76" font-weight="800" letter-spacing="-3" fill="${c.ink}">${total}</text>
<text x="40" y="128" font-size="21" font-weight="500" fill="${c.ink}">contributions in the last year</text>
<text x="40" y="156" font-size="17" fill="${c.ink}">One spot per day. Taller stack, more work.</text>
${deck}${months}${stacks}${callout}
<text x="${LX}" y="364" font-size="17" fill="${c.ink}">Languages in my public repositories</text>
${bar.join("")}${legend.join("")}`,
  );
}

const [days, langs, pulseNpm, logNpm] = await Promise.all([
  getDays(),
  getLanguages(),
  getPackage("pulsewharf"),
  getPackage("logwharf"),
]);
for (const [name, c] of Object.entries(THEMES)) {
  const pictures = {
    hero: hero(c),
    ...Object.fromEntries(Object.entries(LINKS).map(([file, item], i) => [file, link(c, item, i)])),
    about: about(c),
    numbers: numbers(c),
    pulsewharf: pulse(c, pulseNpm),
    logwharf: log(c, logNpm),
    skills: skills(c),
    activity: activity(c, days, langs),
  };
  for (const [file, content] of Object.entries(pictures)) {
    await writeFile(new URL(`assets/${file}-${name}.svg`, import.meta.url), content);
  }
}
console.log(`drawn: ${days.length} days, ${langs.map((l) => `${l.name} ${(l.share * 100).toFixed(1)}%`).join(", ")}`);
