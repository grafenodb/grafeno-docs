---
title: Settings from scripts
description: grafeno config creates the settings file and reads or changes any setting by command, for a Linux service, the Windows service and a container.
---

# Settings from scripts

Every setting of a server can be changed by command, so no script, installer or runbook needs to edit `grafeno.toml` by hand. `grafeno config` writes the file the way the server reads it, keeps its comments, and refuses a value the server would not take.

| Command | What it does |
| --- | --- |
| `grafeno config init` | Writes a new settings file with a random token |
| `grafeno config path` | Prints where installers keep the settings on this system |
| `grafeno config token` | Prints the token; `--rotate` replaces it on the running server |
| `grafeno config get [KEY]` | Prints one setting, a section, or all of them; secrets are hidden |
| `grafeno config set KEY VALUE` | Sets one setting, checked first |
| `grafeno config unset KEY` | Removes a setting: its default applies again |

Every command except `path` takes `--path FILE`. Without it, they use the system's location:

| System | Default settings file |
| --- | --- |
| Linux | `/etc/grafeno/grafeno.toml` |
| Windows | `C:\ProgramData\Grafeno\grafeno.toml` |
| The container image | none: pass `--path /data/grafeno.toml` |

The settings themselves are listed in [Configuration](../reference/configuration.md).

## `grafeno config init`

| Option | Default | Meaning |
| --- | --- | --- |
| `--path FILE` | the system location | Where to write it |
| `--db FILE` | `grafeno.redb` in a data folder next to the settings | The database the server opens |
| `--addr HOST:PORT` | `127.0.0.1:7810` | Where the server listens |
| `--force` | off | Replace an existing file, and its token |

Without `--force` it never replaces a file: it fails with `already exists (use --force to replace it)`. The installers, the packages and the container image all create their settings with it.

```bash
grafeno config init --path ./grafeno.toml --db ./data/grafeno.redb
grafeno serve --config ./grafeno.toml
```

## `grafeno config get`

With a key, it prints that value; with a section name (`memory`, `maintenance`), the section as JSON; without a key, every setting the file gives. `--json` prints JSON. The token and the cluster secret show as `(hidden)`.

```bash
grafeno config get                      # every setting in the file
grafeno config get maintenance.window   # one value
grafeno config get memory               # a section
grafeno config get --json               # all of it, for another program
```

A key the file does not give prints `does not give KEY: its default applies` and exits with 1, so a script can tell a setting that was set from one that was not:

```bash
if ! grafeno config get maintenance.window >/dev/null 2>&1; then
  echo "the default window applies"
fi
```

## `grafeno config set`

The key is a setting's name, with a dot between a section and its field (`memory.cache_mb`). The value is JSON when it reads as JSON (`true`, `600`, `["*"]`, `{"compact": "off"}`), and text otherwise (`02:00-04:00`, `eventual`).

```bash
grafeno config set maintenance.window 02:00-04:00
grafeno config set durability eventual
grafeno config set memory.cache_mb 128
grafeno config set query.timeout_secs 60
grafeno config set cors_origins '["https://studio.example.com"]'
grafeno config set maintenance '{"compact": "off"}'
grafeno config set addr 0.0.0.0:7810
```

Each one says what it wrote and when the server takes it. The value is checked as the server would read it; one it would refuse changes nothing and exits with 1:

| Command | Answer |
| --- | --- |
| `grafeno config set maintenance.window banana` | `not taken: [maintenance] window "banana" is not HH:MM-HH:MM` |
| `grafeno config set server.addr 0.0.0.0:7810` | `not taken: … unknown field 'server'`, followed by the names that exist |

### When the server takes it

| Setting | A running server takes it |
| --- | --- |
| `[maintenance]` | At once with GQ `ALTER SERVER SET` (see [Server settings](../gq/settings.md)), otherwise when it restarts |
| Anything else | When it restarts |

So a script changes the file and then restarts the service:

```bash
# Linux service
sudo grafeno config set memory.cache_mb 128
sudo systemctl restart grafeno

# Another instance on the same machine
sudo grafeno config set memory.cache_mb 128 --path /etc/grafeno/team.toml
sudo systemctl restart grafeno@team
```

```powershell
# Windows service (as administrator)
grafeno config set memory.cache_mb 128
Restart-Service Grafeno
```

```bash
# A container from the image
docker exec grafeno grafeno config set memory.cache_mb 128 --path /data/grafeno.toml
docker restart grafeno
```

For the maintenance window, change the file and tell the running server, so it holds after a restart too:

```bash
sudo grafeno config set maintenance.window 02:00-04:00
grafeno shell --config /etc/grafeno/grafeno.toml -c "ALTER SERVER SET maintenance.window = '02:00-04:00';"
```

## `grafeno config unset`

Removes a setting (or a whole section) from the file: its default applies again, on a running server when it restarts.

```bash
sudo grafeno config unset maintenance.window
sudo grafeno config unset memory
```

## `grafeno config token`

Prints the token of a settings file: what Grafeno Studio, the shell and clients need. Keep it out of shell history by reading it into a variable:

```bash
TOKEN=$(sudo grafeno config token)
curl -s http://127.0.0.1:7810/v1/namespaces -H "Authorization: Bearer $TOKEN"
```

`--rotate` asks the running server for a new token: the server replaces it at once (the old one stops working), writes it to the file, and the command prints it.

```bash
sudo grafeno config token --rotate
```

In a container:

```bash
docker exec grafeno grafeno config token --path /data/grafeno.toml
```

## `grafeno config path`

Prints the default location above. Scripts use it to find the file without knowing the system:

```bash
CONFIG=$(grafeno config path)
grafeno storage status --config "$CONFIG"
```
