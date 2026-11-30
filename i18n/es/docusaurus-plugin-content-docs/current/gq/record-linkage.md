---
title: Vinculación de registros
description: Encuentra los registros de la misma persona o cosa con reglas de coincidencia — claves fuertes determinísticas, similitudes con peso o el modelo probabilístico de Fellegi-Sunter, entrenado con tus datos.
---

# Vinculación de registros

Un índice de pacientes, una base de clientes o un registro de personas debe saber cuándo dos registros son la misma persona, con errores de tipeo, día y mes invertidos, campos que faltan y nombres comunes. Una **regla de coincidencia** por etiqueta dice cómo; `db.match` encuentra en un solo comando los registros más cercanos a unos valores y explica cada puntaje.

## Una regla, en tres partes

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

- **Determinística: claves fuertes.** Cuando ambos registros tienen una clave fuerte, decide sola: igual es la misma persona, distinta es otra, diga lo que diga el resto.
- **Los campos.** Cada uno compara una propiedad con una [medida](./similar-text.md) (`exact`, `jaro_winkler`, `edit`, `dice`, `tokens`, `soundex`, `phonetic_es`, `date`, `number`, …). Una propiedad puede compararse con varias medidas, cada una con su peso: arriba, el nombre cuenta por cómo se escribe y, menos, por cómo suena.
- **Umbrales.** Desde `same`, un candidato es la misma persona; desde `review`, alguien debería revisarlo; por debajo, es otra persona.

`CREATE OR REPLACE MATCH RULE` reemplaza una regla, `SHOW MATCH RULES` las lista y `DROP MATCH RULE FOR :Person [IF EXISTS]` quita una. Estas sentencias necesitan el privilegio `schema`. Los candidatos salen de los índices sobre las propiedades de la regla, así que créalos antes:

```text
CREATE FUZZY INDEX FOR (p:Person) ON (p.surname);
CREATE FUZZY INDEX FOR (p:Person) ON (p.name);
CREATE INDEX FOR (p:Person) ON (p.born_on);
```

## Encontrar los registros más cercanos

```text
CALL db.match('Person',
  {surname: 'Garsia Lopes', name: 'Maria Jose', born_on: '1985-12-03', sex: 'F'}, 10)
YIELD node, score, decision, fields, bits
RETURN node.national_id, node.surname, node.name, score, decision, bits,
       [f IN fields | f.key + ' ' + f.level + ' ' + toString(round(f.bits, 1))] AS why;
```

Cada candidato llega con su puntaje, su decisión (`same`, `review`, `different`) y, campo por campo, los dos valores, su similitud y, con el modelo probabilístico, el nivel y los bits que sumó.

## Bloqueo: qué registros se comparan

Un registro se compara con candidatos, no con toda la etiqueta. Sin `blocking`, salen de los índices sobre las propiedades de la regla: valores iguales por índices exactos (un valor que tienen más de 1 000 nodos, como el sexo, no da ninguno) y textos parecidos por índices difusos. Sin ninguno de los dos, solo se comparan los primeros 20 000 nodos de la etiqueta, así que dale índices o pasadas a una etiqueta grande.

`blocking` declara en cambio las pasadas de un índice de pacientes o de personas. Los candidatos son los nodos que comparten **todas** las claves de una pasada con el registro, sumando todas las pasadas:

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

Una clave es una propiedad, o funciones de ella:

| Función | Da |
| --- | --- |
| `normalize(x)` | en minúsculas, sin tildes ni puntuación |
| `phonetic_es(x)`, `soundex(x)` | cómo suena (español, inglés) |
| `first_word(x)`, `last_word(x)` | una palabra: el primer apellido |
| `initials(x)` | la primera letra de cada palabra |
| `prefix(x, n)` | sus primeras `n` letras, normalizadas |
| `year(x)`, `year_month(x)` | el comienzo de una fecha ISO |

Cada pasada atrapa lo que las otras pierden: un error en el apellido sigue sonando igual, un día y mes invertidos conservan el año, una fecha equivocada conserva los nombres. Guardar la regla construye un índice de bloqueo por pasada: `SHOW INDEXES` los lista con el tipo `blocking`, las escrituras los mantienen al día y los planes de consulta nunca los usan. Un bloque con más nodos que el `limit` de su pasada (1 000 por defecto) es demasiado común para decir algo y no da candidatos. Cada candidato dice qué pasadas lo encontraron (`passes` en `POST /v1/{ns}/match`).

## Dos modelos

### `weighted`

El de por defecto. El puntaje es el promedio de las similitudes de los campos según su peso: un campo de peso 3 cuenta tres veces lo que uno de peso 1. El `bias` de un campo se suma a su similitud (dentro de 0 y 1), el `bias` de la regla al puntaje. Simple y explicable, pero coincidir en un apellido común cuenta lo mismo que coincidir en uno raro.

### `fellegi_sunter`

El modelo probabilístico de la vinculación de registros. Cada campo de un par:

| Nivel | Cuándo | Suma |
| --- | --- | --- |
| agree | similitud desde `agree` (0,92) | `weight × log2(m[0] / u[0]) + bias` bits |
| partial | desde `partial` (0,75) | `weight × log2(m[1] / u[1]) + bias` |
| disagree | por debajo | `weight × log2(m[2] / u[2]) + bias` (negativo) |

`m` es con qué frecuencia ocurre cada nivel entre dos registros de la **misma** persona, `u` entre registros de personas **distintas**. Un campo que falta en un lado no suma nada. Con `frequency: true`, un valor igual pesa según lo común que es entre los nodos de la etiqueta (un índice exacto sobre la propiedad los cuenta): compartir "Garcia" dice menos que compartir un apellido raro. Los bits se suman al prior (`prior`, la probabilidad de que dos registros tomados al azar sean la misma persona, uno entre los nodos de la etiqueta por defecto) y al `bias` de la regla, y el puntaje es la probabilidad de coincidencia: `1 / (1 + 2^-bits)`.

`weight` y `bias` permiten que un campo cuente más o menos de lo que dicen los datos: `weight: 2` duplica su evidencia, `bias: -1` le quita un bit cada vez que se compara.

## Entrenar con tus datos

`m` y `u` empiezan con valores por defecto; el entrenamiento los estima a partir de los nodos de la etiqueta:

```text
TRAIN MATCH RULE FOR :Person {sample: 300, random_pairs: 50000};
```

- `u` sale de pares de nodos al azar: con qué frecuencia dos personas distintas coinciden por casualidad en cada campo.
- `m` sale de maximización de la expectativa sobre los pares de un nodo y los candidatos que encuentra una búsqueda. Donde hay una clave fuerte en ambos lados, dice si el par es la misma persona.
- Opciones: `sample` (nodos comparados con sus candidatos, 200), `random_pairs` (20 000), `candidates` (10), `scan` (nodos leídos para sacar las muestras, 200 000; 0 lee todos), `iterations` (100), `seed` (la misma semilla entrena la misma regla) y `save: false` para ver la regla sin guardarla.

La sentencia devuelve la regla que guardó y con qué se entrenó. Lee una muestra de la etiqueta y retiene las escrituras mientras corre; `POST /v1/{ns}/match-rules/{label}/train`, con las mismas opciones, entrena sobre una instantánea mientras las escrituras siguen.

:::info Qué esperar
Sobre un millón de registros de personas, con 200 tomados al azar y errores de tipeo añadidos (una letra cambiada de lugar, quitada o reemplazada en nombres y apellidos, día y mes invertidos), una regla entrenada así encontró el registro correcto en primer lugar en todos los casos, unos 100 ms cada uno. Los registros de otras personas que quedaban por revisar bajaron del 18–51% con el modelo con pesos al 2,5–6%.
:::

## Por HTTP

| Método | Ruta | Cuerpo |
| --- | --- | --- |
| `GET` | `/v1/{ns}/match-rules` | |
| `PUT` | `/v1/{ns}/match-rules/{label}` | la regla |
| `DELETE` | `/v1/{ns}/match-rules/{label}` | |
| `POST` | `/v1/{ns}/match-rules/{label}/train` | las opciones de entrenamiento |
| `POST` | `/v1/{ns}/match` | `{label, props, limit?, rule?}`: los candidatos, como `db.match` |
| `GET` | `/v1/{ns}/matches?label=` | pares de nodos que la regla llama iguales o por revisar |
