---
title: Pruebas y mediciones
description: Los scripts que prueban la imagen del motor, ensayan los procedimientos del clúster, miden la CPU por petición y regeneran los datos de prueba y los gráficos de rendimiento.
---

# Pruebas y mediciones

Para quienes mantienen Grafeno y para revisar un cambio. Cada script corre en contenedores o trabaja solo con archivos del propio repositorio, y quita lo que crea.

## La imagen del motor: `test-image.sh` {#the-engine-image-test-imagesh}

Recorre con una imagen del motor lo que hace un usuario.

```bash
packaging/docker/test-image.sh <imagen> <versión>
```

| Argumento | Significado |
| --- | --- |
| `<imagen>` | La imagen a probar, como `grafeno:test` |
| `<versión>` | La versión que debe imprimir `grafeno --version`, como `0.7.1` |

Comprueba, imprimiendo `ok` o `FAIL` para cada punto: el primer arranque crea ajustes y un token de 32 caracteres; el token no está en los registros, y los registros dicen cómo leerlo; una petición sin token recibe 401; se escribe un nodo; la versión; el servidor corre como el usuario 10001; los ajustes no son legibles por otros; un respaldo del servidor en marcha; `grafeno shell` dentro del contenedor; un reinicio conserva el token y los datos; se detiene limpiamente; y, arrancado con `GRAFENO_TOKEN`, ese token funciona y no se escribe archivo de ajustes.

Usa los puertos 17899 y 17900 en 127.0.0.1, necesita Docker, `curl` y `jq`, y quita sus contenedores y volúmenes aunque falle una comprobación.

```bash
docker build -f packaging/linux/Dockerfile --output dist/linux .
docker buildx build -f packaging/docker/Dockerfile --platform linux/amd64 --build-arg VERSION=0.7.1 --load -t grafeno:test .
packaging/docker/test-image.sh grafeno:test 0.7.1
```

Los flujos Installers, Image y Release lo ejecutan sobre cada imagen que construyen.

## Ensayos del clúster: `drill.sh` {#cluster-drills-drillsh}

Ejecuta cada procedimiento del clúster sobre el [clúster de prueba de Compose](./containers.md#a-test-cluster-with-compose) mientras el ejemplo `drill` escribe y lee un registro, y comprueba tras cada paso que lo leído es consistente con lo escrito:

1. una actualización escalonada de `OLD_IMAGE` a `NEW_IMAGE`, el líder primero (y, mientras conviven versiones, que se rechaza mover un espacio de nombres que los miembros antiguos no podrían leer);
2. perder un miembro (el líder) durante 10 segundos;
3. perder la mayoría durante 10 segundos: las escrituras se detienen, nada se pierde, y siguen;
4. reemplazar el disco de un miembro: fuera de los votantes, restaurado desde el respaldo de un seguidor, de vuelta.

Al final comprueba que todos los miembros tienen los mismos registros.

```bash
cargo build --release -p grafeno-server --example drill
docker build -f packaging/compose/Dockerfile -t grafeno:old .   # en el commit anterior
docker build -f packaging/compose/Dockerfile -t grafeno:new .   # en el commit nuevo
OLD_IMAGE=grafeno:old NEW_IMAGE=grafeno:new packaging/compose/drill.sh
```

| Variable | Predeterminado | Significado |
| --- | --- | --- |
| `OLD_IMAGE`, `NEW_IMAGE` | `grafeno:13.5`, `grafeno:13.6` | Las imágenes de la actualización escalonada |
| `DRILL` | `../../target/release/examples/drill` | El programa de carga |
| `GRAFENO_TOKEN`, `GRAFENO_CLUSTER_SECRET` | aleatorios | El token y el secreto del clúster |
| `PYTHON` | `python3` o `python` | Lee las respuestas JSON de los miembros |

Cada paso imprime una línea JSON, que también queda en `packaging/compose/drill-results.jsonl`. Un paso cuya comprobación falla deja su historial como `drill-history-<paso>.json`. Empieza con volúmenes vacíos y los quita al final. Necesita Docker, `curl`, `openssl` y bash.

## CPU por petición: `tools/bench-http` {#cpu-per-request-tools-bench-http}

Mide cuánta CPU del servidor cuesta cada petición a medida que crecen los usuarios simultáneos, para varias imágenes del motor, solo en contenedores.

```bash
docker build -f tools/bench-http/Dockerfile --build-arg TARGET=x86_64-unknown-linux-musl -t grafeno-bench:load .
tools/bench-http/run.sh <imagen de carga> <imagen del servidor>...
tools/bench-http/check.sh <imagen de carga> <imagen del servidor>
```

`run.sh` arranca cada imagen del servidor vacía con el token `bench`, la carga con el `http_load` de la imagen de carga (`NODES` nodos con un índice sobre `code`), ejecuta cada caso con cada número de usuarios desde otro contenedor de la misma red, y lee la CPU del servidor de su cgroup antes y después. Imprime CSV: imagen, caso, usuarios, peticiones por segundo, p50 y p95 en ms, errores, núcleos en uso del servidor y su CPU por petición en ms. Una imagen llamada `ghcr.io/…` arranca como se publica; las demás ejecutan `grafeno serve`.

| Variable | Predeterminado (`run.sh`) | Predeterminado (`check.sh`) | Significado |
| --- | --- | --- | --- |
| `NODES` | `100000` | `20000` | Nodos cargados |
| `SECONDS_EACH` | `10` | `8` | Segundos por caso |
| `CASES` | `health namespaces return1 code` | `namespaces code` | `GET /health`, `GET /v1/namespaces`, GQ `RETURN 1`, un `MATCH` indexado por código |
| `USERS` | `1 16` | `1 16` | Usuarios simultáneos |

`check.sh` falla cuando la CPU por petición con 16 usuarios es el doble o más que con 1 usuario, para `namespaces` o `code`. El flujo Installers lo ejecuta sobre la imagen que construye. El Dockerfile construye el motor y la herramienta de carga para una biblioteca de C y un asignador (`--build-arg TARGET=x86_64-unknown-linux-musl` o `x86_64-unknown-linux-gnu`, `--build-arg FEATURES=mimalloc`), para medir la misma carga sobre cada uno, y la misma imagen sirve de imagen de carga. Sus opciones y los hallazgos que lo motivaron están en `tools/bench-http/README.md`.

```bash
CASES="return1 code" USERS="1 16 64" tools/bench-http/run.sh grafeno-bench:load grafeno:test ghcr.io/grafenodb/grafeno:0.7.1 > cpu.csv
```

## Bases de prueba de actualización: `make.py` {#upgrade-fixtures-makepy}

`crates/grafeno/tests/fixtures/make.py` construye versiones antiguas del motor, un commit por versión del formato de almacenamiento, y escribe con cada una una base pequeña en `crates/grafeno/tests/fixtures/layout-vN.redb.gz`. La prueba de actualización abre cada una con el código actual.

```bash
python crates/grafeno/tests/fixtures/make.py          # todas las versiones del formato
python crates/grafeno/tests/fixtures/make.py 17 18    # solo estas
```

Trabaja en una carpeta temporal (`grafeno-fixtures` en la carpeta temporal del sistema), con un worktree de git por commit y una carpeta de compilación compartida. Una versión nueva del formato agrega su commit a `COMMITS` en el script. Necesita git, Rust y la historia del repositorio.

## Datos de la prueba de recuperación: `make-recall-fixtures.mjs` {#recall-fixtures-make-recall-fixturesmjs}

Construye los datos de la prueba de recuperación en `crates/grafeno-memory/data/recall`: `longterm.json` (miles de conversaciones a lo largo de dos años, con decisiones antiguas, algunas reemplazadas después, y preguntas sobre ellas; desde una semilla fija, así que sale igual cada vez) y los vectores de cada memoria y pregunta (`corpus.vectors.json`, `longterm.vectors.json`), hechos por un modelo de embeddings multilingüe pequeño ejecutado localmente y guardados como números de 8 bits con una escala por vector.

```bash
node tools/fixtures/make-recall-fixtures.mjs <carpeta> <paquete> <carpeta de modelos> <id del modelo>
```

| Argumento | Significado |
| --- | --- |
| `<carpeta>` | Una carpeta cuyo `node_modules` tiene la biblioteca que ejecuta el modelo |
| `<paquete>` | El nombre del paquete de esa biblioteca |
| `<carpeta de modelos>` | La carpeta con el modelo, en el formato de esa biblioteca |
| `<id del modelo>` | El modelo |

No se descarga nada: el modelo se lee de la carpeta local.

## Gráficos de rendimiento: `build.py` {#performance-charts-buildpy}

`docs/charts/build.py` dibuja los gráficos de la página de rendimiento del motor a partir de los CSV de `docs/data`, como SVG en versión clara y oscura (`docs/assets/charts/<nombre>-light.svg` y `-dark.svg`). Python simple, sin paquetes.

```bash
python docs/charts/build.py
```

Ejecútalo de nuevo tras cambiar un CSV.

## Los ejemplos de esta documentación: `run-examples.mjs`

En el repositorio de esta documentación, `tools/run-examples.mjs` ejecuta cada ejemplo de GQ de las páginas contra un motor real y escribe lo que respondió debajo de cada uno; ningún resultado se escribe a mano.

```bash
node tools/run-examples.mjs                       # todas las páginas, ambos idiomas
node tools/run-examples.mjs docs/gq/match.md      # una página
node tools/run-examples.mjs --check               # no cambia nada; falla si un resultado difiere
GRAFENO_BIN=/usr/bin/grafeno node tools/run-examples.mjs
```

Un bloque escrito ` ```text run ` tiene sentencias; el resultado va en el bloque ` ```text result ` que le sigue. Cada página recibe un motor en memoria nuevo. `GRAFENO_BIN` elige el motor (por defecto, la construcción de depuración del repositorio del motor junto al de la documentación).
