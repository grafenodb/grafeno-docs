---
title: Scripts de Grafeno Studio
description: Los scripts del repositorio de Grafeno Studio — el proxy del motor en la imagen (GRAFENO_URL), su prueba, la prueba de paquetes, de ventana e íconos de la app de escritorio, y los comandos de npm.
---

# Scripts de Grafeno Studio

El repositorio de Grafeno Studio tiene dos partes: `studio` (la interfaz web) y `desktop` (la app de escritorio que la incluye). Estos son los scripts que trae.

## La imagen del Studio: `40-grafeno-proxy.sh` {#the-studio-image-40-grafeno-proxysh}

La imagen de contenedor del Studio sirve la versión web en el puerto 8080, como un usuario sin privilegios. En cada arranque, `studio/docker/40-grafeno-proxy.sh` lee una variable:

| `GRAFENO_URL` | Qué hace la imagen |
| --- | --- |
| Sin definir | Sirve solo el Studio; `/v1` y `/health` responden 404. El Studio pide la dirección del motor al abrirse |
| `http://…` o `https://…` | Además pasa `/v1` y `/health` a ese motor, así el Studio y el motor comparten una dirección: el motor no necesita el ajuste `cors_origins`. Los flujos pasan sin búfer, sin límite de tamaño y con una hora de espera de lectura |
| Cualquier otra cosa | El contenedor se detiene: `GRAFENO_URL must start with http:// or https://` |

Una `/` final se ignora. El registro de arranque dice a dónde van las rutas: `grafeno-studio: /v1 and /health go to http://grafeno:7810`.

```bash
# Solo el Studio: pide la dirección del motor
docker run -d -p 8080:8080 ghcr.io/grafenodb/grafeno-studio:0.6.0

# El Studio y un motor en una red, una sola dirección para el navegador
docker network create grafeno
docker run -d --name grafeno --network grafeno -v grafeno-data:/data ghcr.io/grafenodb/grafeno:0.7.1
docker run -d --name studio --network grafeno -p 8080:8080 -e GRAFENO_URL=http://grafeno:7810 ghcr.io/grafenodb/grafeno-studio:0.6.0
docker exec grafeno grafeno config token --path /data/grafeno.toml
```

Abre `http://localhost:8080` y da el token.

## La prueba de la imagen: `studio/docker/test-image.sh`

```bash
docker build -f studio/docker/Dockerfile -t grafeno-studio:test studio
sh studio/docker/test-image.sh grafeno-studio:test
```

Comprueba que la imagen no corre como root; sirve la página del Studio y vuelve a ella para cualquier ruta; sin `GRAFENO_URL` no pasa nada; con ella, envía allí las rutas del motor (un 502 en la prueba, porque no responde ningún motor); y se detiene con una `GRAFENO_URL` inválida. Usa el puerto 18080 y quita sus contenedores. Los flujos CI y Release del Studio la ejecutan.

## La app de escritorio junto al motor: `desktop/packaging/test-install.sh`

Instala el paquete de la app de escritorio y el del motor uno junto al otro en contenedores limpios y comprueba que son independientes: el paquete de escritorio no trae servicio ni motor; instalar, actualizar y quitar cualquiera de los dos deja intactos el otro y los datos del motor.

```bash
docker build -f desktop/packaging/Dockerfile --output dist/desktop .
desktop/packaging/test-install.sh DESKTOP_DIST ENGINE_DIST [imagen ...]
```

| Argumento | Significado |
| --- | --- |
| `DESKTOP_DIST` | La carpeta con el `.deb` y el `.rpm` de la app de escritorio |
| `ENGINE_DIST` | Los archivos de Linux del motor (su `dist/linux`) |
| `imagen ...` | Por defecto `debian:12` (el `.deb`) y `fedora:42` (el `.rpm`) |

```bash
desktop/packaging/test-install.sh dist/desktop ../grafeno/dist/linux debian:12 fedora:42
```

Necesita Docker. El flujo Installers del Studio lo ejecuta.

## La ventana de escritorio: `desktop/tests/ui_smoke.py`

Maneja la ventana real de escritorio mediante WebDriver en una pantalla virtual (Linux), con una configuración temporal y un motor real.

| Opción o variable | Predeterminado | Significado |
| --- | --- | --- |
| `--binary` | `target/debug/grafeno-desktop` | La app de escritorio a manejar |
| `--artifacts` | `reports/desktop-e2e` | Dónde van capturas y registros |
| `GRAFENO_BIN` | | El motor que arranca la app |

```bash
cd desktop
cargo build --locked
GRAFENO_BIN=/usr/bin/grafeno dbus-run-session -- xvfb-run -a -s "-screen 0 1600x1000x24" python3 tests/ui_smoke.py
```

Los paquetes que necesita (el WebDriver de la vista web del sistema, una pantalla virtual) están en `desktop/README.md`.

## Los íconos de escritorio: `desktop/scripts/icons.mjs`

Dibuja los íconos de la app de escritorio (tamaños PNG, `.ico` e `.icns`) a partir de la marca de Grafeno, `studio/public/grafeno-mark.svg`, y conserva solo los tamaños de escritorio. Ejecútalo cuando cambie la marca:

```bash
cd desktop
npm run icons
```

## Comandos de npm

| Carpeta | Comando | Qué hace |
| --- | --- | --- |
| `studio` | `npm run dev` | El Studio con recarga en vivo, para desarrollar |
| `studio` | `npm run build` | Revisa tipos y construye los archivos web en `studio/dist` |
| `studio` | `npm run typecheck` | Solo revisa tipos |
| `studio` | `npm test` | Las pruebas del Studio (`studio/tests/*.test.mjs`) |
| `studio` | `npm run preview` | Sirve los archivos construidos |
| `desktop` | `npm run dev` | La app de escritorio en desarrollo |
| `desktop` | `npm run build` | Los instaladores de la app de escritorio |
| `desktop` | `npm run icons` | Los íconos de arriba |

```bash
npm ci --prefix studio
npm test --prefix studio
npm run build --prefix studio
```
