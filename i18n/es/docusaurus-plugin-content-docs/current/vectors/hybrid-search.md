---
title: Búsqueda híbrida
description: Busca por palabras y por significado a la vez con los modos de db.search, fusión con pesos (la de por defecto) o fusión por ranking, y elige el lado de texto y el lado vectorial.
---

# Búsqueda híbrida

Las palabras y los vectores fallan en cosas distintas. Una búsqueda de texto encuentra exactamente "error 1234" pero no "la base de datos no arranca"; una búsqueda vectorial encuentra el significado pero puede perder un código o un nombre raro. La **búsqueda híbrida** hace ambas y fusiona las dos listas.

## Sintaxis

```text
CALL db.search(texto, {mode: 'text' | 'vector' | 'hybrid',
                       embedding: [...],           // para vector e hybrid
                       index: 'índice de texto',   // el lado de texto (por defecto: texto del nodo)
                       vector_index: 'nombre',     // el lado vectorial (por defecto: embedding del nodo)
                       fusion: 'weighted' | 'rank', text_weight: 0.5, k: 60,
                       candidates: 50, limit: 10})
YIELD node, score
```

## Los datos de ejemplo

Notas con un texto y un embedding de 3 dimensiones (sobre bases de datos, sobre cocina, sobre viajes):

```text run title="Ejemplo"
CREATE (:Note {title: 'Server will not start',  @text: 'The database server will not start after the upgrade: error 1234.',
               @embedding: [0.9, 0.0, 0.1]}),
       (:Note {title: 'Slow queries',           @text: 'Queries got slow until an index was added on the email column.',
               @embedding: [0.8, 0.1, 0.0]}),
       (:Note {title: 'Error 1234 at the bakery', @text: 'The oven showed error 1234 and the bread burned.',
               @embedding: [0.1, 0.9, 0.0]}),
       (:Note {title: 'Train to Cusco',         @text: 'The train to Cusco leaves at seven; bring warm clothes.',
               @embedding: [0.0, 0.1, 0.9]});
```

```text result title="Resultado"
4 nodes created
```

## Solo texto

Las palabras "error 1234" aparecen en dos notas, una de ellas sobre un horno:

```text run title="Ejemplo"
CALL db.search('error 1234', {mode: 'text', limit: 3}) YIELD node, score
RETURN node.title, round(score, 3) AS score;
```

```text result title="Resultado"
 node.title               | score
--------------------------+-------
 Error 1234 at the bakery | 1.491
 Server will not start    | 1.33
(2 rows)
```

## Solo vector

Un vector de consulta "sobre bases de datos" (en una aplicación real, el embedding de la pregunta):

```text run title="Ejemplo"
CALL db.search('', {mode: 'vector', embedding: [1.0, 0.0, 0.0], limit: 3}) YIELD node, score
RETURN node.title, round(score, 3) AS score;
```

```text result title="Resultado"
 node.title               | score
--------------------------+-------
 Server will not start    | 0.994
 Slow queries             | 0.992
 Error 1234 at the bakery | 0.11
(3 rows)
```

## Ambos: fusión con pesos

`mode: 'hybrid'` toma los mejores `candidates` de cada lista, escala los puntajes de cada una a 0..1 y los mezcla: `texto × text_weight + vector × (1 − text_weight)`, mitad y mitad salvo que digas otra cosa. Una nota que solo una lista encuentra cuenta en la otra con la mitad de su puntaje escalado, así que una fuerte en cualquiera igual aparece:

```text run title="Ejemplo"
CALL db.search('error 1234', {mode: 'hybrid', embedding: [1.0, 0.0, 0.0], limit: 3}) YIELD node, score
RETURN node.title, round(score, 3) AS score;
```

```text result title="Resultado"
 node.title               | score
--------------------------+-------
 Slow queries             | 0.749
 Error 1234 at the bakery | 0.556
 Server will not start    | 0.5
(3 rows)
```

El escalado pone en 0 al candidato más débil de cada lista. Con solo dos notas que calzan con las palabras, la nota de la base de datos es esa más débil: aquí sus palabras no cuentan nada, y la nota sobre consultas lentas, cercana en significado y ausente de la lista de texto, queda primera. Con decenas de candidatos por lista, como en una colección real, los puntajes se reparten y esto pesa mucho menos; con un puñado de notas, la fusión por ranking de más abajo es más estable.

Inclinándose por el significado:

```text run title="Ejemplo"
CALL db.search('error 1234', {mode: 'hybrid', embedding: [1.0, 0.0, 0.0], text_weight: 0.3, limit: 3})
YIELD node, score
RETURN node.title, round(score, 3) AS score;
```

```text result title="Resultado"
 node.title               | score
--------------------------+-------
 Slow queries             | 0.849
 Server will not start    | 0.7
 Error 1234 at the bakery | 0.378
(3 rows)
```

Inclinándose por las palabras:

```text run title="Ejemplo"
CALL db.search('error 1234', {mode: 'hybrid', embedding: [1.0, 0.0, 0.0], text_weight: 0.9, limit: 3})
YIELD node, score
RETURN node.title, round(score, 3) AS score;
```

```text result title="Resultado"
 node.title               | score
--------------------------+-------
 Error 1234 at the bakery | 0.911
 Slow queries             | 0.549
 Server will not start    | 0.1
(3 rows)
```

## Ambos: fusión por ranking

`fusion: 'rank'` ignora los puntajes y suma `1 / (k + puesto)` de cada lista (`k` 60; dar solo `k` también pide fusión por ranking):

```text run title="Ejemplo"
CALL db.search('error 1234', {mode: 'hybrid', embedding: [1.0, 0.0, 0.0], fusion: 'rank', limit: 3})
YIELD node, score
RETURN node.title, round(score, 4) AS score;
```

```text result title="Resultado"
 node.title               | score
--------------------------+--------
 Server will not start    | 0.0325
 Error 1234 at the bakery | 0.0323
 Slow queries             | 0.0308
(3 rows)
```

Aquí gana la nota sobre la base de datos con el código de error: es primera en ambas listas, y a los puestos no les importa que su puntaje de texto sea el menor de dos.

## Cuál elegir

La fusión con pesos en 0.5 quedó primera, o empatada con la primera, en todos los corpus medidos: afirmaciones científicas en inglés, pasajes en español y un conjunto de informes técnicos, todos con un modelo de texto multilingüe de 768 dimensiones. La fusión por ranking quedó por debajo en los tres, y solo texto o solo vectores por debajo de ambas.

| Ajuste | Sirve para |
| --- | --- |
| `weighted`, `text_weight` 0.5 (por defecto) | la mayoría de las colecciones; empieza aquí |
| `text_weight` 0.3 | preguntas dichas con otras palabras que los documentos |
| `text_weight` 0.7 a 0.9, o `mode: 'text'` | preguntas que nombran códigos, números, siglas o nombres de archivo |
| `rank` | pocos candidatos, o puntajes que no conviene comparar |

Mide con tus propias preguntas antes de alejarte del valor por defecto.

## Con índices

`index` elige un [índice de texto completo](../gq/full-text.md) para el lado de texto, y `vector_index` un [índice vectorial](vector-indexes.md) para el lado vectorial:

```text
CALL db.search('graph memory', {mode: 'hybrid', index: 'notes', vector_index: 'docs', embedding: $e});
```

:::tip Recall
`POST /v1/{ns}/recall` (y la herramienta MCP `recall`) hace esta búsqueda para agentes y agrega lo que el grafo dice de los resultados. Acepta los mismos `mode`, `fusion`, `text_weight`, `index` y `vector_index`. Por HTTP fusiona por ranking salvo que se pida otra cosa: con puntajes escalados, el grafo subiría a los vecinos del mejor resultado por encima de coincidencias directas más débiles. Las herramientas MCP fusionan por puntaje.
:::
