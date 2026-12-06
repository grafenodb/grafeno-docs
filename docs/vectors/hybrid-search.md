---
title: Hybrid search
description: Search by words and by meaning at once with db.search modes, weighted fusion (the default) or rank fusion, and choose the text and vector side.
---

# Hybrid search

Words and vectors miss different things. A text search finds "error 1234" exactly but not "the database will not start"; a vector search finds the meaning but can miss a rare code or name. **Hybrid search** runs both and fuses the two lists.

## Syntax

```text
CALL db.search(text, {mode: 'text' | 'vector' | 'hybrid',
                      embedding: [...],          // for vector and hybrid
                      index: 'fulltext index',   // the text side (default: node text)
                      vector_index: 'name',      // the vector side (default: node embedding)
                      fusion: 'weighted' | 'rank', text_weight: 0.5, k: 60,
                      candidates: 50, limit: 10})
YIELD node, score
```

## The example data

Notes with a text and a 3-dimension embedding (about databases, about cooking, about travel):

```text run title="Example"
CREATE (:Note {title: 'Server will not start',  @text: 'The database server will not start after the upgrade: error 1234.',
               @embedding: [0.9, 0.0, 0.1]}),
       (:Note {title: 'Slow queries',           @text: 'Queries got slow until an index was added on the email column.',
               @embedding: [0.8, 0.1, 0.0]}),
       (:Note {title: 'Error 1234 at the bakery', @text: 'The oven showed error 1234 and the bread burned.',
               @embedding: [0.1, 0.9, 0.0]}),
       (:Note {title: 'Train to Cusco',         @text: 'The train to Cusco leaves at seven; bring warm clothes.',
               @embedding: [0.0, 0.1, 0.9]});
```

```text result title="Result"
4 nodes created
```

## Text only

The words "error 1234" appear in two notes, one of them about an oven:

```text run title="Example"
CALL db.search('error 1234', {mode: 'text', limit: 3}) YIELD node, score
RETURN node.title, round(score, 3) AS score;
```

```text result title="Result"
 node.title               | score
--------------------------+-------
 Error 1234 at the bakery | 1.491
 Server will not start    | 1.33
(2 rows)
```

## Vector only

A query vector "about databases" (in a real application, the embedding of the question):

```text run title="Example"
CALL db.search('', {mode: 'vector', embedding: [1.0, 0.0, 0.0], limit: 3}) YIELD node, score
RETURN node.title, round(score, 3) AS score;
```

```text result title="Result"
 node.title               | score
--------------------------+-------
 Server will not start    | 0.994
 Slow queries             | 0.992
 Error 1234 at the bakery | 0.11
(3 rows)
```

## Both: weighted fusion

`mode: 'hybrid'` takes the best `candidates` of each list, scales each list's scores to 0..1 and mixes them: `text × text_weight + vector × (1 − text_weight)`, half and half unless you say otherwise. A note only one list finds counts in the other with half its scaled score, so one strong in either still shows:

```text run title="Example"
CALL db.search('error 1234', {mode: 'hybrid', embedding: [1.0, 0.0, 0.0], limit: 3}) YIELD node, score
RETURN node.title, round(score, 3) AS score;
```

```text result title="Result"
 node.title               | score
--------------------------+-------
 Slow queries             | 0.749
 Error 1234 at the bakery | 0.556
 Server will not start    | 0.5
(3 rows)
```

Scaling puts each list's weakest candidate at 0. With only two notes matching the words, the database note is that weakest one: its words count for nothing here, and the note about slow queries, close in meaning and absent from the text list, comes first. With dozens of candidates per list, as in a real collection, scores spread out and this matters much less; on a handful of notes, rank fusion below is steadier.

Lean on the meaning:

```text run title="Example"
CALL db.search('error 1234', {mode: 'hybrid', embedding: [1.0, 0.0, 0.0], text_weight: 0.3, limit: 3})
YIELD node, score
RETURN node.title, round(score, 3) AS score;
```

```text result title="Result"
 node.title               | score
--------------------------+-------
 Slow queries             | 0.849
 Server will not start    | 0.7
 Error 1234 at the bakery | 0.378
(3 rows)
```

Lean on the words:

```text run title="Example"
CALL db.search('error 1234', {mode: 'hybrid', embedding: [1.0, 0.0, 0.0], text_weight: 0.9, limit: 3})
YIELD node, score
RETURN node.title, round(score, 3) AS score;
```

```text result title="Result"
 node.title               | score
--------------------------+-------
 Error 1234 at the bakery | 0.911
 Slow queries             | 0.549
 Server will not start    | 0.1
(3 rows)
```

## Both: rank fusion

`fusion: 'rank'` ignores the scores and adds `1 / (k + rank)` from each list (`k` 60; giving `k` alone also means rank fusion):

```text run title="Example"
CALL db.search('error 1234', {mode: 'hybrid', embedding: [1.0, 0.0, 0.0], fusion: 'rank', limit: 3})
YIELD node, score
RETURN node.title, round(score, 4) AS score;
```

```text result title="Result"
 node.title               | score
--------------------------+--------
 Server will not start    | 0.0325
 Error 1234 at the bakery | 0.0323
 Slow queries             | 0.0308
(3 rows)
```

Here the database note with the error code comes first: it is first in both lists, and ranks do not care that its text score is the lower of two.

## Which to choose

Weighted fusion at 0.5 ranked best, or tied with the best, on every corpus measured: scientific claims in English, passages in Spanish and a set of technical reports, all with a 768-dimension multilingual text model. Rank fusion came below it on all three, and text or vectors alone below both.

| Setting | Good for |
| --- | --- |
| `weighted`, `text_weight` 0.5 (default) | most collections; start here |
| `text_weight` 0.3 | questions put in other words than the documents |
| `text_weight` 0.7 to 0.9, or `mode: 'text'` | questions that name codes, numbers, acronyms or file names |
| `rank` | a handful of candidates, or scores you do not trust to compare |

Measure on your own questions before moving away from the default.

## With indexes

`index` chooses a [full-text index](../gq/full-text.md) for the text side, and `vector_index` a [vector index](vector-indexes.md) for the vector side:

```text
CALL db.search('graph memory', {mode: 'hybrid', index: 'notes', vector_index: 'docs', embedding: $e});
```

:::tip Recall
`POST /v1/{ns}/recall` (and the MCP `recall` tool) runs this search for agents, then adds what the graph says about the results. It takes the same `mode`, `fusion`, `text_weight`, `index` and `vector_index`. Over HTTP it fuses by rank unless told otherwise: with scaled scores the graph would lift the neighbors of the best match above weaker direct matches. The MCP tools fuse by score.
:::
