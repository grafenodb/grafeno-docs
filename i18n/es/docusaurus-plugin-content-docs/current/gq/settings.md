---
title: Ajustes del servidor
description: Lee y cambia la configuración del servidor desde GQ — SHOW SETTINGS, ALTER SERVER SET y RESET — sin editar grafeno.toml.
---

# Ajustes del servidor

La configuración de un servidor vive en su archivo, `grafeno.toml` ([Configuración](../reference/configuration.md)). Sus propietarios pueden leerla y cambiarla desde GQ, en la consola, en Studio o en cualquier script, sin abrir el archivo:

```text
SHOW SETTINGS;
ALTER SERVER SET maintenance.window = '01:00-03:00';
ALTER SERVER SET maintenance = {compact: 'window', window: '02:00-04:00', maximum: true};
ALTER SERVER SET changes.max_age_days = 30;
ALTER SERVER RESET maintenance;
```

| Sentencia | Qué hace | Devuelve |
| --- | --- | --- |
| `SHOW SETTINGS` | cada ajuste que da el archivo | `key`, `value` |
| `ALTER SERVER SET clave = valor` | cambia un ajuste, o una sección entera con un mapa | `key`, `value`, `applied` |
| `ALTER SERVER RESET clave` | lo quita del archivo: vuelve su valor por defecto | `key`, `reset`, `applied` |

Una **clave** es un nombre (`addr`) o una sección y un nombre (`maintenance.window`). Un **valor** es un literal: un texto, un número, un booleano, una lista o un mapa. Un mapa cambia una sección entera, reemplazando lo que tenía.

## Cuándo se aplica un cambio

Lo dice `applied`:

- `now`: el mantenimiento (`maintenance`, `maintenance.*`). Un servidor en marcha lo vuelve a leer al instante: una ventana nueva, `compact = "off"` o volver al valor por defecto cuentan desde su siguiente revisión.
- `when the server restarts`: cualquier otro ajuste. Queda en el archivo al instante, y el servidor lo usa al reiniciarse.

## Qué se revisa

Antes de escribir el archivo, se lee como lo lee el servidor: una clave desconocida, un valor del tipo equivocado o una ventana como `'25:00-26:00'` se rechazan, y el archivo queda como estaba. Se conservan los comentarios y el orden del archivo, que se reemplaza en un solo paso, nunca a medio escribir.

## Secretos

El token y el secreto del clúster se muestran como `(hidden)` y no se cambian aquí: el token se rota con `grafeno config token --rotate`.

## Quién puede

Solo los propietarios del servidor (su token, o una cuenta de superusuario), y solo en un servidor iniciado desde un archivo de configuración (`grafeno serve --config`, los servicios). A los demás se les rechaza.

## Lo mismo desde la terminal

`grafeno config` hace lo mismo sobre el archivo, con el servidor en marcha o no. Solo escribe el archivo: un servidor en marcha toma el cambio al reiniciarse (para el mantenimiento al instante, usa también `ALTER SERVER SET`).

```bash
grafeno config get                          # todos los ajustes
grafeno config get maintenance.window
grafeno config set maintenance.window 01:00-03:00
grafeno config set maintenance '{"compact": "off"}'
grafeno config unset maintenance
```

Un valor se lee como JSON cuando es JSON válido (`30`, `true`, `{"compact": "off"}`); si no, como texto. `--path F` elige otro archivo; `get --json` imprime JSON.
