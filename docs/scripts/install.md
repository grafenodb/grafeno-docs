---
title: Install
description: install.sh on Linux and the Windows setup's unattended parameters, with every option, environment variable and example.
---

# Install

Two scripts install the engine: `install.sh` on Linux and the setup `.exe` on Windows. Both can run without questions, so the same command works on one machine or in automation. [Install Grafeno](../get-started/install.md) gives the short version; this page lists everything they accept.

## `install.sh` (Linux) {#install-sh}

`install.sh` is at the root of the engine's repository. It installs Grafeno on Linux, x86_64 or aarch64, and checks every download against its SHA-256 (and against its signature when a key is known).

```bash
curl -fsSL https://raw.githubusercontent.com/grafenodb/grafeno/main/install.sh | sudo sh
```

### What it chooses

| You run it | On | It installs |
| --- | --- | --- |
| As root | Debian, Ubuntu and derivatives | The `.deb`: the `grafeno` user, the default instance (`/etc/grafeno/grafeno.toml` with a new token) and its systemd service, started |
| As root | RHEL, AlmaLinux, Rocky, Fedora, CentOS Stream, Amazon Linux | The `.rpm`, with the same |
| As root | Any other distribution, or with `--binary` | The static binary in `/usr/local/bin` |
| Without root | Any distribution | The static binary in `~/.local/bin` |

When the package is installed, it first tries Grafeno's signed APT or DNF repository, so later updates come with the system's (`apt upgrade`, `dnf upgrade`). When the repository does not answer, or with `--no-repo`, it installs the release's package file instead.

### Options

Each option also has an environment variable, which is convenient when the script comes through a pipe.

| Option | Variable | Default | Meaning |
| --- | --- | --- | --- |
| `--version X.Y.Z` | `GRAFENO_VERSION` | `latest` | A specific release (`0.10.0` or `v0.10.0`) |
| `--binary` | `GRAFENO_METHOD=binary` | `auto` | The binary, not the package |
| `--no-repo` | `GRAFENO_REPO=0` | `1` | The release's package file, without adding the repository |
| `--prefix DIR` | `GRAFENO_PREFIX` | `/usr/local/bin` as root, `~/.local/bin` otherwise | Where the binary goes (implies the binary) |
| `--service` | | off | With the binary: also the settings and a service (see below) |
| `--no-start` | | off | Install and configure, but leave the service stopped |
| `-h`, `--help` | | | Print the script's header |

Three more variables, for mirrors and tests:

| Variable | Default | Meaning |
| --- | --- | --- |
| `GRAFENO_BASE_URL` | `https://github.com/grafenodb/grafeno/releases` | Where releases are downloaded from |
| `GRAFENO_REPO_URL` | `https://grafenodb.github.io/grafeno` | Where the APT and DNF repositories are |
| `GRAFENO_MINISIGN_KEY` | empty | The minisign public key to verify downloads with (needs `minisign` installed) |

### What it changes

- **Package**: whatever the package installs (see [Linux packages](./linux-packages.md#setupsh)): `/usr/bin/grafeno`, the `grafeno` system user, `/etc/grafeno`, `/var/lib/grafeno`, the service units, and the default instance. With the repository it also writes `/etc/apt/keyrings/grafeno.asc` and `/etc/apt/sources.list.d/grafeno.list`, or `/etc/yum.repos.d/grafeno.repo`.
- **Binary**: only the `grafeno` file in the prefix.
- **Binary with `--service`, as root**: also `/usr/share/grafeno/setup.sh` and `stop-all.sh`, the units in `/etc/systemd/system` pointing at the prefix, and the default instance, as the package does.
- **Binary with `--service`, without root**: the settings in `~/.config/grafeno/grafeno.toml`, the data in `~/.local/share/grafeno`, and a confined systemd user service in `~/.config/systemd/user/grafeno.service` (the `XDG_CONFIG_HOME` and `XDG_DATA_HOME` variables move them).

Downloads go to a temporary folder that is removed at the end.

### Examples

The package, latest release, service started:

```bash
curl -fsSL https://raw.githubusercontent.com/grafenodb/grafeno/main/install.sh | sudo sh
```

A specific version, configured but not started, from the release file rather than the repository:

```bash
curl -fsSL https://raw.githubusercontent.com/grafenodb/grafeno/main/install.sh \
  | sudo GRAFENO_VERSION=0.10.0 GRAFENO_REPO=0 sh -s -- --no-start
```

When the script is a file, options go after it:

```bash
sudo sh install.sh --version 0.10.0 --no-start
```

It ends by printing the version installed, where the settings and the data are, and the commands that read the token (`sudo grafeno config token`) and check the installation (`sudo grafeno doctor`). Without systemd (in a container, say) the package still creates the default instance and prints the `grafeno serve` command to start it.

Only the binary, for your user, without root:

```bash
curl -fsSL https://raw.githubusercontent.com/grafenodb/grafeno/main/install.sh | sh -s -- --binary
grafeno shell --memory
```

The binary with a user service that keeps running after you log out:

```bash
curl -fsSL https://raw.githubusercontent.com/grafenodb/grafeno/main/install.sh | sh -s -- --service
loginctl enable-linger "$(id -un)"
systemctl --user status grafeno
grafeno config token --path ~/.config/grafeno/grafeno.toml
```

The binary in a folder of your choice, as root, with the system service:

```bash
sudo sh install.sh --binary --prefix /opt/grafeno/bin --service
```

### When it refuses

| Message | Why |
| --- | --- |
| `this script installs on Linux` | Another system: on Windows use the setup |
| `no release for …` | An architecture other than x86_64 and aarch64 |
| `installing the package needs root` | `GRAFENO_METHOD=package` without root: use `sudo` or `--binary` |
| `no package for this distribution` | The package was asked for on an unknown distribution: add `--binary` |
| `checksum mismatch` | The download is damaged or altered; nothing was installed |
| `--service needs systemd` | Without systemd, install without `--service` and run `grafeno serve` |

## The Windows setup, unattended {#the-windows-setup-unattended}

`grafeno-<version>-windows-x64-setup.exe` asks, page by page, for the program folder, the data folder, the port, whether other computers may connect, the service's account, the first administrator, the service and the PATH. Each answer is also a parameter, so it can install without questions:

| Parameter | Default | Meaning |
| --- | --- | --- |
| `/VERYSILENT /SUPPRESSMSGBOXES` | | No window and no message boxes |
| `/DIR="C:\Grafeno"` | `C:\Program Files\Grafeno` | The program folder |
| `/DATADIR="D:\GrafenoData"` | `C:\ProgramData\Grafeno\data` | The data folder |
| `/PORT=7810` | `7810` | The port |
| `/NETWORK=1` | `0` | Listen on every interface and open the port in the firewall |
| `/ACCOUNT=virtual` or `system` | `virtual` | The service runs as `NT SERVICE\Grafeno` (only Grafeno's folders) or as LocalSystem |
| `/ADMIN=admin` | `admin` | The first administrator's name |
| `/ADMINPASSWORD=…` | empty | Their password; without one, no administrator is created (the token works until one is) |
| `/TASKS="service,path"` | both | Register the service, add `grafeno` to the system PATH |

The settings always go to `C:\ProgramData\Grafeno\grafeno.toml`, with a new token. An upgrade (a newer setup over an older one) keeps the settings, the data and the service's account, and skips those questions.

```powershell
.\grafeno-0.10.0-windows-x64-setup.exe /VERYSILENT /SUPPRESSMSGBOXES `
  /DATADIR="D:\GrafenoData" /PORT=7810 /NETWORK=0 /TASKS="service,path"
grafeno config token
```

Without the service, for a program you start yourself:

```powershell
.\grafeno-0.10.0-windows-x64-setup.exe /VERYSILENT /SUPPRESSMSGBOXES /TASKS="path"
```

Uninstalling keeps the settings and the data. To remove them too, unattended:

```powershell
& "C:\Program Files\Grafeno\unins000.exe" /VERYSILENT /PURGE=1
```

The same setup is installed with `winget install GrafenoDB.Grafeno`. How the setup is built is in [Windows packages](./windows-packages.md#the-setup-grafenoiss).

## After installing

```bash
sudo grafeno doctor                 # settings, folders, database, port, service
sudo grafeno config token           # the token for the Studio and clients
sudo grafeno setup --instance team  # another instance on the same machine
```

See [Settings from scripts](./settings.md) to change any setting by command, and [Instances](../operations/instances.md) for `grafeno setup`.
