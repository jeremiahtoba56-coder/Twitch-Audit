// ============================================================================
// Twitch Audit Pro — single-file app
//
// Run with:  node app.js
// (requires Node 18+, nothing else — no npm install needed)
//
// This ONE file serves the web page AND talks to Twitch. Your credentials
// go in a separate ".env" file next to this one (see bottom of this file
// for the format) — never inside this file, never inside the HTML, because
// this file's server-side code never gets sent to the browser, but the
// HTML below literally does. That's the one line that can't move.
// ============================================================================

const http = require('http');
const fs = require('fs');
const path = require('path');

// ---- Load .env manually (no dependency needed) ----
function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return {};
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  const env = {};
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    env[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
  }
  return env;
}
const env = loadEnv();
const CLIENT_ID = process.env.TWITCH_CLIENT_ID || env.TWITCH_CLIENT_ID;
const CLIENT_SECRET = process.env.TWITCH_CLIENT_SECRET || env.TWITCH_CLIENT_SECRET;
const PORT = process.env.PORT || env.PORT || 8787;

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.warn('\n⚠️  No TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET found.');
  console.warn('   Create a ".env" file next to app.js — see the bottom of app.js for the format.\n');
}

// ---- Twitch app-access-token handling ----
let tokenCache = { token: null, expiresAt: 0 };
async function getAppAccessToken() {
  if (tokenCache.token && Date.now() < tokenCache.expiresAt - 60_000) return tokenCache.token;
  const params = new URLSearchParams({
    client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: 'client_credentials',
  });
  const res = await fetch(`https://id.twitch.tv/oauth2/token?${params}`, { method: 'POST' });
  if (!res.ok) throw new Error(`Token request failed: ${res.status} ${await res.text()}`);
  const data = await res.json();
  tokenCache = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return tokenCache.token;
}
async function twitchFetch(p) {
  const token = await getAppAccessToken();
  const res = await fetch(`https://api.twitch.tv/helix${p}`, {
    headers: { 'Client-Id': CLIENT_ID, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Twitch API error on ${p}: ${res.status} ${await res.text()}`);
  return res.json();
}

async function handleAnalyze(username, res) {
  try {
    if (!CLIENT_ID || !CLIENT_SECRET) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Missing credentials. Fill in the .env file next to app.js.' }));
    }
    const usersData = await twitchFetch(`/users?login=${encodeURIComponent(username)}`);
    const user = usersData.data && usersData.data[0];
    if (!user) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: `No Twitch user found for "${username}".` }));
    }
    const channelData = await twitchFetch(`/channels?broadcaster_id=${user.id}`);
    const channel = channelData.data && channelData.data[0];
    const streamData = await twitchFetch(`/streams?user_id=${user.id}`);
    const stream = streamData.data && streamData.data[0];

    const payload = {
      source: 'twitch-helix-live',
      identity: {
        id: user.id, login: user.login, displayName: user.display_name,
        broadcasterType: user.broadcaster_type || 'none', description: user.description,
        profileImageUrl: user.profile_image_url, offlineImageUrl: user.offline_image_url,
        createdAt: user.created_at,
      },
      channel: channel ? {
        broadcasterLanguage: channel.broadcaster_language, gameName: channel.game_name,
        title: channel.title, tags: channel.tags || [],
      } : null,
      live: stream ? {
        isLive: true, viewerCount: stream.viewer_count, startedAt: stream.started_at,
        title: stream.title, thumbnailUrl: stream.thumbnail_url,
      } : { isLive: false },
      followers: { available: false, reason: 'Requires user OAuth (moderator:read:followers scope).' },
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(payload));
  } catch (err) {
    console.error(err);
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Failed to fetch from Twitch.', detail: err.message }));
  }
}

// ---- The page itself (same UI as before, trimmed HTML shown; full file below) ----
const PAGE_PATH = path.join(__dirname, 'index.html');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/api/analyze') {
    const username = (url.searchParams.get('username') || '').trim().toLowerCase();
    if (!username) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'username query param is required' }));
    }
    return handleAnalyze(username, res);
  }

  if (url.pathname === '/' || url.pathname === '/index.html') {
    fs.readFile(PAGE_PATH, (err, data) => {
      if (err) {
        res.writeHead(500);
        return res.end('index.html not found next to app.js');
      }
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(data);
    });
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, () => {
  console.log(`\n✅ Twitch Audit Pro running at http://localhost:${PORT}\n`);
});

// ============================================================================
// .env file format (create this file next to app.js, name it exactly ".env"):
//
// TWITCH_CLIENT_ID=your_client_id_here
// TWITCH_CLIENT_SECRET=your_client_secret_here
//
// Get both from https://dev.twitch.tv/console/apps
// (Client Secret, not the access token — click "New Secret" if you don't
// have one yet)
// ============================================================================
