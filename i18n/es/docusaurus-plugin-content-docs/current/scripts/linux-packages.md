---
title: Paquetes de Linux
description: Lo que ejecutan el .deb y el .rpm al instalar, actualizar y quitar (setup.sh, stop-all.sh, los ganchos), cómo se construyen los paquetes y los repositorios firmados, y cómo se prueban.
---

# Paquetes de Linux

Los paquetes `.deb` y `.rpm` ejecutan unos pocos scripts por su cuenta: nunca los llamas, pero deciden lo que cambia al instalar, actualizar y quitar Grafeno. El resto de la página es para quienes mantienen Grafeno: construir los paquetes, publicar los repositorios y probar ambos.

## Lo que ejecutan los paquetes

### `setup.sh` {#setupsh}

Se instala como `/usr/share/grafeno/setup.sh`. Los paquetes lo ejecutan tras cada instalación y actualización, y `install.sh --service` también. Se puede ejecutar de nuevo sin riesgo.

En cada ejecución:

1. crea el usuario y el grupo de sistema `grafeno` si faltan (inicio `/var/lib/grafeno`, sin shell de acceso);
2. crea `/var/lib/grafeno` (dueño `grafeno`, modo `0750`) y `/etc/grafeno` (dueño `root`, grupo `grafeno`, `0750`);
3. carga el perfil de AppArmor donde AppArmor está activo, o el módulo de SELinux donde SELinux está habilitado (y le permite los puertos 7810–7819); si la carga falla, avisa que el servicio corre sin confinar;
4. recarga systemd.

Después:

- **Primera instalación** (aún no hay `/etc/grafeno/grafeno.toml`): crea la instancia predeterminada con `grafeno setup --instance default --unattended --no-admin --quiet`: ajustes con un token nuevo (modo `0640`, grupo `grafeno`), el servicio habilitado y arrancado. No se crea administrador; el token sirve hasta que `grafeno users create` cree uno.
- **Actualización**: reinicia cada instancia en marcha (`systemctl try-restart` sobre `grafeno.service` y cada `grafeno@NOMBRE.service` que tenga un `/etc/grafeno/NOMBRE.toml`). Cada instancia guarda una copia de su base si la nueva versión cambia su formato ([Instancias](../operations/instances.md)).

| Variable | Predeterminado | Significado |
| --- | --- | --- |
| `GRAFENO_BIN` | `/usr/bin/grafeno` | El programa a configurar (`install.sh` le pasa el binario que instaló) |
| `GRAFENO_NO_START` | `0` | `1` habilita el servicio de la instancia predeterminada sin arrancarlo (lo define `install.sh --no-start`) |

Sin systemd (un contenedor, un chroot) igual crea la instancia e imprime el comando que arranca el servidor.

Para instalar el paquete sin arrancar el servicio:

```bash
sudo GRAFENO_NO_START=1 apt-get install ./grafeno-linux-amd64.deb
sudo systemctl start grafeno
```

### `stop-all.sh` {#stop-allsh}

Se instala como `/usr/share/grafeno/stop-all.sh`. Cuando se quita el paquete (no en actualizaciones), detiene y deshabilita el servicio de cada instancia con ajustes en `/etc/grafeno`. Ajustes y datos se quedan. Sin systemd no hace nada.

### Los ganchos de los paquetes {#the-package-hooks}

| Gancho | Cuándo | Qué hace |
| --- | --- | --- |
| `debian/postinst` | Tras desempaquetar (`configure`) | Ejecuta `setup.sh` |
| `debian/prerm` | Antes de quitar (`remove`, no actualizaciones) | Ejecuta `stop-all.sh` |
| `debian/postrm` | Tras quitar | Recarga systemd; con `purge` borra `/etc/grafeno`, `/var/lib/grafeno`, el archivo local de AppArmor y los complementos de las unidades |
| `rpm/post.sh` | Tras instalar y actualizar | Ejecuta `setup.sh` |
| `rpm/preun.sh` | Antes de quitar (`$1` = 0) | Ejecuta `stop-all.sh` |
| `rpm/postun.sh` | Tras quitar | Recarga systemd; al quitar (no al actualizar) retira el módulo de SELinux |

Así, en Debian y Ubuntu:

```bash
sudo apt-get remove grafeno   # detiene las instancias; ajustes y datos se quedan
sudo apt-get purge grafeno    # además borra /etc/grafeno y /var/lib/grafeno
```

y en la familia de RHEL:

```bash
sudo dnf remove grafeno       # detiene las instancias; ajustes y datos se quedan
```

Las carpetas de datos elegidas en otro lugar (con `grafeno setup --data`) nunca se borran. `grafeno instances drop NOMBRE --purge` quita una instancia y sus datos. Haz un `grafeno backup` antes de purgar.

### Las unidades del servicio

`grafeno.service` ejecuta `/usr/bin/grafeno serve --config /etc/grafeno/grafeno.toml`; `grafeno@.service` ejecuta una por instancia, `grafeno@NOMBRE` con `/etc/grafeno/NOMBRE.toml`. Ambas corren como el usuario `grafeno`, solo pueden escribir su carpeta de datos y suben el límite de archivos abiertos a 65 536 (uno por conexión).

```bash
systemctl status grafeno
systemctl restart grafeno@team
journalctl -u grafeno -f
```

## Construir los paquetes {#build-the-packages}

`packaging/linux/Dockerfile` construye todo para x86_64 y aarch64 en contenedores, y escribe los archivos en una carpeta:

```bash
docker build -f packaging/linux/Dockerfile --output dist/linux .
```

Una sola arquitectura:

```bash
docker build -f packaging/linux/Dockerfile --build-arg TARGETS=x86_64-unknown-linux-musl --output dist/linux .
```

Dentro, `build-packages.sh` se ejecuta para cada objetivo de `TARGETS`: un binario estático (con el asignador mimalloc, sin símbolos), el `.deb`, el `.rpm` (con el módulo de SELinux, compilado en una primera etapa), un `.tar.gz` con el binario, las unidades, `setup.sh`, `stop-all.sh`, el README y las licencias, y un `.sha256` junto a cada archivo. Los paquetes también salen con nombres sin versión (`grafeno-linux-amd64.deb`, `grafeno-linux-x86_64.rpm`, `grafeno-linux-arm64.deb`, `grafeno-linux-aarch64.rpm`), que es lo que descarga `install.sh`.

| Variable | Predeterminado | Significado |
| --- | --- | --- |
| `TARGETS` (argumento de construcción) | `x86_64-unknown-linux-musl aarch64-unknown-linux-musl` | Los objetivos a construir |

`build-packages.sh` espera ese contenedor (rutas `/out`, `/selinux`); no está pensado para ejecutarse en otro lugar.

## Los repositorios de paquetes: `build-repo.sh` {#the-package-repositories-build-reposh}

Agrega los paquetes de una versión a los repositorios APT y DNF y los firma, para que `apt install grafeno` y `dnf install grafeno` funcionen y las actualizaciones lleguen con las del sistema.

```bash
GRAFENO_GPG_KEY=<id de la clave> packaging/repo/build-repo.sh DIST SITE URL
```

| Argumento | Significado |
| --- | --- |
| `DIST` | La carpeta con los `.deb` y `.rpm` de la versión (`dist/linux`) |
| `SITE` | La carpeta de los repositorios tal como se publica; los paquetes nuevos se suman a lo que tiene, así que las versiones anteriores siguen instalables |
| `URL` | Dónde se sirve `SITE` |

| Variable | Obligatoria | Significado |
| --- | --- | --- |
| `GRAFENO_GPG_KEY` | sí | El id de la clave secreta del llavero de GnuPG que firma |
| `GRAFENO_WITHDRAW` | no | Una versión a retirar primero (`DIST` puede estar vacía): los repositorios se indexan y firman de nuevo sin ella |

Escribe en `SITE`: `grafeno.asc` (la clave pública), `grafeno.repo` (el archivo del repositorio DNF), `rpm/<arq>/*.rpm` y `rpm/repodata` firmado, y `deb/pool/main/*.deb` con `deb/dists/stable` (`Release`, `InRelease`, `Release.gpg`). Necesita `gpg`, `rpmsign`, `createrepo_c` y `apt-ftparchive`.

```bash
# Publicar una versión
GRAFENO_GPG_KEY=ABCD1234 packaging/repo/build-repo.sh dist/linux site https://grafenodb.github.io/grafeno

# Retirar la versión 0.7.0
mkdir -p empty
GRAFENO_GPG_KEY=ABCD1234 GRAFENO_WITHDRAW=0.7.0 packaging/repo/build-repo.sh empty site https://grafenodb.github.io/grafeno
```

El flujo de publicación ejecuta lo primero; el flujo "withdraw packages", lo segundo.

## Probar la instalación: `test-install.sh` {#test-the-installation-test-installsh}

Prueba el instalador de una línea, los paquetes y los repositorios en contenedores limpios, como los usaría alguien, contra los archivos de `dist/linux` servidos como una versión publicada.

```bash
docker build -f packaging/linux/Dockerfile --output dist/linux .
packaging/linux/test-install.sh [--repo] [--systemd] [--arm64] [imagen ...]
```

En cada imagen firma los archivos de la versión con una clave minisign desechable, ejecuta `curl … install.sh | sh` como root y comprueba la verificación de la suma y de la firma, la versión, los ajustes, que el servidor responde, `grafeno doctor`, y que no llegó nada gráfico. También comprueba que una clave equivocada se rechaza, instala el binario como un usuario sin root y, en la familia de Debian, que `apt-get purge` borra los datos.

| Opción | Agrega |
| --- | --- |
| `--repo` | Construye los repositorios APT y DNF (firmados con una clave GnuPG desechable) e instala desde ellos, con los gestores de paquetes comprobando las firmas |
| `--systemd` | Arranca systemd en un contenedor de AlmaLinux: el servicio corre; `grafeno setup` crea una segunda instancia con administrador; una base antigua se copia antes de actualizar su formato y `grafeno instances rollback` la devuelve; una actualización reinicia las instancias; quitar conserva los datos |
| `--arm64` | Ejecuta las comprobaciones de la imagen también en aarch64 (emulado) |
| `imagen ...` | Las imágenes a probar; por defecto `almalinux:9 almalinux:8 rockylinux:9 fedora:42 debian:12 ubuntu:24.04` |

| Variable | Predeterminado | Significado |
| --- | --- | --- |
| `GRAFENO_TEST_PORT` | `8799` | El puerto en que se sirven los archivos de la versión |

Necesita Docker y Python 3, y quita lo que crea. El flujo Installers lo ejecuta con `--repo --systemd --arm64`.

```bash
# Rápido: dos distribuciones
packaging/linux/test-install.sh debian:12 almalinux:9

# Todo, como el flujo de trabajo
packaging/linux/test-install.sh --repo --systemd --arm64
```
