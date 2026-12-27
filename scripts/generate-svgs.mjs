#!/usr/bin/env node
/**
 * Swiss Editorial & Tactile Industrial GitHub Profile Generator for yibeigen (艺杯羹)
 * Visual DNA aligned 1:1 with yibeigen.cn (Archival Paper #F7F6F2 / Charcoal #18191C / Vermilion #E84800
 * + Refined Slate Dark #12151A / #FF550D + Tactile PBT Mechanical Keycap Geometry).
 * Zero external dependencies — runs on Node 20+ locally or inside GitHub Actions.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(ROOT, 'assets');
const USERNAME = process.env.GITHUB_USERNAME || 'yibeigen';
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

const FONT_DISPLAY = `'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', 'Segoe UI', -apple-system, sans-serif`;
const FONT_SANS = `'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', 'Segoe UI', -apple-system, sans-serif`;
const FONT_SERIF = `'Songti SC', 'Noto Serif SC', 'STSong', 'SimSun', Georgia, serif`;
const FONT_MONO = `'IBM Plex Mono', 'JetBrains Mono', 'Cascadia Mono', 'SFMono-Regular', Consolas, monospace`;

// Exact tokens from yibeigen.cn/src/styles/tokens.css
const THEMES = {
  light: {
    canvas: '#F7F6F2',
    surface1: '#FFFFFF',
    surface2: '#EFECE5',
    surface3: '#FFFFFF',
    hairline: '#E5E2D9',
    borderStrong: '#CCC7BA',
    crosshair: '#B5AFA0',
    keycapStem: '#C8C2B4',
    keycapBevel: '#FFFFFF',
    inkPrimary: '#18191C',
    inkBody: '#2C2F36',
    inkSecondary: '#5B5F69',
    inkMuted: '#878C96',
    signal: '#E84800',
    signalBorder: '#FF6F33',
    signalDepth: '#A63300',
    signalSoft: '#FBECE4',
    barBase: '#E2DED4',
    barMid: '#2C2F36',
    barDim: '#A39E92',
    cardShadow: '#DDD9CE',
  },
  dark: {
    canvas: '#12151A',
    surface1: '#1A1E25',
    surface2: '#222730',
    surface3: '#282E38',
    hairline: '#272C35',
    borderStrong: '#3D4452',
    crosshair: '#525B6C',
    keycapStem: '#0A0C0F',
    keycapBevel: '#363E4B',
    inkPrimary: '#F2F0EA',
    inkBody: '#D8D6CF',
    inkSecondary: '#9BA1AC',
    inkMuted: '#737985',
    signal: '#FF550D',
    signalBorder: '#FF773D',
    signalDepth: '#992F00',
    signalSoft: '#2E1E19',
    barBase: '#272C35',
    barMid: '#D8D6CF',
    barDim: '#5B6475',
    cardShadow: '#0A0C10',
  },
};

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function estimateTextWidth(text, fontSize = 12, isMono = false) {
  let w = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code > 0x2e80) w += fontSize * 1.02;
    else if (isMono) w += fontSize * 0.61;
    else if (/[A-Z0-9]/.test(ch)) w += fontSize * 0.64;
    else if (/[ilI1.,|:;!' ]/.test(ch)) w += fontSize * 0.35;
    else w += fontSize * 0.56;
  }
  return Math.ceil(w);
}

/** Precision Swiss registration crosshair mark (+) */
function crosshair(x, y, color, arm = 4.5) {
  return `<path d="M ${x - arm} ${y} H ${x + arm} M ${x} ${y - arm} V ${y + arm}" stroke="${color}" stroke-width="1" stroke-linecap="square"/>`;
}

async function fetchGitHubStats() {
  let json;
  if (process.env.STATS_JSON_PATH) {
    json = JSON.parse(fs.readFileSync(process.env.STATS_JSON_PATH, 'utf8'));
  } else {
    if (!TOKEN) throw new Error('Missing GITHUB_TOKEN or GH_TOKEN environment variable.');

    const query = `
      query($login: String!) {
        user(login: $login) {
          login
          name
          followers { totalCount }
          contributionsCollection {
            totalCommitContributions
            contributionCalendar {
              totalContributions
              weeks {
                contributionDays {
                  date
                  contributionCount
                }
              }
            }
          }
          repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
            totalCount
            nodes {
              name
              stargazerCount
              forkCount
              primaryLanguage { name color }
              languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
                edges {
                  size
                  node { name color }
                }
              }
            }
          }
        }
      }
    `;

    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
        'User-Agent': 'yibeigen-swiss-studio',
      },
      body: JSON.stringify({ query, variables: { login: USERNAME } }),
    });

    if (!res.ok) throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
    json = await res.json();
  }

  if (json.errors?.length) throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors)}`);

  const user = json.data.user;
  const repos = user.repositories.nodes.filter((r) => !r.isPrivate);
  const repoMap = new Map(repos.map((r) => [r.name, r]));

  const totalStars = repos.reduce((s, r) => s + r.stargazerCount, 0);
  const totalForks = repos.reduce((s, r) => s + r.forkCount, 0);
  const publicRepos = repos.length;
  const totalContributions = user.contributionsCollection.contributionCalendar.totalContributions;

  const weeks = user.contributionsCollection.contributionCalendar.weeks;
  const weeklyCounts = weeks.map((w) =>
    w.contributionDays.reduce((s, d) => s + d.contributionCount, 0)
  );
  const allDays = weeks.flatMap((w) => w.contributionDays);
  let activeDays = 0;
  let longestStreak = 0;
  let streak = 0;
  for (const d of allDays) {
    if (d.contributionCount > 0) {
      activeDays++;
      streak++;
      if (streak > longestStreak) longestStreak = streak;
    } else {
      streak = 0;
    }
  }

  const langTotals = new Map();
  for (const repo of repos) {
    for (const edge of repo.languages.edges) {
      const name = edge.node.name;
      const prev = langTotals.get(name) || { name, size: 0, color: edge.node.color || '#878C96' };
      prev.size += edge.size;
      langTotals.set(name, prev);
    }
  }

  const sortedLangs = [...langTotals.values()].sort((a, b) => b.size - a.size);
  const totalBytes = sortedLangs.reduce((s, l) => s + l.size, 0) || 1;
  const top6 = sortedLangs.slice(0, 6);
  const restBytes = sortedLangs.slice(6).reduce((s, l) => s + l.size, 0);
  const languages = top6.map((l) => ({
    name: l.name,
    color: l.color,
    pct: (l.size / totalBytes) * 100,
  }));
  if (restBytes > 0) {
    languages.push({ name: 'Other', color: '#878C96', pct: (restBytes / totalBytes) * 100 });
  }

  return {
    totalStars,
    totalForks,
    publicRepos,
    totalContributions,
    activeDays,
    longestStreak,
    weeklyCounts,
    languages,
    repoMap,
    syncedDate: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
  };
}

/* ============================================================================
 * 1. SWISS EDITORIAL & INDUSTRIAL SPEC HERO (960 x 308)
 *    Archival Paper / Slate + Crisp Hairline Grid + Mechanical Spec Counters
 *    + Teenage Engineering Micro Barcode Rhythm
 * ==========================================================================*/
function renderHeroSvg(themeName, stats) {
  const t = THEMES[themeName];
  const W = 960;
  const H = 308;
  const splitX = 636; // Golden-ratio Swiss column split (66% Editorial / 34% Instrument)

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="艺杯羹 YIBEIGEN — 超出代码之外，不在框架之中">
  <defs>
    <clipPath id="heroClip-${themeName}">
      <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="3"/>
    </clipPath>
  </defs>

  <g clip-path="url(#heroClip-${themeName})">
    <!-- Archival Paper / Studio Slate Base -->
    <rect width="${W}" height="${H}" fill="${t.canvas}"/>

    <!-- Top Specification Header Band -->
    <rect x="0" y="0" width="${W}" height="38" fill="${t.surface1}"/>
    <line x1="0" y1="38" x2="${W}" y2="38" stroke="${t.hairline}" stroke-width="1"/>

    <!-- Vermilion Signal Square (Dieter Rams Hardware Indicator) -->
    <rect x="28" y="15" width="8" height="8" fill="${t.signal}"/>
    <text x="46" y="23" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" letter-spacing="1.4" fill="${t.inkPrimary}">YIBEIGEN STUDIO<tspan fill="${t.inkMuted}" font-weight="400" letter-spacing="0.8">   /   PROFILE SPEC. 2026</tspan></text>

    <text x="932" y="23" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" letter-spacing="0.9" fill="${t.inkSecondary}">CHINA  ·  YIBEIGEN.CN  ·  SYNC ${esc(stats.syncedDate)}</text>

    <!-- Primary Vertical Structural Spine -->
    <line x1="${splitX}" y1="38" x2="${splitX}" y2="${H}" stroke="${t.borderStrong}" stroke-width="1"/>

    <!-- ================================================================ -->
    <!-- LEFT EDITORIAL ZONE (x = 0 .. 636)                               -->
    <!-- ================================================================ -->
    <text x="32" y="76" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" letter-spacing="1.4" fill="${t.signal}">NO. 01  —  INDEPENDENT BUILDER</text>

    <!-- Monumental Brand Lockup -->
    <text x="30" y="142" font-family="${FONT_DISPLAY}" font-size="56" font-weight="900" letter-spacing="2" fill="${t.inkPrimary}">艺杯羹</text>
    <rect x="218" y="130" width="11" height="11" fill="${t.signal}"/>
    <text x="242" y="141" font-family="${FONT_MONO}" font-size="23" font-weight="600" letter-spacing="3.2" fill="${t.inkSecondary}">YIBEIGEN</text>

    <!-- Manifesto Quote (Crisp Vermilion Vertical Rule) -->
    <rect x="32" y="168" width="3" height="44" fill="${t.signal}"/>
    <text x="48" y="187" font-family="${FONT_SERIF}" font-size="19" font-weight="700" letter-spacing="1.2" fill="${t.inkPrimary}">超出代码之外，不在框架之中</text>
    <text x="48" y="210" font-family="${FONT_SANS}" font-size="12.5" fill="${t.inkSecondary}">专注 AI 实战开发、全栈工程与开源工具 — 把复杂技术拆成随手能用的作品。</text>

    <!-- Hairline Separator above Credential Ledger -->
    <line x1="32" y1="238" x2="604" y2="238" stroke="${t.hairline}" stroke-width="1"/>

    <!-- Swiss Typographic Credentials (Optical tspan kerning, zero rainbow pills) -->
    <text x="32" y="263" font-family="${FONT_SANS}" font-size="12" font-weight="600" fill="${t.inkBody}">阿里云专家博主<tspan fill="${t.crosshair}" font-family="${FONT_MONO}" font-weight="400">   /   </tspan>OPC AI Agent 国一队长<tspan fill="${t.crosshair}" font-family="${FONT_MONO}" font-weight="400">   /   </tspan>软件杯国三队长</text>

    <text x="32" y="286" font-family="${FONT_SANS}" font-size="11.5" fill="${t.inkSecondary}">CSDN 4,000+ 粉丝博主<tspan fill="${t.crosshair}" font-family="${FONT_MONO}">   ·   </tspan>同名公众号「艺杯羹」<tspan fill="${t.crosshair}" font-family="${FONT_MONO}">   ·   </tspan><tspan font-family="${FONT_MONO}" font-size="10.8" fill="${t.inkMuted}">PYTHON / RUST / TS / JAVA</tspan></text>

    <!-- ================================================================ -->
    <!-- RIGHT INSTRUMENT PANEL (x = 636 .. 960)                          -->
    <!-- ================================================================ -->
    <rect x="${splitX + 1}" y="39" width="${W - splitX - 1}" height="${H - 39}" fill="${t.surface1}"/>

    <!-- 2x2 Mechanical Counter Grid -->
    <line x1="${splitX}" y1="122" x2="${W}" y2="122" stroke="${t.hairline}" stroke-width="1"/>
    <line x1="${splitX}" y1="206" x2="${W}" y2="206" stroke="${t.hairline}" stroke-width="1"/>
    <line x1="798" y1="38" x2="798" y2="206" stroke="${t.hairline}" stroke-width="1"/>

    <!-- Cell 1: STARS (Vermilion Hero Metric) -->
    <text x="660" y="64" font-family="${FONT_MONO}" font-size="9.5" font-weight="600" letter-spacing="1.2" fill="${t.inkMuted}">TOTAL STARS</text>
    <text x="660" y="106" font-family="${FONT_MONO}" font-size="34" font-weight="700" letter-spacing="-1" fill="${t.signal}">${stats.totalStars}</text>

    <!-- Cell 2: FORKS -->
    <text x="820" y="64" font-family="${FONT_MONO}" font-size="9.5" font-weight="600" letter-spacing="1.2" fill="${t.inkMuted}">TOTAL FORKS</text>
    <text x="820" y="106" font-family="${FONT_MONO}" font-size="34" font-weight="700" letter-spacing="-1" fill="${t.inkPrimary}">${stats.totalForks}</text>

    <!-- Cell 3: 1Y CONTRIBS -->
    <text x="660" y="148" font-family="${FONT_MONO}" font-size="9.5" font-weight="600" letter-spacing="1.2" fill="${t.inkMuted}">1Y CONTRIBS</text>
    <text x="660" y="190" font-family="${FONT_MONO}" font-size="34" font-weight="700" letter-spacing="-1" fill="${t.inkPrimary}">${stats.totalContributions}</text>

    <!-- Cell 4: PUBLIC REPOS -->
    <text x="820" y="148" font-family="${FONT_MONO}" font-size="9.5" font-weight="600" letter-spacing="1.2" fill="${t.inkMuted}">PUBLIC REPOS</text>
    <text x="820" y="190" font-family="${FONT_MONO}" font-size="34" font-weight="700" letter-spacing="-1" fill="${t.inkPrimary}">${stats.publicRepos}</text>

    <!-- Bottom Right: Active Focus Studio Index (No duplication with 52W chart below!) -->
    <text x="660" y="229" font-family="${FONT_MONO}" font-size="9" font-weight="700" letter-spacing="1.1" fill="${t.inkMuted}">CURRENT FOCUS</text>
    <text x="936" y="229" text-anchor="end" font-family="${FONT_MONO}" font-size="9" font-weight="600" fill="${t.signal}">ACTIVE</text>

    <text x="660" y="251" font-family="${FONT_MONO}" font-size="10.5" fill="${t.inkPrimary}"><tspan fill="${t.signal}" font-weight="700">01</tspan>  AI Agent &amp; MCP Tooling</text>
    <text x="660" y="270" font-family="${FONT_MONO}" font-size="10.5" fill="${t.inkPrimary}"><tspan fill="${t.signal}" font-weight="700">02</tspan>  Knowledge Archiving Systems</text>
    <text x="660" y="289" font-family="${FONT_MONO}" font-size="10.5" fill="${t.inkPrimary}"><tspan fill="${t.signal}" font-weight="700">03</tspan>  Rust Native &amp; Web Utilities</text>

    <!-- Precision Swiss Crosshairs at Grid Intersections -->
    ${crosshair(splitX, 38, t.crosshair, 5)}
    ${crosshair(splitX, 122, t.crosshair, 4)}
    ${crosshair(splitX, 206, t.crosshair, 4)}
    ${crosshair(798, 122, t.crosshair, 4)}
  </g>

  <!-- Crisp Architectural Frame -->
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="3" fill="none" stroke="${t.borderStrong}" stroke-width="1"/>
</svg>`;
}

/* ============================================================================
 * 2. TACTILE PBT MECHANICAL KEYCAP BUTTONS (4 x 228x50)
 *    Direct physical port of yibeigen.cn/src/styles/tactile.css!
 * ==========================================================================*/
function renderKeycapSvg(themeName, btn) {
  const t = THEMES[themeName];
  const W = 228;
  const H = 50;
  const isSignal = btn.primary;

  const faceFill = isSignal ? t.signal : t.surface3;
  const strokeCol = isSignal ? t.signalBorder : t.borderStrong;
  const stemCol = isSignal ? t.signalDepth : t.keycapStem;
  const bevelCol = isSignal ? 'rgba(255,255,255,0.32)' : t.keycapBevel;
  const titleCol = isSignal ? '#FFFFFF' : t.inkPrimary;
  const subCol = isSignal ? 'rgba(255,255,255,0.82)' : t.inkMuted;
  const keyTagBg = isSignal ? 'rgba(0,0,0,0.16)' : t.surface2;
  const keyTagCol = isSignal ? '#FFFFFF' : t.inkSecondary;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(btn.label)}">
  <!-- Physical 3D PBT Keycap Stem Shadow -->
  <rect x="1" y="4.5" width="${W - 2}" height="${H - 5.5}" rx="4" fill="${stemCol}"/>
  <!-- Keycap Top Face -->
  <rect x="1" y="1" width="${W - 2}" height="${H - 5.5}" rx="4" fill="${faceFill}" stroke="${strokeCol}" stroke-width="1"/>
  <!-- Top Specular PBT Bevel Line -->
  <line x1="6" y1="2.2" x2="${W - 6}" y2="2.2" stroke="${bevelCol}" stroke-width="1"/>

  <!-- Tactile Key Legend Cap -->
  <rect x="12" y="11" width="28" height="24" rx="3" fill="${keyTagBg}"/>
  <text x="26" y="26.5" text-anchor="middle" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" fill="${keyTagCol}">${esc(btn.key)}</text>

  <!-- Label + Sub -->
  <text x="50" y="21.5" font-family="${FONT_SANS}" font-size="12.5" font-weight="700" fill="${titleCol}">${esc(btn.label)}</text>
  <text x="50" y="36.5" font-family="${FONT_MONO}" font-size="10" fill="${subCol}">${esc(btn.sub)}</text>

  <text x="${W - 14}" y="27.5" text-anchor="end" font-family="${FONT_MONO}" font-size="12" font-weight="600" fill="${isSignal ? '#FFFFFF' : t.signal}">↗</text>
</svg>`;
}

/* ============================================================================
 * 3. SWISS EDITORIAL SECTION HEADER (960 x 36)
 * ==========================================================================*/
function renderSectionHeaderSvg(themeName, sec) {
  const t = THEMES[themeName];
  const W = 960;
  const H = 36;
  const cnW = estimateTextWidth(sec.titleCn, 16, false);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(sec.titleCn)}">
  <rect x="0" y="10" width="7" height="7" fill="${t.signal}"/>
  <text x="16" y="18" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.2" fill="${t.inkMuted}">${esc(sec.num)}</text>
  <text x="44" y="19" font-family="${FONT_DISPLAY}" font-size="16" font-weight="800" fill="${t.inkPrimary}">${esc(sec.titleCn)}</text>
  <text x="${44 + cnW + 14}" y="18" font-family="${FONT_MONO}" font-size="10.5" letter-spacing="1.2" fill="${t.inkMuted}">${esc(sec.titleEn)}</text>
  <text x="${W}" y="18" text-anchor="end" font-family="${FONT_MONO}" font-size="10" letter-spacing="0.6" fill="${t.inkMuted}">${esc(sec.rightMeta)}</text>
  <line x1="0" y1="30" x2="${W}" y2="30" stroke="${t.borderStrong}" stroke-width="1"/>
  <rect x="0" y="29" width="44" height="2" fill="${t.signal}"/>
</svg>`;
}

/* ============================================================================
 * 4. TACTILE SWISS CATALOG PROJECT CARDS (6 x 470x154)
 *    Clean archival index card with 2.5px mechanical stem + Vermilion index
 * ==========================================================================*/
function renderProjectCardSvg(themeName, proj, liveRepo) {
  const t = THEMES[themeName];
  const W = 470;
  const H = 154;
  const stars = liveRepo ? liveRepo.stargazerCount : proj.fallbackStars;
  const forks = liveRepo ? liveRepo.forkCount : proj.fallbackForks;

  const langW = estimateTextWidth(proj.lang, 10.5, true);
  const starTxt = `★ ${stars}`;
  const starBoxW = estimateTextWidth(starTxt, 11, true) + 18;
  const starBoxX = W - 18 - starBoxW;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(proj.repo)}">
  <!-- Subtle Physical Tactile Stem Shadow -->
  <rect x="1" y="3.5" width="${W - 2}" height="${H - 4.5}" rx="3" fill="${t.cardShadow}"/>
  <!-- Crisp Studio Surface -->
  <rect x="1" y="1" width="${W - 2}" height="${H - 4.5}" rx="3" fill="${t.surface1}" stroke="${t.borderStrong}" stroke-width="1"/>

  <!-- Left Subtle Architectural Strip -->
  <rect x="1.5" y="1.5" width="4" height="${H - 5.5}" fill="${proj.highlight ? t.signal : t.borderStrong}"/>

  <!-- Top Row: Catalog Number + Category + Live Star Readout -->
  <text x="20" y="26" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" fill="${t.signal}">${esc(proj.num)}</text>
  <text x="42" y="26" font-family="${FONT_MONO}" font-size="10" font-weight="600" letter-spacing="0.9" fill="${t.inkMuted}">/  ${esc(proj.category)}</text>

  <rect x="${starBoxX}" y="12" width="${starBoxW}" height="21" rx="2.5" fill="${t.surface2}" stroke="${t.hairline}" stroke-width="1"/>
  <text x="${starBoxX + starBoxW / 2}" y="26" text-anchor="middle" font-family="${FONT_MONO}" font-size="10.8" font-weight="700" fill="${proj.highlight ? t.signal : t.inkPrimary}">${esc(starTxt)}</text>

  <!-- Project Title -->
  <text x="20" y="61" font-family="${FONT_DISPLAY}" font-size="19.5" font-weight="800" letter-spacing="-0.2" fill="${t.inkPrimary}">${esc(proj.repo)}</text>

  <!-- Crisp Honest 2-Line Description -->
  <text x="20" y="86" font-family="${FONT_SANS}" font-size="12.5" fill="${t.inkBody}">${esc(proj.line1)}</text>
  <text x="20" y="105" font-family="${FONT_SANS}" font-size="12" fill="${t.inkSecondary}">${esc(proj.line2)}</text>

  <!-- Footer Spec Rail -->
  <line x1="20" y1="120" x2="${W - 18}" y2="120" stroke="${t.hairline}" stroke-width="1"/>
  <rect x="20" y="131" width="7" height="7" fill="${proj.langColor}"/>
  <text x="34" y="138.5" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" fill="${t.inkPrimary}">${esc(proj.lang)}</text>
  <text x="${34 + langW + 10}" y="138.5" font-family="${FONT_MONO}" font-size="10" fill="${t.inkMuted}">·  ${esc(proj.meta)}${forks > 0 ? `  ·  ${forks} forks` : ''}</text>
  <text x="${W - 18}" y="138.5" text-anchor="end" font-family="${FONT_MONO}" font-size="11" font-weight="700" fill="${t.signal}">→</text>
</svg>`;
}

/* ============================================================================
 * 5. INDUSTRIAL TELEMETRY & STACK SPEC SHEET (960 x 264)
 *    Edward Tufte / Braun Precision Bar Telemetry + Calibrated Language Ruler
 *    + Integrated Stack Ledger Rail
 * ==========================================================================*/
function renderTelemetrySvg(themeName, stats) {
  const t = THEMES[themeName];
  const W = 960;
  const H = 264;
  const splitX = 588;

  // 52-week full precision vertical elevation bars (x=28..560, baseY=186)
  const counts = stats.weeklyCounts.length > 0 ? stats.weeklyCounts : new Array(52).fill(0);
  const maxC = Math.max(...counts, 1);
  const chartX = 28;
  const chartW = 532;
  const baseY = 180;
  const maxBarH = 104;
  const step = chartW / counts.length;
  const bw = Math.max(4.5, step - 3.2);
  const peakCutoff = maxC * 0.65;

  const barsSvg = counts
    .map((v, i) => {
      const x = chartX + i * step;
      const h = v === 0 ? 3 : Math.max(7, (v / maxC) * maxBarH);
      const fill = v === 0 ? t.barBase : v >= peakCutoff ? t.signal : t.barMid;
      return `<rect x="${x.toFixed(1)}" y="${(baseY - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}"/>`;
    })
    .join('');

  // Calibrated Language Ruler (x=616..932, w=316)
  const barX = 616;
  const barY = 56;
  const barW = 316;
  const barH = 9;
  let sx = barX;
  const segs = stats.languages
    .map((l, i) => {
      const sw =
        i === stats.languages.length - 1
          ? Math.max(0, barX + barW - sx)
          : Math.max(3, (l.pct / 100) * barW);
      const r = `<rect x="${sx.toFixed(1)}" y="${barY}" width="${Math.max(0, sw - 1.5).toFixed(1)}" height="${barH}" fill="${l.color}"/>`;
      sx += sw;
      return r;
    })
    .join('');

  // Ruler ticks under segmented bar (0%, 25%, 50%, 75%, 100%)
  const rulerTicks = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const tx = barX + f * barW;
      return `<line x1="${tx.toFixed(1)}" y1="${barY + barH + 2}" x2="${tx.toFixed(1)}" y2="${barY + barH + 6}" stroke="${t.crosshair}" stroke-width="1"/>`;
    })
    .join('');

  const langRows = stats.languages
    .slice(0, 6)
    .map((l, idx) => {
      const y = 94 + idx * 19;
      return `
        <rect x="616" y="${y - 7.5}" width="7" height="7" fill="${l.color}"/>
        <text x="632" y="${y}" font-family="${FONT_SANS}" font-size="11.5" font-weight="600" fill="${t.inkPrimary}">${esc(l.name)}</text>
        <line x1="734" y1="${y - 3.5}" x2="872" y2="${y - 3.5}" stroke="${t.hairline}" stroke-width="1" stroke-dasharray="2 3"/>
        <text x="932" y="${y}" text-anchor="end" font-family="${FONT_MONO}" font-size="11" font-weight="600" fill="${t.inkSecondary}">${l.pct.toFixed(1)}%</text>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GitHub Activity &amp; Language Specification">
  <defs>
    <clipPath id="teleClip-${themeName}">
      <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="3"/>
    </clipPath>
  </defs>

  <g clip-path="url(#teleClip-${themeName})">
    <rect width="${W}" height="${H}" fill="${t.surface1}"/>

    <!-- Vertical Split -->
    <line x1="${splitX}" y1="0" x2="${splitX}" y2="216" stroke="${t.borderStrong}" stroke-width="1"/>

    <!-- LEFT: 52-Week Precision Contribution Elevation -->
    <text x="28" y="31" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.2" fill="${t.inkPrimary}">ACTIVITY ELEVATION  ·  52 WEEKS</text>
    <text x="560" y="31" text-anchor="end" font-family="${FONT_MONO}" font-size="10" fill="${t.inkSecondary}">${stats.totalContributions} CONTRIBS  /  ${stats.activeDays}D ACTIVE  /  PEAK IN VERMILION</text>
    <line x1="28" y1="42" x2="560" y2="42" stroke="${t.hairline}" stroke-width="1"/>

    <!-- Subtle Reference Elevation Lines -->
    <line x1="${chartX}" y1="${baseY - maxBarH}" x2="${chartX + chartW}" y2="${baseY - maxBarH}" stroke="${t.hairline}" stroke-width="1" stroke-dasharray="2 4"/>
    <line x1="${chartX}" y1="${baseY - maxBarH / 2}" x2="${chartX + chartW}" y2="${baseY - maxBarH / 2}" stroke="${t.hairline}" stroke-width="1" stroke-dasharray="2 4"/>

    ${barsSvg}
    <line x1="${chartX}" y1="${baseY + 2}" x2="${chartX + chartW}" y2="${baseY + 2}" stroke="${t.borderStrong}" stroke-width="1"/>

    <text x="${chartX}" y="198" font-family="${FONT_MONO}" font-size="9.5" fill="${t.inkMuted}">52 WEEKS AGO</text>
    <text x="${chartX + chartW / 2}" y="198" text-anchor="middle" font-family="${FONT_MONO}" font-size="9.5" fill="${t.inkMuted}">-26W</text>
    <text x="${chartX + chartW}" y="198" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" font-weight="600" fill="${t.signal}">PRESENT (${esc(stats.syncedDate)})</text>

    <!-- RIGHT: Calibrated Language Composition -->
    <text x="616" y="31" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.2" fill="${t.inkPrimary}">LANGUAGE SPECTRUM</text>
    <text x="932" y="31" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" fill="${t.inkMuted}">PUBLIC REPOS</text>
    <line x1="616" y1="42" x2="932" y2="42" stroke="${t.hairline}" stroke-width="1"/>

    <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" fill="${t.surface2}"/>
    ${segs}
    ${rulerTicks}
    ${langRows}

    <!-- BOTTOM INTEGRATED TECH STACK RAIL -->
    <rect x="0" y="216" width="${W}" height="48" fill="${t.canvas}"/>
    <line x1="0" y1="216" x2="${W}" y2="216" stroke="${t.borderStrong}" stroke-width="1"/>
    <rect x="28" y="236" width="7" height="7" fill="${t.signal}"/>
    <text x="44" y="244" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1.2" fill="${t.inkPrimary}">STACK</text>
    <line x1="104" y1="229" x2="104" y2="251" stroke="${t.borderStrong}" stroke-width="1"/>
    <text x="122" y="244" font-family="${FONT_MONO}" font-size="11" fill="${t.inkBody}">Python · Rust · TypeScript · Java · React / Vue / Astro · AI Agents &amp; MCP · Node.js · Docker / Linux · Cloudflare</text>

    ${crosshair(splitX, 216, t.crosshair, 5)}
  </g>

  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="3" fill="none" stroke="${t.borderStrong}" stroke-width="1"/>
</svg>`;
}

/* ============================================================================
 * 6. SWISS PRINT COLOPHON FOOTER (960 x 52)
 * ==========================================================================*/
function renderColophonSvg(themeName, stats) {
  const t = THEMES[themeName];
  const W = 960;
  const H = 52;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="艺杯羹 colophon">
  <line x1="0" y1="8" x2="${W}" y2="8" stroke="${t.borderStrong}" stroke-width="1"/>
  <rect x="0" y="7" width="36" height="2" fill="${t.signal}"/>
  <text x="0" y="34" font-family="${FONT_SERIF}" font-size="13.5" font-weight="700" letter-spacing="0.8" fill="${t.inkPrimary}">艺杯羹  ·  超出代码之外，不在框架之中</text>
  <text x="${W}" y="34" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" letter-spacing="0.6" fill="${t.inkMuted}">YIBEIGEN.CN  /  公众号「艺杯羹」  /  AUTO-SYNCED ${esc(stats.syncedDate)}</text>
</svg>`;
}

const KEYCAP_BUTTONS = [
  { id: 'site', key: '01', label: '个人网站', sub: 'yibeigen.cn', primary: true },
  { id: 'csdn', key: '02', label: 'CSDN 博客', sub: '4,000+ 粉丝', primary: false },
  { id: 'wechat', key: '03', label: '公众号 · 艺杯羹', sub: '技术与思考专栏', primary: false },
  { id: 'email', key: '04', label: '邮件联系', sub: '3057454077@qq.com', primary: false },
];

const SECTIONS = [
  {
    id: 'works',
    num: '01',
    titleCn: '精选开源作品',
    titleEn: 'SELECTED OPEN SOURCE',
    rightMeta: '06 FLAGSHIP REPOS · LIVE STARS',
  },
  {
    id: 'telemetry',
    num: '02',
    titleCn: '工程频谱与技术栈',
    titleEn: 'TELEMETRY & STACK',
    rightMeta: 'DAILY GRAPHQL SYNC',
  },
];

const FLAGSHIP_PROJECTS = [
  {
    num: '01',
    repo: 'wechat-article-exporter',
    category: 'KNOWLEDGE DISTILLER',
    line1: '全网博文批量下载与知识提纯器',
    line2: '公众号 / 知乎 / 微博 / CSDN / 掘金 → MD / PDF / Word',
    lang: 'Python',
    langColor: '#3572A5',
    meta: 'doc.305758.xyz',
    highlight: true,
    fallbackStars: 73,
    fallbackForks: 9,
  },
  {
    num: '02',
    repo: 'WeChat-Publisher',
    category: 'DIGITAL PUBLISHING',
    line1: '微信公众号全量批量归档与数字出版神器',
    line2: '智能滤广告 · 出版级矢量书签 PDF / 本地 Markdown / EPUB',
    lang: 'Python',
    langColor: '#3572A5',
    meta: 'Digital Library',
    highlight: true,
    fallbackStars: 49,
    fallbackForks: 11,
  },
  {
    num: '03',
    repo: 'PipTeleprompter',
    category: 'CREATOR UTILITY',
    line1: '智能语音跟读画中画（PiP）悬浮提词器',
    line2: 'AI 语音自动滚动 · 镜像模式 · 100% 本地安全架构',
    lang: 'JavaScript',
    langColor: '#D4A72C',
    meta: 'pip.305758.xyz',
    highlight: false,
    fallbackStars: 9,
    fallbackForks: 1,
  },
  {
    num: '04',
    repo: 'BiliVault',
    category: 'VIDEO KNOWLEDGE BASE',
    line1: 'B 站 UP 主 / 合集一键蒸馏图文知识库',
    line2: '章节截图 · 本地 Whisper 转写 · Obsidian 无缝直连',
    lang: 'Python',
    langColor: '#3572A5',
    meta: 'Whisper + Obsidian',
    highlight: false,
    fallbackStars: 2,
    fallbackForks: 1,
  },
  {
    num: '05',
    repo: 'tokenburn',
    category: 'AI TELEMETRY',
    line1: '全生态 AI Token 战绩聚合与用量看板',
    line2: '覆盖 Claude Code / Antigravity / Trae 等 16+ 主流 AI IDE',
    lang: 'JavaScript',
    langColor: '#D4A72C',
    meta: '16+ AI IDEs',
    highlight: false,
    fallbackStars: 3,
    fallbackForks: 0,
  },
  {
    num: '06',
    repo: 'hellogate',
    category: 'NATIVE SECURITY',
    line1: '非侵入式 Windows Hello 生物识别应用锁',
    line2: '原生单文件 Rust exe（~900KB）· 零依赖 · 完全不联网',
    lang: 'Rust',
    langColor: '#CE7848',
    meta: 'Windows Native',
    highlight: false,
    fallbackStars: 2,
    fallbackForks: 0,
  },
];

async function main() {
  const stats = await fetchGitHubStats();

  fs.rmSync(ASSETS_DIR, { recursive: true, force: true });
  fs.mkdirSync(ASSETS_DIR, { recursive: true });

  for (const theme of ['light', 'dark']) {
    fs.writeFileSync(path.join(ASSETS_DIR, `hero-${theme}.svg`), renderHeroSvg(theme, stats), 'utf8');
    fs.writeFileSync(path.join(ASSETS_DIR, `telemetry-${theme}.svg`), renderTelemetrySvg(theme, stats), 'utf8');
    fs.writeFileSync(path.join(ASSETS_DIR, `colophon-${theme}.svg`), renderColophonSvg(theme, stats), 'utf8');

    for (const btn of KEYCAP_BUTTONS) {
      fs.writeFileSync(path.join(ASSETS_DIR, `key-${btn.id}-${theme}.svg`), renderKeycapSvg(theme, btn), 'utf8');
    }

    for (const sec of SECTIONS) {
      fs.writeFileSync(path.join(ASSETS_DIR, `sec-${sec.id}-${theme}.svg`), renderSectionHeaderSvg(theme, sec), 'utf8');
    }

    for (const proj of FLAGSHIP_PROJECTS) {
      const live = stats.repoMap.get(proj.repo);
      fs.writeFileSync(path.join(ASSETS_DIR, `card-${proj.repo}-${theme}.svg`), renderProjectCardSvg(theme, proj, live), 'utf8');
    }
  }

  const count = fs.readdirSync(ASSETS_DIR).length;
  console.log(`Generated ${count} Swiss Industrial SVGs for @${USERNAME} (${stats.totalStars}★, ${stats.totalForks} forks, ${stats.totalContributions} contribs, ${stats.publicRepos} public repos).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
