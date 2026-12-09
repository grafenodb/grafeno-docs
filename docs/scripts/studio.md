---
title: Grafeno Studio scripts
description: The scripts of Grafeno Studio's repository — the image's engine proxy (GRAFENO_URL), its test, the desktop app's package test, window test and icons, and the npm commands.
---

# Grafeno Studio scripts

Grafeno Studio's repository has two parts: `studio` (the web interface) and `desktop` (the desktop app that bundles it). These are the scripts they ship with.

## The Studio image: `40-grafeno-proxy.sh` {#the-studio-image-40-grafeno-proxysh}

The Studio's container image serves the web build on port 8080, as an unprivileged user. On every start, `studio/docker/40-grafeno-proxy.sh` reads one variable:

| `GRAFENO_URL` | What the image does |
| --- | --- |
| Not set | Serves only the Studio; `/v1` and `/health` answer 404. The Studio asks for the engine's address when it opens |
| `http://…` or `https://…` | Also passes `/v1` and `/health` to that engine, so the Studio and the engine share one address: the engine needs no `cors_origins` setting. Streams pass through unbuffered, with no size limit and an hour's read timeout |
| Anything else | The container stops: `GRAFENO_URL must start with http:// or https://` |

A trailing `/` is ignored. The start log says where the routes go: `grafeno-studio: /v1 and /health go to http://grafeno:7810`.

```bash
# The Studio alone: it asks for the engine's address
docker run -d -p 8080:8080 ghcr.io/grafenodb/grafeno-studio:0.7.1

# The Studio and an engine on one network, one address for the browser
docker network create grafeno
docker run -d --name grafeno --network grafeno -v grafeno-data:/data ghcr.io/grafenodb/grafeno:0.10.1
docker run -d --name studio --network grafeno -p 8080:8080 -e GRAFENO_URL=http://grafeno:7810 ghcr.io/grafenodb/grafeno-studio:0.7.1
docker exec grafeno grafeno config token --path /data/grafeno.toml
```

Open `http://localhost:8080` and give the token.

## The image's test: `studio/docker/test-image.sh`

```bash
docker build -f studio/docker/Dockerfile -t grafeno-studio:test studio
sh studio/docker/test-image.sh grafeno-studio:test
```

Checks that the image does not run as root; serves the Studio's page and falls back to it for any path; without `GRAFENO_URL`, passes nothing on; with it, sends the engine's routes there (a 502 in the test, since no engine answers); and stops on a bad `GRAFENO_URL`. It uses port 18080 and removes its containers. The Studio's CI and Release workflows run it.

## The desktop app beside the engine: `desktop/packaging/test-install.sh`

Installs the desktop app's package and the engine's side by side in clean containers and checks they stay independent: the desktop package brings no service and no engine; installing, upgrading and removing either leaves the other, and the engine's data, untouched.

```bash
docker build -f desktop/packaging/Dockerfile --output dist/desktop .
desktop/packaging/test-install.sh DESKTOP_DIST ENGINE_DIST [image ...]
```

| Argument | Meaning |
| --- | --- |
| `DESKTOP_DIST` | The folder with the desktop app's `.deb` and `.rpm` |
| `ENGINE_DIST` | The engine's Linux release files (its `dist/linux`) |
| `image ...` | Default `debian:12` (the `.deb`) and `fedora:42` (the `.rpm`) |

```bash
desktop/packaging/test-install.sh dist/desktop ../grafeno/dist/linux debian:12 fedora:42
```

Needs Docker. The Studio's Installers workflow runs it.

## The desktop window: `desktop/tests/ui_smoke.py`

Drives the real desktop window through WebDriver on a virtual display (Linux), with a temporary configuration and a real engine.

| Option or variable | Default | Meaning |
| --- | --- | --- |
| `--binary` | `target/debug/grafeno-desktop` | The desktop app to drive |
| `--artifacts` | `reports/desktop-e2e` | Where screenshots and logs go |
| `GRAFENO_BIN` | | The engine the app starts |

```bash
cd desktop
cargo build --locked
GRAFENO_BIN=/usr/bin/grafeno dbus-run-session -- xvfb-run -a -s "-screen 0 1600x1000x24" python3 tests/ui_smoke.py
```

The packages it needs (the WebDriver for the system's web view, a virtual display) are listed in `desktop/README.md`.

## The desktop icons: `desktop/scripts/icons.mjs`

Renders the desktop app's icons (PNG sizes, `.ico` and `.icns`) from Grafeno's mark, `studio/public/grafeno-mark.svg`, and keeps only the desktop sizes. Run it when the mark changes:

```bash
cd desktop
npm run icons
```

## npm commands

| Folder | Command | What it does |
| --- | --- | --- |
| `studio` | `npm run dev` | The Studio with live reload, for development |
| `studio` | `npm run build` | Type-checks and builds the web files into `studio/dist` |
| `studio` | `npm run typecheck` | Type-checks only |
| `studio` | `npm test` | The Studio's tests (`studio/tests/*.test.mjs`) |
| `studio` | `npm run preview` | Serves the built files |
| `desktop` | `npm run dev` | The desktop app in development |
| `desktop` | `npm run build` | The desktop app's installers |
| `desktop` | `npm run icons` | The icons above |

```bash
npm ci --prefix studio
npm test --prefix studio
npm run build --prefix studio
```
