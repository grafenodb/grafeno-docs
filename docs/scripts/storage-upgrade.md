---
title: Storage upgrades
description: storage-upgrade.sh, storage-upgrade.ps1 and storage-upgrade-container.sh bring a service's database up to the current storage formats, stopping and starting it around the migration.
---

# Storage upgrades

A database written by an earlier release opens as it is, and `grafeno storage apply` brings what it holds up to the current formats ([Storage and migrations](../operations/storage.md)). The migration needs the file to itself, so the server must be stopped while it runs. Three scripts in the engine's repository, in `packaging/scripts`, do the whole sequence for a service:

1. show the file and the plan, changing nothing;
2. ask before going on (unless told yes);
3. stop the service, migrate (the file is copied first, as `<file>.before-<id>.redb`), and start the service again **whatever happened**.

| Script | For |
| --- | --- |
| `storage-upgrade.sh` | A systemd service on Linux: the default instance or a named one |
| `storage-upgrade.ps1` | The Windows service |
| `storage-upgrade-container.sh` | A container started from the image, or a Compose service |

All three migrate with the same options unless given others:

```text
--encoding compressed --reindex-existing --fulltext postings --vector-links numbers --verify --compact
```

That is: compressed records with dictionaries, every index rebuilt, full-text postings, vector links as numbers, each namespace checked against a digest taken before, and the file packed at the end. Any option of `grafeno storage apply` can be given instead (see the table in [Storage and migrations](../operations/storage.md#bring-a-file-up-to-date)).

Keep free disk space for about twice the database: the copy and the migrated file.

## Linux: `storage-upgrade.sh` {#linux-storage-upgradesh}

```bash
sudo packaging/scripts/storage-upgrade.sh [instance] [--yes] [apply options…]
```

| Argument | Default | Meaning |
| --- | --- | --- |
| `instance` | `grafeno` | `grafeno` is the default instance (unit `grafeno.service`, settings `/etc/grafeno/grafeno.toml`); a name `NAME` is `grafeno@NAME.service` with `/etc/grafeno/NAME.toml` |
| `--yes` | asks | Do not ask before stopping the service |
| apply options | the defaults above | Passed to `grafeno storage plan` and `apply` |

It needs `grafeno` on the PATH and the settings file of the instance; otherwise it stops with `no settings at …` before touching anything. Run as root, it migrates as the `grafeno` user, so the files it writes keep the service's owner. If the service was not running, it is left stopped.

Examples:

```bash
# The default instance, asking first
sudo packaging/scripts/storage-upgrade.sh

# The instance "team", without asking (for automation)
sudo packaging/scripts/storage-upgrade.sh team --yes

# Only compress, and check; leave indexes and vectors as they are
sudo packaging/scripts/storage-upgrade.sh --yes --encoding compressed --verify
```

When the migration stops halfway (a power cut, a full disk), the file is valid and partly migrated. The script says so, starts the service, and exits with the migration's code. Finish it with the service stopped:

```bash
sudo systemctl stop grafeno
sudo -u grafeno grafeno storage resume --config /etc/grafeno/grafeno.toml
sudo systemctl start grafeno
```

## Windows: `storage-upgrade.ps1` {#windows-storage-upgradeps1}

Run it in a PowerShell opened as administrator:

```powershell
packaging\scripts\storage-upgrade.ps1 [-Yes] [-Options "--encoding","compressed",...] [-Service Grafeno] [-Config <file>]
```

| Parameter | Default | Meaning |
| --- | --- | --- |
| `-Yes` | asks | Do not ask before stopping the service |
| `-Options` | the defaults above | The apply options, one array item per word |
| `-Service` | `Grafeno` | The Windows service's name |
| `-Config` | `C:\ProgramData\Grafeno\grafeno.toml` | Its settings |

It runs the migration with the service's own `grafeno.exe` (the one the service is registered with), so the migration and the service are the same release.

```powershell
# Asking first
.\packaging\scripts\storage-upgrade.ps1

# Unattended
.\packaging\scripts\storage-upgrade.ps1 -Yes

# Only full-text postings and a check
.\packaging\scripts\storage-upgrade.ps1 -Yes -Options "--fulltext","postings","--reindex-existing","--verify"
```

If it stops halfway, finish with the service stopped:

```powershell
Stop-Service Grafeno
grafeno storage resume --config "C:\ProgramData\Grafeno\grafeno.toml"
Start-Service Grafeno
```

## Containers: `storage-upgrade-container.sh` {#containers-storage-upgrade-containersh}

```bash
packaging/scripts/storage-upgrade-container.sh <container> [--yes] [apply options…]
packaging/scripts/storage-upgrade-container.sh --compose <service> [--yes] [apply options…]
packaging/scripts/storage-upgrade-container.sh <container> resume
```

| Argument | Meaning |
| --- | --- |
| `<container>` | A container started from the engine's image: it is stopped, its volumes are migrated by a one-off container of **the same image**, and it is started again |
| `--compose <service>` | A Compose service: stopped with `docker compose stop`, migrated with `docker compose run --rm --no-deps`, started again. Run it in the Compose project's folder |
| `--yes` | Do not ask |
| `resume` | Instead of apply options: finish a migration that stopped |

The settings file is the container's `GRAFENO_CONFIG`, or `/data/grafeno.toml` (what the image creates on its first start). For Compose it is `/data/grafeno.toml`.

```bash
# A container named "grafeno"
packaging/scripts/storage-upgrade-container.sh grafeno --yes

# A Compose service named "engine"
cd deploy && ../packaging/scripts/storage-upgrade-container.sh --compose engine --yes

# Finish a migration that stopped
packaging/scripts/storage-upgrade-container.sh grafeno resume
```

Run on a container holding one namespace, it printed the plan (dictionaries to train, records to re-encode, the namespace's digest), migrated, verified every record's value, packed the file, named the copy it kept in `/data`, and ended with `Done; grafeno is running again.`

## By hand

The scripts only wrap these commands, which also work on their own:

```bash
sudo systemctl stop grafeno
sudo -u grafeno grafeno storage plan  --config /etc/grafeno/grafeno.toml --encoding compressed --verify
sudo -u grafeno grafeno storage apply --config /etc/grafeno/grafeno.toml --encoding compressed --verify
sudo systemctl start grafeno
```

A running server can also migrate itself without stopping, through `POST /v1/storage/migrations` ([Storage and migrations](../operations/storage.md#on-a-running-server)).
