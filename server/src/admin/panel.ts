// ÆON v5 — Admin panel: server-rendered HTML, zero client JS (LAW 11 —
// no string interpolation of untrusted data without escaping). Views:
// status, report queue with evidence links, ban actions, crash counts,
// server-rendered SVG charts (DoD #65, #14.5).

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Db } from '../persistence/db.js';
import type { Matchmaker } from '../matchmaker.js';
import type { BanRegistry } from '../anticheat/ban.js';
import { reportQueue } from '../persistence/moderation.js';
import { crashCounts } from '../persistence/crashes.js';
import { reviewReport, applyBan, removeBan } from '../moderation/review.js';
import { verifyAdminCookie, handleAdminLogin } from './auth.js';

/** HTML-escapes untrusted text (LAW 11: no raw interpolation into HTML). */
export function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Tiny server-rendered SVG bar chart. */
function svgBars(data: readonly { label: string; value: number }[]): string {
  const max = Math.max(1, ...data.map((d) => d.value));
  const barW = 40;
  const width = Math.max(80, data.length * (barW + 10));
  const bars = data
    .map((d, i) => {
      const h = Math.round((d.value / max) * 100);
      const x = i * (barW + 10);
      return (
        `<rect x="${x}" y="${110 - h}" width="${barW}" height="${h}" fill="#00D4D8"/>` +
        `<text x="${x + barW / 2}" y="125" font-size="9" text-anchor="middle" fill="#F8FAFC">${escapeHtml(d.label)}</text>` +
        `<text x="${x + barW / 2}" y="${104 - h}" font-size="9" text-anchor="middle" fill="#F8FAFC">${d.value}</text>`
      );
    })
    .join('');
  return `<svg width="${width}" height="130" style="background:#0A0B14">${bars}</svg>`;
}

function page(body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ÆON admin</title>
<style>body{font-family:system-ui;background:#0A0B14;color:#F8FAFC;margin:2rem;max-width:960px}
a{color:#00D4D8}table{border-collapse:collapse;width:100%}td,th{border:1px solid #333;padding:6px;font-size:13px}
form{display:inline}button{background:#00D4D8;color:#000;border:0;padding:6px 10px;cursor:pointer}
input{background:#111;color:#F8FAFC;border:1px solid #333;padding:6px}</style></head><body>${body}</body></html>`;
}

export function handleAdmin(
  db: Db,
  matchmaker: Matchmaker,
  bans: BanRegistry,
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): void {
  if (url.pathname === '/admin/login' && req.method === 'POST') {
    handleAdminLogin(req, res);
    return;
  }
  if (!verifyAdminCookie(req)) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(
      page(
        `<h1>ÆON admin</h1><form method="post" action="/admin/login">
         <label>Admin secret <input type="password" name="secret" autocomplete="current-password"></label>
         <button type="submit">Login</button></form>`,
      ),
    );
    return;
  }

  if (req.method === 'POST') {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const form = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
      if (url.pathname === '/admin/report') {
        const id = Number(form.get('id'));
        const outcome = form.get('outcome');
        if (
          Number.isInteger(id) &&
          (outcome === 'dismissed' || outcome === 'warned' || outcome === 'banned')
        ) {
          reviewReport(db, id, outcome);
        }
      } else if (url.pathname === '/admin/ban') {
        const token = form.get('token') ?? '';
        const kind = form.get('kind');
        if (token && (kind === 'shadow' || kind === 'hard')) {
          applyBan(db, bans, token, kind, form.get('reason') ?? 'admin', []);
        }
      } else if (url.pathname === '/admin/unban') {
        const token = form.get('token') ?? '';
        if (token) removeBan(db, bans, token);
      }
      res.writeHead(303, { location: '/admin' });
      res.end();
    });
    req.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(400);
        res.end();
      }
    });
    return;
  }

  const reports = reportQueue(db, 50);
  const crashes = crashCounts(db, new Date(Date.now() - 86_400_000).toISOString());
  const reportRows = reports
    .map(
      (r) =>
        `<tr><td>${r.id}</td><td>${escapeHtml(r.reportedToken)}</td><td>${escapeHtml(
          r.reporterToken,
        )}</td><td>${r.reasonCode}</td><td>${
          r.matchId ? `<a href="/replay/${escapeHtml(r.matchId)}">replay</a>` : '-'
        }</td><td>
        <form method="post" action="/admin/report"><input type="hidden" name="id" value="${r.id}">
        <button name="outcome" value="dismissed">Dismiss</button>
        <button name="outcome" value="warned">Warn</button>
        <button name="outcome" value="banned">Ban</button></form></td></tr>`,
    )
    .join('');
  const banRows = bans
    .all()
    .map(
      (b) =>
        `<tr><td>${escapeHtml(b.guestToken)}</td><td>${b.kind}</td><td>${escapeHtml(b.reason)}</td>
        <td><form method="post" action="/admin/unban"><input type="hidden" name="token" value="${escapeHtml(
          b.guestToken,
        )}"><button>Lift</button></form></td></tr>`,
    )
    .join('');

  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(
    page(`
    <h1>ÆON admin</h1>
    <p>Rooms: ${matchmaker.activeRooms} · Players: ${matchmaker.activePlayers} · Uptime: ${Math.round(process.uptime())}s</p>
    <h2>Crashes (24h)</h2>${svgBars(crashes.map((c) => ({ label: c.kind.slice(0, 8), value: c.count })))}
    <h2>Report queue</h2>
    <table><tr><th>#</th><th>Reported</th><th>Reporter</th><th>Reason</th><th>Evidence</th><th>Action</th></tr>${reportRows || '<tr><td colspan="6">empty</td></tr>'}</table>
    <h2>Bans</h2>
    <table><tr><th>Token</th><th>Kind</th><th>Reason</th><th></th></tr>${banRows || '<tr><td colspan="4">none</td></tr>'}</table>
    <h2>Manual ban</h2>
    <form method="post" action="/admin/ban"><input name="token" placeholder="guest token">
    <select name="kind"><option value="shadow">shadow</option><option value="hard">hard</option></select>
    <input name="reason" placeholder="reason"><button>Apply</button></form>
  `),
  );
}
