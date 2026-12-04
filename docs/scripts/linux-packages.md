---
title: Linux packages
description: What the .deb and .rpm run when installed, upgraded and removed (setup.sh, stop-all.sh, the hooks), how the packages and the signed repositories are built, and how they are tested.
---

# Linux packages

The `.deb` and `.rpm` packages run a few scripts on their own: you never call them, but they decide what installing, upgrading and removing Grafeno changes. The rest of this page is for maintainers: building the packages, publishing the repositories, and testing both.

## What the packages run

### `setup.sh` {#setupsh}

Installed as `/usr/share/grafeno/setup.sh`. The packages run it after every install and upgrade, and `install.sh --service` runs it too. It is safe to run again.

On every run:

1. creates the `grafeno` system user and group if missing (home `/var/lib/grafeno`, no login shell);
2. creates `/var/lib/grafeno` (owner `grafeno`, mode `0750`) and `/etc/grafeno` (owner `root`, group `grafeno`, `0750`);
3. loads the AppArmor profile where AppArmor is active, or the SELinux module where SELinux is enabled (and allows ports 7810–7819 for it); if loading fails, it says the service runs unconfined;
4. reloads systemd.

Then:

- **First install** (no `/etc/grafeno/grafeno.toml` yet): creates the default instance with `grafeno setup --instance default --unattended --no-admin --quiet`: settings with a new token (mode `0640`, group `grafeno`), the service enabled and started. No administrator is created; the token works until `grafeno users create` makes one.
- **Upgrade**: restarts every instance that is running (`systemctl try-restart` on `grafeno.service` and each `grafeno@NAME.service` that has an `/etc/grafeno/NAME.toml`). Each instance keeps a copy of its database if the new version changes its layout ([Instances](../operations/instances.md)).

| Variable | Default | Meaning |
| --- | --- | --- |
| `GRAFENO_BIN` | `/usr/bin/grafeno` | The program to configure (`install.sh` sets it to the binary it installed) |
| `GRAFENO_NO_START` | `0` | `1` enables the default instance's service without starting it (`install.sh --no-start` sets it) |

Without systemd (a container, a chroot) it still creates the instance and prints the command that starts the server.

To install the package without starting the service:

```bash
sudo GRAFENO_NO_START=1 apt-get install ./grafeno-linux-amd64.deb
sudo systemctl start grafeno
```

### `stop-all.sh` {#stop-allsh}

Installed as `/usr/share/grafeno/stop-all.sh`. When the package is removed (not on upgrades), it stops and disables the service of every instance with settings in `/etc/grafeno`. Settings and data stay. Without systemd it does nothing.

### The package hooks {#the-package-hooks}

| Hook | When | What it does |
| --- | --- | --- |
| `debian/postinst` | After unpacking (`configure`) | Runs `setup.sh` |
| `debian/prerm` | Before removal (`remove`, not upgrades) | Runs `stop-all.sh` |
| `debian/postrm` | After removal | Reloads systemd; on `purge`, deletes `/etc/grafeno`, `/var/lib/grafeno`, the AppArmor local file and the units' drop-ins |
| `rpm/post.sh` | After install and upgrade | Runs `setup.sh` |
| `rpm/preun.sh` | Before removal (`$1` = 0) | Runs `stop-all.sh` |
| `rpm/postun.sh` | After removal | Reloads systemd; on removal (not upgrade) drops the SELinux module |

So, on Debian and Ubuntu:

```bash
sudo apt-get remove grafeno   # stops the instances; settings and data stay
sudo apt-get purge grafeno    # also deletes /etc/grafeno and /var/lib/grafeno
```

and on the RHEL family:

```bash
sudo dnf remove grafeno       # stops the instances; settings and data stay
```

Data folders chosen elsewhere (with `grafeno setup --data`) are never deleted. `grafeno instances drop NAME --purge` removes one instance and its data. Take a `grafeno backup` before purging.

### The service units

`grafeno.service` runs `/usr/bin/grafeno serve --config /etc/grafeno/grafeno.toml`; `grafeno@.service` runs one per instance, `grafeno@NAME` with `/etc/grafeno/NAME.toml`. Both run as the `grafeno` user, may write only their data folder, and raise the open-files limit to 65,536 (one per connection).

```bash
systemctl status grafeno
systemctl restart grafeno@team
journalctl -u grafeno -f
```

## Build the packages {#build-the-packages}

`packaging/linux/Dockerfile` builds everything for x86_64 and aarch64 in containers, and writes the files to a folder:

```bash
docker build -f packaging/linux/Dockerfile --output dist/linux .
```

One architecture only:

```bash
docker build -f packaging/linux/Dockerfile --build-arg TARGETS=x86_64-unknown-linux-musl --output dist/linux .
```

Inside, `build-packages.sh` runs for each target in `TARGETS`: a static binary (with the mimalloc allocator, symbols stripped), the `.deb`, the `.rpm` (with the SELinux module, compiled in a first stage), a `.tar.gz` with the binary, the units, `setup.sh`, `stop-all.sh`, the README and the licenses, and a `.sha256` beside every file. The packages also come under names without the version (`grafeno-linux-amd64.deb`, `grafeno-linux-x86_64.rpm`, `grafeno-linux-arm64.deb`, `grafeno-linux-aarch64.rpm`), which is what `install.sh` downloads.

| Variable | Default | Meaning |
| --- | --- | --- |
| `TARGETS` (build argument) | `x86_64-unknown-linux-musl aarch64-unknown-linux-musl` | The targets to build |

`build-packages.sh` expects that container (paths `/out`, `/selinux`); it is not meant to run elsewhere.

## The package repositories: `build-repo.sh` {#the-package-repositories-build-reposh}

Adds a release's packages to the APT and DNF repositories and signs them, so `apt install grafeno` and `dnf install grafeno` work and updates come with the system's.

```bash
GRAFENO_GPG_KEY=<key id> packaging/repo/build-repo.sh DIST SITE URL
```

| Argument | Meaning |
| --- | --- |
| `DIST` | The folder with the release's `.deb` and `.rpm` (`dist/linux`) |
| `SITE` | The repositories' folder as published; new packages are added to what it holds, so earlier versions stay installable |
| `URL` | Where `SITE` is served |

| Variable | Required | Meaning |
| --- | --- | --- |
| `GRAFENO_GPG_KEY` | yes | The id of the secret key in GnuPG's keyring that signs |
| `GRAFENO_WITHDRAW` | no | A version to take out first (`DIST` may then be empty): the repositories are indexed and signed again without it |

It writes into `SITE`: `grafeno.asc` (the public key), `grafeno.repo` (the DNF repository file), `rpm/<arch>/*.rpm` and signed `rpm/repodata`, and `deb/pool/main/*.deb` with `deb/dists/stable` (`Release`, `InRelease`, `Release.gpg`). It needs `gpg`, `rpmsign`, `createrepo_c` and `apt-ftparchive`.

```bash
# Publish a release
GRAFENO_GPG_KEY=ABCD1234 packaging/repo/build-repo.sh dist/linux site https://grafenodb.github.io/grafeno

# Withdraw version 0.7.0
mkdir -p empty
GRAFENO_GPG_KEY=ABCD1234 GRAFENO_WITHDRAW=0.7.0 packaging/repo/build-repo.sh empty site https://grafenodb.github.io/grafeno
```

The release workflow runs the first; the "withdraw packages" workflow runs the second.

## Test the installation: `test-install.sh` {#test-the-installation-test-installsh}

Tests the one-liner, the packages and the repositories in clean containers, as a user would run them, against the files of `dist/linux` served as a release.

```bash
docker build -f packaging/linux/Dockerfile --output dist/linux .
packaging/linux/test-install.sh [--repo] [--systemd] [--arm64] [image ...]
```

In each image it signs the release's files with a throwaway minisign key, runs `curl … install.sh | sh` as root and checks the checksum and signature verification, the version, the settings, the server answering, `grafeno doctor`, and that nothing graphical came with it. It also checks that a wrong key is refused, installs the binary as a user without root, and, on Debian's family, that `apt-get purge` removes the data.

| Option | Adds |
| --- | --- |
| `--repo` | Builds the APT and DNF repositories (signed with a throwaway GnuPG key) and installs from them, the package managers checking the signatures |
| `--systemd` | Boots systemd in an AlmaLinux container: the service runs; `grafeno setup` makes a second instance with an administrator; an old database is copied before its layout is upgraded and `grafeno instances rollback` puts it back; an upgrade restarts the instances; removing keeps the data |
| `--arm64` | Runs the image checks on aarch64 too (emulated) |
| `image ...` | The images to test; by default `almalinux:9 almalinux:8 rockylinux:9 fedora:42 debian:12 ubuntu:24.04` |

| Variable | Default | Meaning |
| --- | --- | --- |
| `GRAFENO_TEST_PORT` | `8799` | The port the release's files are served on |

It needs Docker and Python 3, and removes what it creates. The Installers workflow runs it with `--repo --systemd --arm64`.

```bash
# Quick: two distributions
packaging/linux/test-install.sh debian:12 almalinux:9

# Everything, as the workflow does
packaging/linux/test-install.sh --repo --systemd --arm64
```
