---
title: Server settings
description: Read and change the server's settings from GQ — SHOW SETTINGS, ALTER SERVER SET and RESET — without editing grafeno.toml.
---

# Server settings

A server's settings live in its file, `grafeno.toml` ([Configuration](../reference/configuration.md)). Its owners can read and change them from GQ, in the shell, in Studio or in any script, without opening the file:

```text
SHOW SETTINGS;
ALTER SERVER SET maintenance.window = '01:00-03:00';
ALTER SERVER SET maintenance = {compact: 'window', window: '02:00-04:00', maximum: true};
ALTER SERVER SET changes.max_age_days = 30;
ALTER SERVER RESET maintenance;
```

| Statement | What it does | Returns |
| --- | --- | --- |
| `SHOW SETTINGS` | every setting the file gives | `key`, `value` |
| `ALTER SERVER SET key = value` | sets one setting, or a whole section with a map | `key`, `value`, `applied` |
| `ALTER SERVER RESET key` | takes it out of the file: its default applies again | `key`, `reset`, `applied` |

A **key** is a name (`addr`) or a section and a name (`maintenance.window`). A **value** is a literal: a string, a number, a boolean, a list or a map. A map sets a section whole, replacing what it had.

## When a change takes effect

`applied` says it:

- `now`: the maintenance (`maintenance`, `maintenance.*`). A running server reads it again at once: a new window, `compact = "off"` or a reset to the default counts from its next look.
- `when the server restarts`: every other setting. It is in the file at once, and the server uses it once restarted.

## What is checked

Before the file is written, it is read as the server reads it: an unknown key, a value of the wrong type or a window such as `'25:00-26:00'` is refused, and the file is left as it was. Comments and the order of the file are kept, and the file is replaced in one step, never half written.

## Secrets

The token and the cluster's secret show as `(hidden)` and cannot be set here: rotate the token with `grafeno config token --rotate`.

## Who may

Only the server's owners (its token, or a superuser account), and only on a server started from a settings file (`grafeno serve --config`, the services). Other callers are refused.

## The same from a shell

`grafeno config` does the same on the file, with the server running or not. It writes only the file: a running server takes the change when it restarts (for the maintenance at once, use `ALTER SERVER SET` as well).

```bash
grafeno config get                          # every setting
grafeno config get maintenance.window
grafeno config set maintenance.window 01:00-03:00
grafeno config set maintenance '{"compact": "off"}'
grafeno config unset maintenance
```

A value is read as JSON when it is valid JSON (`30`, `true`, `{"compact": "off"}`), otherwise as a string. `--path F` picks another file; `get --json` prints JSON.
