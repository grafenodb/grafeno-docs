---
title: Scripts
description: Cada script que viene con Grafeno y Grafeno Studio, para qué sirve, quién lo ejecuta y dónde está su página.
---

# Scripts

Además del programa `grafeno`, Grafeno trae más de treinta scripts: un instalador, los pasos que ejecutan sus paquetes, la actualización de la base de un servicio, el arranque del contenedor y las herramientas que construyen, prueban y miden cada versión. Esta sección explica cada uno: para qué sirve y cuándo usarlo, sus parámetros, las variables de entorno que lee, lo que cambia y ejemplos.

A la mayoría le bastan los tres primeros grupos. El resto es para quien construye Grafeno desde sus fuentes o prepara una versión.

:::tip Archivos de GQ
Esta sección trata de los programas de los repositorios de Grafeno. Para ejecutar un archivo de sentencias GQ, consulta [Ejecutar scripts](../guides/scripts.md) (`grafeno shell -f`); los nombres con `@` que usan esas sentencias (`n.@id`, `n.@text`, `r.@valid_to`) se explican en [Los campos @](../gq/pseudo-properties.md).
:::

## Instalar, configurar y actualizar

Para cualquiera que use Grafeno.

| Script | Plataforma | Qué hace | Página |
| --- | --- | --- | --- |
| `install.sh` | Linux | Instala el motor: el paquete (con el servicio y una instancia predeterminada) o el binario | [Instalar](./install.md) |
| `grafeno-<versión>-windows-x64-setup.exe` | Windows | El instalador; sus parámetros instalan sin preguntas | [Instalar](./install.md#the-windows-setup-unattended) |
| `grafeno config` | Todas | Crea el archivo de ajustes y lee o cambia cualquier ajuste desde un script | [Ajustes desde scripts](./settings.md) |
| `packaging/scripts/storage-upgrade.sh` | Linux (systemd) | Lleva la base de un servicio a los formatos de almacenamiento actuales | [Actualizar el almacenamiento](./storage-upgrade.md) |
| `packaging/scripts/storage-upgrade.ps1` | Windows | Lo mismo para el servicio de Windows | [Actualizar el almacenamiento](./storage-upgrade.md#windows-storage-upgradeps1) |
| `packaging/scripts/storage-upgrade-container.sh` | Contenedores | Lo mismo para un contenedor o un servicio de Compose | [Actualizar el almacenamiento](./storage-upgrade.md#containers-storage-upgrade-containersh) |

## Contenedores

| Script | Qué hace | Página |
| --- | --- | --- |
| `packaging/docker/entrypoint.sh` | El arranque de la imagen del motor: ajustes y token en el primer arranque, o `GRAFENO_TOKEN`, o `GRAFENO_CONFIG` | [Contenedores](./containers.md) |
| `packaging/compose/docker-compose.yml` | Un clúster de prueba de tres miembros, con la imagen y los ajustes de cada uno por separado | [Contenedores](./containers.md#a-test-cluster-with-compose) |
| `studio/docker/40-grafeno-proxy.sh` (Studio) | Pasa las rutas del motor a través de la imagen del Studio cuando `GRAFENO_URL` está definida | [Scripts de Grafeno Studio](./studio.md#the-studio-image-40-grafeno-proxysh) |

## Lo que ejecutan los paquetes de Linux

Se ejecutan solos al instalar, actualizar o quitar el `.deb` o el `.rpm`. Nunca los llamas, pero explican lo que cambian los paquetes.

| Script | Cuándo | Página |
| --- | --- | --- |
| `packaging/linux/setup.sh` | Después de instalar y actualizar | [Paquetes de Linux](./linux-packages.md#setupsh) |
| `packaging/linux/stop-all.sh` | Antes de quitar | [Paquetes de Linux](./linux-packages.md#stop-allsh) |
| `debian/postinst`, `prerm`, `postrm`; `rpm/post.sh`, `preun.sh`, `postun.sh` | Los ganchos del gestor de paquetes | [Paquetes de Linux](./linux-packages.md#the-package-hooks) |

## Construir y publicar una versión

Para quienes mantienen Grafeno. Cada uno también se ejecuta en los flujos de trabajo del repositorio.

| Script | Qué hace | Página |
| --- | --- | --- |
| `packaging/linux/Dockerfile` + `build-packages.sh` | Los binarios de Linux, `.tar.gz`, `.deb` y `.rpm`, con sumas de comprobación | [Paquetes de Linux](./linux-packages.md#build-the-packages) |
| `packaging/repo/build-repo.sh` | Agrega los paquetes de una versión a los repositorios APT y DNF firmados, o retira una versión | [Paquetes de Linux](./linux-packages.md#the-package-repositories-build-reposh) |
| `packaging/linux/test-install.sh` | Prueba el instalador, los paquetes y los repositorios en contenedores limpios | [Paquetes de Linux](./linux-packages.md#test-the-installation-test-installsh) |
| `packaging/windows/grafeno.iss` | La fuente del instalador de Windows | [Paquetes de Windows](./windows-packages.md#the-setup-grafenoiss) |
| `packaging/windows/make-icon.sh` | Dibuja el ícono del programa | [Paquetes de Windows](./windows-packages.md#the-icon-make-iconsh) |
| `packaging/windows/msix/*.ps1` | Construyen, revisan y prueban el paquete de la Store (MSIX) | [Paquetes de Windows](./windows-packages.md#the-store-package-msix) |
| `packaging/windows/winget/make-manifests.py` | Escribe los manifiestos del gestor de paquetes de Windows | [Paquetes de Windows](./windows-packages.md#package-manager-manifests-make-manifestspy) |

## Probar y medir

| Script | Qué hace | Página |
| --- | --- | --- |
| `packaging/docker/test-image.sh` | Recorre con la imagen del motor lo que hace un usuario | [Pruebas y mediciones](./testing.md#the-engine-image-test-imagesh) |
| `packaging/compose/drill.sh` | Todos los procedimientos del clúster bajo carga, con la consistencia comprobada | [Pruebas y mediciones](./testing.md#cluster-drills-drillsh) |
| `tools/bench-http/run.sh`, `check.sh` | CPU del servidor por petición a medida que crecen los usuarios simultáneos | [Pruebas y mediciones](./testing.md#cpu-per-request-tools-bench-http) |
| `crates/grafeno/tests/fixtures/make.py` | Bases escritas con cada formato de almacenamiento anterior, para la prueba de actualización | [Pruebas y mediciones](./testing.md#upgrade-fixtures-makepy) |
| `tools/fixtures/make-recall-fixtures.mjs` | Las conversaciones de la prueba de recuperación y sus vectores | [Pruebas y mediciones](./testing.md#recall-fixtures-make-recall-fixturesmjs) |
| `docs/charts/build.py` | Los gráficos de rendimiento, a partir de sus CSV | [Pruebas y mediciones](./testing.md#performance-charts-buildpy) |
| `test-image.sh`, `test-install.sh`, `ui_smoke.py`, `icons.mjs` del Studio | La imagen del Studio, los paquetes y la ventana de la app de escritorio, sus íconos | [Scripts de Grafeno Studio](./studio.md) |

## Convenciones de todos los scripts

- **Los scripts de shell** son `sh` POSIX salvo los que empiezan con `#!/usr/bin/env bash`. Se detienen en el primer error (`set -eu`).
- **La ayuda está en la cabecera.** Cada script empieza con un comentario que dice cómo llamarlo; `install.sh --help` lo imprime.
- **Nada cambia sin avisar.** Los scripts que detienen un servicio preguntan antes salvo que reciban `--yes` (o `-Yes`), y vuelven a arrancar el servicio pase lo que pase.
- **Las pruebas limpian lo suyo.** Los scripts de prueba quitan los contenedores, volúmenes y certificados que crean, aunque falle una comprobación.
- **Ajustes por comando.** Ningún script pide editar `grafeno.toml` a mano: [`grafeno config set`](./settings.md) cambia cualquier ajuste, y es lo que usan los scripts.
