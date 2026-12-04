---
title: Ajustes desde scripts
description: grafeno config crea el archivo de ajustes y lee o cambia cualquier ajuste por comando, para un servicio de Linux, el servicio de Windows y un contenedor.
---

# Ajustes desde scripts

Cada ajuste de un servidor puede cambiarse por comando, así que ningún script, instalador ni procedimiento necesita editar `grafeno.toml` a mano. `grafeno config` escribe el archivo tal como lo lee el servidor, conserva sus comentarios y rechaza un valor que el servidor no aceptaría.

| Comando | Qué hace |
| --- | --- |
| `grafeno config init` | Escribe un archivo de ajustes nuevo con un token aleatorio |
| `grafeno config path` | Imprime dónde guardan los ajustes los instaladores en este sistema |
| `grafeno config token` | Imprime el token; `--rotate` lo reemplaza en el servidor en marcha |
| `grafeno config get [CLAVE]` | Imprime un ajuste, una sección o todos; los secretos se ocultan |
| `grafeno config set CLAVE VALOR` | Define un ajuste, comprobado antes |
| `grafeno config unset CLAVE` | Quita un ajuste: vuelve a regir su valor predeterminado |

Todos los comandos salvo `path` aceptan `--path ARCHIVO`. Sin él, usan la ubicación del sistema:

| Sistema | Archivo de ajustes predeterminado |
| --- | --- |
| Linux | `/etc/grafeno/grafeno.toml` |
| Windows | `C:\ProgramData\Grafeno\grafeno.toml` |
| La imagen de contenedor | ninguno: pasa `--path /data/grafeno.toml` |

Los ajustes en sí están en [Configuración](../reference/configuration.md).

## `grafeno config init`

| Opción | Predeterminado | Significado |
| --- | --- | --- |
| `--path ARCHIVO` | la ubicación del sistema | Dónde escribirlo |
| `--db ARCHIVO` | `grafeno.redb` en una carpeta de datos junto a los ajustes | La base que abre el servidor |
| `--addr HOST:PUERTO` | `127.0.0.1:7810` | Dónde escucha el servidor |
| `--force` | no | Reemplazar un archivo existente, y su token |

Sin `--force` nunca reemplaza un archivo: falla con `already exists (use --force to replace it)`. Los instaladores, los paquetes y la imagen de contenedor crean sus ajustes con él.

```bash
grafeno config init --path ./grafeno.toml --db ./data/grafeno.redb
grafeno serve --config ./grafeno.toml
```

## `grafeno config get`

Con una clave imprime ese valor; con el nombre de una sección (`memory`, `maintenance`), la sección como JSON; sin clave, todos los ajustes que da el archivo. `--json` imprime JSON. El token y el secreto del clúster aparecen como `(hidden)`.

```bash
grafeno config get                      # todos los ajustes del archivo
grafeno config get maintenance.window   # un valor
grafeno config get memory               # una sección
grafeno config get --json               # todo, para otro programa
```

Una clave que el archivo no da imprime `does not give CLAVE: its default applies` y termina con 1, así que un script distingue un ajuste definido de uno que no lo está:

```bash
if ! grafeno config get maintenance.window >/dev/null 2>&1; then
  echo "rige la ventana predeterminada"
fi
```

## `grafeno config set`

La clave es el nombre de un ajuste, con un punto entre la sección y su campo (`memory.cache_mb`). El valor es JSON cuando se lee como JSON (`true`, `600`, `["*"]`, `{"compact": "off"}`), y texto en otro caso (`02:00-04:00`, `eventual`).

```bash
grafeno config set maintenance.window 02:00-04:00
grafeno config set durability eventual
grafeno config set memory.cache_mb 128
grafeno config set query.timeout_secs 60
grafeno config set cors_origins '["https://studio.example.com"]'
grafeno config set maintenance '{"compact": "off"}'
grafeno config set addr 0.0.0.0:7810
```

Cada uno dice qué escribió y cuándo lo toma el servidor. El valor se comprueba como lo leería el servidor; uno que rechazaría no cambia nada y termina con 1:

| Comando | Respuesta |
| --- | --- |
| `grafeno config set maintenance.window banana` | `not taken: [maintenance] window "banana" is not HH:MM-HH:MM` |
| `grafeno config set server.addr 0.0.0.0:7810` | `not taken: … unknown field 'server'`, seguido de los nombres que existen |

### Cuándo lo toma el servidor

| Ajuste | Un servidor en marcha lo toma |
| --- | --- |
| `[maintenance]` | Al instante con GQ `ALTER SERVER SET` (ver [Ajustes del servidor](../gq/settings.md)); si no, al reiniciar |
| Cualquier otro | Al reiniciar |

Así que un script cambia el archivo y luego reinicia el servicio:

```bash
# Servicio de Linux
sudo grafeno config set memory.cache_mb 128
sudo systemctl restart grafeno

# Otra instancia en la misma máquina
sudo grafeno config set memory.cache_mb 128 --path /etc/grafeno/team.toml
sudo systemctl restart grafeno@team
```

```powershell
# Servicio de Windows (como administrador)
grafeno config set memory.cache_mb 128
Restart-Service Grafeno
```

```bash
# Un contenedor de la imagen
docker exec grafeno grafeno config set memory.cache_mb 128 --path /data/grafeno.toml
docker restart grafeno
```

Para la ventana de mantenimiento, cambia el archivo y avisa al servidor en marcha, para que se mantenga también tras un reinicio:

```bash
sudo grafeno config set maintenance.window 02:00-04:00
grafeno shell --config /etc/grafeno/grafeno.toml -c "ALTER SERVER SET maintenance.window = '02:00-04:00';"
```

## `grafeno config unset`

Quita un ajuste (o una sección entera) del archivo: vuelve a regir su valor predeterminado, en un servidor en marcha cuando reinicie.

```bash
sudo grafeno config unset maintenance.window
sudo grafeno config unset memory
```

## `grafeno config token`

Imprime el token de un archivo de ajustes: lo que necesitan Grafeno Studio, la consola y los clientes. Mantenlo fuera del historial de la shell leyéndolo en una variable:

```bash
TOKEN=$(sudo grafeno config token)
curl -s http://127.0.0.1:7810/v1/namespaces -H "Authorization: Bearer $TOKEN"
```

`--rotate` pide un token nuevo al servidor en marcha: el servidor lo reemplaza al instante (el anterior deja de servir), lo escribe en el archivo, y el comando lo imprime.

```bash
sudo grafeno config token --rotate
```

En un contenedor:

```bash
docker exec grafeno grafeno config token --path /data/grafeno.toml
```

## `grafeno config path`

Imprime la ubicación predeterminada de arriba. Los scripts la usan para encontrar el archivo sin conocer el sistema:

```bash
CONFIG=$(grafeno config path)
grafeno storage status --config "$CONFIG"
```
