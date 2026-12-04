---
title: Contenedores
description: Cómo arranca la imagen del motor (GRAFENO_CONFIG, GRAFENO_TOKEN, GRAFENO_DB), cómo ejecutar comandos en ella, y el clúster de prueba de tres miembros con Compose.
---

# Contenedores

La imagen del motor, `ghcr.io/grafenodb/grafeno`, arranca con un solo script, `packaging/docker/entrypoint.sh`. Decide qué ajustes usa el servidor y pasa cualquier otro comando a `grafeno`.

## Cómo arranca la imagen: `entrypoint.sh` {#entrypoint-sh}

Sin comando, o con `serve`, el contenedor sirve el volumen `/data`, en este orden:

| El contenedor tiene | Ejecuta |
| --- | --- |
| `GRAFENO_CONFIG=/ruta/grafeno.toml` | `grafeno serve --config` ese archivo |
| `GRAFENO_TOKEN=…` | `grafeno serve --db /data/grafeno.redb` con ese token y sin archivo de ajustes (`GRAFENO_DB` elige otro archivo de base) |
| Ninguno | `/data/grafeno.toml`, creado en el primer arranque con un token nuevo y `addr = "0.0.0.0:7810"`, y luego `grafeno serve --config` con él |

El token del primer arranque **nunca se imprime** en los registros; los registros dicen cómo leerlo. El servidor escucha en todas las interfaces del contenedor, por eso nunca arranca sin token. Corre como el usuario sin privilegios 10001.

Lo que va después de `serve` se pasa al servidor, y cualquier otro comando corre como `grafeno <comando>`.

### Ejemplos

El arranque habitual: ajustes y token creados en el primer arranque, guardados en el volumen:

```bash
docker run -d --name grafeno -p 127.0.0.1:7810:7810 -v grafeno-data:/data ghcr.io/grafenodb/grafeno:0.7.1
docker logs grafeno
docker exec grafeno grafeno config token --path /data/grafeno.toml
```

Un token propio, sin archivo de ajustes:

```bash
docker run -d --name grafeno -p 127.0.0.1:7810:7810 -v grafeno-data:/data \
  -e GRAFENO_TOKEN="$(openssl rand -hex 16)" ghcr.io/grafenodb/grafeno:0.7.1
```

Ajustes propios, montados de solo lectura:

```bash
docker run -d --name grafeno -p 127.0.0.1:7810:7810 -v grafeno-data:/data \
  -v "$PWD/grafeno.toml:/etc/grafeno/grafeno.toml:ro" -e GRAFENO_CONFIG=/etc/grafeno/grafeno.toml \
  ghcr.io/grafenodb/grafeno:0.7.1
```

Opciones del servidor después de `serve`:

```bash
docker run -d -v grafeno-data:/data -e GRAFENO_TOKEN=secret ghcr.io/grafenodb/grafeno:0.7.1 serve --cors-origin https://studio.example.com
```

Comandos, en el contenedor en marcha o en uno de un solo uso:

```bash
docker exec grafeno grafeno shell --config /data/grafeno.toml -n notes -c "MATCH (n) RETURN count(n);"
docker exec grafeno grafeno config set maintenance.window 01:00-03:00 --path /data/grafeno.toml
docker exec grafeno grafeno backup --config /data/grafeno.toml /data/backup.redb
docker run --rm ghcr.io/grafenodb/grafeno:0.7.1 --version
```

El volumen de un contenedor detenido, con la misma imagen (es lo que hace [`storage-upgrade-container.sh`](./storage-upgrade.md#containers-storage-upgrade-containersh)):

```bash
docker stop grafeno
docker run --rm --volumes-from grafeno ghcr.io/grafenodb/grafeno:0.7.1 storage status --config /data/grafeno.toml
docker start grafeno
```

## Un clúster de prueba con Compose {#a-test-cluster-with-compose}

`packaging/compose` tiene un clúster de tres miembros en una red de Docker, para probar el [clúster](../operations/cluster.md) y sus procedimientos en una sola máquina. Cada miembro guarda todos los datos; hay dos grupos de consenso (el grupo 0 tiene todos los espacios de nombres por defecto, el grupo 1 está vacío).

| Archivo | Qué es |
| --- | --- |
| `docker-compose.yml` | Los miembros `m1`, `m2`, `m3`, con sus volúmenes |
| `Dockerfile` | La imagen que usa, construida desde las fuentes |
| `m1.toml`, `m2.toml`, `m3.toml` | Los ajustes de cada miembro |
| `join-1.toml`, `join-2.toml`, `join-3.toml` | Los ajustes de un miembro que vuelve desde un respaldo |
| `drill.sh` | Ejecuta todos los procedimientos bajo carga ([Pruebas y mediciones](./testing.md#cluster-drills-drillsh)) |

Lee estas variables:

| Variable | Obligatoria | Significado |
| --- | --- | --- |
| `GRAFENO_TOKEN` | sí | El token de propietario de todos los miembros |
| `GRAFENO_CLUSTER_SECRET` | sí | El secreto que comparten los miembros |
| `M1_IMAGE`, `M2_IMAGE`, `M3_IMAGE` | no (`grafeno:latest`) | La imagen de cada miembro: una actualización escalonada cambia una a la vez |
| `M1_CONFIG`, `M2_CONFIG`, `M3_CONFIG` | no (`m1.toml`…) | El archivo de ajustes de cada miembro, como `join-2.toml` |

Compose se niega a arrancar sin el token y el secreto; no hay valores predeterminados.

```bash
docker build -f packaging/compose/Dockerfile -t grafeno .
cd packaging/compose
export GRAFENO_TOKEN=$(openssl rand -hex 16)
export GRAFENO_CLUSTER_SECRET=$(openssl rand -hex 32)
docker compose up -d
curl -s http://127.0.0.1:17841/v1/cluster -H "Authorization: Bearer $GRAFENO_TOKEN"
```

Las API de los miembros están en `127.0.0.1:17841`, `17842` y `17843`. Para pasar un miembro a otra imagen:

```bash
M2_IMAGE=grafeno:next docker compose up -d m2
```

Para quitar el clúster y sus datos:

```bash
docker compose down -v
```

## La imagen de Grafeno Studio

La imagen del Studio puede pasar las rutas del motor a un motor, para que el navegador hable con una sola dirección. Consulta [Scripts de Grafeno Studio](./studio.md#the-studio-image-40-grafeno-proxysh).
