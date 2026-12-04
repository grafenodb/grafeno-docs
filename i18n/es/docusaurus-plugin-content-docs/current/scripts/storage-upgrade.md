---
title: Actualizar el almacenamiento
description: storage-upgrade.sh, storage-upgrade.ps1 y storage-upgrade-container.sh llevan la base de un servicio a los formatos de almacenamiento actuales, deteniéndolo y arrancándolo alrededor de la migración.
---

# Actualizar el almacenamiento

Una base escrita por una versión anterior se abre tal como está, y `grafeno storage apply` lleva lo que guarda a los formatos actuales ([Almacenamiento y migraciones](../operations/storage.md)). La migración necesita el archivo para sí, así que el servidor debe estar detenido mientras corre. Tres scripts del repositorio del motor, en `packaging/scripts`, hacen toda la secuencia para un servicio:

1. muestran el archivo y el plan, sin cambiar nada;
2. preguntan antes de seguir (salvo que se les diga que sí);
3. detienen el servicio, migran (el archivo se copia antes, como `<archivo>.before-<id>.redb`) y vuelven a arrancar el servicio **pase lo que pase**.

| Script | Para |
| --- | --- |
| `storage-upgrade.sh` | Un servicio de systemd en Linux: la instancia predeterminada o una con nombre |
| `storage-upgrade.ps1` | El servicio de Windows |
| `storage-upgrade-container.sh` | Un contenedor de la imagen, o un servicio de Compose |

Los tres migran con las mismas opciones si no reciben otras:

```text
--encoding compressed --reindex-existing --fulltext postings --vector-links numbers --verify --compact
```

Es decir: registros comprimidos con diccionarios, todos los índices reconstruidos, texto completo con postings, enlaces vectoriales como números, cada espacio de nombres comprobado contra un resumen tomado antes, y el archivo compactado al final. Se puede dar cualquier opción de `grafeno storage apply` en su lugar (ver la tabla en [Almacenamiento y migraciones](../operations/storage.md#poner-un-archivo-al-día)).

Ten libre en disco cerca del doble de la base: la copia y el archivo migrado.

## Linux: `storage-upgrade.sh` {#linux-storage-upgradesh}

```bash
sudo packaging/scripts/storage-upgrade.sh [instancia] [--yes] [opciones de apply…]
```

| Argumento | Predeterminado | Significado |
| --- | --- | --- |
| `instancia` | `grafeno` | `grafeno` es la instancia predeterminada (unidad `grafeno.service`, ajustes `/etc/grafeno/grafeno.toml`); un nombre `NOMBRE` es `grafeno@NOMBRE.service` con `/etc/grafeno/NOMBRE.toml` |
| `--yes` | pregunta | No preguntar antes de detener el servicio |
| opciones de apply | las de arriba | Se pasan a `grafeno storage plan` y `apply` |

Necesita `grafeno` en el PATH y el archivo de ajustes de la instancia; si no, se detiene con `no settings at …` antes de tocar nada. Ejecutado como root, migra como el usuario `grafeno`, para que los archivos que escribe conserven el dueño del servicio. Si el servicio no estaba en marcha, queda detenido.

Ejemplos:

```bash
# La instancia predeterminada, preguntando antes
sudo packaging/scripts/storage-upgrade.sh

# La instancia "team", sin preguntar (para automatización)
sudo packaging/scripts/storage-upgrade.sh team --yes

# Solo comprimir y comprobar; dejar índices y vectores como están
sudo packaging/scripts/storage-upgrade.sh --yes --encoding compressed --verify
```

Si la migración se detiene a medias (un corte de luz, un disco lleno), el archivo es válido y está migrado en parte. El script lo dice, arranca el servicio y termina con el código de la migración. Termínala con el servicio detenido:

```bash
sudo systemctl stop grafeno
sudo -u grafeno grafeno storage resume --config /etc/grafeno/grafeno.toml
sudo systemctl start grafeno
```

## Windows: `storage-upgrade.ps1` {#windows-storage-upgradeps1}

Ejecútalo en un PowerShell abierto como administrador:

```powershell
packaging\scripts\storage-upgrade.ps1 [-Yes] [-Options "--encoding","compressed",...] [-Service Grafeno] [-Config <archivo>]
```

| Parámetro | Predeterminado | Significado |
| --- | --- | --- |
| `-Yes` | pregunta | No preguntar antes de detener el servicio |
| `-Options` | las de arriba | Las opciones de apply, una palabra por elemento |
| `-Service` | `Grafeno` | El nombre del servicio de Windows |
| `-Config` | `C:\ProgramData\Grafeno\grafeno.toml` | Sus ajustes |

Migra con el propio `grafeno.exe` del servicio (con el que está registrado), así que la migración y el servicio son la misma versión.

```powershell
# Preguntando antes
.\packaging\scripts\storage-upgrade.ps1

# Sin preguntas
.\packaging\scripts\storage-upgrade.ps1 -Yes

# Solo postings de texto completo y una comprobación
.\packaging\scripts\storage-upgrade.ps1 -Yes -Options "--fulltext","postings","--reindex-existing","--verify"
```

Si se detiene a medias, termina con el servicio detenido:

```powershell
Stop-Service Grafeno
grafeno storage resume --config "C:\ProgramData\Grafeno\grafeno.toml"
Start-Service Grafeno
```

## Contenedores: `storage-upgrade-container.sh` {#containers-storage-upgrade-containersh}

```bash
packaging/scripts/storage-upgrade-container.sh <contenedor> [--yes] [opciones de apply…]
packaging/scripts/storage-upgrade-container.sh --compose <servicio> [--yes] [opciones de apply…]
packaging/scripts/storage-upgrade-container.sh <contenedor> resume
```

| Argumento | Significado |
| --- | --- |
| `<contenedor>` | Un contenedor de la imagen del motor: se detiene, sus volúmenes los migra un contenedor de un solo uso de **la misma imagen**, y vuelve a arrancar |
| `--compose <servicio>` | Un servicio de Compose: se detiene con `docker compose stop`, se migra con `docker compose run --rm --no-deps` y vuelve a arrancar. Ejecútalo en la carpeta del proyecto de Compose |
| `--yes` | No preguntar |
| `resume` | En lugar de opciones de apply: terminar una migración que se detuvo |

El archivo de ajustes es el `GRAFENO_CONFIG` del contenedor, o `/data/grafeno.toml` (el que crea la imagen en su primer arranque). Para Compose es `/data/grafeno.toml`.

```bash
# Un contenedor llamado "grafeno"
packaging/scripts/storage-upgrade-container.sh grafeno --yes

# Un servicio de Compose llamado "engine"
cd deploy && ../packaging/scripts/storage-upgrade-container.sh --compose engine --yes

# Terminar una migración que se detuvo
packaging/scripts/storage-upgrade-container.sh grafeno resume
```

Sobre un contenedor con un espacio de nombres, imprimió el plan (diccionarios por entrenar, registros por recodificar, el resumen del espacio de nombres), migró, verificó el valor de cada registro, compactó el archivo, nombró la copia que dejó en `/data` y terminó con `Done; grafeno is running again.`

## A mano

Los scripts solo envuelven estos comandos, que también funcionan por sí solos:

```bash
sudo systemctl stop grafeno
sudo -u grafeno grafeno storage plan  --config /etc/grafeno/grafeno.toml --encoding compressed --verify
sudo -u grafeno grafeno storage apply --config /etc/grafeno/grafeno.toml --encoding compressed --verify
sudo systemctl start grafeno
```

Un servidor en marcha también puede migrarse sin detenerse, con `POST /v1/storage/migrations` ([Almacenamiento y migraciones](../operations/storage.md#con-el-servidor-en-marcha)).
