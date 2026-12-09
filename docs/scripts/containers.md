---
title: Containers
description: How the engine image starts (GRAFENO_CONFIG, GRAFENO_TOKEN, GRAFENO_DB), how to run commands in it, and the three-member test cluster with Compose.
---

# Containers

The engine's image, `ghcr.io/grafenodb/grafeno`, starts through one script, `packaging/docker/entrypoint.sh`. It decides which settings the server uses, and passes any other command to `grafeno`.

## How the image starts: `entrypoint.sh` {#entrypoint-sh}

With no command, or with `serve`, the container serves the `/data` volume, in this order:

| The container has | It runs |
| --- | --- |
| `GRAFENO_CONFIG=/path/grafeno.toml` | `grafeno serve --config` that file |
| `GRAFENO_TOKEN=…` | `grafeno serve --db /data/grafeno.redb` with that token and no settings file (`GRAFENO_DB` chooses another database file) |
| Neither | `/data/grafeno.toml`, created on the first start with a new token and `addr = "0.0.0.0:7810"`, then `grafeno serve --config` it |

The token made on the first start is **never printed** to the logs; the logs say how to read it. The server listens on every interface of the container, which is why it never starts without a token. It runs as the unprivileged user 10001.

Anything after `serve` is passed to the server, and any other command runs as `grafeno <command>`.

### Examples

The usual start: settings and token made on the first start, kept in the volume:

```bash
docker run -d --name grafeno -p 127.0.0.1:7810:7810 -v grafeno-data:/data ghcr.io/grafenodb/grafeno:0.10.1
docker logs grafeno
docker exec grafeno grafeno config token --path /data/grafeno.toml
```

A token of your own, without a settings file:

```bash
docker run -d --name grafeno -p 127.0.0.1:7810:7810 -v grafeno-data:/data \
  -e GRAFENO_TOKEN="$(openssl rand -hex 16)" ghcr.io/grafenodb/grafeno:0.10.1
```

Settings of your own, mounted read-only:

```bash
docker run -d --name grafeno -p 127.0.0.1:7810:7810 -v grafeno-data:/data \
  -v "$PWD/grafeno.toml:/etc/grafeno/grafeno.toml:ro" -e GRAFENO_CONFIG=/etc/grafeno/grafeno.toml \
  ghcr.io/grafenodb/grafeno:0.10.1
```

Server options after `serve`:

```bash
docker run -d -v grafeno-data:/data -e GRAFENO_TOKEN=secret ghcr.io/grafenodb/grafeno:0.10.1 serve --cors-origin https://studio.example.com
```

Commands, in the running container or in a one-off one:

```bash
docker exec grafeno grafeno shell --config /data/grafeno.toml -n notes -c "MATCH (n) RETURN count(n);"
docker exec grafeno grafeno config set maintenance.window 01:00-03:00 --path /data/grafeno.toml
docker exec grafeno grafeno backup --config /data/grafeno.toml /data/backup.redb
docker run --rm ghcr.io/grafenodb/grafeno:0.10.1 --version
```

A stopped container's volume, with the same image (this is what [`storage-upgrade-container.sh`](./storage-upgrade.md#containers-storage-upgrade-containersh) does):

```bash
docker stop grafeno
docker run --rm --volumes-from grafeno ghcr.io/grafenodb/grafeno:0.10.1 storage status --config /data/grafeno.toml
docker start grafeno
```

## A test cluster with Compose {#a-test-cluster-with-compose}

`packaging/compose` holds a cluster of three members on one Docker network, for trying the [cluster](../operations/cluster.md) and its runbooks on one machine. Each member holds all the data; there are two consensus groups (group 0 holds every namespace by default, group 1 is empty).

| File | What it is |
| --- | --- |
| `docker-compose.yml` | The members `m1`, `m2`, `m3`, with their volumes |
| `Dockerfile` | The image it uses, built from the sources |
| `m1.toml`, `m2.toml`, `m3.toml` | Each member's settings |
| `join-1.toml`, `join-2.toml`, `join-3.toml` | A member's settings when it rejoins from a backup |
| `drill.sh` | Runs every runbook under load ([Tests and benchmarks](./testing.md#cluster-drills-drillsh)) |

It reads these variables:

| Variable | Required | Meaning |
| --- | --- | --- |
| `GRAFENO_TOKEN` | yes | The owner's token of every member |
| `GRAFENO_CLUSTER_SECRET` | yes | The secret the members share |
| `M1_IMAGE`, `M2_IMAGE`, `M3_IMAGE` | no (`grafeno:latest`) | Each member's image: a rolling upgrade changes one at a time |
| `M1_CONFIG`, `M2_CONFIG`, `M3_CONFIG` | no (`m1.toml`…) | Each member's settings file, such as `join-2.toml` |

Compose refuses to start without the token and the secret; there are no defaults.

```bash
docker build -f packaging/compose/Dockerfile -t grafeno .
cd packaging/compose
export GRAFENO_TOKEN=$(openssl rand -hex 16)
export GRAFENO_CLUSTER_SECRET=$(openssl rand -hex 32)
docker compose up -d
curl -s http://127.0.0.1:17841/v1/cluster -H "Authorization: Bearer $GRAFENO_TOKEN"
```

The members' APIs are at `127.0.0.1:17841`, `17842` and `17843`. Upgrade one member to another image:

```bash
M2_IMAGE=grafeno:next docker compose up -d m2
```

Remove the cluster and its data:

```bash
docker compose down -v
```

## Grafeno Studio's image

The Studio's image can pass the engine's routes to an engine, so the browser talks to one address. See [Grafeno Studio scripts](./studio.md#the-studio-image-40-grafeno-proxysh).
