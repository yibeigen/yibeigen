#!/usr/bin/env node
/**
 * Pure-Chinese Swiss Editorial & Tactile Profile Generator for 艺杯羹 (yibeigen)
 * Visual tokens aligned 1:1 with yibeigen.cn:
 *   Light: Archival Paper #F7F6F2 / White #FFFFFF / Charcoal #18191C / Vermilion #E84800
 *   Dark:  Deep Slate #12151A / Surface #1A1E25 / Ivory #F2F0EA / Vermilion #FF550D
 * Strict pure-Chinese UI copy (only repo slugs, domains & proper tech names stay Latin).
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

const FONT_DISPLAY = `'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', 'Noto Sans SC', sans-serif`;
const FONT_SANS = `'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', 'Noto Sans SC', sans-serif`;
const FONT_SERIF = `'Songti SC', 'Noto Serif SC', 'STSong', 'SimSun', Georgia, serif`;
const FONT_MONO = `'IBM Plex Mono', 'JetBrains Mono', 'Cascadia Mono', 'SFMono-Regular', Consolas, monospace`;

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
        'User-Agent': 'yibeigen-profile-generator',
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
  const top5 = sortedLangs.slice(0, 5);
  const restBytes = sortedLangs.slice(5).reduce((s, l) => s + l.size, 0);
  const languages = top5.map((l) => ({
    name: l.name,
    color: l.color,
    pct: (l.size / totalBytes) * 100,
  }));
  if (restBytes > 0) {
    languages.push({ name: '其他', color: '#878C96', pct: (restBytes / totalBytes) * 100 });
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
 * 1. HERO (960 x 284) — 纯中文，温暖纸面 + 朱红信号点 + 清晰数据栏
 * ==========================================================================*/
function renderHeroSvg(themeName, stats) {
  const t = THEMES[themeName];
  const W = 960;
  const H = 284;
  const splitX = 628;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="艺杯羹 — 超出代码之外，不在框架之中">
  <defs>
    <clipPath id="heroClip-${themeName}">
      <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="4"/>
    </clipPath>
  </defs>

  <g clip-path="url(#heroClip-${themeName})">
    <rect width="${W}" height="${H}" fill="${t.canvas}"/>

    <!-- Top Band -->
    <rect x="0" y="0" width="${W}" height="38" fill="${t.surface1}"/>
    <line x1="0" y1="38" x2="${W}" y2="38" stroke="${t.hairline}" stroke-width="1"/>
    <rect x="28" y="15" width="8" height="8" fill="${t.signal}"/>
    <text x="44" y="23.5" font-family="${FONT_SANS}" font-size="12" font-weight="700" letter-spacing="1" fill="${t.inkPrimary}">艺杯羹</text>
    <text x="96" y="23" font-family="${FONT_SANS}" font-size="11.5" fill="${t.inkMuted}">个人开源主页</text>
    <text x="932" y="23" text-anchor="end" font-family="${FONT_SANS}" font-size="11" fill="${t.inkMuted}">中国  ·  yibeigen.cn  ·  数据更新于 ${esc(stats.syncedDate)}</text>

    <!-- Main Vertical Spine -->
    <line x1="${splitX}" y1="38" x2="${splitX}" y2="${H}" stroke="${t.borderStrong}" stroke-width="1"/>

    <!-- LEFT: Pure Editorial Identity -->
    <text x="36" y="116" font-family="${FONT_DISPLAY}" font-size="56" font-weight="900" letter-spacing="4" fill="${t.inkPrimary}">艺杯羹</text>
    <rect x="232" y="102" width="12" height="12" fill="${t.signal}"/>

    <!-- Vermilion Accent Rule + Manifesto -->
    <rect x="38" y="142" width="3.5" height="50" fill="${t.signal}"/>
    <text x="54" y="164" font-family="${FONT_SERIF}" font-size="21" font-weight="700" letter-spacing="1.4" fill="${t.inkPrimary}">超出代码之外，不在框架之中</text>
    <text x="54" y="189" font-family="${FONT_SANS}" font-size="13" fill="${t.inkSecondary}">专注 AI 实战开发、全栈工程与开源工具，把复杂技术拆成随手能用的作品。</text>

    <!-- Subtle Rule + Clean Chinese Credentials (explicit x positioning for bulletproof cross-browser spacing) -->
    <line x1="36" y1="216" x2="594" y2="216" stroke="${t.hairline}" stroke-width="1"/>
    <text x="36" y="241" font-family="${FONT_SANS}" font-size="12.5" font-weight="600" fill="${t.inkBody}">阿里云专家博主</text>
    <circle cx="136" cy="236.5" r="1.7" fill="${t.crosshair}"/>
    <text x="148" y="241" font-family="${FONT_SANS}" font-size="12.5" font-weight="600" fill="${t.inkBody}">AI Agent 赛道国一队长</text>
    <circle cx="305" cy="236.5" r="1.7" fill="${t.crosshair}"/>
    <text x="317" y="241" font-family="${FONT_SANS}" font-size="12.5" font-weight="600" fill="${t.inkBody}">中国软件杯国三队长</text>

    <text x="36" y="264" font-family="${FONT_SANS}" font-size="12" fill="${t.inkSecondary}">CSDN 4,000+ 粉丝博主</text>
    <circle cx="184" cy="259.5" r="1.6" fill="${t.crosshair}"/>
    <text x="197" y="264" font-family="${FONT_SANS}" font-size="12" fill="${t.inkSecondary}">同名公众号「艺杯羹」</text>
    <circle cx="332" cy="259.5" r="1.6" fill="${t.crosshair}"/>
    <text x="345" y="264" font-family="${FONT_SANS}" font-size="12" fill="${t.inkSecondary}">持续写作与开源</text>

    <!-- RIGHT: Clean 2x2 Counters + Focus List -->
    <rect x="${splitX + 1}" y="39" width="${W - splitX - 1}" height="${H - 39}" fill="${t.surface1}"/>
    <line x1="${splitX}" y1="118" x2="${W}" y2="118" stroke="${t.hairline}" stroke-width="1"/>
    <line x1="${splitX}" y1="198" x2="${W}" y2="198" stroke="${t.hairline}" stroke-width="1"/>
    <line x1="794" y1="38" x2="794" y2="198" stroke="${t.hairline}" stroke-width="1"/>

    <text x="654" y="62" font-family="${FONT_SANS}" font-size="11.5" font-weight="500" fill="${t.inkMuted}">获星总数</text>
    <text x="654" y="102" font-family="${FONT_MONO}" font-size="34" font-weight="700" letter-spacing="-1" fill="${t.signal}">${stats.totalStars}</text>

    <text x="818" y="62" font-family="${FONT_SANS}" font-size="11.5" font-weight="500" fill="${t.inkMuted}">派生总数</text>
    <text x="818" y="102" font-family="${FONT_MONO}" font-size="34" font-weight="700" letter-spacing="-1" fill="${t.inkPrimary}">${stats.totalForks}</text>

    <text x="654" y="142" font-family="${FONT_SANS}" font-size="11.5" font-weight="500" fill="${t.inkMuted}">近一年贡献</text>
    <text x="654" y="182" font-family="${FONT_MONO}" font-size="34" font-weight="700" letter-spacing="-1" fill="${t.inkPrimary}">${stats.totalContributions}</text>

    <text x="818" y="142" font-family="${FONT_SANS}" font-size="11.5" font-weight="500" fill="${t.inkMuted}">公开仓库</text>
    <text x="818" y="182" font-family="${FONT_MONO}" font-size="34" font-weight="700" letter-spacing="-1" fill="${t.inkPrimary}">${stats.publicRepos}</text>

    <text x="654" y="222" font-family="${FONT_SANS}" font-size="11" font-weight="700" fill="${t.inkMuted}">近期方向</text>
    <text x="654" y="244" font-family="${FONT_SANS}" font-size="12" fill="${t.inkBody}">智能体工具<tspan fill="${t.crosshair}">  ·  </tspan>内容归档<tspan fill="${t.crosshair}">  ·  </tspan>本地效率软件</text>
    <text x="654" y="264" font-family="${FONT_SANS}" font-size="11.5" fill="${t.inkSecondary}">连续活跃最长 ${stats.longestStreak} 天 · 累计活跃 ${stats.activeDays} 天</text>

    ${crosshair(splitX, 38, t.crosshair, 4.5)}
    ${crosshair(splitX, 118, t.crosshair, 4)}
    ${crosshair(splitX, 198, t.crosshair, 4)}
    ${crosshair(794, 118, t.crosshair, 4)}
  </g>

  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="4" fill="none" stroke="${t.borderStrong}" stroke-width="1"/>
</svg>`;
}

/* ============================================================================
 * 2. TACTILE KEYCAP BUTTONS (4 x 228x54) — 图标替代编号，极简干净
 * ==========================================================================*/
function renderKeycapSvg(themeName, btn) {
  const t = THEMES[themeName];
  const W = 228;
  const H = 54;
  const isSignal = btn.primary;

  const faceFill = isSignal ? t.signal : t.surface3;
  const strokeCol = isSignal ? t.signalBorder : t.borderStrong;
  const stemCol = isSignal ? t.signalDepth : t.keycapStem;
  const bevelCol = isSignal ? 'rgba(255,255,255,0.34)' : t.keycapBevel;
  const titleCol = isSignal ? '#FFFFFF' : t.inkPrimary;
  const subCol = isSignal ? 'rgba(255,255,255,0.85)' : t.inkMuted;
  const iconBg = isSignal ? 'rgba(0,0,0,0.16)' : t.surface2;
  const iconCol = isSignal ? '#FFFFFF' : t.inkBody;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(btn.label)}">
  <rect x="1" y="4.5" width="${W - 2}" height="${H - 5.5}" rx="4" fill="${stemCol}"/>
  <rect x="1" y="1" width="${W - 2}" height="${H - 5.5}" rx="4" fill="${faceFill}" stroke="${strokeCol}" stroke-width="1"/>
  <line x1="6" y1="2.2" x2="${W - 6}" y2="2.2" stroke="${bevelCol}" stroke-width="1"/>

  <rect x="12" y="11" width="30" height="28" rx="3.5" fill="${iconBg}"/>
  <g transform="translate(19, 17)" color="${iconCol}">${btn.iconSvg}</g>

  <text x="52" y="23.5" font-family="${FONT_SANS}" font-size="13" font-weight="700" fill="${titleCol}">${esc(btn.label)}</text>
  <text x="52" y="39" font-family="${FONT_SANS}" font-size="10.5" fill="${subCol}">${esc(btn.sub)}</text>
  <text x="${W - 14}" y="29" text-anchor="end" font-family="${FONT_MONO}" font-size="12.5" font-weight="600" fill="${isSignal ? '#FFFFFF' : t.signal}">→</text>
</svg>`;
}

/* ============================================================================
 * 3. PURE-CHINESE SECTION HEADER (960 x 36) — 零英文装饰
 * ==========================================================================*/
function renderSectionHeaderSvg(themeName, sec) {
  const t = THEMES[themeName];
  const W = 960;
  const H = 36;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(sec.title)}">
  <rect x="0" y="9" width="7" height="7" fill="${t.signal}"/>
  <text x="16" y="18.5" font-family="${FONT_DISPLAY}" font-size="16" font-weight="800" letter-spacing="0.5" fill="${t.inkPrimary}">${esc(sec.title)}</text>
  <text x="${W}" y="18" text-anchor="end" font-family="${FONT_SANS}" font-size="11.5" fill="${t.inkMuted}">${esc(sec.rightMeta)}</text>
  <line x1="0" y1="30" x2="${W}" y2="30" stroke="${t.borderStrong}" stroke-width="1"/>
  <rect x="0" y="29" width="48" height="2" fill="${t.signal}"/>
</svg>`;
}

/* ============================================================================
 * 4. FLAGSHIP PROJECT CARDS (6 x 470x148) — 2列×3行
 * ==========================================================================*/
function renderProjectCardSvg(themeName, proj, liveRepo) {
  const t = THEMES[themeName];
  const W = 470;
  const H = 148;
  const stars = liveRepo ? liveRepo.stargazerCount : proj.fallbackStars;
  const forks = liveRepo ? liveRepo.forkCount : proj.fallbackForks;

  const langW = estimateTextWidth(proj.lang, 10.5, true);
  const starTxt = `★ ${stars}`;
  const starBoxW = estimateTextWidth(starTxt, 11, true) + 18;
  const starBoxX = W - 18 - starBoxW;

  const catW = estimateTextWidth(proj.category, 10.5, false) + 14;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(proj.repo)}">
  <rect x="1" y="3.5" width="${W - 2}" height="${H - 4.5}" rx="3.5" fill="${t.cardShadow}"/>
  <rect x="1" y="1" width="${W - 2}" height="${H - 4.5}" rx="3.5" fill="${t.surface1}" stroke="${t.borderStrong}" stroke-width="1"/>
  <rect x="1.5" y="1.5" width="3.5" height="${H - 5.5}" fill="${proj.highlight ? t.signal : t.borderStrong}"/>

  <!-- Category Pill (Pure Chinese) + Live Star Badge -->
  <rect x="20" y="14" width="${catW}" height="20" rx="2.5" fill="${proj.highlight ? t.signalSoft : t.surface2}"/>
  <text x="${20 + catW / 2}" y="27.5" text-anchor="middle" font-family="${FONT_SANS}" font-size="10.5" font-weight="600" fill="${proj.highlight ? t.signal : t.inkSecondary}">${esc(proj.category)}</text>

  <rect x="${starBoxX}" y="14" width="${starBoxW}" height="21" rx="2.5" fill="${t.surface2}" stroke="${t.hairline}" stroke-width="1"/>
  <text x="${starBoxX + starBoxW / 2}" y="28" text-anchor="middle" font-family="${FONT_MONO}" font-size="10.8" font-weight="700" fill="${proj.highlight ? t.signal : t.inkPrimary}">${esc(starTxt)}</text>

  <!-- Repo Title + Honest Chinese Description -->
  <text x="20" y="61" font-family="${FONT_DISPLAY}" font-size="18.5" font-weight="800" fill="${t.inkPrimary}">${esc(proj.repo)}</text>
  <text x="20" y="85" font-family="${FONT_SANS}" font-size="12.5" font-weight="500" fill="${t.inkBody}">${esc(proj.line1)}</text>
  <text x="20" y="103" font-family="${FONT_SANS}" font-size="11.5" fill="${t.inkSecondary}">${esc(proj.line2)}</text>

  <!-- Footer Rail -->
  <line x1="20" y1="116" x2="${W - 18}" y2="116" stroke="${t.hairline}" stroke-width="1"/>
  <rect x="20" y="126.5" width="7" height="7" fill="${proj.langColor}"/>
  <text x="33" y="134" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" fill="${t.inkPrimary}">${esc(proj.lang)}</text>
  ${forks > 0 ? `<text x="${33 + langW + 12}" y="134" font-family="${FONT_SANS}" font-size="10.8" fill="${t.inkMuted}">${forks} 次派生</text>` : ''}
  <text x="${W - 18}" y="134" text-anchor="end" font-family="${FONT_SANS}" font-size="11" font-weight="600" fill="${t.signal}">查看仓库 →</text>
</svg>`;
}

/* ============================================================================
 * 5. COMPACT OTHER PROJECTS CARDS (6 x 312x98) — 3列×2行，替代凌乱引用块！
 * ==========================================================================*/
function renderCompactCardSvg(themeName, proj, liveRepo) {
  const t = THEMES[themeName];
  const W = 312;
  const H = 98;
  const stars = liveRepo ? liveRepo.stargazerCount : proj.fallbackStars;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(proj.repo)}">
  <rect x="1" y="3" width="${W - 2}" height="${H - 4}" rx="3.5" fill="${t.cardShadow}"/>
  <rect x="1" y="1" width="${W - 2}" height="${H - 4}" rx="3.5" fill="${t.surface1}" stroke="${t.borderStrong}" stroke-width="1"/>

  <text x="16" y="25" font-family="${FONT_SANS}" font-size="10.5" font-weight="600" fill="${t.signal}">${esc(proj.category)}</text>
  <text x="${W - 16}" y="25" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" fill="${t.inkSecondary}">★ ${stars}</text>

  <text x="16" y="51" font-family="${FONT_DISPLAY}" font-size="14.5" font-weight="800" fill="${t.inkPrimary}">${esc(proj.repo)}</text>
  <text x="16" y="74" font-family="${FONT_SANS}" font-size="11.8" fill="${t.inkSecondary}">${esc(proj.desc)}</text>
  <text x="${W - 16}" y="74" text-anchor="end" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="${t.signal}">→</text>
</svg>`;
}

/* ============================================================================
 * 6. TELEMETRY & STACK PANEL (960 x 264) — 100% 纯中文标签
 * ==========================================================================*/
function renderTelemetrySvg(themeName, stats) {
  const t = THEMES[themeName];
  const W = 960;
  const H = 264;
  const splitX = 588;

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

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="近 52 周提交活跃度与代码语言分布">
  <defs>
    <clipPath id="teleClip-${themeName}">
      <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="4"/>
    </clipPath>
  </defs>

  <g clip-path="url(#teleClip-${themeName})">
    <rect width="${W}" height="${H}" fill="${t.surface1}"/>
    <line x1="${splitX}" y1="0" x2="${splitX}" y2="216" stroke="${t.borderStrong}" stroke-width="1"/>

    <!-- LEFT: 52-Week Activity -->
    <text x="28" y="31" font-family="${FONT_SANS}" font-size="12" font-weight="700" fill="${t.inkPrimary}">近 52 周提交活跃度</text>
    <text x="560" y="31" text-anchor="end" font-family="${FONT_SANS}" font-size="11" fill="${t.inkSecondary}">共 ${stats.totalContributions} 次贡献 · 活跃 ${stats.activeDays} 天 · 高峰以朱红标注</text>
    <line x1="28" y1="42" x2="560" y2="42" stroke="${t.hairline}" stroke-width="1"/>

    <line x1="${chartX}" y1="${baseY - maxBarH}" x2="${chartX + chartW}" y2="${baseY - maxBarH}" stroke="${t.hairline}" stroke-width="1" stroke-dasharray="2 4"/>
    <line x1="${chartX}" y1="${baseY - maxBarH / 2}" x2="${chartX + chartW}" y2="${baseY - maxBarH / 2}" stroke="${t.hairline}" stroke-width="1" stroke-dasharray="2 4"/>

    ${barsSvg}
    <line x1="${chartX}" y1="${baseY + 2}" x2="${chartX + chartW}" y2="${baseY + 2}" stroke="${t.borderStrong}" stroke-width="1"/>

    <text x="${chartX}" y="199" font-family="${FONT_SANS}" font-size="10.5" fill="${t.inkMuted}">一年前</text>
    <text x="${chartX + chartW / 2}" y="199" text-anchor="middle" font-family="${FONT_SANS}" font-size="10.5" fill="${t.inkMuted}">半年前</text>
    <text x="${chartX + chartW}" y="199" text-anchor="end" font-family="${FONT_SANS}" font-size="10.5" font-weight="600" fill="${t.signal}">今天（${esc(stats.syncedDate)}）</text>

    <!-- RIGHT: Language Spectrum -->
    <text x="616" y="31" font-family="${FONT_SANS}" font-size="12" font-weight="700" fill="${t.inkPrimary}">代码语言分布</text>
    <text x="932" y="31" text-anchor="end" font-family="${FONT_SANS}" font-size="11" fill="${t.inkMuted}">按公开仓库统计</text>
    <line x1="616" y1="42" x2="932" y2="42" stroke="${t.hairline}" stroke-width="1"/>

    <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" fill="${t.surface2}"/>
    ${segs}
    ${rulerTicks}
    ${langRows}

    <!-- Bottom Stack Rail -->
    <rect x="0" y="216" width="${W}" height="48" fill="${t.canvas}"/>
    <line x1="0" y1="216" x2="${W}" y2="216" stroke="${t.borderStrong}" stroke-width="1"/>
    <rect x="28" y="236.5" width="7" height="7" fill="${t.signal}"/>
    <text x="44" y="244.5" font-family="${FONT_SANS}" font-size="12" font-weight="700" fill="${t.inkPrimary}">常用技术</text>
    <line x1="108" y1="229" x2="108" y2="251" stroke="${t.borderStrong}" stroke-width="1"/>
    <text x="126" y="244.5" font-family="${FONT_MONO}" font-size="11" fill="${t.inkBody}">Python · Rust · TypeScript · Java · React · Vue · Astro · Node.js · Docker · Linux · Cloudflare</text>

    ${crosshair(splitX, 216, t.crosshair, 5)}
  </g>

  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="4" fill="none" stroke="${t.borderStrong}" stroke-width="1"/>
</svg>`;
}

/* ============================================================================
 * 7. PURE-CHINESE COLOPHON FOOTER (960 x 48)
 * ==========================================================================*/
function renderColophonSvg(themeName, stats) {
  const t = THEMES[themeName];
  const W = 960;
  const H = 48;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="艺杯羹">
  <line x1="0" y1="6" x2="${W}" y2="6" stroke="${t.borderStrong}" stroke-width="1"/>
  <rect x="0" y="5" width="40" height="2" fill="${t.signal}"/>
  <text x="0" y="32" font-family="${FONT_SERIF}" font-size="13.5" font-weight="700" letter-spacing="0.8" fill="${t.inkPrimary}">艺杯羹  ·  超出代码之外，不在框架之中</text>
  <text x="${W}" y="32" text-anchor="end" font-family="${FONT_SANS}" font-size="11.5" fill="${t.inkMuted}">个人站 yibeigen.cn  ·  公众号「艺杯羹」  ·  更新于 ${esc(stats.syncedDate)}</text>
</svg>`;
}

const KEYCAP_BUTTONS = [
  {
    id: 'site',
    label: '个人网站',
    sub: 'yibeigen.cn',
    primary: true,
    iconSvg:
      '<circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2 8h12M8 1.8c1.9 2 1.9 10.4 0 12.4M8 1.8c-1.9 2-1.9 10.4 0 12.4" fill="none" stroke="currentColor" stroke-width="1.2"/>',
  },
  {
    id: 'csdn',
    label: 'CSDN 博客',
    sub: '4,000+ 粉丝',
    primary: false,
    iconSvg:
      '<path d="M3 2.5h10v11H3zM5.5 6h5M5.5 9h3.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  {
    id: 'wechat',
    label: '公众号',
    sub: '艺杯羹',
    primary: false,
    iconSvg:
      '<path d="M2 7.5C2 4.6 4.7 2.5 8 2.5s6 2.1 6 5-2.7 5-6 5c-.7 0-1.4-.1-2-.3L3 13.5l.8-2.2C2.7 10.3 2 9 2 7.5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
  },
  {
    id: 'email',
    label: '联系邮箱',
    sub: '3057454077@qq.com',
    primary: false,
    iconSvg:
      '<rect x="2" y="3.5" width="12" height="9" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2.4 4.4L8 8.4l5.6-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  },
];

const SECTIONS = [
  { id: 'works', title: '精选开源作品', rightMeta: '点击卡片直达仓库' },
  { id: 'more', title: '其他开源与工具', rightMeta: '共 6 个项目' },
  { id: 'telemetry', title: '活跃记录与技术分布', rightMeta: '每日自动更新' },
];

const FLAGSHIP_PROJECTS = [
  {
    repo: 'wechat-article-exporter',
    category: '知识提纯',
    line1: '全网博文批量下载与知识提纯器',
    line2: '公众号、知乎、微博、CSDN、掘金导出 MD / PDF / Word',
    lang: 'Python',
    langColor: '#3572A5',
    highlight: true,
    fallbackStars: 73,
    fallbackForks: 9,
  },
  {
    repo: 'WeChat-Publisher',
    category: '数字出版',
    line1: '微信公众号全量批量归档与数字出版神器',
    line2: '智能滤广告，导出带书签矢量 PDF、Markdown 与 EPUB',
    lang: 'Python',
    langColor: '#3572A5',
    highlight: true,
    fallbackStars: 49,
    fallbackForks: 11,
  },
  {
    repo: 'PipTeleprompter',
    category: '创作效率',
    line1: '智能语音跟读画中画悬浮提词器',
    line2: '语音自动滚动与镜像模式，纯本地安全运行，适合录课直播',
    lang: 'JavaScript',
    langColor: '#D4A72C',
    highlight: false,
    fallbackStars: 9,
    fallbackForks: 1,
  },
  {
    repo: 'BiliVault',
    category: '视频知识库',
    line1: 'B 站主页与合集一键转为图文知识库',
    line2: '自动抽取章节截图、本地语音转写并直连 Obsidian 笔记',
    lang: 'Python',
    langColor: '#3572A5',
    highlight: false,
    fallbackStars: 2,
    fallbackForks: 1,
  },
  {
    repo: 'tokenburn',
    category: '用量看板',
    line1: '多款编程助手 Token 用量聚合看板',
    line2: '统一统计并可视化 16 款以上主流 AI 编程工具消耗记录',
    lang: 'JavaScript',
    langColor: '#D4A72C',
    highlight: false,
    fallbackStars: 3,
    fallbackForks: 0,
  },
  {
    repo: 'hellogate',
    category: '系统安全',
    line1: '非侵入式 Windows 生物识别应用锁',
    line2: '原生单文件约 900KB，启动前验证身份，零依赖不联网',
    lang: 'Rust',
    langColor: '#CE7848',
    highlight: false,
    fallbackStars: 2,
    fallbackForks: 0,
  },
];

const MORE_PROJECTS = [
  { repo: 'blogdistiller-mcp', category: '智能体服务', desc: '11 大平台文章抓取归档服务', fallbackStars: 2 },
  { repo: 'AI-Agent-Skill-Handbook', category: '实战指南', desc: '智能体技能架构与防膨胀手册', fallbackStars: 3 },
  { repo: 'Code-Slim', category: '工程规范', desc: '约束代码冗余与模块膨胀规范', fallbackStars: 4 },
  { repo: 'ai-task-troubleshooter', category: '排错工具', desc: '记录报错根因并沉淀避坑规则', fallbackStars: 3 },
  { repo: 'cyber-maze-3d', category: '三维实验', desc: '基于图论算法的动态活墙迷宫', fallbackStars: 2 },
  { repo: 'lianti-copy', category: '浏览器扩展', desc: '一键复制网页标题与格式链接', fallbackStars: 1 },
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

    for (const proj of MORE_PROJECTS) {
      const live = stats.repoMap.get(proj.repo);
      fs.writeFileSync(path.join(ASSETS_DIR, `more-${proj.repo}-${theme}.svg`), renderCompactCardSvg(theme, proj, live), 'utf8');
    }
  }

  const count = fs.readdirSync(ASSETS_DIR).length;
  console.log(`Generated ${count} pure-Chinese SVGs for @${USERNAME} (${stats.totalStars}★, ${stats.totalForks} forks, ${stats.totalContributions} contribs, ${stats.publicRepos} public repos).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
