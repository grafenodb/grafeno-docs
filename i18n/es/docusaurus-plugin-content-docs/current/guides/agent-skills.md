---
title: Skills para agentes
description: Instala las skills de Grafeno para que los agentes de programación usen su memoria por su cuenta, solos o en equipo sobre una misma petición.
---

# Skills para agentes

Conectar Grafeno como servidor MCP le da al agente las herramientas, pero
no hace que las use. Por su cuenta, los agentes rara vez consultan la
memoria antes de decidir, rara vez registran lo que decidieron y, cuando
varios reciben la misma petición, cada uno hace el trabajo entero. Las
skills de Grafeno son instrucciones breves que el agente carga cuando su
tarea lo pide y que le dicen cuándo y cómo usar cada herramienta.

Una skill es una carpeta con un `SKILL.md`: un nombre, una descripción que
dice cuándo aplica y las instrucciones. Los agentes que leen skills solo
tienen presentes las descripciones y cargan una skill cuando aplica, así
que cuatro skills cuestan poco hasta que se usan.

| Skill | Cuándo aplica | Qué pide |
| --- | --- | --- |
| `grafeno-memory` | en cada sesión | retomar el último checkpoint, consultar antes de decidir, recordar las decisiones una vez con un nombre estable, verificar las memorias contra el código, guardar un checkpoint antes de terminar |
| `grafeno-team` | varios agentes sobre una petición o un repositorio | unirse al objetivo de la petición antes de trabajar, planificarlo en tareas o reservarlas, sostener una tarea con su lease, esperar con `events_sync`, parar cuando el objetivo se completa |
| `grafeno-palace` | proyectos con muchas memorias | entrar en la sala de la tarea, anclar las memorias en su sala, recorrer temas y rutas entre ellos |
| `grafeno-engrams` | tras una tarea que usó varias memorias; hechos sobre tres o más cosas | informar de las memorias usadas juntas, validar las tareas comprobadas, registrar hiperaristas |

Las skills están en el repositorio [grafeno-skills](https://github.com/grafenodb/grafeno-skills).

## Instalarlas

### 1. Conecta Grafeno

Las skills usan los perfiles de herramientas `memory` y `collaboration`.
Configura el servidor MCP del agente como en [MCP para agentes](mcp.md),
con ambos perfiles y un nombre para el agente:

```bash
grafeno mcp --url http://127.0.0.1:7810 --token "$GRAFENO_KEY" \
  --namespace miproyecto --profile memory,collaboration --as ana-agent
```

El agente de cada persona tiene su propia clave y su propio nombre; los
agentes que trabajan en el mismo proyecto usan el mismo namespace.

### 2. Copia las skills

Los agentes leen las skills de una carpeta `skills/` dentro de su carpeta
de configuración: en la carpeta personal, para todos los proyectos, o en
un repositorio, solo para ese proyecto. La mayoría lee la carpeta
compartida `.agents/skills`; algunos leen además una propia, como
`.claude/skills`. El instalador copia las cuatro skills en ambas (vuelve a
ejecutarlo para actualizarlas):

```bash
git clone https://github.com/grafenodb/grafeno-skills
sh grafeno-skills/install.sh              # ~/.agents/skills y ~/.claude/skills
sh grafeno-skills/install.sh --project    # ./.agents/skills y ./.claude/skills
sh grafeno-skills/install.sh --dir <otra carpeta de skills>
```

En Windows:

```powershell
git clone https://github.com/grafenodb/grafeno-skills
.\grafeno-skills\install.ps1
.\grafeno-skills\install.ps1 -Project
```

Instaladas en un repositorio (`--project`), las skills viajan con él:
quien lo clona, y cada agente que trabaja en él, las tiene.

### 3. Comprueba

Abre el agente en el proyecto y pregúntale qué sabe de él. Debería llamar
a `resume` y a `context` antes de responder; si hay otros trabajando en la
misma petición, su primera llamada es `goal_join`.

## Un equipo sobre una petición

Con `grafeno-team`, los agentes de distintas personas que reciben la
misma petición ("créame una app de notas") trabajan como uno solo:

1. Cada uno llama a `goal_join` con la petición. El primero abre el
   objetivo y lo divide en tareas (`task_create` con `goal` y
   `depends_on`); los demás se unen.
2. Cada uno reserva una tarea (`task_claim`), trabaja bajo su lease,
   guarda checkpoints y la termina. Un agente que espera usa
   `events_sync {wait_seconds: 60}` en lugar de preguntar una y otra vez.
3. Si un agente se detiene o falla, su lease vence y otro retoma la tarea
   desde su último checkpoint; el lento, cuando vuelve, recibe un rechazo
   (`stale`) y no sobrescribe el trabajo.
4. Cuando todas las tareas están hechas, un agente cierra el objetivo con
   `goal_end`. Los demás ven `goal.completed` y paran; a un agente que se
   une después se le dice que el trabajo ya está hecho.

[Equipos de agentes](agent-teams.md) lo explica completo: la
configuración, las tareas y los leases, la espera, los archivos, el
conocimiento compartido, cómo seguir al equipo en Grafeno Studio y lo que
cuesta.

## Escribe las tuyas

Una skill propia va junto a estas: una carpeta con un `SKILL.md` cuyo
encabezado tiene `name` y `description`. Di en la descripción cuándo
aplica, con palabras que el agente reconozca en la tarea; limita las
instrucciones a lo que el agente debe hacer y en qué orden, con las
llamadas exactas.

```markdown
---
name: release-notes
description: Write release notes from Grafeno memory. Use when the user asks for release notes or a changelog.
---

1. `recall {query: "decisions since the last release", limit: 20}`.
2. Group them by feature; keep only what users will notice.
3. `remember {name: "release-<version>", text: "<the notes>"}`.
```
