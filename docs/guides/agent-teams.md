---
title: Teams of agents
description: Several agents, of any provider and of different people, working at once on one project through one Grafeno memory, from setting it up to watching them in Grafeno Studio.
---

# Teams of agents

Several agents can work at once on one project: agents of different
people, providers or machines, given the same request or parts of one.
On their own, each would do the whole job, overwrite the others' files
and keep going after the work is done. Through one Grafeno memory they
share one piece of work:

- **A goal per request.** The first agent to get the request opens a goal
  and plans it as tasks; the others join it and take its tasks; when the
  last task is done the goal closes and everyone stops.
- **One holder per task.** A task is claimed under a lease: of agents
  claiming at once, one gets it. A slow or crashed agent's lease runs out
  and the task goes back to the pool; when it comes back, it is refused,
  so it never overwrites the work of the one that took over.
- **Reserved files.** A task reserves the files or modules it touches;
  another agent asking for them is told who holds them.
- **Shared knowledge.** Decisions are stored once, replaced by versions,
  and contradictions stay open until someone settles them.
- **Catching up.** Each agent reads what the others did from its own
  cursor, and waits for news instead of asking again and again.

Grafeno stores and guards that state. It does not run, plan or schedule
the agents, and has no AI model of its own: which agent does what is the
agents' (or a person's) decision.

This guide builds on [MCP for agents](mcp.md) (connecting one agent) and
[Skills for agents](agent-skills.md) (getting agents to use the tools).

## 1. Set it up

### One server, one key per agent

The memory lives on one server, which every agent reaches over HTTP. The
installers set it up as a service on `http://127.0.0.1:7810`
([Install](../get-started/install.md)); for agents on other machines,
listen on the network and use TLS ([Access](access.md)).

Each agent gets a key of its own, allowed to write the project's
namespace (here `team`):

```bash
grafeno keys create ana-agent  --grant team:write --config /etc/grafeno/grafeno.toml
grafeno keys create luis-agent --grant team:write --config /etc/grafeno/grafeno.toml
```

The key is the agent's identity: every write is recorded as it, an agent
can only open its own sessions, and a key can be revoked alone.

### Each agent's MCP server

Each agent's client starts `grafeno mcp` pointed at the server, with its
key, the namespace, the tools it needs and a name:

```json
{
  "mcpServers": {
    "grafeno": {
      "command": "grafeno",
      "args": ["mcp", "--url", "http://127.0.0.1:7810", "--token", "<the agent's key>",
               "--namespace", "team", "--profile", "memory,collaboration",
               "--as", "ana-agent"]
    }
  }
}
```

`--as` names the agent in what it writes and in its checkpoints. Without
`--profile` an agent gets the memory tools only. The profiles, combined
with commas:

| Profile | Tools | For |
| --- | --- | --- |
| `memory` | every memory tool | the default |
| `core` | the memory tools an agent at work uses: `context`, `recall`, `remember`, `relate`, `checkpoint`, `resume`, `palace_enter`, `palace_anchor`, `used_together`, … | agents doing the work |
| `worker` | taking tasks: `agent_start`, `agent_heartbeat`, `task_claim`, `task_renew`, `task_checkpoint`, `task_end`, `resource_reserve`, `knowledge_supersede`, `events_sync`, … | agents doing the work |
| `collaboration` | every collaboration tool: the above and `task_create`, `task_cancel`, `knowledge_resolve`, `goal_join`, `goal_get`, `goal_end`, … | agents that plan, or a person coordinating |
| `lean` | a modifier: each answer once, compact (about half the tokens) | any |

With the [skills](agent-skills.md), give every agent
`memory,collaboration`: any of them may be the one that plans. To spend
fewer tokens, give the agents that only take tasks `worker,core,lean`.

### The settings

In `grafeno.toml`, or by command
(`grafeno config set collaboration.lease_default_secs 600`), taken when
the server restarts:

```toml
[collaboration]
enabled = true                # false: the collaboration tools are neither offered nor run
presence_secs = 60            # an agent is present this long after a heartbeat
max_sessions_per_agent = 16   # open at once; the oldest closes beyond
lease_default_secs = 900      # a claim that names no length
lease_min_secs = 5
lease_max_secs = 86400
```

### The skills

Install the Grafeno skills in each agent, or once in the repository with
`install.sh --project` so that everyone who clones it has them
([Skills for agents](agent-skills.md)). `grafeno-team` is the one that
teaches an agent everything below; without it, agents rarely use these
tools on their own.

## 2. An agent's session

```text
agent_start {agent_id: "ana-agent"}
  → {session, held: [...], ready: [...], goals: [...], events: {waiting}}
```

One call registers the agent (or takes up its open session) and answers
with the tasks it holds (an agent that restarted goes on with them), the
tasks it can claim now, the open goals and how many events wait for it.

While it works or waits, the agent sends `agent_heartbeat {session}` about
once a minute. Presence is kept in memory and costs no write; an agent
that stops sending them (it crashed, hung or lost the network) is marked
`agent.absent` for the others. `agent_list` shows who is present.
`agent_disconnect` ends the session.

## 3. One request, one goal

Each agent calls `goal_join` with the user's request, word for word:

```text
goal_join {title: "Build me a todo app in Python with a CLI and tests"}
  → {id, role: "planner" | "member" | "done", tasks: {...}, open: [...], next}
```

| `role` | What the agent does |
| --- | --- |
| `planner` | It opened the goal: it plans it as tasks, then claims one like the others. |
| `member` | Someone else opened it: it claims the goal's tasks instead of starting alone; with no task yet, it waits for the plan. |
| `done` | The goal is over: it reports the `summary` to its user and does nothing. |

Of agents asking at once, one opens the goal and the rest join: it is
decided in one write transaction. The goal is found by `id`, else by the
same title (case, accents, spaces and punctuation aside), else it is the
namespace's one open goal, so the same request worded otherwise still
joins it. Pass an `id` to start a separate piece of work while another
goal is open.

### Planning so that everyone can start

The planner creates the tasks, tied to the goal:

```text
remember {name: "todo-interfaces", importance: 0.9, text: "package todo: model.py Task(id, title, done); storage.py load(path)/save(path, tasks); tests with unittest in tests/"}
task_create {id: "model",   title: "Task model",   description: "todo/model.py and its tests", goal: "<goal id>"}
task_create {id: "storage", title: "JSON storage", description: "todo/storage.py and its tests", goal: "<goal id>"}
task_create {id: "cli",     title: "CLI",          description: "todo/cli.py, __main__.py and their tests", goal: "<goal id>"}
task_create {id: "release", title: "Full check and push", goal: "<goal id>", depends_on: ["model", "storage", "cli"]}
```

- **Agree on the interfaces first** and `remember` them: tasks then build
  against the agreement instead of waiting for each other's code.
- **Keep `depends_on` for what truly cannot start earlier**, such as the
  final check. A chain of dependencies leaves everyone but one agent
  waiting: in a test with three agents, a planner that chained three tasks
  did all of them alone while the other two waited.
- **One task, one set of files.** Tasks that touch different files can be
  pushed without conflicts.
- A task can also name the `resources` its claim takes, the
  `requires` capabilities a claimant must declare, a `priority` and the
  palace `room` it belongs to.

### Closing it

When every task tied to the goal is completed or cancelled, an agent runs
the full tests and closes it:

```text
goal_end {id: "<goal id>", how: "complete", summary: "what was built and how to run it"}
```

A goal with tasks still open is refused with `open_tasks` (naming them),
and one with no task with `unplanned`. Everyone on the goal sees
`goal.completed`; an agent that joins afterwards gets `role: "done"`.
`how: "cancel"` drops it. `goal_get` shows a goal with its open tasks and
their holders.

## 4. Taking a task

```text
task_claim {session}                          → {id, lease, fence, expires_at}
task_resume {id}                              → the task, its latest checkpoint, its last events
resource_reserve {id, lease, fence, resources: ["file:todo/cli.py"]}
  … work; task_renew {id, lease, fence} before expires_at …
task_checkpoint {id, lease, fence, summary, done, next, files, commit, tests}
task_end {id, lease, fence, how: "complete"}
```

- **`task_claim`** without `id` takes the best task the agent can claim
  now: ready, highest priority, oldest first.
- **The lease and the fence.** Every later call on the task presents the
  lease and its fencing token, a number that only grows. A lease that ran
  out or was taken over is refused, so an agent that was paused or slow
  can never overwrite the work of the one that took over.
- **Leases run by the server's clock.** `task_renew` extends one before
  `expires_at` (`lease_seconds` 120 to 300 suits most tasks); past it, the
  task is pending again and the others see `task.expired`.
- **Checkpoints** say where the task stands, so that another agent can go
  on from it alone. `task_resume` gives anyone the latest one: an agent
  taking over a task starts from it.
- **Ending**: `task_end` with `how`: `complete`, `fail`, `release` (give
  it back), `block` (until `task_unblock`), or `handoff` with `to` (kept
  for that agent a while).

Refusals are answers, not errors: `{ok: false, error, …}`.

| `error` | Meaning | What to do |
| --- | --- | --- |
| `unavailable` | another agent holds it, or it is done, cancelled or blocked | claim another |
| `waiting` | it depends on tasks not completed yet | claim another, or wait |
| `capabilities` | the agent lacks what it `requires` | leave it to another |
| `resources` | a resource it takes is held (`conflicts` names the task and agent) | claim another |
| `none` | nothing is ready for this agent; `waiting` says who holds what until when | wait with `events_sync` |
| `stale`, `expired`, `not_holder` | the agent's lease is gone; another may hold the task | stop that task, do not push its code, claim again |

## 5. Waiting, and catching up

Every change to tasks, goals, knowledge and agents is marked on the
change log (`task.claimed`, `task.expired`, `goal.completed`,
`knowledge.superseded`, `agent.absent`, `memory.recorded`, …), naming the
agent that made it.

```text
events_sync {name: "ana-agent", wait_seconds: 60}
  → {cursor, changes: [{seq, type, id, key, agent}], more, ack}
```

- The server keeps each reader's cursor by `name`: an agent that
  reconnects gets exactly what it missed. Pass back the `cursor` once the
  events are handled; until then the same events come again.
- With nothing new, `wait_seconds` (up to 60) makes the call wait and
  answer as soon as something happens: a task freed, a lease run out, the
  goal completed, a teammate's decision. One waiting call costs one turn;
  asking again and again costs one turn each time.
- Filters: `types` (`["task", "goal"]`), `task`, `entity`, `room`.

## 6. Files and the repository

Grafeno guards the tasks; the code still goes through the repository.
What works for agents sharing one:

- Each agent works in its own clone, and the task names its files.
- `resource_reserve` the files a task changes (`file:src/cli.py`, or a
  module, `schema:users`). Reservations are all or none and never wait:
  a refusal names the task and agent in the way. They end with the lease,
  so a crashed agent never holds a file forever.
- `git pull --rebase` before starting a task and again before pushing;
  push only the task's files; put the commit in the task's checkpoint.

## 7. Shared knowledge

- **Store a shared fact once**: give it a stable `name` and call
  `remember` with `on_existing: "reuse"`. Every agent gets the same
  memory back (`reused: true`).
- **Replace it by versions**: `knowledge_supersede {id, text,
  expected_version, change, reason}` writes the next version only if the
  agent replaces the current one; otherwise it answers what is current.
  Two agents replacing one version at once never make two current
  versions. `knowledge_get` shows the line of versions.
- **Disagreements stay open**: `knowledge_contradict {id, with, reason}`
  records that two memories disagree, keeping both, until
  `knowledge_resolve {conflict, outcome}` settles it (`first`, `second`,
  `both` or `neither`).

## 8. The palace as shared space

A palace with a room per area of the project (and one for what every
part follows) gives the team a map: agents anchor their memories in
their room (`palace_anchor`), tasks name their `room`, and
`palace_enter {room}` brings back the room's memories, its latest
checkpoint, its open tasks and its open contradictions. With
`versions: true` and later `known_cursor`, it leaves out what the agent
already holds unchanged. See [the palace](mcp.md#memories-by-place-the-palace_-tools).

## 9. Watch the team in Grafeno Studio

Sign in to the namespace with a key that may read it.

- **Graph**, with **Live** on: each read and write of each agent is drawn
  as it happens, one color per agent. The Live panel's checkboxes show or
  hide each agent and each source (a tool, GQ); hiding one stops its walks
  at once. Raise the node limit beside **Show all** (up to **No limit**)
  to see the whole team's graph; **Refresh** (or `R`) reads it again
  without clearing the drawing, and the graph stays drawn while you look
  at other views.
- **Tasks an agent holds** are drawn with a dashed ring and a small
  square in the holder's color, named "held by …". Goals are `:Goal`
  nodes, tasks `:Task` and agents `:Agent`.
- **Held tasks**, under the namespace in the sidebar, lists the tasks
  agents hold now, with who holds each; the **Explorer** has the same
  filter.
- **Facts**, **Hyperedges** and **Engrams** list what the team recorded,
  each with the nodes it connects.

## 10. What it costs

Coordination is paid in turns: every claim, checkpoint and wait is a
model call, and an agent's client sends the whole conversation again on
each one. Measured on one small request (a todo app in Python with a CLI
and tests), with agents of three providers:

| Setup | Model calls of one agent | Tokens, compared with one agent alone |
| --- | --- | --- |
| One agent, no Grafeno | 20 | 1× |
| One agent, Grafeno connected, no skills | 23 | about 1.1× (it never called a Grafeno tool) |
| Three agents, Grafeno and skills, one goal | 42–69 each | about 3× in all |

The team built one app instead of three that collide in one repository,
with no work done twice, and agents that came late stopped at once; it
was not faster, since the slowest task set the pace. A team pays off on
work that is large and splits into independent parts; for a small
request, one agent costs less.

To spend less:

- `worker,core,lean` for agents that only take tasks: fewer tool
  descriptions and answers about half as long.
- `agent_start` instead of several calls at the start, and `batch` for
  calls that do not need each other's answers.
- `events_sync` with `wait_seconds` instead of asking again.
- `context` with a `budget`, and `known_cursor` to get only what changed.

## Limits

- Grafeno coordinates; it does not schedule, assign or run agents.
- The `:Agent`, `:Task` and `:Goal` records change only through their
  tools: GQ and the REST API refuse to change them.
- Leases are judged by the server's clock (on a cluster, the leader's):
  keep members' clocks in step. A lease ended early cannot be used, so
  the cost of a lost lease is work done again, never two owners.
- Rights are by namespace: an agent whose key may write the namespace
  may use every tool its profile offers; `task_cancel` and `task_depend`
  are for a task's creator or an administrator.

The [collaboration reference](https://github.com/grafenodb/grafeno/blob/main/docs/collaboration.md)
describes every tool and answer.
