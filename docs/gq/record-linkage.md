---
title: Record linkage
description: Find the records of the same person or thing with match rules — deterministic strong keys, weighted similarities or the probabilistic Fellegi-Sunter model, trained on your data.
---

# Record linkage

A patient index, a customer base or a registry of people must tell when two records are the same person, with typos, swapped day and month, missing fields and common names. A **match rule** per label says how; `db.match` finds the closest records to a set of values in one command and explains every score.

## A rule, in three parts

```text
CREATE MATCH RULE FOR :Person {
  strong_keys: ['national_id'],
  model: 'fellegi_sunter', same: 0.95, review: 0.5,
  fields: [
    {key: 'surname', measure: 'jaro_winkler', frequency: true},
    {key: 'name',    measure: 'jaro_winkler', weight: 1.5},
    {key: 'name',    measure: 'phonetic_es',  weight: 0.5, bias: -0.5},
    {key: 'born_on', measure: 'date', days: 365},
    {key: 'sex',     measure: 'exact'}
  ]};
```

- **Deterministic: strong keys.** When both records have a strong key, it decides alone: equal is the same person, different is another one, whatever the rest says.
- **The fields.** Each compares one property with a [measure](./similar-text.md) (`exact`, `jaro_winkler`, `edit`, `dice`, `tokens`, `soundex`, `phonetic_es`, `date`, `number`, …). A property can be compared by several measures, each with its own weight: above, a name counts by its spelling and, less, by its sound.
- **Thresholds.** From `same` on, a candidate is the same person; from `review` on, someone should look; below, it is another person.

`CREATE OR REPLACE MATCH RULE` replaces a rule, `SHOW MATCH RULES` lists them and `DROP MATCH RULE FOR :Person [IF EXISTS]` removes one. These statements need the `schema` privilege. Candidates come from the indexes on the rule's properties, so create them first:

```text
CREATE FUZZY INDEX FOR (p:Person) ON (p.surname);
CREATE FUZZY INDEX FOR (p:Person) ON (p.name);
CREATE INDEX FOR (p:Person) ON (p.born_on);
```

## Finding the closest records

```text
CALL db.match('Person',
  {surname: 'Garsia Lopes', name: 'Maria Jose', born_on: '1985-12-03', sex: 'F'}, 10)
YIELD node, score, decision, fields, bits
RETURN node.national_id, node.surname, node.name, score, decision, bits,
       [f IN fields | f.key + ' ' + f.level + ' ' + toString(round(f.bits, 1))] AS why;
```

Each candidate comes with its score, its decision (`same`, `review`, `different`) and, field by field, the two values, their similarity and, under the probabilistic model, the level and the bits it added.

## Blocking: which records are compared

A record is compared with candidates, not with the whole label. Without `blocking`, they come from the indexes on the rule's properties: equal values through exact indexes (a value held by more than 1 000 nodes, such as a sex, gives none) and similar texts through fuzzy indexes. With neither, only the first 20 000 nodes of the label are compared, so give a large label indexes or passes.

`blocking` declares the passes of a patient or person index instead. The candidates are the nodes that share **every** key of a pass with the record, over all passes:

```text
CREATE OR REPLACE MATCH RULE FOR :Person {
  blocking: [
    ['phonetic_es(first_word(surname))', 'year(born_on)'],
    ['born_on'],
    ['first_word(surname)', 'first_word(name)'],
    {keys: ['initials(name)', 'initials(surname)', 'year(born_on)'], limit: 500}
  ],
  model: 'fellegi_sunter',
  fields: [ … ]};
```

A key is a property, or functions of one:

| Function | Gives |
| --- | --- |
| `normalize(x)` | lowercase, without accents or punctuation |
| `phonetic_es(x)`, `soundex(x)` | how it sounds (Spanish, English) |
| `first_word(x)`, `last_word(x)` | a word of it: the first surname |
| `initials(x)` | the first letter of each word |
| `prefix(x, n)` | its first `n` letters, normalized |
| `year(x)`, `year_month(x)` | the start of an ISO date |

Each pass catches what the others miss: a typo in the surname still sounds alike, a swapped day and month keeps the year, a wrong date keeps the names. Storing the rule builds a blocking index per pass: `SHOW INDEXES` lists them with the kind `blocking`, writes keep them up to date, and query plans never use them. A block of more nodes than its pass's `limit` (1 000 by default) is too common to say anything and gives no candidates. Each candidate says which passes found it (`passes` in `POST /v1/{ns}/match`).

## Two models

### `weighted`

The default. The score is the average of the fields' similarities by weight: a field of weight 3 counts three times one of weight 1. A field's `bias` is added to its similarity (kept within 0 and 1), the rule's `bias` to the score. Simple and explainable, but agreeing on a common surname counts as much as agreeing on a rare one.

### `fellegi_sunter`

The probabilistic model of record linkage. Each field of a pair:

| Level | When | Adds |
| --- | --- | --- |
| agree | similarity from `agree` (0.92) | `weight × log2(m[0] / u[0]) + bias` bits |
| partial | from `partial` (0.75) | `weight × log2(m[1] / u[1]) + bias` |
| disagree | below | `weight × log2(m[2] / u[2]) + bias` (negative) |

`m` is how often each level happens between two records of the **same** person, `u` between records of **different** people. A field missing on either side adds nothing. With `frequency: true`, an equal value weighs by how common it is among the label's nodes (an exact index on the property counts them): sharing "Garcia" says less than sharing a rare surname. The bits are added to the prior (`prior`, the chance that two records taken at random are the same person, one over the label's nodes by default) and to the rule's `bias`, and the score is the probability of a match: `1 / (1 + 2^-bits)`.

`weight` and `bias` let a field count more or less than the data says: `weight: 2` doubles its evidence, `bias: -1` takes one bit away whenever it is compared.

## Training on your data

`m` and `u` start at defaults; training estimates them from the label's nodes:

```text
TRAIN MATCH RULE FOR :Person {sample: 300, random_pairs: 50000};
```

- `u` comes from random pairs of nodes: how often two different people agree by chance on each field.
- `m` comes from expectation maximization over the pairs of a node and the candidates a search finds. Where a strong key is on both sides, it says whether the pair is the same person.
- Options: `sample` (nodes matched with their candidates, 200), `random_pairs` (20 000), `candidates` (10), `scan` (nodes read to draw the samples from, 200 000; 0 reads all), `iterations` (100), `seed` (the same seed trains the same rule) and `save: false` to see the rule without storing it.

The statement returns the rule it stored and what it was trained on. It reads a sample of the label and holds writes while it runs; `POST /v1/{ns}/match-rules/{label}/train`, with the same options, trains on a snapshot while writes go on.

:::info What to expect
On a million person records, with 200 drawn at random and typing errors added (a letter swapped, dropped or replaced in names and surnames, day and month swapped), a rule trained this way found the right record first in every case, about 100 ms each. The records of other people left to review fell from 18–51% with the weighted model to 2.5–6%.
:::

## Over HTTP

| Method | Path | Body |
| --- | --- | --- |
| `GET` | `/v1/{ns}/match-rules` | |
| `PUT` | `/v1/{ns}/match-rules/{label}` | the rule |
| `DELETE` | `/v1/{ns}/match-rules/{label}` | |
| `POST` | `/v1/{ns}/match-rules/{label}/train` | the training options |
| `POST` | `/v1/{ns}/match` | `{label, props, limit?, rule?}`: the candidates, as `db.match` |
| `GET` | `/v1/{ns}/matches?label=` | pairs of nodes the rule calls the same or to review |
