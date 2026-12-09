---
title: Tests and benchmarks
description: The scripts that test the engine image, drill the cluster runbooks, measure CPU per request, and rebuild the test fixtures and performance charts.
---

# Tests and benchmarks

For maintainers and anyone checking a change. Each script runs in containers or works only on the repository's own files, and removes what it creates.

## The engine image: `test-image.sh` {#the-engine-image-test-imagesh}

Runs an image of the engine through what a user does with it.

```bash
packaging/docker/test-image.sh <image> <version>
```

| Argument | Meaning |
| --- | --- |
| `<image>` | The image to test, such as `grafeno:test` |
| `<version>` | The version `grafeno --version` must print, such as `0.10.1` |

It checks, printing `ok` or `FAIL` for each: the first start makes settings and a 32-character token; the token is not in the logs, and the logs say how to read it; a request without the token gets 401; a node is written; the version; the server runs as user 10001; the settings are not readable by others; a backup from the running server; `grafeno shell` inside the container; a restart keeps the token and the data; it stops cleanly; and, started with `GRAFENO_TOKEN`, that token works and no settings file is written.

It uses ports 17899 and 17900 on 127.0.0.1, needs Docker, `curl` and `jq`, and removes its containers and volumes even when a check fails.

```bash
docker build -f packaging/linux/Dockerfile --output dist/linux .
docker buildx build -f packaging/docker/Dockerfile --platform linux/amd64 --build-arg VERSION=0.10.1 --load -t grafeno:test .
packaging/docker/test-image.sh grafeno:test 0.10.1
```

The Installers, Image and Release workflows run it on every image they build.

## Cluster drills: `drill.sh` {#cluster-drills-drillsh}

Runs every cluster runbook on the [Compose test cluster](./containers.md#a-test-cluster-with-compose) while the `drill` example writes and reads a register, and checks after each step that what it read is consistent with what it wrote:

1. a rolling upgrade from `OLD_IMAGE` to `NEW_IMAGE`, the leader first (and, while versions are mixed, that a namespace move the old members could not read is refused);
2. losing one member (the leader) for 10 seconds;
3. losing a majority for 10 seconds: writes stop, nothing is lost, they go on;
4. replacing a member's disk: out of the voters, restored from a follower's backup, back in.

At the end it checks that every member holds the same registers.

```bash
cargo build --release -p grafeno-server --example drill
docker build -f packaging/compose/Dockerfile -t grafeno:old .   # at the older commit
docker build -f packaging/compose/Dockerfile -t grafeno:new .   # at the newer commit
OLD_IMAGE=grafeno:old NEW_IMAGE=grafeno:new packaging/compose/drill.sh
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `OLD_IMAGE`, `NEW_IMAGE` | `grafeno:13.5`, `grafeno:13.6` | The images of the rolling upgrade |
| `DRILL` | `../../target/release/examples/drill` | The load program |
| `GRAFENO_TOKEN`, `GRAFENO_CLUSTER_SECRET` | random | The cluster's token and secret |
| `PYTHON` | `python3` or `python` | Reads the members' JSON answers |

Each step prints one JSON line, also kept in `packaging/compose/drill-results.jsonl`. A step whose check fails leaves its history as `drill-history-<step>.json`. It starts from empty volumes and removes them at the end. Needs Docker, `curl`, `openssl` and bash.

## CPU per request: `tools/bench-http` {#cpu-per-request-tools-bench-http}

Measures how much server CPU each request costs as concurrent users grow, for several images of the engine, in containers only.

```bash
docker build -f tools/bench-http/Dockerfile --build-arg TARGET=x86_64-unknown-linux-musl -t grafeno-bench:load .
tools/bench-http/run.sh <load image> <server image>...
tools/bench-http/check.sh <load image> <server image>
```

`run.sh` starts each server image empty with the token `bench`, loads it with the load image's `http_load` (`NODES` nodes with an index on `code`), runs each case with each number of users from another container on the same network, and reads the server's CPU from its cgroup before and after. It prints CSV: image, case, users, requests per second, p50 and p95 in ms, errors, the server's cores in use, and its CPU per request in ms. An image named `ghcr.io/…` starts as published; others run `grafeno serve`.

| Variable | Default (`run.sh`) | Default (`check.sh`) | Meaning |
| --- | --- | --- | --- |
| `NODES` | `100000` | `20000` | Nodes loaded |
| `SECONDS_EACH` | `10` | `8` | Seconds per case |
| `CASES` | `health namespaces return1 code` | `namespaces code` | `GET /health`, `GET /v1/namespaces`, GQ `RETURN 1`, an indexed `MATCH` by code |
| `USERS` | `1 16` | `1 16` | Concurrent users |

`check.sh` fails when the CPU per request with 16 users is twice or more that with 1 user, for `namespaces` or `code`. The Installers workflow runs it on the image it builds. The Dockerfile builds the engine and the load tool for one C library and allocator (`--build-arg TARGET=x86_64-unknown-linux-musl` or `x86_64-unknown-linux-gnu`, `--build-arg FEATURES=mimalloc`), so the same load can be measured on each, and the same image serves as the load image. Its options and the findings that motivated it are in `tools/bench-http/README.md`.

```bash
CASES="return1 code" USERS="1 16 64" tools/bench-http/run.sh grafeno-bench:load grafeno:test ghcr.io/grafenodb/grafeno:0.10.1 > cpu.csv
```

## Upgrade fixtures: `make.py` {#upgrade-fixtures-makepy}

`crates/grafeno/tests/fixtures/make.py` builds old versions of the engine, one commit per storage layout version, and writes a small database with each into `crates/grafeno/tests/fixtures/layout-vN.redb.gz`. The upgrade test opens every one with the current code.

```bash
python crates/grafeno/tests/fixtures/make.py          # every layout version
python crates/grafeno/tests/fixtures/make.py 17 18    # only these
```

It works in a temporary folder (`grafeno-fixtures` in the system's temp), with a git worktree per commit and a shared build folder. A new layout version adds its commit to `COMMITS` in the script. Needs git, Rust and the repository's history.

## Recall fixtures: `make-recall-fixtures.mjs` {#recall-fixtures-make-recall-fixturesmjs}

Builds the retrieval test's data in `crates/grafeno-memory/data/recall`: `longterm.json` (thousands of conversations over two years, with old decisions, some replaced later, and questions about them; from a fixed seed, so it comes out the same each time) and the vectors of every memory and question (`corpus.vectors.json`, `longterm.vectors.json`), made by a small multilingual embedding model run locally and stored as 8-bit numbers with a scale per vector.

```bash
node tools/fixtures/make-recall-fixtures.mjs <dir> <package> <models dir> <model id>
```

| Argument | Meaning |
| --- | --- |
| `<dir>` | A folder whose `node_modules` holds the library that runs the model |
| `<package>` | That library's package name |
| `<models dir>` | The folder holding the model, in that library's layout |
| `<model id>` | The model |

Nothing is downloaded: the model is read from the local folder.

## Performance charts: `build.py` {#performance-charts-buildpy}

`docs/charts/build.py` draws the charts of the engine's performance page from the CSV files in `docs/data`, as SVG in a light and a dark version (`docs/assets/charts/<name>-light.svg` and `-dark.svg`). Plain Python, no packages.

```bash
python docs/charts/build.py
```

Run it again after changing a CSV.

## The documentation's examples: `run-examples.mjs`

In this documentation's own repository, `tools/run-examples.mjs` runs every GQ example of the pages against a real engine and writes what it answered under each one; no result is typed by hand.

```bash
node tools/run-examples.mjs                       # every page, both languages
node tools/run-examples.mjs docs/gq/match.md      # one page
node tools/run-examples.mjs --check               # change nothing; fail if a result differs
GRAFENO_BIN=/usr/bin/grafeno node tools/run-examples.mjs
```

A fence written ` ```text run ` holds statements; the result goes into the ` ```text result ` fence after it. Each page gets a fresh in-memory engine. `GRAFENO_BIN` chooses the engine (default: the debug build of the engine repository next to the documentation's).
