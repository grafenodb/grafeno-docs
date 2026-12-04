---
title: Los campos @
description: Qué significa @ en GQ y en la línea de comandos — pseudopropiedades como n.@id, @text, @embedding y r.@valid_to, cómo leerlas, crearlas, cambiarlas y quitarlas, y @ en permisos y nombres.
---

# Los campos `@`

Un nombre que empieza con `@` no es una de tus propiedades: es un campo que el motor guarda para cada nodo, arista e hiperarista — su id, sus etiquetas, su texto, su vector, sus fechas, su importancia. Se llaman **pseudopropiedades**. Se leen como propiedades (`n.@id`), pero tienen sus propias reglas de escritura.

Tus propiedades nunca empiezan con `@`, así que `n.name` y `n.@id` no se confunden. Los parámetros empiezan con `$` (`$name`); `@` es solo para los campos del motor.

## Qué campos hay

| En un nodo | Significado | Se escribe con |
| --- | --- | --- |
| `@id` | Su id | — (lo da el motor) |
| `@labels` | Sus etiquetas, como lista | `SET n:Etiqueta`, `REMOVE n:Etiqueta` |
| `@text` | Texto guardado para búsqueda de texto completo y recuperación | `CREATE`, `SET`, `REMOVE` |
| `@embedding` | Su vector | `CREATE`, `SET`, `REMOVE` |
| `@sources` | Ids de los nodos de los que proviene | `CREATE` |
| `@created_at`, `@updated_at` | Cuándo se creó y cuándo cambió por última vez | — |
| `@recorded_by` | La cuenta o clave que lo creó | — |
| `@importance` | De 0 a 1; pesa en la recuperación | `SET` |
| `@accesses`, `@last_access` | Cuántas veces y cuándo lo devolvió la recuperación | — |

| En una arista | Significado | Se escribe con |
| --- | --- | --- |
| `@id` | Su id | — |
| `@label` | Su etiqueta | — |
| `@from`, `@to` | Los ids de sus dos nodos | — |
| `@valid_from`, `@valid_to` | Cuándo el hecho empezó y dejó de ser cierto | `CREATE`; `SET r.@valid_to` lo termina |
| `@recorded_at`, `@expired_at` | Cuándo se registró, y cuándo se reemplazó el registro | — |
| `@recorded_by` | La cuenta o clave que la creó | — |
| `@sources` | Ids de los nodos de los que proviene | `CREATE` |

Las [hiperaristas](./hyperedges.md) tienen `@id`, `@label`, `@valid_from`, `@valid_to`, `@recorded_at`, `@recorded_by`, `@expired_at` y `@sources`, como las aristas.

## Los datos de ejemplo

```text run title="Ejemplo"
CREATE (:Note {title: 'Inicio', @text: 'El equipo se reúne el lunes para planear la versión.'}),
       (:Note {title: 'Retro', @text: 'Qué salió bien y qué cambiar la próxima vez.'});
```

```text result title="Resultado"
2 nodes created
```

## Leerlos

Un campo se lee como una propiedad. Los ids y las fechas cambian en cada ejecución, así que esta página muestra qué son en lugar de sus valores:

```text run title="Ejemplo"
MATCH (n:Note)
RETURN n.title, n.@labels, n.@text, size(n.@id) AS id_length,
       n.@updated_at >= n.@created_at AS dates_in_order
ORDER BY n.title;
```

```text result title="Resultado"
 n.title | n.@labels | n.@text                                              | id_length | dates_in_order
---------+-----------+------------------------------------------------------+-----------+----------------
 Inicio  | [Note]    | El equipo se reúne el lunes para planear la versión. | 36        | true
 Retro   | [Note]    | Qué salió bien y qué cambiar la próxima vez.         | 36        | true
(2 rows)
```

Un campo que un registro no tiene se lee como `null`:

```text run title="Ejemplo"
MATCH (n:Note {title: 'Inicio'}) RETURN n.@embedding, n.@sources;
```

```text result title="Resultado"
 n.@embedding | n.@sources
--------------+------------
 null         | []
(1 row)
```

Un nombre que no es un campo es un error que lista los que hay:

```text run title="Ejemplo"
MATCH (n:Note) RETURN n.@name;
```

```text result title="Resultado"
error: nodes have no pseudo-property @name (they have @id, @labels, @text, @embedding, @sources, @created_at, @updated_at, @importance, @accesses, @last_access)
```

## Encontrar un nodo por su id

`{@id: …}` en un patrón encuentra un nodo directamente, sin recorrer. Los programas suelen pasar el id como parámetro (`{@id: $id}`); aquí viene de una primera consulta:

```text run title="Ejemplo"
MATCH (a:Note {title: 'Inicio'})
WITH a.@id AS id
MATCH (n {@id: id})
RETURN n.title;
```

```text result title="Resultado"
 n.title
---------
 Inicio
(1 row)
```

## Texto, vector e importancia

`SET` cambia `@text`, `@embedding` e `@importance` de un nodo. Definir `@text` o `@embedding` también lo indexa; `null` lo quita.

```text run title="Ejemplo"
MATCH (n:Note {title: 'Retro'})
SET n.@embedding = [0.1, 0.7, 0.2], n.@importance = 0.9
RETURN n.@embedding, n.@importance;
```

```text result title="Resultado"
 n.@embedding                                                 | n.@importance
--------------------------------------------------------------+---------------
 [0.13608276844024658, 0.952579379081726, 0.2721655368804931… | 0.9
(1 row)
2 properties set
```

El vector se guarda escalado a longitud 1, así que se lee como `[0.136…, 0.952…, 0.272…]`: la misma dirección, que es lo que compara la similitud.

`REMOVE` quita el texto o el vector:

```text run title="Ejemplo"
MATCH (n:Note {title: 'Retro'})
REMOVE n.@embedding
RETURN n.@embedding;
```

```text result title="Resultado"
 n.@embedding
--------------
 null
(1 row)
```

Los demás campos de un nodo no se pueden definir: las etiquetas cambian con `SET n:Etiqueta`.

```text run title="Ejemplo"
MATCH (n:Note {title: 'Retro'}) SET n.@labels = ['Memo'];
```

```text result title="Resultado"
error: SET can change @text, @embedding and @importance of a node, not @labels (labels: SET n:Label)
```

## De dónde viene un nodo: `@sources`

`@sources` es una lista de ids de nodos, dada al crear el nodo. Un resumen puede apuntar a las notas que resume:

```text run title="Ejemplo"
MATCH (n:Note)
WITH collect(n.@id) AS ids
CREATE (s:Summary {title: 'Semana 1', @sources: ids})
RETURN size(s.@sources) AS sources;
```

```text result title="Resultado"
 sources
---------
 2
(1 row)
1 node created
```

## Las fechas de un hecho

Una arista puede recibir `@valid_from` y `@valid_to` al crearse. `@from` y `@to` son los ids de sus nodos, y `@label` su etiqueta:

```text run title="Ejemplo"
CREATE (a:Person {name: 'Ana'})-[:works_at {@valid_from: '2023-01-01'}]->(o:Org {name: 'Acme'})
WITH a, o
MATCH (a)-[r:works_at]->(o)
RETURN r.@label, r.@from = a.@id AS from_ana, r.@to = o.@id AS to_org,
       date(r.@valid_from) AS since, r.@valid_to;
```

```text result title="Resultado"
 r.@label | from_ana | to_org | since      | r.@valid_to
----------+----------+--------+------------+-------------
 works_at | true     | true   | 2023-01-01 | null
(1 row)
2 nodes created, 1 edge created
```

`SET r.@valid_to` termina el hecho sin borrarlo: la arista conserva su historia, y [`VALID AT`](./time-travel.md) distingue una fecha en que valía de otra en que ya no:

```text run title="Ejemplo"
MATCH (:Person {name: 'Ana'})-[r:works_at]->() SET r.@valid_to = '2025-06-30';
MATCH (a:Person)-[r:works_at]->(o) VALID AT '2024-01-01' RETURN a.name, o.name, date(r.@valid_to) AS until;
MATCH (a:Person)-[r:works_at]->(o) VALID AT '2026-01-01' RETURN a.name, o.name;
```

```text result title="Resultado"
1 property set
 a.name | o.name | until
--------+--------+------------
 Ana    | Acme   | 2025-06-30
(1 row)
 a.name | o.name
--------+--------
(0 rows)
```

## `@` en otros lugares

| Dónde | Ejemplo | Página |
| --- | --- | --- |
| Un índice vectorial sobre los vectores de los nodos | `CREATE VECTOR INDEX notes FOR (n:Note) ON (n.@embedding) OPTIONS {dimension: 768}` | [Índices vectoriales](../vectors/vector-indexes.md) |
| Un algoritmo que guarda vectores | `CALL algo.fastRP({dimension: 64}) YIELD node, embedding SET node.@embedding = embedding` | [Recorridos y embeddings](../algorithms/walks-embeddings.md) |
| Una política de filas sobre quién creó un registro | `RESTRICT writer ON NAMESPACE 'team-*' FOR WRITES WHERE @recorded_by = current_user()` | [Acceso](../guides/access.md) |
| Permisos sobre etiquetas, en la línea de comandos | `grafeno grants grant read --on nodes:Customer@crm --to analyst` (etiqueta `@` espacio de nombres) | [Acceso](../guides/access.md) |
| Nombres de cuentas y claves | `ana@example.org` es un nombre válido (letras, dígitos, `-`, `_`, `.`, `@`) | [Acceso](../guides/access.md) |
