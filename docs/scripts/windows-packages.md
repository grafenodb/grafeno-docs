---
title: Windows packages
description: How the Windows setup, its icon, the Store package (MSIX) and the package manager's manifests are built, checked and tested.
---

# Windows packages

For maintainers. Grafeno reaches Windows in three ways, all built from `packaging/windows`: the setup `.exe`, the same setup through the Windows package manager (`winget`), and the Store package (MSIX). How to install with them is in [Install](./install.md#the-windows-setup-unattended).

Every command below starts from the engine built for Windows:

```powershell
cargo build --release --locked -p grafeno-server
```

## The setup: `grafeno.iss` {#the-setup-grafenoiss}

`packaging/windows/grafeno.iss` is the setup's source. The setup compiler (`iscc`, version 6) turns it into `dist\grafeno-<version>-windows-x64-setup.exe`:

```powershell
iscc /DAppVersion=0.10.1 packaging\windows\grafeno.iss
```

| Define | Meaning |
| --- | --- |
| `/DAppVersion=X.Y.Z` | The version written into the setup and its file name |
| `/DSign "/Ssigntool=…"` | Sign the setup and its uninstaller with that signing command |

It packs `target\release\grafeno.exe`, the README and the licenses. What the setup does when it runs — folders, settings with a new token, the first administrator, the service and its account, the firewall rule, the PATH — and its unattended parameters are in [Install](./install.md#the-windows-setup-unattended). The engine only: Grafeno Studio has its own installer.

A signed build, as the release workflow does it:

```powershell
iscc /Q /DAppVersion=0.10.1 /DSign "/Ssigntool=signtool sign /f cert.pfx /p <password> /fd sha256 /tr <timestamp url> /td sha256 `$f" packaging\windows\grafeno.iss
```

## The icon: `make-icon.sh` {#the-icon-make-iconsh}

Renders `grafeno-mark.svg` into `grafeno.ico` (sizes 16 to 256), the icon of `grafeno.exe`, the setup, the uninstaller and the shortcuts, and also writes `grafeno-mark-256.png`. Run it only when the mark changes; the result is kept in the repository.

```bash
packaging/windows/make-icon.sh
```

It needs Docker (the rendering tools run in a container) and works from Git Bash on Windows too.

## The Store package (MSIX) {#the-store-package-msix}

`packaging/windows/msix` holds the package's manifest, its images, and five PowerShell scripts. The package installs `grafeno.exe` as a command (`grafeno` in any terminal) for the user who installs it: no service, no administrator rights, the settings and data under `%USERPROFILE%\GrafenoDB`.

| Script | What it does | Needs |
| --- | --- | --- |
| `build.ps1` | Builds the package | The Windows SDK (`makeappx.exe`) |
| `validate.ps1` | Checks the package before it is uploaded | Nothing |
| `make-assets.ps1` | Renders the package's images from the mark | The system's browser, headless |
| `test-install.ps1` | Installs and runs the package through its whole life | Administrator; a disposable machine |
| `wack.ps1` | Runs the system's app certification kit on it | Administrator; a disposable machine |

### `build.ps1`

```powershell
powershell -File packaging/windows/msix/build.ps1 [-Version 0.10.1.0] [-Binary <grafeno.exe>] [-Out <folder>]
```

| Parameter | Default | Meaning |
| --- | --- | --- |
| `-Version` | `Cargo.toml`'s version with `.0` | The package version: four numbers, the last one `0` |
| `-Binary` | `target\release\grafeno.exe` | The program to pack |
| `-Out` | `dist\msix` | Where the package goes |

It writes `GrafenoDB_<version>_x64.msix`, **unsigned** (the Store signs it), and a `.sha256` beside it. An unsigned package does not install by itself: for a local test, sign a copy with a certificate whose subject is the manifest's publisher, as `test-install.ps1` does.

```powershell
powershell -File packaging/windows/msix/build.ps1
powershell -File packaging/windows/msix/build.ps1 -Version 0.7.2.0 -Out dist\msix-update
```

### `validate.ps1`

```powershell
powershell -File packaging/windows/msix/validate.ps1 [-Package <msix>] [-Version 0.10.1.0]
```

Checks, printing `ok` or `FAIL` for each: the identity (name, publisher, display names) is GrafenoDB's exactly; the version is the release's and ends in `.0`; the only capability is full trust and there is no service; there is one application with the `grafeno.exe` alias; every image the manifest names is there; the package holds only the files it should (no settings, keys or certificates); and `grafeno.exe` is an x64 program that prints this version. It exits non-zero if any check failed. By default it checks `dist\msix\GrafenoDB_<version>_x64.msix`.

### `make-assets.ps1`

```powershell
powershell -File packaging/windows/msix/make-assets.ps1
```

Draws `grafeno-mark.svg` at every size the package and its listing need (tiles from 16 to 310 pixels, the store logo) into `Assets\`. The images are kept in the repository; run it again only when the mark changes.

### `test-install.ps1`

```powershell
powershell -File packaging/windows/msix/test-install.ps1 -Package <msix> -Update <newer msix> -Setup <setup exe> -Engine <grafeno.exe>
```

| Parameter | Meaning |
| --- | --- |
| `-Package` | The package to test |
| `-Update` | A newer package (built with a higher `-Version`) |
| `-Setup` | The setup `.exe` of the same release |
| `-Engine` | An unpackaged `grafeno.exe` of the same build |

It trusts an ephemeral certificate for the run and goes through: install, the command line, `setup` and `service` refused; the first start's files; serving (a second server refused with the reason), HTTP, `grafeno doctor`, the shell, MCP, the Start menu entry; backup and restore; an update that keeps settings and data; uninstall (the data stays) and reinstall; and, with the setup's service installed beside it, serving refused with the cause and `grafeno migrate` copying the service's database into the package's settings without changing the service. It writes `C:\GrafenoMsixTest` and `%USERPROFILE%\GrafenoDB`, so run it only on a disposable machine — the msix workflow's runner is one.

### `wack.ps1`

```powershell
powershell -File packaging/windows/msix/wack.ps1 -Package <msix> [-Report wack-report.xml]
```

Runs the system's app certification kit on a signed copy of the package (signed with an ephemeral certificate, trusted for the run and removed after), prints each test with its result, and exits non-zero when a required test fails. The optional, informational tests are marked as such. A pass here does not guarantee the Store's own review.

## Package manager manifests: `make-manifests.py` {#package-manager-manifests-make-manifestspy}

Writes the three manifests the Windows package manager needs for a release (`GrafenoDB.Grafeno`), for a pull request to its community repository:

```bash
python packaging/windows/winget/make-manifests.py VERSION SETUP.exe URL OUT
```

| Argument | Meaning |
| --- | --- |
| `VERSION` | The release, such as `0.10.1` |
| `SETUP.exe` | The setup built for it: its SHA-256 goes into the manifest |
| `URL` | Where the release serves that setup |
| `OUT` | The folder to write `manifests/g/GrafenoDB/Grafeno/VERSION/` into |

It writes `GrafenoDB.Grafeno.yaml`, `GrafenoDB.Grafeno.installer.yaml` and `GrafenoDB.Grafeno.locale.en-US.yaml`. With the wrong number of arguments it prints its usage and exits.

```bash
python packaging/windows/winget/make-manifests.py 0.10.1 dist/grafeno-0.10.1-windows-x64-setup.exe \
  https://github.com/grafenodb/grafeno/releases/download/v0.10.1/grafeno-0.10.1-windows-x64-setup.exe dist/winget
winget validate --manifest dist/winget/manifests/g/GrafenoDB/Grafeno/0.10.1
```

## In the workflows

| Workflow | Runs |
| --- | --- |
| Release | `iscc` (signed when a certificate is configured), `make-manifests.py` |
| MSIX | `build.ps1`, `validate.ps1`, `build.ps1 -Version <newer>`, `test-install.ps1`, `wack.ps1` |
