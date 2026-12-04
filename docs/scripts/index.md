---
title: Scripts
description: Every script that ships with Grafeno and Grafeno Studio, what it is for, who runs it, and where its page is.
---

# Scripts

Grafeno ships with more than thirty scripts besides the `grafeno` program: an installer, the steps its packages run, upgrades of a service's database, the container's start, and the tools that build, test and measure each release. This section explains every one of them: what it is for and when to use it, its parameters, the environment variables it reads, what it changes, and examples.

Most people need only the first three groups. The rest are for whoever builds Grafeno from its sources or prepares a release.

:::tip GQ script files
This section is about the programs in Grafeno's repositories. To run a file of GQ statements, see [Run scripts](../guides/scripts.md) (`grafeno shell -f`); the `@` names such statements use (`n.@id`, `n.@text`, `r.@valid_to`) are explained in [The @ fields](../gq/pseudo-properties.md).
:::

## Install, configure and upgrade

For anyone who runs Grafeno.

| Script | Platform | What it does | Page |
| --- | --- | --- | --- |
| `install.sh` | Linux | Installs the engine: the package (with the service and a default instance) or the binary | [Install](./install.md) |
| `grafeno-<version>-windows-x64-setup.exe` | Windows | The setup; its parameters install without questions | [Install](./install.md#the-windows-setup-unattended) |
| `grafeno config` | All | Creates the settings file and reads or changes any setting from a script | [Settings from scripts](./settings.md) |
| `packaging/scripts/storage-upgrade.sh` | Linux (systemd) | Brings a service's database up to the current storage formats | [Storage upgrades](./storage-upgrade.md) |
| `packaging/scripts/storage-upgrade.ps1` | Windows | The same for the Windows service | [Storage upgrades](./storage-upgrade.md#windows-storage-upgradeps1) |
| `packaging/scripts/storage-upgrade-container.sh` | Containers | The same for a container or a Compose service | [Storage upgrades](./storage-upgrade.md#containers-storage-upgrade-containersh) |

## Containers

| Script | What it does | Page |
| --- | --- | --- |
| `packaging/docker/entrypoint.sh` | The engine image's start: settings and token on the first start, or `GRAFENO_TOKEN`, or `GRAFENO_CONFIG` | [Containers](./containers.md) |
| `packaging/compose/docker-compose.yml` | A three-member test cluster, each member's image and settings chosen apart | [Containers](./containers.md#a-test-cluster-with-compose) |
| `studio/docker/40-grafeno-proxy.sh` (Studio) | Passes the engine's routes through the Studio image when `GRAFENO_URL` is set | [Grafeno Studio scripts](./studio.md#the-studio-image-40-grafeno-proxysh) |

## What the Linux packages run

These run by themselves when the `.deb` or `.rpm` is installed, upgraded or removed. You never call them, but they explain what the packages change.

| Script | When | Page |
| --- | --- | --- |
| `packaging/linux/setup.sh` | After install and upgrade | [Linux packages](./linux-packages.md#setupsh) |
| `packaging/linux/stop-all.sh` | Before removal | [Linux packages](./linux-packages.md#stop-allsh) |
| `debian/postinst`, `prerm`, `postrm`; `rpm/post.sh`, `preun.sh`, `postun.sh` | The package manager's hooks | [Linux packages](./linux-packages.md#the-package-hooks) |

## Build and publish a release

For maintainers. Each one also runs in the repository's workflows.

| Script | What it does | Page |
| --- | --- | --- |
| `packaging/linux/Dockerfile` + `build-packages.sh` | The Linux binaries, `.tar.gz`, `.deb` and `.rpm`, with checksums | [Linux packages](./linux-packages.md#build-the-packages) |
| `packaging/repo/build-repo.sh` | Adds a release's packages to the signed APT and DNF repositories, or withdraws a version | [Linux packages](./linux-packages.md#the-package-repositories-build-reposh) |
| `packaging/linux/test-install.sh` | Tests the installer, the packages and the repositories in clean containers | [Linux packages](./linux-packages.md#test-the-installation-test-installsh) |
| `packaging/windows/grafeno.iss` | The Windows setup's source | [Windows packages](./windows-packages.md#the-setup-grafenoiss) |
| `packaging/windows/make-icon.sh` | Renders the program's icon | [Windows packages](./windows-packages.md#the-icon-make-iconsh) |
| `packaging/windows/msix/*.ps1` | Builds, checks and tests the Store package (MSIX) | [Windows packages](./windows-packages.md#the-store-package-msix) |
| `packaging/windows/winget/make-manifests.py` | Writes the Windows package manager's manifests | [Windows packages](./windows-packages.md#package-manager-manifests-make-manifestspy) |

## Test and measure

| Script | What it does | Page |
| --- | --- | --- |
| `packaging/docker/test-image.sh` | Runs the engine image through what a user does with it | [Tests and benchmarks](./testing.md#the-engine-image-test-imagesh) |
| `packaging/compose/drill.sh` | Every cluster runbook under load, checked for consistency | [Tests and benchmarks](./testing.md#cluster-drills-drillsh) |
| `tools/bench-http/run.sh`, `check.sh` | Server CPU per request as concurrent users grow | [Tests and benchmarks](./testing.md#cpu-per-request-tools-bench-http) |
| `crates/grafeno/tests/fixtures/make.py` | Databases written by every earlier storage layout, for the upgrade test | [Tests and benchmarks](./testing.md#upgrade-fixtures-makepy) |
| `tools/fixtures/make-recall-fixtures.mjs` | The recall test's conversations and their vectors | [Tests and benchmarks](./testing.md#recall-fixtures-make-recall-fixturesmjs) |
| `docs/charts/build.py` | The performance charts, from their CSV files | [Tests and benchmarks](./testing.md#performance-charts-buildpy) |
| Studio's `test-image.sh`, `test-install.sh`, `ui_smoke.py`, `icons.mjs` | The Studio image, the desktop app's packages and window, its icons | [Grafeno Studio scripts](./studio.md) |

## Conventions shared by every script

- **Shell scripts** are POSIX `sh` unless they start with `#!/usr/bin/env bash`. They stop at the first error (`set -eu`).
- **Help is in the header.** Each script begins with a comment that says how to call it; `install.sh --help` prints it.
- **Nothing is changed without saying so.** Scripts that stop a service ask first unless given `--yes` (or `-Yes`), and they start the service again whatever happened.
- **Tests clean up after themselves.** Test scripts remove the containers, volumes and certificates they create, even when a check fails.
- **Settings by command.** No script asks you to edit `grafeno.toml` by hand: [`grafeno config set`](./settings.md) changes any setting, and is what the scripts use.
