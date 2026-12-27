#!/usr/bin/env node
/**
 * World-Class Cyber-Obsidian Bento Profile Generator for yibeigen (艺杯羹)
 * Zero external dependencies — runs on Node 20+ locally or inside GitHub Actions.
 * Produces animated, rim-lit dark-glass SVGs designed to pop with cinema-grade
 * contrast on both GitHub Light and GitHub Dark modes.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(ROOT, 'assets');
const USERNAME = process.env.GITHUB_USERNAME || 'yibeigen';
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

const FONT_SANS = `'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Noto Sans SC', sans-serif`;
const FONT_MONO = `'JetBrains Mono', 'Cascadia Code', 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace`;

const PALETTE = {
  bg0: '#060913',
  bg1: '#0b1121',
  bg2: '#10192e',
  surface: '#0e1628',
  surfaceLight: '#142038',
  textPrimary: '#f8fafc',
  textSecondary: '#94a3b8',
  textMuted: '#64748b',
  cyan: '#38bdf8',
  sky: '#0ea5e9',
  emerald: '#34d399',
  teal: '#2dd4bf',
  indigo: '#818cf8',
  violet: '#a78bfa',
  amber: '#fbbf24',
  orange: '#fb923c',
  rose: '#fb7185',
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

async function fetchGitHubStats() {
  let json;
  if (process.env.STATS_JSON_PATH) {
    json = JSON.parse(fs.readFileSync(process.env.STATS_JSON_PATH, 'utf8'));
  } else {
    if (!TOKEN) {
      throw new Error('Missing GITHUB_TOKEN or GH_TOKEN environment variable.');
    }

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
        'User-Agent': 'yibeigen-profile-studio',
      },
      body: JSON.stringify({ query, variables: { login: USERNAME } }),
    });

    if (!res.ok) {
      throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
    }
    json = await res.json();
  }

  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors)}`);
  }

  const user = json.data.user;
  const repos = user.repositories.nodes.filter((r) => !r.isPrivate);
  const repoMap = new Map(repos.map((r) => [r.name, r]));

  const totalStars = repos.reduce((sum, r) => sum + r.stargazerCount, 0);
  const totalForks = repos.reduce((sum, r) => sum + r.forkCount, 0);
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
      const prev = langTotals.get(name) || { name, size: 0, color: edge.node.color || '#94a3b8' };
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
    languages.push({ name: 'Other', color: '#64748b', pct: (restBytes / totalBytes) * 100 });
  }

  return {
    totalStars,
    totalForks,
    publicRepos,
    totalContributions,
    followers: user.followers.totalCount,
    activeDays,
    longestStreak,
    weeklyCounts,
    languages,
    repoMap,
    syncedDate: new Date().toISOString().slice(0, 10),
  };
}

/** Shared precision specular rim-light gradient definition */
function glassBorderDefs(id, accent = '#38bdf8') {
  return `
    <linearGradient id="rim-${id}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.24"/>
      <stop offset="35%" stop-color="${accent}" stop-opacity="0.28"/>
      <stop offset="70%" stop-color="#94a3b8" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.06"/>
    </linearGradient>
    <linearGradient id="topEdge-${id}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0"/>
      <stop offset="30%" stop-color="${accent}" stop-opacity="0.85"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.9"/>
      <stop offset="70%" stop-color="${accent}" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
    </linearGradient>`;
}

/** Smooth cubic Bezier path through data points, clamped to [minY, maxY] */
function smoothSplinePath(points, minY, maxY) {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const clamp = (v) => Math.max(minY, Math.min(maxY, v));
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clamp(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clamp(p2.y - (p3.y - p1.y) / 6);
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

/* ============================================================================
 * 1. CINEMA-GRADE HERO BANNER (960 x 344)
 *    Deep cosmic obsidian + volumetric aurora + animated orbital astrolabe HUD
 * ==========================================================================*/
function renderHeroSvg(stats) {
  const W = 960;
  const H = 344;

  const chipsRow1 = [
    { text: '阿里云专家博主', color: PALETTE.cyan },
    { text: 'OPC AI Agent 国一队长', color: PALETTE.emerald },
    { text: '中国软件杯国三队长', color: PALETTE.indigo },
  ];
  const chipsRow2 = [
    { text: 'CSDN 4,000+ 粉丝', color: PALETTE.amber },
    { text: '公众号：艺杯羹', color: PALETTE.violet },
    { text: '独立开源作者', color: PALETTE.teal },
  ];

  const renderChips = (items, startX, y) => {
    let cx = startX;
    return items
      .map((item) => {
        const w = estimateTextWidth(item.text, 12, false) + 30;
        const svg = `
          <g transform="translate(${cx}, ${y})">
            <rect width="${w}" height="28" rx="14" fill="#111a2e" fill-opacity="0.88" stroke="${item.color}" stroke-opacity="0.34" stroke-width="1"/>
            <circle cx="13" cy="14" r="3.2" fill="${item.color}"/>
            <circle cx="13" cy="14" r="6" fill="${item.color}" opacity="0.22"/>
            <text x="23" y="18.2" font-family="${FONT_SANS}" font-size="12" font-weight="500" fill="#e2e8f0">${esc(item.text)}</text>
          </g>`;
        cx += w + 9;
        return svg;
      })
      .join('');
  };

  // Orbital Astrolabe Center (Right side: cx=756, cy=178)
  const ox = 758;
  const oy = 178;

  // Starfield / micro coordinate particles
  const stars = [
    [60, 48, 1.1, 0.35], [140, 32, 0.9, 0.25], [470, 56, 1.3, 0.45],
    [535, 118, 1.0, 0.35], [575, 290, 1.2, 0.4], [912, 62, 1.4, 0.5],
    [892, 286, 1.1, 0.4], [620, 42, 1.0, 0.3], [492, 240, 0.9, 0.3],
    [934, 174, 1.2, 0.4], [648, 308, 1.0, 0.35], [348, 316, 1.1, 0.3],
  ]
    .map(
      ([x, y, r, o], i) =>
        `<circle cx="${x}" cy="${y}" r="${r}" fill="#e2e8f0" opacity="${o}"><animate attributeName="opacity" values="${o};${Math.min(1, o + 0.45)};${o}" dur="${3.2 + (i % 4) * 1.1}s" repeatCount="indefinite"/></circle>`
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="YIBEIGEN 艺杯羹 — 超出代码之外，不在框架之中">
  <defs>
    ${glassBorderDefs('hero', '#38bdf8')}
    <linearGradient id="heroCanvas" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#070b15"/>
      <stop offset="52%" stop-color="#0a1122"/>
      <stop offset="100%" stop-color="#060913"/>
    </linearGradient>
    <linearGradient id="titleMetal" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="55%" stop-color="#e2e8f0"/>
      <stop offset="100%" stop-color="#94a3b8"/>
    </linearGradient>
    <linearGradient id="cnGlow" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="50%" stop-color="#34d399"/>
      <stop offset="100%" stop-color="#818cf8"/>
    </linearGradient>
    <linearGradient id="ringCyan" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.9"/>
      <stop offset="50%" stop-color="#818cf8" stop-opacity="0.25"/>
      <stop offset="100%" stop-color="#34d399" stop-opacity="0.85"/>
    </linearGradient>
    <linearGradient id="ringWarm" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.85"/>
      <stop offset="50%" stop-color="#38bdf8" stop-opacity="0.15"/>
      <stop offset="100%" stop-color="#a78bfa" stop-opacity="0.8"/>
    </linearGradient>
    <radialGradient id="aurora1" cx="79%" cy="48%" r="44%">
      <stop offset="0%" stop-color="#0ea5e9" stop-opacity="0.30"/>
      <stop offset="48%" stop-color="#6366f1" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="#060913" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="aurora2" cx="14%" cy="16%" r="42%">
      <stop offset="0%" stop-color="#10b981" stop-opacity="0.18"/>
      <stop offset="55%" stop-color="#0ea5e9" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="#060913" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="auroraWarm" cx="84%" cy="18%" r="28%">
      <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#060913" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.55"/>
      <stop offset="55%" stop-color="#6366f1" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="#060913" stop-opacity="0"/>
    </radialGradient>
    <pattern id="heroGrid" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#1e293b" stroke-width="0.65" opacity="0.45"/>
    </pattern>
    <linearGradient id="gridFade" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.18"/>
      <stop offset="55%" stop-color="#ffffff" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.85"/>
    </linearGradient>
    <mask id="heroGridMask">
      <rect width="${W}" height="${H}" fill="url(#gridFade)"/>
    </mask>
    <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="5" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
    <clipPath id="heroClip">
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20"/>
    </clipPath>
  </defs>

  <style>
    @keyframes blink { 0%, 48% { opacity: 1; } 50%, 100% { opacity: 0.1; } }
    @keyframes floatSlow { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-4px); } }
    @keyframes pulseDot { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
    .cursor { animation: blink 1.1s step-end infinite; }
    .float1 { animation: floatSlow 5.5s ease-in-out infinite; }
    .float2 { animation: floatSlow 6.8s ease-in-out infinite 1.2s; }
    .pulse { animation: pulseDot 2.2s ease-in-out infinite; }
  </style>

  <g clip-path="url(#heroClip)">
    <!-- Deep Cosmic Obsidian Canvas -->
    <rect width="${W}" height="${H}" fill="url(#heroCanvas)"/>
    <rect width="${W}" height="${H}" fill="url(#heroGrid)" mask="url(#heroGridMask)"/>
    <rect width="${W}" height="${H}" fill="url(#aurora1)"/>
    <rect width="${W}" height="${H}" fill="url(#aurora2)"/>
    <rect width="${W}" height="${H}" fill="url(#auroraWarm)"/>

    <!-- Subtle Horizon Perspective Rays on Bottom -->
    <line x1="0" y1="306" x2="${W}" y2="306" stroke="#38bdf8" stroke-opacity="0.12" stroke-width="1"/>
    <rect x="0" y="0" width="${W}" height="2" fill="url(#topEdge-hero)"/>

    ${stars}

    <!-- Top Status Bar (Ultra-Minimalist Studio Header) -->
    <g transform="translate(40, 30)">
      <rect width="234" height="26" rx="13" fill="#0f172a" fill-opacity="0.85" stroke="#38bdf8" stroke-opacity="0.32" stroke-width="1"/>
      <circle class="pulse" cx="15" cy="13" r="3.6" fill="#34d399" filter="url(#softGlow)"/>
      <text x="27" y="17" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" letter-spacing="0.9" fill="#cbd5e1">SHIPPING OPEN SOURCE · 2026</text>
    </g>

    <!-- Sculptural Display Brand Typography -->
    <text x="40" y="120" font-family="${FONT_SANS}" font-size="52" font-weight="900" letter-spacing="-1.4" fill="url(#titleMetal)">YIBEIGEN</text>
    <rect x="306" y="84" width="2.5" height="38" rx="1.25" fill="url(#cnGlow)" opacity="0.75"/>
    <text x="322" y="116" font-family="${FONT_SANS}" font-size="36" font-weight="800" letter-spacing="1.5" fill="url(#cnGlow)">艺杯羹</text>

    <!-- Signature Motto (High-Contrast Editorial Line + Kinetic Terminal Cursor) -->
    <g transform="translate(40, 146)">
      <text x="0" y="18" font-family="${FONT_MONO}" font-size="18" font-weight="700" fill="#34d399">❯</text>
      <text x="22" y="18" font-family="${FONT_SANS}" font-size="20" font-weight="700" letter-spacing="1.2" fill="#f8fafc">超出代码之外，不在框架之中</text>
      <rect class="cursor" x="304" y="1" width="9" height="21" rx="2" fill="#38bdf8" filter="url(#softGlow)"/>
      <text x="22" y="42" font-family="${FONT_MONO}" font-size="11.8" letter-spacing="0.2" fill="#94a3b8">Beyond code, unbound by frameworks · AI Agents · Rust &amp; Web</text>
    </g>

    <!-- Credential Glass Pills -->
    ${renderChips(chipsRow1, 40, 224)}
    ${renderChips(chipsRow2, 40, 260)}

    <!-- Bottom Left Micro Coordinate Strip -->
    <text x="40" y="328" font-family="${FONT_MONO}" font-size="10.5" letter-spacing="1.1" fill="#64748b">LAT 28.2°N · CHINA  //  YIBEIGEN.CN  //  GITHUB.COM/YIBEIGEN</text>

    <!-- ================================================================ -->
    <!-- RIGHT VISUAL CENTERPIECE: ANIMATED CYBER ORBITAL ASTROLABE HUD   -->
    <!-- ================================================================ -->
    <circle cx="${ox}" cy="${oy}" r="128" fill="url(#coreGlow)"/>

    <!-- Static Hairline Crosshair Reticle -->
    <line x1="${ox - 144}" y1="${oy}" x2="${ox + 144}" y2="${oy}" stroke="#38bdf8" stroke-opacity="0.14" stroke-width="1" stroke-dasharray="3 5"/>
    <line x1="${ox}" y1="${oy - 134}" x2="${ox}" y2="${oy + 134}" stroke="#38bdf8" stroke-opacity="0.14" stroke-width="1" stroke-dasharray="3 5"/>

    <!-- Outer Slow-Rotating Calibration Ring -->
    <g>
      <animateTransform attributeName="transform" type="rotate" from="0 ${ox} ${oy}" to="360 ${ox} ${oy}" dur="46s" repeatCount="indefinite"/>
      <circle cx="${ox}" cy="${oy}" r="118" fill="none" stroke="url(#ringCyan)" stroke-width="1.3" stroke-dasharray="48 16 12 16"/>
      <circle cx="${ox}" cy="${oy - 118}" r="4.2" fill="#38bdf8" filter="url(#softGlow)"/>
      <circle cx="${ox + 118}" cy="${oy}" r="3" fill="#34d399"/>
    </g>

    <!-- Mid Counter-Rotating Energy Ring -->
    <g>
      <animateTransform attributeName="transform" type="rotate" from="360 ${ox} ${oy}" to="0 ${ox} ${oy}" dur="30s" repeatCount="indefinite"/>
      <circle cx="${ox}" cy="${oy}" r="88" fill="none" stroke="url(#ringWarm)" stroke-width="1.5" stroke-dasharray="64 24 8 24"/>
      <circle cx="${ox - 88}" cy="${oy}" r="3.8" fill="#fbbf24" filter="url(#softGlow)"/>
      <circle cx="${ox}" cy="${oy + 88}" r="3.2" fill="#a78bfa"/>
    </g>

    <!-- Inner Precision Tick Ring -->
    <g>
      <animateTransform attributeName="transform" type="rotate" from="0 ${ox} ${oy}" to="360 ${ox} ${oy}" dur="20s" repeatCount="indefinite"/>
      <circle cx="${ox}" cy="${oy}" r="58" fill="none" stroke="#38bdf8" stroke-opacity="0.4" stroke-width="1" stroke-dasharray="3 6"/>
    </g>

    <!-- Central Sculptural Glass Hexagon Emblem -->
    <g transform="translate(${ox}, ${oy})">
      <polygon points="0,-42 36,-21 36,21 0,42 -36,21 -36,-21" fill="#0b1326" fill-opacity="0.92" stroke="url(#cnGlow)" stroke-width="1.8"/>
      <polygon points="0,-34 29,-17 29,17 0,34 -29,17 -29,-17" fill="none" stroke="#38bdf8" stroke-opacity="0.25" stroke-width="1"/>
      <text x="0" y="9" text-anchor="middle" font-family="${FONT_MONO}" font-size="22" font-weight="800" fill="url(#cnGlow)" filter="url(#softGlow)">&lt;/&gt;</text>
    </g>

    <!-- Floating Glass HUD Telemetry Tags (Nested <g> so CSS float never overrides translate!) -->
    <g transform="translate(574, 38)">
      <g class="float1">
        <rect width="144" height="46" rx="11" fill="#0d1527" fill-opacity="0.94" stroke="#fbbf24" stroke-opacity="0.48" stroke-width="1"/>
        <rect x="14" y="0" width="44" height="1.8" rx="0.9" fill="#fbbf24" opacity="0.9"/>
        <text x="14" y="19" font-family="${FONT_MONO}" font-size="9" font-weight="700" letter-spacing="0.8" fill="#94a3b8">TOTAL STARS</text>
        <text x="14" y="37" font-family="${FONT_MONO}" font-size="16" font-weight="800" fill="#fbbf24">★ ${stats.totalStars}</text>
        <text x="132" y="36" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" fill="#94a3b8">${stats.totalForks} forks</text>
      </g>
    </g>

    <g transform="translate(792, 246)">
      <g class="float2">
        <rect width="144" height="46" rx="11" fill="#0d1527" fill-opacity="0.94" stroke="#34d399" stroke-opacity="0.48" stroke-width="1"/>
        <rect x="14" y="0" width="44" height="1.8" rx="0.9" fill="#34d399" opacity="0.9"/>
        <text x="14" y="19" font-family="${FONT_MONO}" font-size="9" font-weight="700" letter-spacing="0.8" fill="#94a3b8">1Y CONTRIBS</text>
        <text x="14" y="37" font-family="${FONT_MONO}" font-size="16" font-weight="800" fill="#34d399">⚡ ${stats.totalContributions}</text>
        <text x="132" y="36" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" fill="#94a3b8">${stats.publicRepos} repos</text>
      </g>
    </g>

    <!-- Bottom Right Sync Badge -->
    <text x="920" y="328" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="#64748b">LIVE SYNC · ${esc(stats.syncedDate)}</text>
  </g>

  <!-- Specular Rim Border -->
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20" fill="none" stroke="url(#rim-hero)" stroke-width="1.4"/>
</svg>`;
}

/* ============================================================================
 * 2. GLASSMORPHIC SOCIAL ACTION BUTTONS (4 x 228x54)
 * ==========================================================================*/
function renderActionButtonSvg({ id, label, sub, accent, iconSvg }) {
  const W = 228;
  const H = 54;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
  <defs>
    ${glassBorderDefs(`btn-${id}`, accent)}
    <linearGradient id="bg-btn-${id}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0d1426"/>
      <stop offset="100%" stop-color="#080c17"/>
    </linearGradient>
    <radialGradient id="glow-btn-${id}" cx="14%" cy="50%" r="48%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="clip-btn-${id}">
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="12"/>
    </clipPath>
  </defs>
  <g clip-path="url(#clip-btn-${id})">
    <rect width="${W}" height="${H}" fill="url(#bg-btn-${id})"/>
    <rect width="${W}" height="${H}" fill="url(#glow-btn-${id})"/>
    <rect x="12" y="11" width="32" height="32" rx="9" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-opacity="0.35" stroke-width="1"/>
    <g transform="translate(20, 19)" color="${accent}">${iconSvg}</g>
    <text x="54" y="24" font-family="${FONT_SANS}" font-size="13" font-weight="700" fill="#f8fafc">${esc(label)}</text>
    <text x="54" y="40" font-family="${FONT_MONO}" font-size="10.5" fill="#94a3b8">${esc(sub)}</text>
    <text x="208" y="31" text-anchor="end" font-family="${FONT_MONO}" font-size="13" font-weight="600" fill="${accent}" opacity="0.85">↗</text>
  </g>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="12" fill="none" stroke="url(#rim-btn-${id})" stroke-width="1.2"/>
</svg>`;
}

/* ============================================================================
 * 3. SLEEK SECTION DIVIDERS (960 x 44)
 * ==========================================================================*/
function renderDividerSvg({ id, index, titleEn, titleCn, rightMeta, accent }) {
  const W = 960;
  const H = 44;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(titleCn)}">
  <defs>
    <linearGradient id="divLine-${id}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.85"/>
      <stop offset="45%" stop-color="${accent}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0.0"/>
    </linearGradient>
  </defs>
  <rect x="0" y="6" width="36" height="22" rx="6" fill="#0d1426" stroke="${accent}" stroke-opacity="0.45" stroke-width="1"/>
  <text x="18" y="21" text-anchor="middle" font-family="${FONT_MONO}" font-size="11" font-weight="800" fill="${accent}">${esc(index)}</text>
  <text x="48" y="22" font-family="${FONT_SANS}" font-size="17" font-weight="800" letter-spacing="0.4" fill="#0f172a" class="t-dark-adapt">${esc(titleCn)}</text>
  <text x="190" y="21" font-family="${FONT_MONO}" font-size="11.5" font-weight="600" letter-spacing="1.4" fill="#64748b">${esc(titleEn)}</text>
  <text x="960" y="21" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" letter-spacing="0.6" fill="#64748b">${esc(rightMeta)}</text>
  <rect x="0" y="36" width="960" height="1.5" rx="0.75" fill="url(#divLine-${id})"/>
</svg>`;
}

/** Dual-theme adaptive section divider (dark/light readable title!) */
function renderDividerSvgThemed(opts, isDark) {
  const W = 960;
  const H = 42;
  const titleColor = isDark ? '#f1f5f9' : '#0f172a';
  const metaColor = isDark ? '#94a3b8' : '#64748b';
  const badgeBg = isDark ? '#0e172a' : '#0b1220';
  const cnWidth = estimateTextWidth(opts.titleCn, 17, false);
  const enX = 50 + cnWidth + 14;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.titleCn)}">
  <defs>
    <linearGradient id="divLine-${opts.id}-${isDark ? 'd' : 'l'}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${opts.accent}" stop-opacity="0.9"/>
      <stop offset="40%" stop-color="${opts.accent}" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="${opts.accent}" stop-opacity="0.04"/>
    </linearGradient>
  </defs>
  <rect x="0" y="5" width="38" height="22" rx="6" fill="${badgeBg}" stroke="${opts.accent}" stroke-opacity="0.55" stroke-width="1"/>
  <text x="19" y="20" text-anchor="middle" font-family="${FONT_MONO}" font-size="11" font-weight="800" fill="${opts.accent}">${esc(opts.index)}</text>
  <text x="50" y="22" font-family="${FONT_SANS}" font-size="17" font-weight="800" letter-spacing="0.3" fill="${titleColor}">${esc(opts.titleCn)}</text>
  <text x="${enX}" y="21" font-family="${FONT_MONO}" font-size="11" font-weight="600" letter-spacing="1.4" fill="${metaColor}">// ${esc(opts.titleEn)}</text>
  <text x="${W}" y="21" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" letter-spacing="0.6" fill="${metaColor}">${esc(opts.rightMeta)}</text>
  <rect x="0" y="35" width="${W}" height="1.5" rx="0.75" fill="url(#divLine-${opts.id}-${isDark ? 'd' : 'l'})"/>
</svg>`;
}

/* ============================================================================
 * 4. BESPOKE FLAGSHIP PROJECT BENTO CARDS (470 x 176 each)
 *    Unique architectural vector motif + ambient glow + live Star/Fork count!
 * ==========================================================================*/
const PROJECT_ART = {
  // Cascading layered documents + extraction beam
  exporter: (c) => `
    <g transform="translate(342, 16)" opacity="0.26">
      <rect x="34" y="6" width="66" height="82" rx="8" fill="none" stroke="${c}" stroke-width="1.4"/>
      <rect x="18" y="18" width="66" height="82" rx="8" fill="#09101f" stroke="${c}" stroke-width="1.6"/>
      <line x1="30" y1="38" x2="72" y2="38" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
      <line x1="30" y1="52" x2="64" y2="52" stroke="${c}" stroke-width="1.5" stroke-linecap="round" opacity="0.7"/>
      <line x1="30" y1="64" x2="70" y2="64" stroke="${c}" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/>
      <circle cx="88" cy="84" r="14" fill="#09101f" stroke="${c}" stroke-width="1.6"/>
      <path d="M88 77v12M83 84l5 5 5-5" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`,
  // Book spine + vector bookmark ribbon
  publisher: (c) => `
    <g transform="translate(344, 16)" opacity="0.28">
      <path d="M16 14 h68 a10 10 0 0 1 10 10 v72 a10 10 0 0 1 -10 10 h-68 a8 8 0 0 1 -8 -8 v-76 a8 8 0 0 1 8 -8 z" fill="none" stroke="${c}" stroke-width="1.6"/>
      <line x1="26" y1="14" x2="26" y2="106" stroke="${c}" stroke-width="1.4" opacity="0.7"/>
      <path d="M62 14 v38 l10 -8 l10 8 v-38" fill="${c}" fill-opacity="0.35" stroke="${c}" stroke-width="1.5"/>
      <line x1="38" y1="66" x2="80" y2="66" stroke="${c}" stroke-width="1.5" opacity="0.6"/>
      <line x1="38" y1="80" x2="70" y2="80" stroke="${c}" stroke-width="1.5" opacity="0.45"/>
    </g>`,
  // Video play prism turning into knowledge vault blocks
  bilivault: (c) => `
    <g transform="translate(340, 18)" opacity="0.28">
      <rect x="8" y="14" width="60" height="44" rx="8" fill="none" stroke="${c}" stroke-width="1.6"/>
      <polygon points="32,27 32,45 48,36" fill="${c}" fill-opacity="0.45" stroke="${c}" stroke-width="1.4"/>
      <path d="M72 36 h18 l8 20" fill="none" stroke="${c}" stroke-width="1.4" stroke-dasharray="3 3"/>
      <rect x="52" y="64" width="54" height="34" rx="7" fill="#09101f" stroke="${c}" stroke-width="1.6"/>
      <line x1="62" y1="77" x2="96" y2="77" stroke="${c}" stroke-width="1.6"/>
      <line x1="62" y1="87" x2="86" y2="87" stroke="${c}" stroke-width="1.4" opacity="0.6"/>
    </g>`,
  // Neural MCP Hub network
  mcp: (c) => `
    <g transform="translate(340, 16)" opacity="0.30">
      <circle cx="56" cy="54" r="16" fill="none" stroke="${c}" stroke-width="1.8"/>
      <circle cx="56" cy="54" r="6" fill="${c}"/>
      <circle cx="18" cy="24" r="7" fill="none" stroke="${c}" stroke-width="1.4"/>
      <circle cx="96" cy="24" r="7" fill="none" stroke="${c}" stroke-width="1.4"/>
      <circle cx="18" cy="86" r="7" fill="none" stroke="${c}" stroke-width="1.4"/>
      <circle cx="96" cy="86" r="7" fill="none" stroke="${c}" stroke-width="1.4"/>
      <line x1="24" y1="29" x2="43" y2="44" stroke="${c}" stroke-width="1.4"/>
      <line x1="90" y1="29" x2="69" y2="44" stroke="${c}" stroke-width="1.4"/>
      <line x1="24" y1="81" x2="43" y2="64" stroke="${c}" stroke-width="1.4"/>
      <line x1="90" y1="81" x2="69" y2="64" stroke="${c}" stroke-width="1.4"/>
    </g>`,
  // Cyber Token Equalizer Telemetry Bars
  tokenburn: (c) => `
    <g transform="translate(342, 18)" opacity="0.30">
      <rect x="12" y="62" width="12" height="36" rx="4" fill="${c}" fill-opacity="0.35" stroke="${c}" stroke-width="1.4"/>
      <rect x="32" y="42" width="12" height="56" rx="4" fill="${c}" fill-opacity="0.45" stroke="${c}" stroke-width="1.4"/>
      <rect x="52" y="20" width="12" height="78" rx="4" fill="${c}" fill-opacity="0.6" stroke="${c}" stroke-width="1.6"/>
      <rect x="72" y="48" width="12" height="50" rx="4" fill="${c}" fill-opacity="0.4" stroke="${c}" stroke-width="1.4"/>
      <rect x="92" y="30" width="12" height="68" rx="4" fill="${c}" fill-opacity="0.5" stroke="${c}" stroke-width="1.4"/>
      <path d="M12 40 L38 28 L58 10 L78 32 L102 16" fill="none" stroke="${c}" stroke-width="1.5" stroke-dasharray="3 3"/>
    </g>`,
  // AI Skill Architecture Cubes
  handbook: (c) => `
    <g transform="translate(342, 16)" opacity="0.28">
      <polygon points="56,12 96,34 56,56 16,34" fill="${c}" fill-opacity="0.22" stroke="${c}" stroke-width="1.6"/>
      <polygon points="16,34 56,56 56,98 16,76" fill="none" stroke="${c}" stroke-width="1.5"/>
      <polygon points="96,34 56,56 56,98 96,76" fill="${c}" fill-opacity="0.12" stroke="${c}" stroke-width="1.5"/>
      <line x1="56" y1="34" x2="56" y2="78" stroke="${c}" stroke-width="1.2" stroke-dasharray="3 3"/>
    </g>`,
  // Floating PiP Teleprompter Window + Voice Wave
  pip: (c) => `
    <g transform="translate(338, 18)" opacity="0.28">
      <rect x="10" y="14" width="96" height="66" rx="9" fill="none" stroke="${c}" stroke-width="1.6"/>
      <line x1="10" y1="28" x2="106" y2="28" stroke="${c}" stroke-width="1.2" opacity="0.6"/>
      <path d="M22 52 q8 -16 16 0 t16 0 t16 0 t16 0" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
      <rect x="58" y="60" width="44" height="30" rx="6" fill="#09101f" stroke="${c}" stroke-width="1.6"/>
      <line x1="66" y1="72" x2="94" y2="72" stroke="${c}" stroke-width="1.5"/>
      <line x1="66" y1="80" x2="86" y2="80" stroke="${c}" stroke-width="1.3" opacity="0.6"/>
    </g>`,
  // Biometric Security Shield
  hellogate: (c) => `
    <g transform="translate(344, 14)" opacity="0.30">
      <path d="M52 10 L92 26 V58 C92 84 74 98 52 108 C30 98 12 84 12 58 V26 Z" fill="${c}" fill-opacity="0.14" stroke="${c}" stroke-width="1.7"/>
      <circle cx="52" cy="52" r="14" fill="none" stroke="${c}" stroke-width="1.6"/>
      <circle cx="52" cy="52" r="5" fill="${c}"/>
      <path d="M52 66 V82" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
    </g>`,
};

function renderProjectCardSvg(project, liveRepo) {
  const W = 470;
  const H = 176;
  const stars = liveRepo ? liveRepo.stargazerCount : project.fallbackStars;
  const forks = liveRepo ? liveRepo.forkCount : project.fallbackForks;
  const id = project.repo.toLowerCase().replace(/[^a-z0-9]/g, '-');
  const art = PROJECT_ART[project.art] ? PROJECT_ART[project.art](project.accent) : '';

  const starLabel = `★ ${stars}`;
  const starBadgeW = estimateTextWidth(starLabel, 11.5, true) + 20;
  const badgeX = W - 22 - starBadgeW;

  const catBadgeW = estimateTextWidth(project.category, 10, true) + 18;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(project.repo)}">
  <defs>
    ${glassBorderDefs(`card-${id}`, project.accent)}
    <linearGradient id="bg-${id}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0d1527"/>
      <stop offset="100%" stop-color="#070b14"/>
    </linearGradient>
    <radialGradient id="spot-${id}" cx="88%" cy="14%" r="58%">
      <stop offset="0%" stop-color="${project.accent}" stop-opacity="0.22"/>
      <stop offset="65%" stop-color="${project.accent}" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#070b14" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="clip-${id}">
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="16"/>
    </clipPath>
  </defs>

  <g clip-path="url(#clip-${id})">
    <rect width="${W}" height="${H}" fill="url(#bg-${id})"/>
    <rect width="${W}" height="${H}" fill="url(#spot-${id})"/>
    <rect x="0" y="0" width="${W}" height="1.8" fill="url(#topEdge-card-${id})"/>

    <!-- Custom Project Vector Artwork -->
    ${art}

    <!-- Category Pill + Live Stars Pill -->
    <rect x="22" y="20" width="${catBadgeW}" height="22" rx="11" fill="${project.accent}" fill-opacity="0.14" stroke="${project.accent}" stroke-opacity="0.38" stroke-width="1"/>
    <text x="${22 + catBadgeW / 2}" y="34.5" text-anchor="middle" font-family="${FONT_MONO}" font-size="9.8" font-weight="700" letter-spacing="0.6" fill="${project.accent}">${esc(project.category)}</text>

    <rect x="${badgeX}" y="19" width="${starBadgeW}" height="24" rx="12" fill="#111a2e" fill-opacity="0.92" stroke="#fbbf24" stroke-opacity="0.38" stroke-width="1"/>
    <text x="${badgeX + starBadgeW / 2}" y="34.8" text-anchor="middle" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="#fbbf24">${esc(starLabel)}</text>

    <!-- Project Title -->
    <text x="22" y="74" font-family="${FONT_SANS}" font-size="20" font-weight="800" letter-spacing="-0.3" fill="#f8fafc">${esc(project.repo)}</text>

    <!-- Concise 2-Line Value Proposition -->
    <text x="22" y="102" font-family="${FONT_SANS}" font-size="12.5" fill="#cbd5e1">${esc(project.line1)}</text>
    <text x="22" y="122" font-family="${FONT_SANS}" font-size="12.5" fill="#94a3b8">${esc(project.line2)}</text>

    <!-- Footer Bar -->
    <line x1="22" y1="139" x2="${W - 22}" y2="139" stroke="#1e293b" stroke-width="1"/>
    <circle cx="28" cy="156" r="4" fill="${project.langColor}"/>
    <text x="39" y="160" font-family="${FONT_MONO}" font-size="11" font-weight="600" fill="#cbd5e1">${esc(project.lang)}</text>
    <text x="${39 + estimateTextWidth(project.lang, 11, true) + 10}" y="160" font-family="${FONT_MONO}" font-size="10.5" fill="#64748b">· ${esc(project.tag)}${forks > 0 ? ` · ${forks} forks` : ''}</text>
    <text x="${W - 22}" y="160" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" fill="${project.accent}">${esc(project.cta)} ↗</text>
  </g>

  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="16" fill="none" stroke="url(#rim-card-${id})" stroke-width="1.3"/>
</svg>`;
}

/* ============================================================================
 * 5. COMPACT MINI-BENTO CARDS (4 x 228x112 — Labs & Skills Row)
 * ==========================================================================*/
function renderMiniCardSvg(item, liveRepo) {
  const W = 228;
  const H = 112;
  const stars = liveRepo ? liveRepo.stargazerCount : item.fallbackStars;
  const id = item.repo.toLowerCase().replace(/[^a-z0-9]/g, '-');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(item.repo)}">
  <defs>
    ${glassBorderDefs(`mini-${id}`, item.accent)}
    <linearGradient id="bg-m-${id}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0d1527"/>
      <stop offset="100%" stop-color="#070b14"/>
    </linearGradient>
    <radialGradient id="spot-m-${id}" cx="90%" cy="12%" r="60%">
      <stop offset="0%" stop-color="${item.accent}" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#070b14" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="clip-m-${id}">
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14"/>
    </clipPath>
  </defs>
  <g clip-path="url(#clip-m-${id})">
    <rect width="${W}" height="${H}" fill="url(#bg-m-${id})"/>
    <rect width="${W}" height="${H}" fill="url(#spot-m-${id})"/>
    <circle cx="20" cy="24" r="3.5" fill="${item.accent}"/>
    <text x="30" y="28" font-family="${FONT_MONO}" font-size="9.5" font-weight="700" letter-spacing="0.6" fill="${item.accent}">${esc(item.tag)}</text>
    <text x="212" y="28" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" fill="#fbbf24">★ ${stars}</text>

    <text x="16" y="54" font-family="${FONT_SANS}" font-size="14.5" font-weight="800" fill="#f8fafc">${esc(item.repo)}</text>
    <text x="16" y="75" font-family="${FONT_SANS}" font-size="11.2" fill="#94a3b8">${esc(item.desc1)}</text>
    <text x="16" y="93" font-family="${FONT_SANS}" font-size="11.2" fill="#64748b">${esc(item.desc2)}</text>
    <text x="212" y="94" text-anchor="end" font-family="${FONT_MONO}" font-size="11" font-weight="700" fill="${item.accent}">↗</text>
  </g>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="none" stroke="url(#rim-mini-${id})" stroke-width="1.2"/>
</svg>`;
}

/* ============================================================================
 * 6. CINEMATIC TELEMETRY & LANGUAGE SPECTRUM DASHBOARD (960 x 324)
 * ==========================================================================*/
function renderTelemetrySvg(stats) {
  const W = 960;
  const H = 324;

  const kpis = [
    { label: 'TOTAL STARS', value: String(stats.totalStars), sub: 'OPEN SOURCE', color: PALETTE.amber },
    { label: 'TOTAL FORKS', value: String(stats.totalForks), sub: 'COMMUNITY', color: PALETTE.cyan },
    { label: 'YEARLY CONTRIBS', value: String(stats.totalContributions), sub: `${stats.activeDays} ACTIVE DAYS`, color: PALETTE.emerald },
    { label: 'PUBLIC REPOS', value: String(stats.publicRepos), sub: `${stats.longestStreak}D BEST STREAK`, color: PALETTE.violet },
  ];

  const kpiSvg = kpis
    .map((k, i) => {
      const x = 26 + i * 230;
      return `
        <g transform="translate(${x}, 24)">
          <rect width="218" height="84" rx="14" fill="#0e1629" fill-opacity="0.92" stroke="#1e2d48" stroke-width="1"/>
          <rect x="18" y="0" width="62" height="2" rx="1" fill="${k.color}" opacity="0.9"/>
          <text x="18" y="25" font-family="${FONT_MONO}" font-size="9.5" font-weight="700" letter-spacing="0.9" fill="#94a3b8">${k.label}</text>
          <text x="18" y="60" font-family="${FONT_MONO}" font-size="28" font-weight="800" fill="#f8fafc">${esc(k.value)}</text>
          <text x="200" y="60" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" font-weight="600" fill="${k.color}">${esc(k.sub)}</text>
        </g>`;
    })
    .join('');

  // Smooth Catmull-Rom 52-week contribution wave (x=42..566, y=166..278)
  const chartX = 44;
  const chartY = 168;
  const chartW = 514;
  const chartH = 104;
  const counts = stats.weeklyCounts.length > 0 ? stats.weeklyCounts : [0, 1];
  const maxVal = Math.max(...counts, 1);
  const stepX = counts.length > 1 ? chartW / (counts.length - 1) : chartW;

  const points = counts.map((v, i) => ({
    x: chartX + i * stepX,
    y: chartY + chartH - (v / maxVal) * (chartH - 12),
    v,
  }));

  const spline = smoothSplinePath(points, chartY, chartY + chartH);
  const areaPath = `${spline} L ${points[points.length - 1].x.toFixed(1)} ${chartY + chartH} L ${points[0].x.toFixed(1)} ${chartY + chartH} Z`;

  // Top 3 peak luminous beacons
  const sortedPeaks = [...points].sort((a, b) => b.v - a.v).slice(0, 2);
  const peakDots = sortedPeaks
    .filter((p) => p.v > 0)
    .map(
      (p) => `
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="8" fill="#38bdf8" opacity="0.22"/>
      <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="#38bdf8" filter="url(#teleGlow)"/>`
    )
    .join('');

  // Language Spectrum Panel (x=602..934, w=332)
  const barX = 612;
  const barY = 158;
  const barW = 312;
  const barH = 10;
  let segX = barX;
  const segs = stats.languages
    .map((l, idx) => {
      const segW =
        idx === stats.languages.length - 1
          ? Math.max(0, barX + barW - segX)
          : Math.max(4, (l.pct / 100) * barW);
      const r = `<rect x="${segX.toFixed(1)}" y="${barY}" width="${Math.max(0, segW - 2).toFixed(1)}" height="${barH}" fill="${l.color}"/>`;
      segX += segW;
      return r;
    })
    .join('');

  // Normalize micro-bars relative to largest language for crisp visual balance
  const maxLangPct = Math.max(...stats.languages.map((l) => l.pct), 1);
  const langRows = stats.languages
    .slice(0, 6)
    .map((l, i) => {
      const y = 190 + i * 19;
      const trackW = 104;
      const fillW = Math.max(8, (l.pct / maxLangPct) * trackW);
      return `
        <circle cx="618" cy="${y - 4}" r="3.8" fill="${l.color}"/>
        <text x="630" y="${y}" font-family="${FONT_SANS}" font-size="11.5" font-weight="600" fill="#e2e8f0">${esc(l.name)}</text>
        <rect x="760" y="${y - 7}" width="${trackW}" height="5.5" rx="2.75" fill="#172238"/>
        <rect x="760" y="${y - 7}" width="${fillW.toFixed(1)}" height="5.5" rx="2.75" fill="${l.color}"/>
        <text x="924" y="${y}" text-anchor="end" font-family="${FONT_MONO}" font-size="11" font-weight="600" fill="#94a3b8">${l.pct.toFixed(1)}%</text>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GitHub Telemetry and Language Spectrum">
  <defs>
    ${glassBorderDefs('tele', '#34d399')}
    <linearGradient id="teleBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1224"/>
      <stop offset="100%" stop-color="#060913"/>
    </linearGradient>
    <linearGradient id="waveLine" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#818cf8"/>
      <stop offset="45%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#34d399"/>
    </linearGradient>
    <linearGradient id="waveArea" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.01"/>
    </linearGradient>
    <linearGradient id="scanBeam" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0"/>
      <stop offset="50%" stop-color="#38bdf8" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
    </linearGradient>
    <filter id="teleGlow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="3" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <clipPath id="teleClip">
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="18"/>
    </clipPath>
    <clipPath id="chartAreaClip">
      <rect x="${chartX}" y="${chartY - 4}" width="${chartW}" height="${chartH + 8}"/>
    </clipPath>
    <clipPath id="langBarClip">
      <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="5"/>
    </clipPath>
  </defs>

  <g clip-path="url(#teleClip)">
    <rect width="${W}" height="${H}" fill="url(#teleBg)"/>
    <rect x="0" y="0" width="${W}" height="1.8" fill="url(#topEdge-tele)"/>

    ${kpiSvg}

    <!-- Left Inset Card: Contribution Wave -->
    <rect x="26" y="124" width="552" height="176" rx="14" fill="#0d1527" stroke="#1d2c46" stroke-width="1"/>
    <text x="44" y="148" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="0.9" fill="#e2e8f0">CONTRIBUTION PULSE · 52 WEEKS</text>
    <text x="558" y="148" text-anchor="end" font-family="${FONT_MONO}" font-size="10" font-weight="600" fill="#34d399">LIVE GRAPHQL · ${esc(stats.syncedDate)}</text>

    <!-- Chart Gridlines -->
    <line x1="${chartX}" y1="${chartY + 12}" x2="${chartX + chartW}" y2="${chartY + 12}" stroke="#1e293b" stroke-width="0.9" stroke-dasharray="3 4"/>
    <line x1="${chartX}" y1="${chartY + chartH / 2}" x2="${chartX + chartW}" y2="${chartY + chartH / 2}" stroke="#1e293b" stroke-width="0.9" stroke-dasharray="3 4"/>
    <line x1="${chartX}" y1="${chartY + chartH}" x2="${chartX + chartW}" y2="${chartY + chartH}" stroke="#283a57" stroke-width="1"/>

    <g clip-path="url(#chartAreaClip)">
      <!-- Subtle Animated Cyber Scan Sweep -->
      <rect x="${chartX - 80}" y="${chartY}" width="72" height="${chartH}" fill="url(#scanBeam)">
        <animate attributeName="x" from="${chartX - 80}" to="${chartX + chartW + 20}" dur="7.5s" repeatCount="indefinite"/>
      </rect>
      <path d="${areaPath}" fill="url(#waveArea)"/>
      <path d="${spline}" fill="none" stroke="url(#waveLine)" stroke-width="2.4" stroke-linecap="round"/>
      ${peakDots}
    </g>

    <text x="${chartX}" y="289" font-family="${FONT_MONO}" font-size="9.5" fill="#64748b">52 WEEKS AGO</text>
    <text x="${chartX + chartW / 2}" y="289" text-anchor="middle" font-family="${FONT_MONO}" font-size="9.5" fill="#64748b">26W</text>
    <text x="${chartX + chartW}" y="289" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" fill="#38bdf8">NOW</text>

    <!-- Right Inset Card: Language Spectrum -->
    <rect x="594" y="124" width="340" height="176" rx="14" fill="#0d1527" stroke="#1d2c46" stroke-width="1"/>
    <text x="612" y="148" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="0.9" fill="#e2e8f0">LANGUAGE SPECTRUM</text>
    <text x="924" y="148" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" fill="#64748b">PUBLIC CODE</text>

    <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="5" fill="#172238"/>
    <g clip-path="url(#langBarClip)">${segs}</g>
    ${langRows}
  </g>

  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="18" fill="none" stroke="url(#rim-tele)" stroke-width="1.3"/>
</svg>`;
}

/* ============================================================================
 * 7. TECH STACK CONSTELLATION CARD (960 x 192)
 * ==========================================================================*/
function renderStackSvg() {
  const W = 960;
  const H = 192;

  const groups = [
    {
      title: 'CORE LANGUAGES',
      accent: PALETTE.cyan,
      x: 26,
      w: 292,
      items: [
        { name: 'Python', c: '#3572A5' },
        { name: 'Rust', c: '#dea584' },
        { name: 'TypeScript', c: '#3178c6' },
        { name: 'JavaScript', c: '#f1e05a' },
        { name: 'Java', c: '#f89820' },
        { name: 'HTML / CSS', c: '#e34c26' },
      ],
    },
    {
      title: 'AI & PRODUCT STACK',
      accent: PALETTE.emerald,
      x: 334,
      w: 292,
      items: [
        { name: 'AI Agents', c: '#34d399' },
        { name: 'MCP Server', c: '#38bdf8' },
        { name: 'React / R3F', c: '#61dafb' },
        { name: 'Vue / Astro', c: '#41b883' },
        { name: 'Node.js', c: '#68a063' },
        { name: 'Flask', c: '#cbd5e1' },
      ],
    },
    {
      title: 'INFRASTRUCTURE & CRAFT',
      accent: PALETTE.indigo,
      x: 642,
      w: 292,
      items: [
        { name: 'Docker', c: '#2496ed' },
        { name: 'Linux', c: '#fcc624' },
        { name: 'MySQL / Redis', c: '#ef4444' },
        { name: 'GitHub Actions', c: '#38bdf8' },
        { name: 'Cloudflare', c: '#f38020' },
        { name: 'Obsidian', c: '#a78bfa' },
      ],
    },
  ];

  const colsSvg = groups
    .map((g) => {
      const pills = g.items
        .map((it, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const px = 16 + col * 134;
          const py = 46 + row * 34;
          return `
            <g transform="translate(${px}, ${py})">
              <rect width="126" height="26" rx="8" fill="#121d33" stroke="#223250" stroke-width="1"/>
              <circle cx="12" cy="13" r="3.3" fill="${it.c}"/>
              <text x="22" y="17" font-family="${FONT_MONO}" font-size="11" font-weight="500" fill="#e2e8f0">${esc(it.name)}</text>
            </g>`;
        })
        .join('');

      return `
        <g transform="translate(${g.x}, 20)">
          <rect width="${g.w}" height="152" rx="14" fill="#0d1527" stroke="#1e2d48" stroke-width="1"/>
          <rect x="16" y="0" width="54" height="2" rx="1" fill="${g.accent}"/>
          <text x="16" y="27" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="0.9" fill="${g.accent}">${esc(g.title)}</text>
          ${pills}
        </g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tech Stack and Craft">
  <defs>
    ${glassBorderDefs('stack', '#818cf8')}
    <linearGradient id="stackBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1224"/>
      <stop offset="100%" stop-color="#060913"/>
    </linearGradient>
    <clipPath id="stackClip">
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="18"/>
    </clipPath>
  </defs>
  <g clip-path="url(#stackClip)">
    <rect width="${W}" height="${H}" fill="url(#stackBg)"/>
    <rect x="0" y="0" width="${W}" height="1.8" fill="url(#topEdge-stack)"/>
    ${colsSvg}
  </g>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="18" fill="none" stroke="url(#rim-stack)" stroke-width="1.3"/>
</svg>`;
}

/* ============================================================================
 * 8. CINEMATIC SIGNATURE FOOTER (960 x 88)
 * ==========================================================================*/
function renderFooterSvg() {
  const W = 960;
  const H = 88;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="yibeigen 艺杯羹 footer">
  <defs>
    ${glassBorderDefs('footer', '#38bdf8')}
    <linearGradient id="footBg" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#070b15"/>
      <stop offset="50%" stop-color="#0e172c"/>
      <stop offset="100%" stop-color="#070b15"/>
    </linearGradient>
    <linearGradient id="footGlowLine" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0"/>
      <stop offset="25%" stop-color="#38bdf8"/>
      <stop offset="50%" stop-color="#34d399"/>
      <stop offset="75%" stop-color="#818cf8"/>
      <stop offset="100%" stop-color="#818cf8" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="footCenterGlow" cx="50%" cy="0%" r="55%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#070b15" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="footClip">
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="16"/>
    </clipPath>
  </defs>
  <g clip-path="url(#footClip)">
    <rect width="${W}" height="${H}" fill="url(#footBg)"/>
    <rect width="${W}" height="${H}" fill="url(#footCenterGlow)"/>
    <rect x="0" y="0" width="${W}" height="2" fill="url(#footGlowLine)"/>
    <text x="480" y="39" text-anchor="middle" font-family="${FONT_SANS}" font-size="16" font-weight="700" letter-spacing="1.8" fill="#f8fafc">超出代码之外，不在框架之中</text>
    <text x="480" y="64" text-anchor="middle" font-family="${FONT_MONO}" font-size="11" letter-spacing="0.7" fill="#94a3b8">YIBEIGEN.CN  ·  公众号「艺杯羹」  ·  CRAFTED &amp; AUTO-SYNCED WITH GITHUB ACTIONS</text>
  </g>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="16" fill="none" stroke="url(#rim-footer)" stroke-width="1.2"/>
</svg>`;
}

const FLAGSHIP_PROJECTS = [
  {
    repo: 'wechat-article-exporter',
    category: 'KNOWLEDGE ENGINE',
    line1: '全网博文批量下载与知识提纯器',
    line2: '公众号 / 知乎 / 微博 / CSDN / 掘金 → MD / PDF / Word',
    lang: 'Python',
    langColor: '#3572A5',
    tag: 'Batch Distiller',
    cta: 'EXPLORE',
    accent: PALETTE.cyan,
    art: 'exporter',
    fallbackStars: 73,
    fallbackForks: 9,
  },
  {
    repo: 'WeChat-Publisher',
    category: 'DIGITAL PUBLISHING',
    line1: '微信公众号全量归档与出版级 PDF 神器',
    line2: '智能滤广告 · 矢量书签 PDF / 本地化 Markdown / EPUB',
    lang: 'Python',
    langColor: '#3572A5',
    tag: 'Digital Library',
    cta: 'EXPLORE',
    accent: PALETTE.emerald,
    art: 'publisher',
    fallbackStars: 49,
    fallbackForks: 11,
  },
  {
    repo: 'BiliVault',
    category: 'VIDEO → VAULT',
    line1: 'B 站 UP 主 / 合集一键蒸馏图文知识库',
    line2: '章节截图 · 本地 Whisper 转写 · Obsidian 无缝直连',
    lang: 'Python',
    langColor: '#3572A5',
    tag: 'Whisper + Obsidian',
    cta: 'EXPLORE',
    accent: PALETTE.rose,
    art: 'bilivault',
    fallbackStars: 2,
    fallbackForks: 1,
  },
  {
    repo: 'blogdistiller-mcp',
    category: 'MCP SERVER',
    line1: '博萃 MCP Server：AI 智能体文章抓取引擎',
    line2: '支持 11 大内容平台归档，适配主流 AI MCP 客户端',
    lang: 'Python',
    langColor: '#3572A5',
    tag: 'Model Context Protocol',
    cta: 'EXPLORE',
    accent: PALETTE.teal,
    art: 'mcp',
    fallbackStars: 2,
    fallbackForks: 0,
  },
  {
    repo: 'tokenburn',
    category: 'AI TELEMETRY',
    line1: '全生态 AI Token 战绩聚合与赛博看板',
    line2: '覆盖 Claude Code / Antigravity / Trae 等 16+ AI IDE',
    lang: 'JavaScript',
    langColor: '#f1e05a',
    tag: 'Cyber Dashboard',
    cta: 'EXPLORE',
    accent: PALETTE.amber,
    art: 'tokenburn',
    fallbackStars: 3,
    fallbackForks: 0,
  },
  {
    repo: 'AI-Agent-Skill-Handbook',
    category: 'AGENT ARCHITECTURE',
    line1: 'AI Agent Skill 架构与生产级实战全书',
    line2: '专治 Vibe Coding 臃肿失忆 · 开源 6 大防御护栏模具',
    lang: 'HTML',
    langColor: '#e34c26',
    tag: 'Meta-Prompt',
    cta: 'EXPLORE',
    accent: PALETTE.violet,
    art: 'handbook',
    fallbackStars: 3,
    fallbackForks: 0,
  },
  {
    repo: 'PipTeleprompter',
    category: 'CREATOR TOOL',
    line1: '智能语音跟读画中画（PiP）悬浮提词器',
    line2: 'AI 语音自动滚动 · 镜像模式 · 100% 本地安全架构',
    lang: 'JavaScript',
    langColor: '#f1e05a',
    tag: 'pip.305758.xyz',
    cta: 'LAUNCH',
    accent: PALETTE.indigo,
    art: 'pip',
    fallbackStars: 9,
    fallbackForks: 1,
  },
  {
    repo: 'hellogate',
    category: 'NATIVE SECURITY',
    line1: '非侵入式 Windows Hello 生物识别应用锁',
    line2: '单文件原生 Rust exe（~900KB）· 零依赖 · 不联网',
    lang: 'Rust',
    langColor: '#dea584',
    tag: 'Windows Native',
    cta: 'EXPLORE',
    accent: PALETTE.orange,
    art: 'hellogate',
    fallbackStars: 2,
    fallbackForks: 0,
  },
];

const MINI_PROJECTS = [
  {
    repo: 'Code-Slim',
    tag: 'AI SKILL',
    desc1: '代码瘦身与防膨胀规范',
    desc2: '守住最小必要规模边界',
    accent: PALETTE.emerald,
    fallbackStars: 4,
  },
  {
    repo: 'ai-task-troubleshooter',
    tag: 'FIRST PRINCIPLES',
    desc1: 'AI 协作排错复盘工具',
    desc2: '沉淀防再犯工程规则库',
    accent: PALETTE.cyan,
    fallbackStars: 3,
  },
  {
    repo: 'cyber-maze-3d',
    tag: 'THREE.JS · 3D',
    desc1: '赛博动态活墙 3D 迷宫',
    desc2: '图论生成树实时重构',
    accent: PALETTE.violet,
    fallbackStars: 2,
  },
  {
    repo: 'lianti-copy',
    tag: 'EXTENSION',
    desc1: '网页标题网址一键复制',
    desc2: 'Markdown 快捷键扩展',
    accent: PALETTE.amber,
    fallbackStars: 1,
  },
];

const ACTION_BUTTONS = [
  {
    id: 'site',
    label: '个人网站',
    sub: 'yibeigen.cn',
    accent: PALETTE.cyan,
    iconSvg:
      '<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M1.8 8h12.4M8 1.5c2 2 2 11 0 13M8 1.5c-2 2-2 11 0 13" fill="none" stroke="currentColor" stroke-width="1.3"/>',
  },
  {
    id: 'csdn',
    label: 'CSDN 博客',
    sub: '4,000+ 粉丝',
    accent: PALETTE.emerald,
    iconSvg:
      '<path d="M2.5 3h11v10h-11zM5 6h6M5 9h4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    id: 'wechat',
    label: '公众号 · 艺杯羹',
    sub: '技术与思考专栏',
    accent: PALETTE.violet,
    iconSvg:
      '<path d="M2 7.5C2 4.5 4.7 2.5 8 2.5s6 2 6 5-2.7 5-6 5c-.7 0-1.4-.1-2-.3L3 13.5l.8-2.3C2.7 10.3 2 9 2 7.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  },
  {
    id: 'email',
    label: '邮件联系',
    sub: '3057454077@qq.com',
    accent: PALETTE.amber,
    iconSvg:
      '<rect x="1.8" y="3.2" width="12.4" height="9.6" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M2.2 4.2L8 8.6l5.8-4.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  },
];

const DIVIDERS = [
  {
    id: 'works',
    index: '01',
    titleCn: '精选开源作品',
    titleEn: 'FEATURED BENTO WORKS',
    rightMeta: '12 CURATED PROJECTS · CLICK ANY CARD',
    accent: PALETTE.cyan,
  },
  {
    id: 'telemetry',
    index: '02',
    titleCn: '代码遥测与光谱',
    titleEn: 'GITHUB TELEMETRY',
    rightMeta: 'AUTO-SYNCED DAILY VIA ACTIONS',
    accent: PALETTE.emerald,
  },
  {
    id: 'stack',
    index: '03',
    titleCn: '技术栈与工程工艺',
    titleEn: 'STACK & CRAFT',
    rightMeta: 'AI AGENTS · SYSTEMS · FULL-STACK',
    accent: PALETTE.indigo,
  },
];

async function main() {
  const stats = await fetchGitHubStats();

  // Clean old legacy assets so the repo stays spotless
  fs.rmSync(ASSETS_DIR, { recursive: true, force: true });
  fs.mkdirSync(ASSETS_DIR, { recursive: true });

  fs.writeFileSync(path.join(ASSETS_DIR, 'hero.svg'), renderHeroSvg(stats), 'utf8');
  fs.writeFileSync(path.join(ASSETS_DIR, 'telemetry.svg'), renderTelemetrySvg(stats), 'utf8');
  fs.writeFileSync(path.join(ASSETS_DIR, 'stack.svg'), renderStackSvg(), 'utf8');
  fs.writeFileSync(path.join(ASSETS_DIR, 'footer.svg'), renderFooterSvg(), 'utf8');

  for (const btn of ACTION_BUTTONS) {
    fs.writeFileSync(path.join(ASSETS_DIR, `btn-${btn.id}.svg`), renderActionButtonSvg(btn), 'utf8');
  }

  for (const div of DIVIDERS) {
    fs.writeFileSync(path.join(ASSETS_DIR, `divider-${div.id}-dark.svg`), renderDividerSvgThemed(div, true), 'utf8');
    fs.writeFileSync(path.join(ASSETS_DIR, `divider-${div.id}-light.svg`), renderDividerSvgThemed(div, false), 'utf8');
  }

  for (const p of FLAGSHIP_PROJECTS) {
    const live = stats.repoMap.get(p.repo);
    fs.writeFileSync(path.join(ASSETS_DIR, `card-${p.repo}.svg`), renderProjectCardSvg(p, live), 'utf8');
  }

  for (const m of MINI_PROJECTS) {
    const live = stats.repoMap.get(m.repo);
    fs.writeFileSync(path.join(ASSETS_DIR, `mini-${m.repo}.svg`), renderMiniCardSvg(m, live), 'utf8');
  }

  const count = fs.readdirSync(ASSETS_DIR).length;
  console.log(`Generated ${count} bespoke Bento SVGs for @${USERNAME} (${stats.totalStars}★, ${stats.totalForks} forks, ${stats.totalContributions} contribs, ${stats.publicRepos} public repos).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
