#!/usr/bin/env node
/**
 * Minimal transparent 52-week contribution pulse ribbon generator for yibeigen (艺杯羹).
 * Zero boxes, zero borders, zero clutter — floats directly on GitHub Light / Dark pages.
 * Zero external dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(ROOT, 'assets');
const USERNAME = process.env.GITHUB_USERNAME || 'yibeigen';
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

const FONT_SANS = `'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', sans-serif`;

const THEMES = {
  light: {
    ink: '#2C2F36',
    muted: '#878C96',
    empty: '#E5E2D9',
    mid: '#5B5F69',
    peak: '#E06D3B', // Soft warm terracotta-amber matching the avatar lightbulb glow
    baseline: '#D6D2C8',
  },
  dark: {
    ink: '#E6EDF3',
    muted: '#8B949E',
    empty: '#21262D',
    mid: '#8B949E',
    peak: '#F0A259', // Cozy warm lamp glow matching the twilight cover
    baseline: '#30363D',
  },
};

async function fetchGitHubStats() {
  let json;
  if (process.env.STATS_JSON_PATH) {
    json = JSON.parse(fs.readFileSync(process.env.STATS_JSON_PATH, 'utf8'));
  } else {
    if (!TOKEN) throw new Error('Missing GITHUB_TOKEN or GH_TOKEN environment variable.');
    const query = `
      query($login: String!) {
        user(login: $login) {
          contributionsCollection {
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
            nodes {
              isPrivate
              stargazerCount
              forkCount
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
        'User-Agent': 'yibeigen-profile-pulse',
      },
      body: JSON.stringify({ query, variables: { login: USERNAME } }),
    });
    if (!res.ok) throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
    json = await res.json();
  }

  if (json.errors?.length) throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors)}`);
  const user = json.data.user;
  const repos = user.repositories.nodes.filter((r) => !r.isPrivate);
  const totalStars = repos.reduce((s, r) => s + r.stargazerCount, 0);
  const totalForks = repos.reduce((s, r) => s + r.forkCount, 0);
  const weeks = user.contributionsCollection.contributionCalendar.weeks;
  const weeklyCounts = weeks.map((w) =>
    w.contributionDays.reduce((s, d) => s + d.contributionCount, 0)
  );
  const activeDays = weeks
    .flatMap((w) => w.contributionDays)
    .filter((d) => d.contributionCount > 0).length;

  return {
    totalStars,
    totalForks,
    publicRepos: repos.length,
    totalContributions: user.contributionsCollection.contributionCalendar.totalContributions,
    activeDays,
    weeklyCounts,
    syncedDate: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
  };
}

function renderPulseSvg(themeName, stats) {
  const t = THEMES[themeName];
  const W = 880;
  const H = 96;
  const padX = 4;
  const plotW = W - padX * 2;
  const baseY = 66;
  const maxBarH = 34;

  const counts = stats.weeklyCounts.length > 0 ? stats.weeklyCounts : new Array(52).fill(0);
  const maxC = Math.max(...counts, 1);
  const step = plotW / counts.length;
  const bw = Math.max(4, step - 6);
  const peakCutoff = maxC * 0.62;

  const bars = counts
    .map((v, i) => {
      const x = padX + i * step + 3;
      const h = v === 0 ? 3 : Math.max(6, (v / maxC) * maxBarH);
      const fill = v === 0 ? t.empty : v >= peakCutoff ? t.peak : t.mid;
      const rx = Math.min(2.5, bw / 2);
      return `<rect x="${x.toFixed(1)}" y="${(baseY - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx.toFixed(1)}" fill="${fill}"/>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="近一年提交活跃记录">
  <text x="${padX}" y="18" font-family="${FONT_SANS}" font-size="12" font-weight="600" fill="${t.ink}">近一年活跃记录</text>
  <text x="${W - padX}" y="18" text-anchor="end" font-family="${FONT_SANS}" font-size="11.5" fill="${t.muted}">获星 ${stats.totalStars}  ·  派生 ${stats.totalForks}  ·  公开仓库 ${stats.publicRepos}  ·  贡献 ${stats.totalContributions} 次（活跃 ${stats.activeDays} 天）</text>
  ${bars}
  <line x1="${padX}" y1="${baseY + 4}" x2="${W - padX}" y2="${baseY + 4}" stroke="${t.baseline}" stroke-width="1"/>
  <text x="${padX}" y="86" font-family="${FONT_SANS}" font-size="10.5" fill="${t.muted}">一年前</text>
  <text x="${W / 2}" y="86" text-anchor="middle" font-family="${FONT_SANS}" font-size="10.5" fill="${t.muted}">半年前</text>
  <text x="${W - padX}" y="86" text-anchor="end" font-family="${FONT_SANS}" font-size="10.5" fill="${t.peak}">今天（${stats.syncedDate}）</text>
</svg>`;
}

async function main() {
  const stats = await fetchGitHubStats();
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  fs.writeFileSync(path.join(ASSETS_DIR, 'pulse-light.svg'), renderPulseSvg('light', stats), 'utf8');
  fs.writeFileSync(path.join(ASSETS_DIR, 'pulse-dark.svg'), renderPulseSvg('dark', stats), 'utf8');
  console.log(`Updated pulse-light.svg & pulse-dark.svg (${stats.totalStars}★, ${stats.totalContributions} contribs).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
