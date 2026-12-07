---
title: Paquetes de Windows
description: Cómo se construyen, revisan y prueban el instalador de Windows, su ícono, el paquete de la Store (MSIX) y los manifiestos del gestor de paquetes.
---

# Paquetes de Windows

Para quienes mantienen Grafeno. Grafeno llega a Windows de tres formas, todas construidas desde `packaging/windows`: el instalador `.exe`, el mismo instalador a través del gestor de paquetes de Windows (`winget`), y el paquete de la Store (MSIX). Cómo instalar con ellos está en [Instalar](./install.md#the-windows-setup-unattended).

Todos los comandos parten del motor construido para Windows:

```powershell
cargo build --release --locked -p grafeno-server
```

## El instalador: `grafeno.iss` {#the-setup-grafenoiss}

`packaging/windows/grafeno.iss` es la fuente del instalador. El compilador de instaladores (`iscc`, versión 6) lo convierte en `dist\grafeno-<versión>-windows-x64-setup.exe`:

```powershell
iscc /DAppVersion=0.9.0 packaging\windows\grafeno.iss
```

| Definición | Significado |
| --- | --- |
| `/DAppVersion=X.Y.Z` | La versión escrita en el instalador y en su nombre de archivo |
| `/DSign "/Ssigntool=…"` | Firmar el instalador y su desinstalador con ese comando de firma |

Empaqueta `target\release\grafeno.exe`, el README y las licencias. Lo que hace el instalador al ejecutarse —carpetas, ajustes con un token nuevo, el primer administrador, el servicio y su cuenta, la regla del cortafuegos, el PATH— y sus parámetros desatendidos están en [Instalar](./install.md#the-windows-setup-unattended). Solo el motor: Grafeno Studio tiene su propio instalador.

Una construcción firmada, como la hace el flujo de publicación:

```powershell
iscc /Q /DAppVersion=0.9.0 /DSign "/Ssigntool=signtool sign /f cert.pfx /p <contraseña> /fd sha256 /tr <url del sello de tiempo> /td sha256 `$f" packaging\windows\grafeno.iss
```

## El ícono: `make-icon.sh` {#the-icon-make-iconsh}

Dibuja `grafeno-mark.svg` en `grafeno.ico` (tamaños de 16 a 256), el ícono de `grafeno.exe`, del instalador, del desinstalador y de los accesos directos, y también escribe `grafeno-mark-256.png`. Ejecútalo solo cuando cambie la marca; el resultado se guarda en el repositorio.

```bash
packaging/windows/make-icon.sh
```

Necesita Docker (las herramientas de dibujo corren en un contenedor) y funciona también desde Git Bash en Windows.

## El paquete de la Store (MSIX) {#the-store-package-msix}

`packaging/windows/msix` tiene el manifiesto del paquete, sus imágenes y cinco scripts de PowerShell. El paquete instala `grafeno.exe` como comando (`grafeno` en cualquier terminal) para el usuario que lo instala: sin servicio, sin permisos de administrador, con ajustes y datos en `%USERPROFILE%\GrafenoDB`.

| Script | Qué hace | Necesita |
| --- | --- | --- |
| `build.ps1` | Construye el paquete | El SDK de Windows (`makeappx.exe`) |
| `validate.ps1` | Revisa el paquete antes de subirlo | Nada |
| `make-assets.ps1` | Dibuja las imágenes del paquete a partir de la marca | El navegador del sistema, sin ventana |
| `test-install.ps1` | Instala y recorre el paquete durante toda su vida | Administrador; una máquina desechable |
| `wack.ps1` | Le pasa el kit de certificación de apps del sistema | Administrador; una máquina desechable |

### `build.ps1`

```powershell
powershell -File packaging/windows/msix/build.ps1 [-Version 0.9.0.0] [-Binary <grafeno.exe>] [-Out <carpeta>]
```

| Parámetro | Predeterminado | Significado |
| --- | --- | --- |
| `-Version` | la versión de `Cargo.toml` con `.0` | La versión del paquete: cuatro números, el último `0` |
| `-Binary` | `target\release\grafeno.exe` | El programa a empaquetar |
| `-Out` | `dist\msix` | Dónde va el paquete |

Escribe `GrafenoDB_<versión>_x64.msix`, **sin firmar** (la Store lo firma), y un `.sha256` al lado. Un paquete sin firmar no se instala solo: para una prueba local, firma una copia con un certificado cuyo sujeto sea el editor del manifiesto, como hace `test-install.ps1`.

```powershell
powershell -File packaging/windows/msix/build.ps1
powershell -File packaging/windows/msix/build.ps1 -Version 0.7.2.0 -Out dist\msix-update
```

### `validate.ps1`

```powershell
powershell -File packaging/windows/msix/validate.ps1 [-Package <msix>] [-Version 0.9.0.0]
```

Comprueba, imprimiendo `ok` o `FAIL` para cada punto: la identidad (nombre, editor, nombres visibles) es exactamente la de GrafenoDB; la versión es la de la publicación y termina en `.0`; la única capacidad es la de confianza total y no hay servicio; hay una aplicación con el alias `grafeno.exe`; están todas las imágenes que nombra el manifiesto; el paquete tiene solo los archivos que debe (ni ajustes, ni claves, ni certificados); y `grafeno.exe` es un programa x64 que imprime esa versión. Termina con error si falló alguna. Por defecto revisa `dist\msix\GrafenoDB_<versión>_x64.msix`.

### `make-assets.ps1`

```powershell
powershell -File packaging/windows/msix/make-assets.ps1
```

Dibuja `grafeno-mark.svg` en cada tamaño que necesitan el paquete y su ficha (mosaicos de 16 a 310 píxeles, el logo de la tienda) en `Assets\`. Las imágenes se guardan en el repositorio; ejecútalo de nuevo solo cuando cambie la marca.

### `test-install.ps1`

```powershell
powershell -File packaging/windows/msix/test-install.ps1 -Package <msix> -Update <msix más nuevo> -Setup <instalador exe> -Engine <grafeno.exe>
```

| Parámetro | Significado |
| --- | --- |
| `-Package` | El paquete a probar |
| `-Update` | Un paquete más nuevo (construido con un `-Version` mayor) |
| `-Setup` | El instalador `.exe` de la misma versión |
| `-Engine` | Un `grafeno.exe` sin empaquetar de la misma construcción |

Confía en un certificado efímero durante la prueba y recorre: instalación, la línea de comandos, `setup` y `service` rechazados; los archivos del primer arranque; servir (un segundo servidor rechazado con su motivo), HTTP, `grafeno doctor`, la consola, MCP, la entrada del menú Inicio; respaldo y restauración; una actualización que conserva ajustes y datos; desinstalar (los datos quedan) y reinstalar; y, con el servicio del instalador al lado, servir rechazado con la causa y `grafeno migrate` copiando la base del servicio a los ajustes del paquete sin cambiar el servicio. Escribe `C:\GrafenoMsixTest` y `%USERPROFILE%\GrafenoDB`, así que ejecútalo solo en una máquina desechable, como la del flujo msix.

### `wack.ps1`

```powershell
powershell -File packaging/windows/msix/wack.ps1 -Package <msix> [-Report wack-report.xml]
```

Pasa el kit de certificación de apps del sistema sobre una copia firmada del paquete (con un certificado efímero, de confianza durante la prueba y quitado después), imprime cada prueba con su resultado y termina con error si falla una prueba obligatoria. Las pruebas opcionales, informativas, se marcan como tales. Aprobar aquí no garantiza la revisión propia de la Store.

## Manifiestos del gestor de paquetes: `make-manifests.py` {#package-manager-manifests-make-manifestspy}

Escribe los tres manifiestos que necesita el gestor de paquetes de Windows para una versión (`GrafenoDB.Grafeno`), para una solicitud de cambios a su repositorio comunitario:

```bash
python packaging/windows/winget/make-manifests.py VERSIÓN SETUP.exe URL SALIDA
```

| Argumento | Significado |
| --- | --- |
| `VERSIÓN` | La versión, como `0.9.0` |
| `SETUP.exe` | El instalador construido para ella: su SHA-256 va en el manifiesto |
| `URL` | Dónde sirve la publicación ese instalador |
| `SALIDA` | La carpeta donde escribir `manifests/g/GrafenoDB/Grafeno/VERSIÓN/` |

Escribe `GrafenoDB.Grafeno.yaml`, `GrafenoDB.Grafeno.installer.yaml` y `GrafenoDB.Grafeno.locale.en-US.yaml`. Con un número equivocado de argumentos imprime su uso y termina.

```bash
python packaging/windows/winget/make-manifests.py 0.9.0 dist/grafeno-0.9.0-windows-x64-setup.exe \
  https://github.com/grafenodb/grafeno/releases/download/v0.9.0/grafeno-0.9.0-windows-x64-setup.exe dist/winget
winget validate --manifest dist/winget/manifests/g/GrafenoDB/Grafeno/0.9.0
```

## En los flujos de trabajo

| Flujo | Ejecuta |
| --- | --- |
| Release | `iscc` (firmado cuando hay un certificado configurado), `make-manifests.py` |
| MSIX | `build.ps1`, `validate.ps1`, `build.ps1 -Version <más nueva>`, `test-install.ps1`, `wack.ps1` |
