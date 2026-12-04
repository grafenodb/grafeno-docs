---
title: The @ fields
description: What @ means in GQ and on the command line — pseudo-properties such as n.@id, @text, @embedding and r.@valid_to, how to read, create, change and remove them, and @ in grants and names.
---

# The `@` fields

A name that starts with `@` is not one of your properties: it is a field the engine keeps for every node, edge and hyperedge — its id, its labels, its text, its vector, its dates, its importance. These are called **pseudo-properties**. They read like properties (`n.@id`), but they have their own rules for writing.

Your own properties never start with `@`, so `n.name` and `n.@id` cannot be confused. Parameters start with `$` (`$name`); `@` is only for the engine's fields.

## Which fields there are

| On a node | Meaning | Can be written with |
| --- | --- | --- |
| `@id` | Its id | — (given by the engine) |
| `@labels` | Its labels, as a list | `SET n:Label`, `REMOVE n:Label` |
| `@text` | Text kept for full-text search and recall | `CREATE`, `SET`, `REMOVE` |
| `@embedding` | Its vector | `CREATE`, `SET`, `REMOVE` |
| `@sources` | Ids of the nodes it came from | `CREATE` |
| `@created_at`, `@updated_at` | When it was created and last changed | — |
| `@recorded_by` | The account or key that created it | — |
| `@importance` | From 0 to 1; weighs in recall | `SET` |
| `@accesses`, `@last_access` | How often and when recall returned it | — |

| On an edge | Meaning | Can be written with |
| --- | --- | --- |
| `@id` | Its id | — |
| `@label` | Its label | — |
| `@from`, `@to` | The ids of its two nodes | — |
| `@valid_from`, `@valid_to` | When the fact started and stopped being true | `CREATE`; `SET r.@valid_to` ends it |
| `@recorded_at`, `@expired_at` | When it was recorded, and when the record was replaced | — |
| `@recorded_by` | The account or key that created it | — |
| `@sources` | Ids of the nodes it came from | `CREATE` |

[Hyperedges](./hyperedges.md) have `@id`, `@label`, `@valid_from`, `@valid_to`, `@recorded_at`, `@recorded_by`, `@expired_at` and `@sources`, as edges do.

## The example data

```text run title="Example"
CREATE (:Note {title: 'Kickoff', @text: 'The team meets on Monday to plan the release.'}),
       (:Note {title: 'Retro', @text: 'What went well, and what to change next time.'});
```

```text result title="Result"
2 nodes created
```

## Read them

Read a field as you read a property. Ids and dates differ on every run, so this page shows what they are rather than their values:

```text run title="Example"
MATCH (n:Note)
RETURN n.title, n.@labels, n.@text, size(n.@id) AS id_length,
       n.@updated_at >= n.@created_at AS dates_in_order
ORDER BY n.title;
```

```text result title="Result"
 n.title | n.@labels | n.@text                                       | id_length | dates_in_order
---------+-----------+-----------------------------------------------+-----------+----------------
 Kickoff | [Note]    | The team meets on Monday to plan the release. | 36        | true
 Retro   | [Note]    | What went well, and what to change next time. | 36        | true
(2 rows)
```

A field a record does not have reads as `null`:

```text run title="Example"
MATCH (n:Note {title: 'Kickoff'}) RETURN n.@embedding, n.@sources;
```

```text result title="Result"
 n.@embedding | n.@sources
--------------+------------
 null         | []
(1 row)
```

A name that is not a field is an error that lists the ones there are:

```text run title="Example"
MATCH (n:Note) RETURN n.@name;
```

```text result title="Result"
error: nodes have no pseudo-property @name (they have @id, @labels, @text, @embedding, @sources, @created_at, @updated_at, @importance, @accesses, @last_access)
```

## Find a node by its id

`{@id: …}` in a pattern finds one node directly, without a scan. Programs usually pass the id as a parameter (`{@id: $id}`); here it comes from a first query:

```text run title="Example"
MATCH (a:Note {title: 'Kickoff'})
WITH a.@id AS id
MATCH (n {@id: id})
RETURN n.title;
```

```text result title="Result"
 n.title
---------
 Kickoff
(1 row)
```

## Text, vector and importance

`SET` changes a node's `@text`, `@embedding` and `@importance`. Setting `@text` or `@embedding` also indexes it; `null` removes it.

```text run title="Example"
MATCH (n:Note {title: 'Retro'})
SET n.@embedding = [0.1, 0.7, 0.2], n.@importance = 0.9
RETURN n.@embedding, n.@importance;
```

```text result title="Result"
 n.@embedding                                                 | n.@importance
--------------------------------------------------------------+---------------
 [0.13608276844024658, 0.952579379081726, 0.2721655368804931… | 0.9
(1 row)
2 properties set
```

The vector is stored scaled to length 1, so it reads back as `[0.136…, 0.952…, 0.272…]`: the same direction, which is what similarity compares.

`REMOVE` takes the text or the vector away:

```text run title="Example"
MATCH (n:Note {title: 'Retro'})
REMOVE n.@embedding
RETURN n.@embedding;
```

```text result title="Result"
 n.@embedding
--------------
 null
(1 row)
```

Other node fields cannot be set: labels change with `SET n:Label`.

```text run title="Example"
MATCH (n:Note {title: 'Retro'}) SET n.@labels = ['Memo'];
```

```text result title="Result"
error: SET can change @text, @embedding and @importance of a node, not @labels (labels: SET n:Label)
```

## Where a node came from: `@sources`

`@sources` is a list of node ids, given when the node is created. A summary can point at the notes it summarizes:

```text run title="Example"
MATCH (n:Note)
WITH collect(n.@id) AS ids
CREATE (s:Summary {title: 'Week 1', @sources: ids})
RETURN size(s.@sources) AS sources;
```

```text result title="Result"
 sources
---------
 2
(1 row)
1 node created
```

## The dates of a fact

An edge can get `@valid_from` and `@valid_to` when it is created. `@from` and `@to` are the ids of its nodes, and `@label` its label:

```text run title="Example"
CREATE (a:Person {name: 'Ana'})-[:works_at {@valid_from: '2023-01-01'}]->(o:Org {name: 'Acme'})
WITH a, o
MATCH (a)-[r:works_at]->(o)
RETURN r.@label, r.@from = a.@id AS from_ana, r.@to = o.@id AS to_org,
       date(r.@valid_from) AS since, r.@valid_to;
```

```text result title="Result"
 r.@label | from_ana | to_org | since      | r.@valid_to
----------+----------+--------+------------+-------------
 works_at | true     | true   | 2023-01-01 | null
(1 row)
2 nodes created, 1 edge created
```

`SET r.@valid_to` ends the fact without deleting it: the edge keeps its history, and [`VALID AT`](./time-travel.md) tells a date when it held from one when it no longer did:

```text run title="Example"
MATCH (:Person {name: 'Ana'})-[r:works_at]->() SET r.@valid_to = '2025-06-30';
MATCH (a:Person)-[r:works_at]->(o) VALID AT '2024-01-01' RETURN a.name, o.name, date(r.@valid_to) AS until;
MATCH (a:Person)-[r:works_at]->(o) VALID AT '2026-01-01' RETURN a.name, o.name;
```

```text result title="Result"
1 property set
 a.name | o.name | until
--------+--------+------------
 Ana    | Acme   | 2025-06-30
(1 row)
 a.name | o.name
--------+--------
(0 rows)
```

## `@` elsewhere

| Where | Example | Page |
| --- | --- | --- |
| A vector index over node vectors | `CREATE VECTOR INDEX notes FOR (n:Note) ON (n.@embedding) OPTIONS {dimension: 768}` | [Vector indexes](../vectors/vector-indexes.md) |
| An algorithm that stores vectors | `CALL algo.fastRP({dimension: 64}) YIELD node, embedding SET node.@embedding = embedding` | [Walks and embeddings](../algorithms/walks-embeddings.md) |
| A row policy on who created a record | `RESTRICT writer ON NAMESPACE 'team-*' FOR WRITES WHERE @recorded_by = current_user()` | [Access](../guides/access.md) |
| Grants on labels, on the command line | `grafeno grants grant read --on nodes:Customer@crm --to analyst` (label `@` namespace) | [Access](../guides/access.md) |
| Account and key names | `ana@example.org` is a valid name (letters, digits, `-`, `_`, `.`, `@`) | [Access](../guides/access.md) |
