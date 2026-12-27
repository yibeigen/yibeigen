#!/usr/bin/env node
/**
 * Custom GitHub Profile SVG Generator for yibeigen (艺杯羹)
 * Zero external dependencies — runs on Node 20+ locally or inside GitHub Actions.
 * Generates 8 dual-theme (dark & light) crisp SVGs in ./assets/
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

const THEMES = {
  dark: {
    bgStart: '#0e1525',
    bgEnd: '#090d16',
    panelBg: '#11192a',
    panelBgAlt: '#0d1422',
    tileBg: '#121b2e',
    pillBg: '#131d31',
    border: '#1e2c44',
    borderAccent: '#2b4166',
    grid: '#1d2d47',
    gridOpacity: '0.45',
    textPrimary: '#f1f5f9',
    textSecondary: '#94a3b8',
    textMuted: '#64748b',
    cyan: '#38bdf8',
    cyanSoft: 'rgba(56, 189, 248, 0.14)',
    emerald: '#34d399',
    emeraldSoft: 'rgba(52, 211, 153, 0.14)',
    indigo: '#818cf8',
    indigoSoft: 'rgba(129, 140, 248, 0.14)',
    amber: '#fbbf24',
    amberSoft: 'rgba(251, 191, 36, 0.14)',
    trackBg: '#1a253a',
    glowOpacity: '0.20',
    sparkFillTop: '0.32',
    sparkFillBottom: '0.01',
    dotRed: '#f87171',
    dotYellow: '#fbbf24',
    dotGreen: '#34d399',
  },
  light: {
    bgStart: '#ffffff',
    bgEnd: '#f4f7fb',
    panelBg: '#ffffff',
    panelBgAlt: '#f8fafc',
    tileBg: '#ffffff',
    pillBg: '#f1f5f9',
    border: '#d8e1ec',
    borderAccent: '#b8c8dc',
    grid: '#cbd5e1',
    gridOpacity: '0.52',
    textPrimary: '#0f172a',
    textSecondary: '#475569',
    textMuted: '#64748b',
    cyan: '#0284c7',
    cyanSoft: 'rgba(2, 132, 199, 0.10)',
    emerald: '#059669',
    emeraldSoft: 'rgba(5, 150, 105, 0.10)',
    indigo: '#4f46e5',
    indigoSoft: 'rgba(79, 70, 229, 0.10)',
    amber: '#d97706',
    amberSoft: 'rgba(217, 119, 6, 0.10)',
    trackBg: '#e2e8f0',
    glowOpacity: '0.13',
    sparkFillTop: '0.22',
    sparkFillBottom: '0.02',
    dotRed: '#ef4444',
    dotYellow: '#f59e0b',
    dotGreen: '#10b981',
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

/** Estimate text pixel width accurately for mixed CJK + ASCII */
function estimateTextWidth(text, fontSize = 12, isMono = false) {
  let w = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code > 0x2e80) {
      w += fontSize * 1.02; // CJK full-width
    } else if (isMono) {
      w += fontSize * 0.62;
    } else if (/[A-Z0-9]/.test(ch)) {
      w += fontSize * 0.64;
    } else if (/[ilI1.,|:;!' ]/.test(ch)) {
      w += fontSize * 0.34;
    } else {
      w += fontSize * 0.56;
    }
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
        'User-Agent': 'yibeigen-profile-generator',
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

  // Aggregate public language bytes
  const langTotals = new Map();
  for (const repo of repos) {
    for (const edge of repo.languages.edges) {
      const name = edge.node.name;
      const prev = langTotals.get(name) || { name, size: 0, color: edge.node.color || '#64748b' };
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
    languages.push({
      name: 'Other',
      color: '#94a3b8',
      pct: (restBytes / totalBytes) * 100,
    });
  }

  const now = new Date();
  const syncedDate = now.toISOString().slice(0, 10);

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
    syncedDate,
  };
}

function cornerBrackets(x, y, w, h, color, size = 10) {
  const x2 = x + w;
  const y2 = y + h;
  return `
    <path d="M ${x} ${y + size} L ${x} ${y} L ${x + size} ${y}" fill="none" stroke="${color}" stroke-width="1.5" opacity="0.65"/>
    <path d="M ${x2 - size} ${y} L ${x2} ${y} L ${x2} ${y + size}" fill="none" stroke="${color}" stroke-width="1.5" opacity="0.65"/>
    <path d="M ${x} ${y2 - size} L ${x} ${y2} L ${x + size} ${y2}" fill="none" stroke="${color}" stroke-width="1.5" opacity="0.65"/>
    <path d="M ${x2 - size} ${y2} L ${x2} ${y2} L ${x2} ${y2 - size}" fill="none" stroke="${color}" stroke-width="1.5" opacity="0.65"/>
  `;
}

function renderHeroSvg(themeName, stats) {
  const t = THEMES[themeName];
  const W = 900;
  const H = 276;

  // Credential chips in 2 tidy rows on the left column (x = 34 .. 510)
  const row1 = [
    { text: '阿里云专家博主', accent: t.cyan },
    { text: 'OPC AI Agent 国一队长', accent: t.emerald },
    { text: '软件杯国三队长', accent: t.indigo },
  ];
  const row2 = [
    { text: 'CSDN 4,000+ 粉丝', accent: t.amber },
    { text: '公众号：艺杯羹', accent: t.cyan },
    { text: 'yibeigen.cn', accent: t.emerald },
  ];

  const renderChipRow = (items, startX, y) => {
    let cx = startX;
    return items
      .map((item) => {
        const textW = estimateTextWidth(item.text, 11.5, false);
        const w = textW + 28;
        const svg = `
          <g transform="translate(${cx}, ${y})">
            <rect width="${w}" height="24" rx="6" fill="${t.pillBg}" stroke="${t.borderAccent}" stroke-width="1"/>
            <circle cx="11" cy="12" r="3" fill="${item.accent}"/>
            <text x="20" y="16" font-family="${FONT_SANS}" font-size="11.5" font-weight="500" fill="${t.textPrimary}">${esc(item.text)}</text>
          </g>`;
        cx += w + 8;
        return svg;
      })
      .join('');
  };

  // Terminal lines in right HUD card (x=532..868, w=336)
  const termRows = [
    { k: 'role', v: '"AI Agent & Full-Stack"', c: t.cyan },
    { k: 'focus', v: '"Knowledge / MCP / Rust"', c: t.emerald },
    { k: 'stars', v: `${stats.totalStars} ★  (${stats.totalForks} forks)`, c: t.amber },
    { k: 'repos', v: `${stats.publicRepos} public · ${stats.totalContributions} contrib/1y`, c: t.indigo },
    { k: 'site', v: '"https://yibeigen.cn"', c: t.cyan },
    { k: 'status', v: '"Shipping beyond frames"', c: t.emerald },
  ];

  const termLinesSvg = termRows
    .map((r, i) => {
      const y = 110 + i * 22;
      return `
        <text x="556" y="${y}" font-family="${FONT_MONO}" font-size="11.5" fill="${t.textMuted}">${esc(r.k)}</text>
        <text x="610" y="${y}" font-family="${FONT_MONO}" font-size="11.5" fill="${t.textMuted}">:</text>
        <text x="624" y="${y}" font-family="${FONT_MONO}" font-size="11.5" font-weight="500" fill="${r.c}">${esc(r.v)}</text>
      `;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="yibeigen 艺杯羹 — 超出代码之外，不在框架之中">
  <defs>
    <linearGradient id="heroBg-${themeName}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${t.bgStart}"/>
      <stop offset="100%" stop-color="${t.bgEnd}"/>
    </linearGradient>
    <linearGradient id="accentBar-${themeName}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${t.cyan}"/>
      <stop offset="50%" stop-color="${t.emerald}"/>
      <stop offset="100%" stop-color="${t.indigo}"/>
    </linearGradient>
    <linearGradient id="vertAccent-${themeName}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${t.cyan}"/>
      <stop offset="100%" stop-color="${t.emerald}"/>
    </linearGradient>
    <radialGradient id="glowCyan-${themeName}" cx="82%" cy="18%" r="48%">
      <stop offset="0%" stop-color="${t.cyan}" stop-opacity="${t.glowOpacity}"/>
      <stop offset="100%" stop-color="${t.cyan}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowEmerald-${themeName}" cx="14%" cy="92%" r="42%">
      <stop offset="0%" stop-color="${t.emerald}" stop-opacity="${t.glowOpacity}"/>
      <stop offset="100%" stop-color="${t.emerald}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="dotGrid-${themeName}" width="20" height="20" patternUnits="userSpaceOnUse">
      <circle cx="1.5" cy="1.5" r="1" fill="${t.grid}" opacity="${t.gridOpacity}"/>
    </pattern>
    <clipPath id="cardClip-${themeName}">
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14"/>
    </clipPath>
  </defs>

  <style>
    @keyframes blink { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }
    @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
    .cursor { animation: blink 1.15s step-end infinite; }
    .pulse { animation: pulse 2.4s ease-in-out infinite; }
  </style>

  <g clip-path="url(#cardClip-${themeName})">
    <rect x="0" y="0" width="${W}" height="${H}" fill="url(#heroBg-${themeName})"/>
    <rect x="0" y="0" width="${W}" height="${H}" fill="url(#dotGrid-${themeName})"/>
    <rect x="0" y="0" width="${W}" height="${H}" fill="url(#glowCyan-${themeName})"/>
    <rect x="0" y="0" width="${W}" height="${H}" fill="url(#glowEmerald-${themeName})"/>

    <!-- Top spectrum hairline -->
    <rect x="0" y="0" width="${W}" height="2.5" fill="url(#accentBar-${themeName})"/>

    <!-- Terminal Window Header -->
    <rect x="0" y="2.5" width="${W}" height="35.5" fill="${t.panelBgAlt}" opacity="0.72"/>
    <line x1="0" y1="38" x2="${W}" y2="38" stroke="${t.border}" stroke-width="1"/>
    <circle cx="24" cy="20.5" r="4.5" fill="${t.dotRed}" opacity="0.88"/>
    <circle cx="40" cy="20.5" r="4.5" fill="${t.dotYellow}" opacity="0.88"/>
    <circle cx="56" cy="20.5" r="4.5" fill="${t.dotGreen}" opacity="0.88"/>
    <text x="76" y="24.5" font-family="${FONT_MONO}" font-size="11.5" fill="${t.textSecondary}">yibeigen@github  ~/profile</text>

    <!-- Live Status Indicator -->
    <g transform="translate(684, 10.5)">
      <rect width="194" height="20" rx="10" fill="${t.emeraldSoft}" stroke="${t.emerald}" stroke-opacity="0.35" stroke-width="1"/>
      <circle class="pulse" cx="12" cy="10" r="3.5" fill="${t.emerald}"/>
      <text x="23" y="13.8" font-family="${FONT_MONO}" font-size="10" font-weight="600" letter-spacing="0.4" fill="${t.emerald}">OPEN SOURCE · ACTIVE</text>
    </g>

    <!-- Left Brand Column -->
    <text x="34" y="72" font-family="${FONT_MONO}" font-size="11" font-weight="600" letter-spacing="1.2" fill="${t.cyan}">// INDEPENDENT DEVELOPER · AI BUILDER</text>

    <text x="34" y="116" font-family="${FONT_SANS}" font-size="36" font-weight="800" letter-spacing="-0.6" fill="${t.textPrimary}">YIBEIGEN</text>
    <text x="218" y="115" font-family="${FONT_MONO}" font-size="26" font-weight="300" fill="${t.borderAccent}">/</text>
    <text x="242" y="114" font-family="${FONT_SANS}" font-size="26" font-weight="700" fill="${t.cyan}">艺杯羹</text>

    <!-- Signature Motto with Blinking Terminal Cursor -->
    <text x="34" y="152" font-family="${FONT_MONO}" font-size="16" font-weight="700" fill="${t.emerald}">❯</text>
    <text x="54" y="152" font-family="${FONT_SANS}" font-size="17" font-weight="600" letter-spacing="0.8" fill="${t.textPrimary}">超出代码之外，不在框架之中</text>
    <rect class="cursor" x="294" y="137" width="8" height="18" rx="1.5" fill="${t.cyan}"/>

    <text x="54" y="176" font-family="${FONT_MONO}" font-size="11.5" fill="${t.textSecondary}">Beyond code, unbound by frameworks.</text>

    <!-- Credential Pills -->
    ${renderChipRow(row1, 34, 198)}
    ${renderChipRow(row2, 34, 230)}

    <!-- Right Terminal HUD Panel -->
    <rect x="530" y="56" width="340" height="198" rx="10" fill="${t.panelBg}" stroke="${t.border}" stroke-width="1"/>
    <rect x="530" y="68" width="3" height="174" rx="1.5" fill="url(#vertAccent-${themeName})"/>
    <text x="548" y="82" font-family="${FONT_MONO}" font-size="11.5" font-weight="600" fill="${t.emerald}">$</text>
    <text x="562" y="82" font-family="${FONT_MONO}" font-size="11.5" font-weight="600" fill="${t.textPrimary}">whoami --verbose</text>
    <line x1="548" y1="92" x2="852" y2="92" stroke="${t.border}" stroke-width="1" stroke-dasharray="3 3"/>
    ${termLinesSvg}

    ${cornerBrackets(14, 50, W - 28, H - 62, t.cyan, 8)}
  </g>

  <!-- Crisp Outer Border -->
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="none" stroke="${t.border}" stroke-width="1.2"/>
</svg>`;
}

function renderStatsSvg(themeName, stats) {
  const t = THEMES[themeName];
  const W = 900;
  const H = 272;

  // 4 KPI metric tiles on left (x=28..500) with crisp custom vector icons
  const kpis = [
    {
      label: 'TOTAL STARS',
      value: String(stats.totalStars),
      color: t.amber,
      soft: t.amberSoft,
      iconPath:
        '<path d="M7 1.5l1.7 3.45 3.8.55-2.75 2.68.65 3.78L7 10.17 3.6 11.96l.65-3.78L1.5 5.5l3.8-.55z" fill="currentColor"/>',
    },
    {
      label: 'TOTAL FORKS',
      value: String(stats.totalForks),
      color: t.cyan,
      soft: t.cyanSoft,
      iconPath:
        '<circle cx="4" cy="3" r="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="10" cy="3" r="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="7" cy="11" r="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4 4.5v1.5c0 1.2 3 1.2 3 2.5V9.5M10 4.5v1.5c0 1.2-3 1.2-3 2.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    },
    {
      label: '1Y CONTRIBS',
      value: String(stats.totalContributions),
      color: t.emerald,
      soft: t.emeraldSoft,
      iconPath:
        '<path d="M1.5 7.5h2.2l1.6-4 2.4 7 1.6-3h3.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
    },
    {
      label: 'PUBLIC REPOS',
      value: String(stats.publicRepos),
      color: t.indigo,
      soft: t.indigoSoft,
      iconPath:
        '<path d="M3 2.2h8a1 1 0 0 1 1 1v8.2a.8.8 0 0 1-.8.8H4a2 2 0 0 1-2-2V3.2a1 1 0 0 1 1-1zm0 7.5h9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
    },
  ];

  const kpiSvg = kpis
    .map((k, idx) => {
      const x = 28 + idx * 120;
      return `
        <g transform="translate(${x}, 52)">
          <rect width="111" height="72" rx="9" fill="${t.tileBg}" stroke="${t.border}" stroke-width="1"/>
          <rect x="10" y="10" width="22" height="22" rx="6" fill="${k.soft}"/>
          <g transform="translate(14, 14)" color="${k.color}">${k.iconPath}</g>
          <text x="10" y="47" font-family="${FONT_MONO}" font-size="9" font-weight="600" letter-spacing="0.5" fill="${t.textMuted}">${k.label}</text>
          <text x="10" y="65" font-family="${FONT_MONO}" font-size="19" font-weight="700" fill="${t.textPrimary}">${esc(k.value)}</text>
        </g>`;
    })
    .join('');

  // 52-week real contribution sparkline chart (x=28..499, y=136..248)
  const chartX = 42;
  const chartY = 176;
  const chartW = 442;
  const chartH = 54;
  const counts = stats.weeklyCounts.length > 0 ? stats.weeklyCounts : [0, 1];
  const maxVal = Math.max(...counts, 1);
  const stepX = counts.length > 1 ? chartW / (counts.length - 1) : chartW;

  const points = counts.map((v, i) => {
    const px = chartX + i * stepX;
    const py = chartY + chartH - (v / maxVal) * (chartH - 6);
    return { x: Number(px.toFixed(1)), y: Number(py.toFixed(1)), v };
  });

  // Smooth monotone-ish polyline & area path
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${chartY + chartH} L ${points[0].x} ${chartY + chartH} Z`;

  // Highlight top 2 peaks with luminous dots
  const peakVal = Math.max(...counts);
  const peakDots = points
    .filter((p) => p.v === peakVal && p.v > 0)
    .slice(0, 2)
    .map(
      (p) => `
      <circle cx="${p.x}" cy="${p.y}" r="5.5" fill="${t.cyan}" opacity="0.22"/>
      <circle cx="${p.x}" cy="${p.y}" r="2.8" fill="${t.cyan}"/>`
    )
    .join('');

  // Right panel: Language Spectrum (x=544..872, w=328)
  const barX = 544;
  const barY = 82;
  const barW = 328;
  const barH = 10;
  let segX = barX;
  const segmentsSvg = stats.languages
    .map((l, idx) => {
      const segW = idx === stats.languages.length - 1
        ? Math.max(0, barX + barW - segX)
        : Math.max(3, (l.pct / 100) * barW);
      const rect = `<rect x="${segX.toFixed(1)}" y="${barY}" width="${Math.max(0, segW - 1.5).toFixed(1)}" height="${barH}" fill="${l.color}"/>`;
      segX += segW;
      return rect;
    })
    .join('');

  const langRowsSvg = stats.languages
    .map((l, idx) => {
      const y = 114 + idx * 20;
      const microW = 92;
      const fillW = Math.max(3, (l.pct / 100) * microW);
      return `
        <g>
          <circle cx="550" cy="${y - 4}" r="3.8" fill="${l.color}"/>
          <text x="562" y="${y}" font-family="${FONT_SANS}" font-size="11.5" font-weight="500" fill="${t.textPrimary}">${esc(l.name)}</text>
          <rect x="720" y="${y - 7}" width="${microW}" height="5.5" rx="2.75" fill="${t.trackBg}"/>
          <rect x="720" y="${y - 7}" width="${fillW.toFixed(1)}" height="5.5" rx="2.75" fill="${l.color}"/>
          <text x="872" y="${y}" text-anchor="end" font-family="${FONT_MONO}" font-size="11" font-weight="600" fill="${t.textSecondary}">${l.pct.toFixed(1)}%</text>
        </g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GitHub Telemetry and Language Spectrum for yibeigen">
  <defs>
    <linearGradient id="statsBg-${themeName}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${t.bgStart}"/>
      <stop offset="100%" stop-color="${t.bgEnd}"/>
    </linearGradient>
    <linearGradient id="sparkArea-${themeName}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${t.cyan}" stop-opacity="${t.sparkFillTop}"/>
      <stop offset="100%" stop-color="${t.cyan}" stop-opacity="${t.sparkFillBottom}"/>
    </linearGradient>
    <linearGradient id="sparkLine-${themeName}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${t.indigo}"/>
      <stop offset="50%" stop-color="${t.cyan}"/>
      <stop offset="100%" stop-color="${t.emerald}"/>
    </linearGradient>
    <clipPath id="langBarClip-${themeName}">
      <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="5"/>
    </clipPath>
    <clipPath id="statsCardClip-${themeName}">
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14"/>
    </clipPath>
  </defs>

  <g clip-path="url(#statsCardClip-${themeName})">
    <rect x="0" y="0" width="${W}" height="${H}" fill="url(#statsBg-${themeName})"/>

    <!-- Top Header Bar -->
    <rect x="0" y="0" width="${W}" height="36" fill="${t.panelBgAlt}" opacity="0.72"/>
    <line x1="0" y1="36" x2="${W}" y2="36" stroke="${t.border}" stroke-width="1"/>
    <text x="28" y="22.5" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1" fill="${t.cyan}">02 // GITHUB TELEMETRY</text>
    <text x="872" y="22.5" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="${t.textMuted}">AUTO-SYNCED · ${esc(stats.syncedDate)} UTC</text>

    <!-- Left KPI Tiles -->
    ${kpiSvg}

    <!-- Left Sparkline Panel -->
    <rect x="28" y="136" width="471" height="114" rx="9" fill="${t.panelBg}" stroke="${t.border}" stroke-width="1"/>
    <text x="42" y="157" font-family="${FONT_MONO}" font-size="10" font-weight="600" letter-spacing="0.6" fill="${t.textSecondary}">CONTRIBUTION PULSE · 52 WEEKS</text>
    <text x="485" y="157" text-anchor="end" font-family="${FONT_MONO}" font-size="10" font-weight="600" fill="${t.emerald}">${stats.activeDays} ACTIVE DAYS · ${stats.longestStreak}D STREAK</text>

    <!-- Subtle Chart Gridlines -->
    <line x1="${chartX}" y1="${chartY}" x2="${chartX + chartW}" y2="${chartY}" stroke="${t.border}" stroke-width="0.8" stroke-dasharray="2 4"/>
    <line x1="${chartX}" y1="${chartY + chartH / 2}" x2="${chartX + chartW}" y2="${chartY + chartH / 2}" stroke="${t.border}" stroke-width="0.8" stroke-dasharray="2 4"/>
    <line x1="${chartX}" y1="${chartY + chartH}" x2="${chartX + chartW}" y2="${chartY + chartH}" stroke="${t.borderAccent}" stroke-width="1"/>

    <path d="${areaPath}" fill="url(#sparkArea-${themeName})"/>
    <path d="${linePath}" fill="none" stroke="url(#sparkLine-${themeName})" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${peakDots}

    <text x="${chartX}" y="243" font-family="${FONT_MONO}" font-size="9" fill="${t.textMuted}">-52W</text>
    <text x="${chartX + chartW / 2}" y="243" text-anchor="middle" font-family="${FONT_MONO}" font-size="9" fill="${t.textMuted}">-26W</text>
    <text x="${chartX + chartW}" y="243" text-anchor="end" font-family="${FONT_MONO}" font-size="9" fill="${t.textMuted}">NOW</text>

    <!-- Vertical Divider -->
    <line x1="521" y1="52" x2="521" y2="250" stroke="${t.border}" stroke-width="1"/>

    <!-- Right Language Spectrum -->
    <text x="544" y="68" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="0.8" fill="${t.textPrimary}">LANGUAGE SPECTRUM</text>
    <text x="872" y="68" text-anchor="end" font-family="${FONT_MONO}" font-size="10" fill="${t.textMuted}">PUBLIC CODEBASE</text>

    <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="5" fill="${t.trackBg}"/>
    <g clip-path="url(#langBarClip-${themeName})">
      ${segmentsSvg}
    </g>

    ${langRowsSvg}
  </g>

  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="none" stroke="${t.border}" stroke-width="1.2"/>
</svg>`;
}

function renderStackSvg(themeName) {
  const t = THEMES[themeName];
  const W = 900;
  const H = 166;

  const rows = [
    {
      label: 'LANGUAGES',
      accent: t.cyan,
      items: [
        { name: 'Python', dot: '#3572A5' },
        { name: 'Rust', dot: '#dea584' },
        { name: 'TypeScript', dot: '#3178c6' },
        { name: 'JavaScript', dot: '#f1e05a' },
        { name: 'Java', dot: '#f89820' },
        { name: 'HTML / CSS', dot: '#e34c26' },
      ],
    },
    {
      label: 'AI & WEB',
      accent: t.emerald,
      items: [
        { name: 'AI Agents', dot: t.emerald },
        { name: 'MCP Server', dot: t.cyan },
        { name: 'React', dot: '#61dafb' },
        { name: 'Vue', dot: '#41b883' },
        { name: 'Astro', dot: '#ff5d01' },
        { name: 'Three.js', dot: t.indigo },
        { name: 'Node.js', dot: '#3c873a' },
        { name: 'Flask', dot: t.textSecondary },
      ],
    },
    {
      label: 'INFRA & CRAFT',
      accent: t.indigo,
      items: [
        { name: 'Docker', dot: '#2496ed' },
        { name: 'Linux', dot: '#fcc624' },
        { name: 'MySQL / Redis', dot: '#dc382d' },
        { name: 'GitHub Actions', dot: '#2088ff' },
        { name: 'Cloudflare', dot: '#f38020' },
        { name: 'Obsidian', dot: '#8b5cf6' },
      ],
    },
  ];

  const rowsSvg = rows
    .map((row, rIdx) => {
      const y = 54 + rIdx * 36;
      let cx = 148;
      const pills = row.items
        .map((item) => {
          const w = estimateTextWidth(item.name, 11.5, true) + 26;
          const svg = `
            <g transform="translate(${cx}, ${y})">
              <rect width="${w}" height="24" rx="6" fill="${t.pillBg}" stroke="${t.border}" stroke-width="1"/>
              <circle cx="10.5" cy="12" r="3" fill="${item.dot}"/>
              <text x="19" y="16" font-family="${FONT_MONO}" font-size="11" font-weight="500" fill="${t.textPrimary}">${esc(item.name)}</text>
            </g>`;
          cx += w + 8;
          return svg;
        })
        .join('');

      return `
        <text x="28" y="${y + 16}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="0.8" fill="${row.accent}">${esc(row.label)}</text>
        ${pills}`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tech Stack and Craft Matrix for yibeigen">
  <defs>
    <linearGradient id="stackBg-${themeName}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${t.bgStart}"/>
      <stop offset="100%" stop-color="${t.bgEnd}"/>
    </linearGradient>
    <clipPath id="stackClip-${themeName}">
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14"/>
    </clipPath>
  </defs>

  <g clip-path="url(#stackClip-${themeName})">
    <rect x="0" y="0" width="${W}" height="${H}" fill="url(#stackBg-${themeName})"/>
    <rect x="0" y="0" width="${W}" height="36" fill="${t.panelBgAlt}" opacity="0.72"/>
    <line x1="0" y1="36" x2="${W}" y2="36" stroke="${t.border}" stroke-width="1"/>
    <text x="28" y="22.5" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1" fill="${t.cyan}">03 // TECH STACK &amp; CRAFT</text>
    <text x="872" y="22.5" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="${t.textMuted}">SYSTEMS · WEB · AI TOOLING</text>
    ${rowsSvg}
  </g>

  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="none" stroke="${t.border}" stroke-width="1.2"/>
</svg>`;
}

function renderFooterSvg(themeName) {
  const t = THEMES[themeName];
  const W = 900;
  const H = 68;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="yibeigen sign-off">
  <defs>
    <linearGradient id="footBg-${themeName}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${t.bgStart}"/>
      <stop offset="50%" stop-color="${t.panelBg}"/>
      <stop offset="100%" stop-color="${t.bgEnd}"/>
    </linearGradient>
    <linearGradient id="footLine-${themeName}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${t.cyan}" stop-opacity="0"/>
      <stop offset="30%" stop-color="${t.cyan}"/>
      <stop offset="50%" stop-color="${t.emerald}"/>
      <stop offset="70%" stop-color="${t.indigo}"/>
      <stop offset="100%" stop-color="${t.indigo}" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="footClip-${themeName}">
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="12"/>
    </clipPath>
  </defs>

  <g clip-path="url(#footClip-${themeName})">
    <rect x="0" y="0" width="${W}" height="${H}" fill="url(#footBg-${themeName})"/>
    <rect x="0" y="0" width="${W}" height="2" fill="url(#footLine-${themeName})"/>
    ${cornerBrackets(14, 12, W - 28, H - 24, t.cyan, 7)}
    <text x="450" y="31" text-anchor="middle" font-family="${FONT_SANS}" font-size="13" font-weight="600" letter-spacing="1.2" fill="${t.textPrimary}">超出代码之外，不在框架之中</text>
    <text x="450" y="51" text-anchor="middle" font-family="${FONT_MONO}" font-size="10.5" fill="${t.textMuted}">yibeigen.cn  ·  公众号「艺杯羹」  ·  Keep shipping useful open-source tools</text>
  </g>

  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="12" fill="none" stroke="${t.border}" stroke-width="1"/>
</svg>`;
}

async function main() {
  const stats = await fetchGitHubStats();
  fs.mkdirSync(ASSETS_DIR, { recursive: true });

  for (const theme of ['dark', 'light']) {
    fs.writeFileSync(path.join(ASSETS_DIR, `hero-${theme}.svg`), renderHeroSvg(theme, stats), 'utf8');
    fs.writeFileSync(path.join(ASSETS_DIR, `stats-${theme}.svg`), renderStatsSvg(theme, stats), 'utf8');
    fs.writeFileSync(path.join(ASSETS_DIR, `stack-${theme}.svg`), renderStackSvg(theme), 'utf8');
    fs.writeFileSync(path.join(ASSETS_DIR, `footer-${theme}.svg`), renderFooterSvg(theme), 'utf8');
  }

  console.log(`Generated 8 SVGs for @${USERNAME} (${stats.totalStars} stars, ${stats.totalForks} forks, ${stats.totalContributions} contribs, ${stats.publicRepos} public repos).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
