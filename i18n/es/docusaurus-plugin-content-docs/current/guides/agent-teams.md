---
title: Equipos de agentes
description: Varios agentes, de cualquier proveedor y de distintas personas, trabajando a la vez en un proyecto con una misma memoria de Grafeno, desde la configuración hasta seguirlos en Grafeno Studio.
---

# Equipos de agentes

Varios agentes pueden trabajar a la vez en un mismo proyecto: agentes de
distintas personas, proveedores o máquinas, con la misma petición o con
partes de una. Por su cuenta, cada uno haría el trabajo entero,
sobrescribiría los archivos de los demás y seguiría trabajando cuando el
trabajo ya está hecho. Con una misma memoria de Grafeno comparten un solo
trabajo:

- **Un objetivo por petición.** El primer agente que recibe la petición
  abre un objetivo y lo divide en tareas; los demás se unen y toman sus
  tareas; cuando termina la última tarea, el objetivo se cierra y todos
  paran.
- **Un titular por tarea.** Una tarea se reserva con un lease: de varios
  agentes que la piden a la vez, solo uno la obtiene. Si un agente se
  queda lento o falla, su lease vence y la tarea vuelve a estar libre;
  cuando vuelve, se le rechaza, así que nunca sobrescribe el trabajo de
  quien la retomó.
- **Archivos reservados.** Una tarea reserva los archivos o módulos que
  toca; a otro agente que los pida se le dice quién los tiene.
- **Conocimiento compartido.** Las decisiones se guardan una vez, se
  reemplazan por versiones, y las contradicciones quedan abiertas hasta
  que alguien las resuelve.
- **Ponerse al día.** Cada agente lee lo que hicieron los demás desde su
  propio cursor, y espera novedades en lugar de preguntar una y otra vez.

Grafeno guarda y protege ese estado. No ejecuta, planifica ni programa a
los agentes, y no tiene modelo de IA propio: qué hace cada agente lo
deciden los agentes (o una persona).

Esta guía parte de [MCP para agentes](mcp.md) (conectar un agente) y de
[Skills para agentes](agent-skills.md) (conseguir que los agentes usen
las herramientas).

## 1. Configurarlo

### Un servidor, una clave por agente

La memoria vive en un servidor, al que todos los agentes llegan por HTTP.
Los instaladores lo configuran como servicio en `http://127.0.0.1:7810`
([Instalar](../get-started/install.md)); para agentes en otras máquinas,
escucha en la red y usa TLS ([Acceso](access.md)).

Cada agente tiene su propia clave, con permiso de escritura en el
namespace del proyecto (aquí `team`):

```bash
grafeno keys create ana-agent  --grant team:write --config /etc/grafeno/grafeno.toml
grafeno keys create luis-agent --grant team:write --config /etc/grafeno/grafeno.toml
```

La clave es la identidad del agente: cada escritura queda registrada a su
nombre, un agente solo puede abrir sus propias sesiones y una clave se
puede revocar sola.

### El servidor MCP de cada agente

El cliente de cada agente inicia `grafeno mcp` apuntando al servidor, con
su clave, el namespace, las herramientas que necesita y un nombre:

```json
{
  "mcpServers": {
    "grafeno": {
      "command": "grafeno",
      "args": ["mcp", "--url", "http://127.0.0.1:7810", "--token", "<la clave del agente>",
               "--namespace", "team", "--profile", "memory,collaboration",
               "--as", "ana-agent"]
    }
  }
}
```

`--as` nombra al agente en lo que escribe y en sus checkpoints. Sin
`--profile`, un agente solo recibe las herramientas de memoria. Los
perfiles se combinan con comas:

| Perfil | Herramientas | Para |
| --- | --- | --- |
| `memory` | todas las herramientas de memoria | el predeterminado |
| `core` | las herramientas de memoria que usa un agente trabajando: `context`, `recall`, `remember`, `relate`, `checkpoint`, `resume`, `palace_enter`, `palace_anchor`, `used_together`, … | agentes que hacen el trabajo |
| `worker` | tomar tareas: `agent_start`, `agent_heartbeat`, `task_claim`, `task_renew`, `task_checkpoint`, `task_end`, `resource_reserve`, `knowledge_supersede`, `events_sync`, … | agentes que hacen el trabajo |
| `collaboration` | todas las herramientas de colaboración: las anteriores y `task_create`, `task_cancel`, `knowledge_resolve`, `goal_join`, `goal_get`, `goal_end`, … | agentes que planifican, o una persona que coordina |
| `lean` | un modificador: cada respuesta una vez, compacta (cerca de la mitad de tokens) | cualquiera |

Con las [skills](agent-skills.md), da a cada agente
`memory,collaboration`: cualquiera puede ser el que planifique. Para gastar
menos tokens, da a los agentes que solo toman tareas `worker,core,lean`.

### Los ajustes

En `grafeno.toml`, o por comando
(`grafeno config set collaboration.lease_default_secs 600`); se aplican al
reiniciar el servidor:

```toml
[collaboration]
enabled = true                # false: las herramientas de colaboración no se ofrecen ni se ejecutan
presence_secs = 60            # un agente está presente este tiempo tras un latido
max_sessions_per_agent = 16   # abiertas a la vez; por encima se cierra la más antigua
lease_default_secs = 900      # una reserva que no indica duración
lease_min_secs = 5
lease_max_secs = 86400
```

### Las skills

Instala las skills de Grafeno en cada agente, o una vez en el repositorio
con `install.sh --project` para que todo el que lo clone las tenga
([Skills para agentes](agent-skills.md)). `grafeno-team` es la que le
enseña al agente todo lo que sigue; sin ella, los agentes rara vez usan
estas herramientas por su cuenta.

## 2. La sesión de un agente

```text
agent_start {agent_id: "ana-agent"}
  → {session, held: [...], ready: [...], goals: [...], events: {waiting}}
```

Una llamada registra al agente (o retoma su sesión abierta) y responde con
las tareas que tiene (un agente que se reinició sigue con ellas), las
tareas que puede reservar ya, los objetivos abiertos y cuántos eventos lo
esperan.

Mientras trabaja o espera, el agente envía `agent_heartbeat {session}` más
o menos una vez por minuto. La presencia se guarda en memoria y no cuesta
escrituras; un agente que deja de enviarlos (falló, se colgó o perdió la
red) aparece como `agent.absent` para los demás. `agent_list` muestra
quién está presente. `agent_disconnect` cierra la sesión.

## 3. Una petición, un objetivo

Cada agente llama a `goal_join` con la petición del usuario, palabra por
palabra:

```text
goal_join {title: "Créame una app de tareas en Python con CLI y tests"}
  → {id, role: "planner" | "member" | "done", tasks: {...}, open: [...], next}
```

| `role` | Qué hace el agente |
| --- | --- |
| `planner` | Abrió el objetivo: lo divide en tareas y después reserva una, como los demás. |
| `member` | Otro lo abrió: reserva las tareas del objetivo en lugar de empezar por su cuenta; si aún no hay tareas, espera el plan. |
| `done` | El objetivo terminó: le da el `summary` a su usuario y no hace nada. |

De varios agentes que preguntan a la vez, uno abre el objetivo y el resto
se une: se decide en una sola transacción de escritura. El objetivo se
encuentra por `id`; si no, por el mismo título (sin contar mayúsculas,
acentos, espacios ni puntuación); si no, es el único objetivo abierto del
namespace, así que la misma petición dicha de otra forma también se une a
él. Pasa un `id` para empezar otro trabajo mientras hay un objetivo
abierto.

### Planificar para que todos puedan empezar

El planificador crea las tareas, ligadas al objetivo:

```text
remember {name: "todo-interfaces", importance: 0.9, text: "paquete todo: model.py Task(id, title, done); storage.py load(path)/save(path, tasks); tests con unittest en tests/"}
task_create {id: "model",   title: "Modelo de tarea", description: "todo/model.py y sus tests", goal: "<id del objetivo>"}
task_create {id: "storage", title: "Guardado JSON",   description: "todo/storage.py y sus tests", goal: "<id del objetivo>"}
task_create {id: "cli",     title: "CLI",             description: "todo/cli.py, __main__.py y sus tests", goal: "<id del objetivo>"}
task_create {id: "release", title: "Prueba completa y push", goal: "<id del objetivo>", depends_on: ["model", "storage", "cli"]}
```

- **Acordad primero las interfaces** y guardadlas con `remember`: así las
  tareas se construyen sobre el acuerdo en lugar de esperar el código de
  las demás.
- **Reserva `depends_on` para lo que de verdad no puede empezar antes**,
  como la comprobación final. Una cadena de dependencias deja a todos
  menos a uno esperando: en una prueba con tres agentes, un planificador
  que encadenó tres tareas las hizo todas él solo mientras los otros dos
  esperaban.
- **Una tarea, un conjunto de archivos.** Las tareas que tocan archivos
  distintos se pueden subir sin conflictos.
- Una tarea también puede indicar los `resources` que toma al reservarse,
  las capacidades `requires` que debe declarar quien la reserve, una
  `priority` y la sala `room` del palacio a la que pertenece.

### Cerrarlo

Cuando todas las tareas ligadas al objetivo están completadas o
canceladas, un agente ejecuta todos los tests y lo cierra:

```text
goal_end {id: "<id del objetivo>", how: "complete", summary: "qué se construyó y cómo se ejecuta"}
```

Un objetivo con tareas aún abiertas se rechaza con `open_tasks` (que las
nombra), y uno sin tareas con `unplanned`. Todos los del objetivo ven
`goal.completed`; un agente que se une después recibe `role: "done"`.
`how: "cancel"` lo descarta. `goal_get` muestra un objetivo con sus tareas
abiertas y quién las tiene.

## 4. Tomar una tarea

```text
task_claim {session}                          → {id, lease, fence, expires_at}
task_resume {id}                              → la tarea, su último checkpoint, sus últimos eventos
resource_reserve {id, lease, fence, resources: ["file:todo/cli.py"]}
  … trabajo; task_renew {id, lease, fence} antes de expires_at …
task_checkpoint {id, lease, fence, summary, done, next, files, commit, tests}
task_end {id, lease, fence, how: "complete"}
```

- **`task_claim`** sin `id` toma la mejor tarea que el agente puede
  reservar ya: lista, con más prioridad y más antigua primero.
- **El lease y el fence.** Cada llamada posterior sobre la tarea presenta
  el lease y su token de fencing, un número que solo crece. Un lease que
  venció o que otro retomó se rechaza, así que un agente que estuvo
  pausado o lento nunca puede sobrescribir el trabajo de quien la retomó.
- **Los leases corren con el reloj del servidor.** `task_renew` alarga uno
  antes de `expires_at` (`lease_seconds` de 120 a 300 sirve para la
  mayoría de tareas); pasado ese momento, la tarea vuelve a estar
  pendiente y los demás ven `task.expired`.
- **Los checkpoints** dicen en qué punto está la tarea, para que otro
  agente pueda seguir solo desde ahí. `task_resume` le da a cualquiera el
  último: un agente que retoma una tarea empieza desde él.
- **Terminar**: `task_end` con `how`: `complete`, `fail`, `release`
  (devolverla), `block` (hasta `task_unblock`) o `handoff` con `to`
  (reservada un tiempo para ese agente).

Los rechazos son respuestas, no errores: `{ok: false, error, …}`.

| `error` | Significado | Qué hacer |
| --- | --- | --- |
| `unavailable` | otro agente la tiene, o está hecha, cancelada o bloqueada | reservar otra |
| `waiting` | depende de tareas aún no completadas | reservar otra, o esperar |
| `capabilities` | al agente le falta lo que `requires` | dejarla a otro |
| `resources` | un recurso que toma está ocupado (`conflicts` nombra la tarea y el agente) | reservar otra |
| `none` | no hay nada listo para este agente; `waiting` dice quién tiene qué y hasta cuándo | esperar con `events_sync` |
| `stale`, `expired`, `not_holder` | el lease del agente ya no vale; otro puede tener la tarea | dejar esa tarea, no subir su código, reservar de nuevo |

## 5. Esperar y ponerse al día

Cada cambio en tareas, objetivos, conocimiento y agentes queda marcado en
el registro de cambios (`task.claimed`, `task.expired`, `goal.completed`,
`knowledge.superseded`, `agent.absent`, `memory.recorded`, …), con el
agente que lo hizo.

```text
events_sync {name: "ana-agent", wait_seconds: 60}
  → {cursor, changes: [{seq, type, id, key, agent}], more, ack}
```

- El servidor guarda el cursor de cada lector por `name`: un agente que
  se reconecta recibe exactamente lo que se perdió. Devuelve el `cursor`
  una vez tratados los eventos; hasta entonces, vuelven a llegar los
  mismos.
- Si no hay nada nuevo, `wait_seconds` (hasta 60) hace que la llamada
  espere y responda en cuanto pasa algo: una tarea liberada, un lease
  vencido, el objetivo completado, una decisión de un compañero. Una
  llamada que espera cuesta un turno; preguntar una y otra vez cuesta un
  turno cada vez.
- Filtros: `types` (`["task", "goal"]`), `task`, `entity`, `room`.

## 6. Los archivos y el repositorio

Grafeno protege las tareas; el código sigue pasando por el repositorio.
Lo que funciona con agentes que comparten uno:

- Cada agente trabaja en su propio clon, y la tarea nombra sus archivos.
- Reserva con `resource_reserve` los archivos que cambia una tarea
  (`file:src/cli.py`, o un módulo, `schema:users`). Las reservas son todo
  o nada y nunca esperan: un rechazo nombra la tarea y el agente que
  estorba. Terminan con el lease, así que un agente que falló nunca
  retiene un archivo para siempre.
- `git pull --rebase` antes de empezar una tarea y otra vez antes de
  subir; sube solo los archivos de la tarea; pon el commit en el
  checkpoint de la tarea.

## 7. Conocimiento compartido

- **Guarda un hecho compartido una vez**: dale un `name` estable y llama a
  `remember` con `on_existing: "reuse"`. Todos los agentes reciben la
  misma memoria (`reused: true`).
- **Reemplázalo por versiones**: `knowledge_supersede {id, text,
  expected_version, change, reason}` escribe la versión siguiente solo si
  el agente reemplaza la actual; si no, responde cuál es la actual. Dos
  agentes que reemplazan la misma versión a la vez nunca crean dos
  versiones actuales. `knowledge_get` muestra la línea de versiones.
- **Los desacuerdos quedan abiertos**: `knowledge_contradict {id, with,
  reason}` registra que dos memorias no concuerdan, conservando ambas,
  hasta que `knowledge_resolve {conflict, outcome}` lo resuelve (`first`,
  `second`, `both` o `neither`).

## 8. El palacio como espacio compartido

Un palacio con una sala por área del proyecto (y otra para lo que siguen
todas las partes) le da un mapa al equipo: los agentes anclan sus
memorias en su sala (`palace_anchor`), las tareas nombran su `room`, y
`palace_enter {room}` recupera las memorias de la sala, su último
checkpoint, sus tareas abiertas y sus contradicciones abiertas. Con
`versions: true` y después `known_cursor`, deja fuera lo que el agente ya
tiene sin cambios. Consulta [el palacio](mcp.md).

## 9. Seguir al equipo en Grafeno Studio

Entra al namespace con una clave que pueda leerlo.

- **Graph**, con **Live** activado: cada lectura y escritura de cada
  agente se dibuja en el momento, con un color por agente. Las casillas
  del panel Live muestran u ocultan cada agente y cada origen (una
  herramienta, GQ); ocultar uno detiene sus recorridos al instante. Sube
  el límite de nodos junto a **Show all** (hasta **No limit**) para ver
  el grafo de todo el equipo; **Refresh** (o `R`) lo vuelve a leer sin
  borrar el dibujo, y el grafo se mantiene mientras miras otras vistas.
- **Las tareas que tiene un agente** se dibujan con un anillo discontinuo
  y un pequeño cuadrado del color de quien la tiene, con el nombre
  "held by …". Los objetivos son nodos `:Goal`, las tareas `:Task` y los
  agentes `:Agent`.
- **Held tasks**, bajo el namespace en la barra lateral, lista las tareas
  que tienen los agentes ahora y quién tiene cada una; el **Explorer**
  tiene el mismo filtro.
- **Facts**, **Hyperedges** y **Engrams** listan lo que registró el
  equipo, cada uno con los nodos que conecta.

## 10. Lo que cuesta

La coordinación se paga en turnos: cada reserva, checkpoint y espera es
una llamada al modelo, y el cliente del agente vuelve a enviar toda la
conversación en cada una. Medido con una petición pequeña (una app de
tareas en Python con CLI y tests), con agentes de tres proveedores:

| Configuración | Llamadas al modelo de un agente | Tokens, comparado con un agente solo |
| --- | --- | --- |
| Un agente, sin Grafeno | 20 | 1× |
| Un agente, Grafeno conectado, sin skills | 23 | cerca de 1,1× (nunca llamó a una herramienta de Grafeno) |
| Tres agentes, Grafeno y skills, un objetivo | 42–69 cada uno | cerca de 3× en total |

El equipo construyó una app en lugar de tres que chocan en un mismo
repositorio, sin trabajo repetido, y los agentes que llegaron tarde
pararon enseguida; no fue más rápido, porque la tarea más lenta marcó el
ritmo. Un equipo compensa en trabajos grandes que se dividen en partes
independientes; para una petición pequeña, un solo agente cuesta menos.

Para gastar menos:

- `worker,core,lean` para los agentes que solo toman tareas: menos
  descripciones de herramientas y respuestas cerca de la mitad de largas.
- `agent_start` en lugar de varias llamadas al empezar, y `batch` para
  llamadas que no necesitan la respuesta de otra.
- `events_sync` con `wait_seconds` en lugar de volver a preguntar.
- `context` con un `budget`, y `known_cursor` para recibir solo lo que
  cambió.

## Límites

- Grafeno coordina; no programa, asigna ni ejecuta agentes.
- Los registros `:Agent`, `:Task` y `:Goal` solo cambian con sus
  herramientas: GQ y la API REST se niegan a cambiarlos.
- Los leases se juzgan con el reloj del servidor (en un clúster, el del
  líder): mantén sincronizados los relojes de los miembros. Un lease
  terminado antes de tiempo no se puede usar, así que perder un lease
  cuesta trabajo repetido, nunca dos titulares.
- Los permisos son por namespace: un agente cuya clave puede escribir en
  el namespace puede usar todas las herramientas que ofrece su perfil;
  `task_cancel` y `task_depend` son para quien creó la tarea o un
  administrador.

La [referencia de colaboración](https://github.com/grafenodb/grafeno/blob/main/docs/collaboration.md)
describe cada herramienta y cada respuesta.
