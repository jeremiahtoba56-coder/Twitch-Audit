# Twitch Audit Pro — run it (2 files, one command)

You have exactly 2 files: `app.js` and `index.html`. That's it. No npm
install, no build step, no framework config.

## Setup (one time)

1. Copy `.env.example` to a new file named exactly `.env` (same folder)
2. Open `.env`, paste in your real Client ID and Client Secret from
   https://dev.twitch.tv/console/apps

## Run

```
node app.js
```

Then open http://localhost:8787 in your browser. That's it — analyzing a
real Twitch username now pulls live data through `app.js`, which is the
only place your credentials are ever read.

## Why this is 2 files instead of 1

`app.js` runs on your machine/server and is never sent to anyone's browser
— that's where the credentials-reading code lives. `index.html` IS sent to
the browser, to every visitor, in full — anything written directly into it
is visible to anyone who right-clicks → View Source. That's not a Vercel
quirk or a config issue, it's just what a browser does with HTML. Keeping
them separate is the only way the API key stays private while the page
still works.

## Putting this online (later, once this works locally)

This same `app.js` can run on any Node host — Render, Railway, Fly.io, a
VPS, or Vercel if you want to revisit it once this baseline is proven
working. The credentials would move to that host's environment variable
settings instead of your local `.env` file, but nothing else changes.
