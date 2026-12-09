---
title: MCP for agents
description: Give an agent Grafeno as its long-term memory over the Model Context Protocol, from its first session to the next.
---

# MCP for agents

Grafeno gives an agent a long-term memory over MCP, the protocol agents use to call tools. The agent's client (the program the agent runs in) starts `grafeno mcp` and talks with it over standard input and output; logs go to standard error. The agent gets tools to remember, recall, pick work up again and arrange what it knows into palaces.

Having the tools is not enough for an agent to use them: install the [skills for agents](agent-skills.md) too, which tell it when to recall, remember and checkpoint, and how to work with other agents on one request.

## Set it up

### 1. Choose where the memory lives

| | The Grafeno server (recommended) | A file of its own |
| --- | --- | --- |
| How | `grafeno mcp --url` runs its tools on a running server | `grafeno mcp --db` opens a database file |
| Good for | everyday use: several agents at once, Grafeno Studio or the console watching as the agent writes | trying it out, one agent |
| To start by hand | nothing when the server runs as a service; otherwise `grafeno serve` before the agent | nothing: the client starts it |
| Limit | the server must be running when the agent calls a tool | only one process can open a file: while the agent runs, nothing else can open it |

The installers and packages set the server up as a service that starts with the machine ([Install](../get-started/install.md)), on `http://127.0.0.1:7810`. Check that it answers:

```bash
curl http://127.0.0.1:7810/health
```

### 2. Give the agent a key

The agent signs its requests with a key of its own, limited to its namespace (here `me`, created with the first write). On the server's machine, as an administrator, since only administrators can read the settings file:

```bash
# Linux
sudo grafeno keys create my-agent --grant me:write --config /etc/grafeno/grafeno.toml
# Windows, in a terminal run as administrator
grafeno keys create my-agent --grant me:write --config C:\ProgramData\Grafeno\grafeno.toml
```

The key's secret is printed once: copy it. Grafeno Studio makes keys too, in **Administration**. Check that the key works; the answer lists the tools it may use:

```bash
curl -H "Authorization: Bearer <the key>" http://127.0.0.1:7810/v1/me/tools
```

### 3. Add Grafeno to the agent's client

Clients keep their MCP servers in a settings file, and some have a command that writes it; their documentation says where. Most take this JSON as it is:

```json
{
  "mcpServers": {
    "grafeno": {
      "command": "grafeno",
      "args": ["mcp", "--url", "http://127.0.0.1:7810", "--token", "<the key>", "--namespace", "me"]
    }
  }
}
```

With a file of its own instead of the server, the arguments are `["mcp", "--db", "/path/to/agent.redb", "--namespace", "me"]`.

If `grafeno` is not on the `PATH`, or an older copy is found first (`grafeno --version` says which), write the full path in `command`, such as `C:\\Program Files\\Grafeno\\grafeno.exe`.

A client reads its MCP servers when a session starts: open a new session after changing them.

### 4. Check that the agent uses it

Ask the agent to call `palace_map`. The client shows each tool call with the server's name (`grafeno`); a client without the tools says it has none by that name. When the server is down, or the key is wrong, the tool answers so (`did not answer`, `refused it (401)`), and the next call works once it is fixed, with no new session.

### 5. Arrange the memory

| Level | Use it for | Example |
| --- | --- | --- |
| Namespace | a person or an agent, or what must stay apart (another customer, another team's rights) | `me` |
| Palace | a project | `Billing` |
| Room | an area of the project | `API`, `Database`, `Docs` |
| Locus | a subject inside the area | `Releases` |
| Memory | a decision, a problem, something learned, anchored at a locus | "Invoices are retried three times" |
| Checkpoint | where a task stands at the end of a session | "Move billing to events" |

One namespace with a palace per project keeps what holds everywhere (preferences, ways of working) in one place, and lets a memory of one project relate to another's. A namespace per session would lose the point: the next session would start with nothing. Tell the agent which palace its project uses in the instructions its client reads for the project, such as: "Grafeno is this project's memory; its palace is `Billing`. At the start, call `palace_enter`; before stopping, save a `checkpoint`."

### When something fails

| You see | Why | What to do |
| --- | --- | --- |
| `Database already open. Cannot acquire lock.` | another process has the file open: another session's `grafeno mcp --db`, or a server on it | use the server (`--url`), or close the other process |
| The agent has no Grafeno tools | the session started before Grafeno was added, or the client could not start the command | open a new session; check `command` with its full path |
| `did not answer` | the server is not running | start the service or `grafeno serve` |
| `refused it (401)` | a wrong or revoked key | check the key in `args` |
| `refused it (403)` | the key has no right on that namespace | grant it (`--grant me:write`) or use its namespace |

## How the agent uses it

The server tells the agent how to use it when it connects: call `context` (or `recall`) before answering anything that may depend on what it knows, `remember` new facts and decisions, `relate` nodes, `resume` at the start of ongoing work and `checkpoint` before stopping, and keep the memories of a project together in a room of a palace. Every tool takes an optional `namespace`; without one it uses `--namespace`. Ids are the UUIDs the tools return.

## The tools

| To… | Tools |
| --- | --- |
| Store and connect | `remember` (a memory, a person, a decision, with links), `relate` (a dated fact between two nodes), `update`, `forget` (a fact ends, is taken back, or is deleted) |
| Find and read | `recall` (words, meaning and the graph, each result with why it matched), `context` (memories and facts as text within a token budget), `get_node`, `query` (read-only [GQ](../gq/index.md), 200 rows at most), `overview` (community summaries for broad questions) |
| Store long texts | `ingest` (a document, a conversation or code, cut into chunks) |
| Pick work up again | `checkpoint` (where a task stands), `resume` (its latest checkpoint and what changed since) |
| Arrange memories into places | `palace_create`, `palace_create_room`, `palace_anchor` (an existing memory at a place in a room), `palace_map`, `palace_walk` (from a topic to the memories around it), `palace_enter` (a room's context and its checkpoint), `palace_route` (given relations followed in order, towards a goal), `palace_associate` (the rooms a room's memories were used with), `palace_review` (proposals to arrange it better), `palace_reflect` (what is known, and what is not) |
| Learn what goes together | `used_together` (memories that helped in one task), `engram_create`, `engrams`, `engram_dissolve`, `engram_reconsolidate`; `recall` and `context` with `engrams`; `checkpoint` with `validated` |
| Follow facts over time | `timeline` (how a node changed), `contradictions` (facts that clashed under a constraint), `changes` (what was written since a sequence number) |
| Keep memory in shape | `maintain` (health, likely duplicates, fading memories, groups to summarize), `feedback` (useful, obsolete, wrong), `merge`, `undo_merge`, `consolidate`, `find_matches` |
| Link what texts mention | `extract`, `add_mentions`, `review`, `resolve_review` |
| Summarize the graph | `summarize_communities`, `set_summary` |

The examples below come from one session with an engine: an agent that recorded Ana Torres working at Acme from 2021, then at Globex from 2024, under the constraint that a person has one employer at a time.

## Long texts: `ingest`

`remember` stores one memory. With a `name` that exists it adds to that node; `"on_existing": "reuse"` gives back its id and changes nothing (so an agent whose key may change only what it recorded can still name a project another agent made, and link to it), and `"fail"` refuses. `ingest` takes a whole text and cuts it the way it is written, with no model:

| `kind` | Cut at |
| --- | --- |
| `document` (default) | headings (`#`, `##`, …), then blank lines, then sentence ends; each chunk starts with its heading path |
| `conversation` | turns: a line that starts with a speaker (`Ana: …`, `[10:30] user: …`) begins one |
| `code` | definitions that start a line (`fn`, `def`, `class`, `function`, `struct`, …), with the comments, attributes and decorators above them |

The whole becomes one node (`Document`, `Conversation` or `Code`) and each chunk a memory linked to it in order (`has_part`, `next`), with its lines and its part (heading path, speakers or definitions). Chunks hold up to `max_chars` (1,500). Then extraction links what the chunks mention. Ingesting the same `source` again replaces its chunks.

```json
{"name": "ingest", "arguments": {
  "content": "# Billing runbook\n\nWhat to do when invoices stop going out.\n\n## Restart\n\nRestart the consumer with `systemctl restart billing-consumer`.\n\n## Escalate\n\nCall Ana Torres at ana@example.com if it does not come back.",
  "source": "docs/billing-runbook.md"}}
```

```json
{
  "chunks": 3,
  "extraction": { "created": 1, "linked": 6, "mentions": 7, "texts_read": 4, "texts_unchanged": 0, "waiting_for_review": 2 },
  "id": "01a1d2a7-2add-76bd-8b76-9925d6d3a5a7",
  "replaced": 0,
  "chunk_ids": ["…"]
}
```

Recall then finds the chunk, and the graph brings its neighbor along:

```json
{"name": "recall", "arguments": {"query": "restart the consumer", "limit": 2}}
```

```json
{
  "results": [
    {
      "labels": ["Chunk"],
      "text": "Billing runbook > Restart\n\nRestart the consumer with `systemctl restart billing-consumer`.",
      "why": ["text match #1", "importance 0.50"],
      "…": "…"
    },
    {
      "labels": ["Chunk"],
      "text": "Billing runbook\n\nWhat to do when invoices stop going out.",
      "why": ["1 hop(s) from Chunk c8ed297d", "importance 0.50"],
      "…": "…"
    }
  ]
}
```

## Picking work up again: `checkpoint` and `resume`

Before it stops, the agent saves where the task stands. Checkpoints of one task (matched by its words, whatever the case or spacing) form a chain, and the agent that saves one is recorded (`agent`, or the name given with `--as`).

```json
{"name": "checkpoint", "arguments": {
  "task": "Move billing to events",
  "summary": "The producer publishes invoice events; the consumer is next.",
  "done": ["producer publishes invoice.created"],
  "next": ["consumer", "backfill old invoices"],
  "decisions": ["at-least-once delivery, idempotent consumer"],
  "files": ["src/producer.rs"],
  "about": "01a1d2a7-2ad7-72b4-93b1-dfd88852d1ec"}}
```

In the next session, this agent or another one resumes it, and learns what was written in memory since:

```json
{"name": "resume", "arguments": {"task": "move billing to events"}}
```

```json
{
  "found": true,
  "checkpoint": {
    "task": "Move billing to events",
    "summary": "The producer publishes invoice events; the consumer is next.",
    "done": ["producer publishes invoice.created"],
    "next": ["consumer", "backfill old invoices"],
    "decisions": ["at-least-once delivery, idempotent consumer"],
    "files": ["src/producer.rs"],
    "agent": "assistant",
    "…": "…"
  },
  "about": { "id": "01a1d2a7-2ad7-72b4-93b1-dfd88852d1ec", "name": "Billing" },
  "checkpoints_of_this_task": 1,
  "changed_since": [
    { "op": "created", "labels": ["Memory"], "what": "The invoices queue keeps messages for 7 days." }
  ],
  "more_changes": false
}
```

`resume` without a task returns the latest checkpoint of any; `about` or `agent` narrow it. When nothing matches, it lists the tasks that have checkpoints.

## Kinds, relations and provenance

A memory says what kind it is with a label. These have a meaning: `Fact`, `Decision`, `Experience`, `Task`, `Question`, `Episode` (raw material as it came), `Concept`, `Hypothesis`, `Evidence`, `Constraint` (a rule of the domain) and `Goal`. A fact can have any label; these have a meaning: `related_to`, `depends_on`, `part_of`, `derived_from`, `supported_by`, `contradicts`, `supersedes` and `caused_by`, which `relate` refuses without `sources`, since a cause needs its evidence named.

`remember` and `relate` take `method`, how something was obtained (`agent`, `rule`, `stated`, `imported`); `get_node` answers a `provenance` block with the sources, who recorded it and how, what supports it and what merges brought in. The same current fact is recorded once: `relate` answers `"duplicate": true` with the one there is, and `maintain` lists facts stored twice. A merge keeps what the merged node was and how it was known, in `merged_from`.

## Memories by place: the `palace_*` tools

A mental palace arranges memories that already exist into places, so an agent finds them again by where they are. A **palace** (`Work`) has **rooms**, one per project or subject; a room has **loci**, places inside it (every room has one named `entrance`); and a memory is **anchored** at one or several loci. The memory is not copied or changed and keeps its own relations: an anchor is one more edge. A palace lives in one namespace, and it is ordinary nodes and edges, so it is saved with everything else.

These examples come from another session, with three notes about a storage engine.

A palace and a room are made once; asking again returns the ones there are. A palace or a room is given by its name or its id, and a room also as `"Work/Storage"`. When two palaces have a room of the same name and the palace is not said, `palace_anchor` takes the one in the palace the memory is already anchored in; otherwise the answer names the palaces.

```json
{"name": "palace_create", "arguments": {"name": "Work", "description": "Projects I work on"}}
{"name": "palace_create_room", "arguments": {
  "palace": "Work", "name": "Storage", "topic": "the storage engine", "loci": ["Decisions"]}}
```

```json
{
  "created": true,
  "id": "01a1d4a0-93ba-735b-8a34-93a7400f181d",
  "palace": { "id": "01a1d4a0-93b9-779b-b1c4-754c4993cb46", "name": "Work" },
  "room": {
    "name": "Storage",
    "topic": "the storage engine",
    "memories": 0,
    "loci": [
      { "name": "entrance", "position": 0, "count": 0, "…": "…" },
      { "name": "Decisions", "position": 1, "count": 0, "…": "…" }
    ],
    "…": "…"
  }
}
```

Memories are stored as always, with `remember` and `relate`, and then anchored. A locus that does not exist yet is made; a room is not. Without `locus`, the memory goes to the entrance; with `"remove": true`, the anchor is taken away and the memory stays.

```json
{"name": "palace_anchor", "arguments": {
  "memory": "01a1d4a0-93bc-77f0-bb99-3f87bd487361",
  "room": "Storage", "locus": "Decisions", "note": "why writes are serial"}}
```

```json
{
  "anchored": true,
  "locus_created": false,
  "memory": { "id": "01a1d4a0-93bc-77f0-bb99-3f87bd487361", "name": "Only one transaction writes at a time" },
  "places": [
    {
      "palace_name": "Work",
      "room_name": "Storage",
      "locus_name": "Decisions",
      "note": "why writes are serial",
      "…": "…"
    }
  ],
  "…": "…"
}
```

`palace_map` shows what is where: with no arguments, every palace with its rooms, loci and how many memories each holds; with `palace`, that one; with `room`, the memories at each locus.

`palace_walk` goes from a topic, or from a node (`from`), to the memories around it. It finds the rooms and loci the topic names and the anchored memories that match it, then follows the graph's relations from those, up to `hops` (2 by default, 3 at most). Here two notes are in the room, and the third, anchored nowhere, is one relation away from one of them:

```json
{"name": "palace_walk", "arguments": {"topic": "storage engine"}}
```

```json
{
  "places": [
    { "kind": "Room", "path": "Work / Storage", "…": "…" }
  ],
  "memories": [
    {
      "name": "“The whole database is one file”",
      "hops": 0,
      "places": [{ "room_name": "Storage", "locus_name": "entrance", "…": "…" }],
      "…": "…"
    },
    {
      "name": "“Only one transaction writes at a time”",
      "hops": 0,
      "places": [{ "room_name": "Storage", "locus_name": "Decisions", "note": "why writes are serial", "…": "…" }],
      "…": "…"
    },
    {
      "name": "“A replicated log orders the writes”",
      "hops": 1,
      "origin": "01a1d4a0-93bc-77f0-bb99-3f87bd487361",
      "via": [{ "label": "leads_to", "forward": true, "…": "…" }],
      "…": "…"
    }
  ]
}
```

A walk returns only what is in a palace or reached from it; a memory that matches the topic and is anchored nowhere is `recall`'s to find. `recall` and `context` keep to a palace too, by words and by meaning: with `"palace": "Work"` (or `"room": "Work/Storage"`) they bring back only the memories anchored there and what is `around` them (one relation by default, `0` for the anchored ones alone).

Three more things a walk does:

- **Doors.** A `leads_to` fact from one room to another, recorded with `relate`, is a door. `palace_map` lists a room's doors, and a walk goes through the doors of the rooms it found: what is anchored beyond is one step away, with the door in its `via`.
- **Relevance.** `"order": "relevance"` ranks what the walk reached by how well its words match the topic (whole words), then by distance. A memory reached through relations also inherits half the relevance of the one it was reached from, per relation, so what the best match leads to is not buried under weak matches. Each memory says its `relevance`.
- **A context.** `"budget": 600` also returns the memories reached and the facts that join them as text within that many tokens. A question that needs several memories joined, such as who maintains the service an outage hit, is answered by that text, with the way that joined them in each memory's `via`.
- **Only some relations, or a past time.** `"relations": ["hit", "depends_on", "maintains"]` follows only those labels; `"valid_at": "2025-06-01"` follows only the facts true then, so the walk reaches who maintained the store at that date. A walk `from` an entity is a recall about that entity.
- **How, and on what grounds.** Each memory says how the walk found it (`found_by`, in words, beside `via`) and, apart, what supports it or puts it in doubt (`justification`: its `sources`, how it is `known`, and what it is `supported_by`, `contradicted_by` and `superseded_by`). `recall` answers the same `justification` beside its `why`. The two are kept apart: a score is not evidence.
- **The next part.** `"skip": 20` leaves out what was already read; `recall` and `context` take it too.

`context`, `palace_enter` and a walk's context leave out a memory whose words are nearly those of one already packed, and say how many they left out. They pack memories joined by a fact next to each other, and say their token count is an estimate (`tokens_estimated`). `recall` and `context` scale each search's scores before fusing them, so what the best match is related to can outrank weak matches; `"fusion": "rank"` fuses by rank alone.

A palace changes as the work does:

- `palace_review` proposes how to arrange it better, each proposal with its reason and the call that carries it out, and applies nothing: split a room too full for one context, merge two rooms that hold the same memories, move a memory to the room where its community lives, remove empty rooms and loci, make a room for a community of memories with none, retract a fact recorded twice; and it points at a memory related to none of the others in its room, and at a room whose memories are not related at all; and it proposes a door between two rooms whose memories keep being used together ([engrams](#memories-used-together-engrams)). What depends on communities needs `summarize_communities` first.
- `palace_route` follows given relations in order from a node, towards a goal: `"steps": [{"label": "hit"}, {"label": "depends_on", "repeat": true}, {"label": "maintains", "backward": true}]` goes from an incident to the service it hit, everything that depends on, and who maintains the end of the chain. `repeat` follows a relation as far as it goes, `backward` against its arrow, `to` keeps only the routes that end at a node, and `valid_at` follows only the facts true then. A decision's versions are `{"label": "supersedes", "repeat": true}`.
- `get_node` with `"reconstruct": true` rebuilds a memory's, a decision's, an entity's or a room's context in one call: where it is kept in every palace, the facts that hold now, its latest timeline, its versions, what supports it, and a reflection.
- A memory anchored in two palaces is one node: a change made once, by an agent allowed to write, shows in both.
- `forget` on a palace, a room or a locus deletes it with what is under it (rooms, loci, anchors), and never a memory. `"dry_run": true` says what would go first.
- `maintain` lists older memories that a newer one about the same entity may overtake, for the agent to judge; `feedback` `obsolete` archives the older one.
- `consolidate` with `"undo"` and a summary's id deletes the summary and brings back the memories it archived.

Before answering on uncertain ground, an agent can ask what it knows. `palace_reflect` with a `topic`, a `room` or a `node` answers, each item with the record it comes from:

- **known**: the memories and facts found, counted by kind and by how they are known, the verified ones named;
- **uncertain**: what was inferred with no source, or has a low certainty;
- **unsupported**: what was said to be stated or observed with no source behind it;
- **conflicts**: clashes recorded under constraints or with `contradicts`, the unsettled first, each a `change` (the newer fact took the older's place) or a `contradiction` (both stand);
- **stale**: facts that ended, archived or obsolete memories, memories long unused, older ones a newer memory may overtake;
- **gaps**: open questions, things mentioned and never described, empty places, steps left in a checkpoint, and what a kind's expected shape asks for and a memory lacks;
- **next**: what to check, with the call that does it.

Each item's sources are under `sources`, by its id, and `known.by_evidence` counts every record once by what is stored behind it (conflicting, obsolete, verified, supported, or with no source): counts, not probabilities. What a kind of memory should have is its expected shape: `"expected": {"Decision": {"relations": ["supported_by"], "properties": ["reason"]}}` in the call, or declared once as a memory labeled `Shape` with the properties `kind`, `relations` and `properties`. The reflection recommends checks and never searches outside Grafeno.

A topic with nothing stored answers `"nothing": true`, and no unrelated memory in its place. A question is a memory labeled `Question`, open until a memory is related to it with `answers`. The reflection writes nothing and judges nothing: origin and certainty are what agents stated.

`palace_enter` rebuilds a room's context at the start of a session: its memories, the strongest first, and the facts that connect them, as text within a token `budget` (1,500 by default), and the latest checkpoint about the room. In the same budget (the checkpoint's text counted against it) it packs what surrounds the room: the decisions in it or one relation or engram away (`decisions`), the experiences that hold its memories (`experiences`) and the memories from elsewhere used with them (`associated`), 5 of each by default, 0 to leave one out; the answer lists each apart. Saving that checkpoint is the `checkpoint` tool, with `about` set to the room's id.

```json
{"name": "palace_enter", "arguments": {"room": "Storage"}}
```

```json
{
  "palace": { "id": "01a1d4a0-93b9-779b-b1c4-754c4993cb46", "name": "Work" },
  "room": { "name": "Storage", "memories": 2, "…": "…" },
  "context": "## Memory\n[1] (Note)\nOnly one transaction writes at a time\n\n[2] (Note)\nThe whole database is one file\n\n## Facts\n- “Only one transaction writes at a time” leads_to “A replicated log orders the writes”\n",
  "tokens": 74,
  "memories": [
    { "id": "01a1d4a0-93bc-77f0-bb99-3f87bd487361", "truncated": false, "…": "…" },
    { "id": "01a1d4a0-93bc-77f1-a9b4-99670d911c39", "truncated": false, "…": "…" }
  ],
  "left_out": 0,
  "checkpoint": {
    "task": "Storage design",
    "summary": "One writer settled",
    "next": ["Measure the file"],
    "…": "…"
  }
}
```

Recall, context, community summaries, `maintain` and extraction read memories and leave palaces, rooms and loci out: they answer the same with a palace as without one, and a room named after a project is not taken for the project. To rename or describe a room use `update`; `forget` deletes one, and leaves its loci without a room.

## Memories used together: engrams

An **engram** is a group of memories that served together: the runbook, the incident and the person who fixed it. Relations say how two things are related; an engram says they were needed at the same time, wherever they are anchored. An engram strengthens each time its memories are used together and fades without use (a half-life of 90 days), and `recall` and `context` with `"engrams": true` bring a match's fellow members right after it, each with an `engram` signal saying which engram and how strong it was.

Engrams come from three places:

- **Stated**: `engram_create` with the `members` (two or more) and a `reason`. The same members again strengthen the engram there is.
- **Learned**: `used_together` with the memories that helped in one task (two to eight). With learning on (`grafeno mcp --learn-engrams`, or `[engrams] learn` in the configuration), a pair used together often enough becomes an engram, and an engram used again grows stronger. A member a recall brought only through an engram does not strengthen it until `feedback` says it was `useful`, so an engram does not feed itself.
- **Experience**: `used_together` with a `task`, and then `checkpoint` with `"validated": true` when the task is finished and checked: the memories used most in it (up to 12) become an engram with the task as its reason and the checkpoint beside it.

```json
{"name": "used_together", "arguments": {"ids": ["01a1d2a7-…", "01a1d2a8-…"], "task": "fix the nightly import"}}
{"name": "checkpoint", "arguments": {"task": "fix the nightly import", "summary": "fixed and checked", "validated": true}}
```

Engrams follow what is known. When a newer memory replaces a member (a `supersedes` fact), it takes the member's place; when `feedback` archives a member as `obsolete` it leaves; when it is `wrong` it leaves and the engram's strength halves; an engram left with one member is deleted. `feedback`, `relate` and `remember` do this as they go; a change made another way shows in `maintain`, and `engram_reconsolidate` applies it. A member unused with its group for a half-life leaves it the next time the group is used, and a memory holds at most 12 engrams: learning one more deletes its weakest.

In a palace, engrams never move or create anything; they show the way:

- `palace_associate` with a `room`: the other rooms its memories were used with, strongest first, with the memories that bridge them, whether a door already joins them, and the members anchored nowhere.
- `palace_walk` with `"engrams": true` follows engrams as well as relations, one step each; such a step's `via` has the label `engram`.
- `palace_review` proposes a door (`leads_to`) between two rooms with none whose memories share engrams of total strength 1 or more.
- `palace_enter` packs the experiences and the memories used with the room's, as above.

`engrams` lists a memory's engrams (or the rest of the engrams some memories share), and `engram_dissolve` deletes engrams by id; their memories stay. Over HTTP the same is `/v1/{ns}/engrams`, `/v1/{ns}/experiences` and `together` and `task` on `/v1/{ns}/touch`, on engines with the `engrams` capability.

## Facts over time: `contradictions` and `timeline`

With a [constraint](../gq/constraints.md) such as one employer per person, recording that Ana works at Globex from 2024 ended the Acme fact on that date. `contradictions` lists such clashes, newest first, and what was done (the earlier fact ended, the new one refused, or both kept and flagged):

```json
{"name": "contradictions", "arguments": {"node": "01a1d2a7-2ad1-747a-8de7-291978bd0c57"}}
```

```json
{
  "contradictions": [
    {
      "constraint": "one_employer",
      "action": "invalidated",
      "ends_at": "2024-01-15",
      "new": { "text": "Ana Torres works_at Globex", "valid_from": "2024-01-15", "…": "…" },
      "old": { "text": "Ana Torres works_at Acme", "valid_from": "2021-03-01", "…": "…" },
      "at": "2026-11-13",
      "by": "assistant"
    }
  ]
}
```

`timeline` tells how a node changed, oldest first: its facts beginning and ending, when each was recorded, earlier values of its properties, merges and contradictions.

```json
{"name": "timeline", "arguments": {"id": "01a1d2a7-2ad1-747a-8de7-291978bd0c57"}}
```

```json
{
  "name": "Ana Torres",
  "timeline": [
    { "at": "2021-03-01", "kind": "fact_began", "text": "began: Ana Torres works_at Acme" },
    { "at": "2024-01-15", "kind": "fact_began", "text": "began: Ana Torres works_at Globex" },
    { "at": "2024-01-15", "kind": "fact_ended", "text": "ended: Ana Torres works_at Acme" },
    { "at": "2026-11-13", "kind": "created", "text": "Ana Torres was recorded", "by": "assistant" },
    { "at": "2026-11-13", "kind": "contradiction", "text": "Ana Torres works_at Globex contradicted Ana Torres works_at Acme under one_employer (invalidated)" },
    { "at": "2026-11-13", "kind": "fact_recorded", "text": "recorded: “Billing runbook > Escalate” mentions Ana Torres" }
  ]
}
```

(Some `fact_recorded` moments are left out above.)

`timeline` also answers two questions about time:

- **What changed between two dates.** `"compare": "2023-06-01"` (and `"at"`, now by default) lists the node's facts that **ended**, that **began**, and that **changed**: the same relation from the same end to another node. For Ana Torres, `works_at` changed from Acme to Globex; a fact true at both dates is only counted (`kept`).
- **A decision's history.** A decision that changes is a new memory that `supersedes` the one before, recorded with `relate` and a `reason` (and `sources` for the evidence). `timeline` on any version answers `history`: every version, oldest first, the current one last, each with the reason and evidence of its change. Nothing is deleted; older versions stay readable.

```json
{"name": "relate", "arguments": {
  "from": "<the new decision>", "label": "supersedes", "to": "<the old one>",
  "reason": "one table grew too slow", "sources": ["<the measurement>"]}}
```

`palace_reflect` tells a **change** (under a constraint, a newer fact took an older one's place, as `works_at` above) from a **contradiction** (both stand: flagged under a constraint, or recorded with `contradicts`). Facts from different sources are not taken for contradictions unless recorded as such.

## Keeping memory in shape: `feedback` and `maintain`

`feedback` says how a memory or fact turned out. Nothing is deleted, and the verdict stays on the memory (`feedback`, `feedback_note`):

| `verdict` | A memory | A fact |
| --- | --- | --- |
| `useful` | gains importance (0.1), and an access | — |
| `obsolete` | is archived: kept, left out of recall | ends now (invalidated) |
| `wrong` | is archived with no importance | is retracted as a mistake |

```json
{"name": "feedback", "arguments": {"id": "01a1d2a7-2ad3-71b1-9f3c-632ced0d2469", "verdict": "obsolete", "note": "Ana left Acme"}}
```

```json
{ "result": "archived: kept, but left out of recall", "verdict": "obsolete", "…": "…" }
```

`maintain` reviews the memory without changing it: its size, the [wear of its vector graphs](../vectors/sizing.md), the contradictions on record, likely duplicates, fading memories and groups of older memories to summarize with `consolidate`. With `"check": true` it also checks every record and index (it reads them all).

```json
{
  "health": { "nodes": 11, "edges": 16, "texts": 10, "contradictions": 1, "vector_graphs": [] },
  "duplicates": [],
  "weak": [],
  "consolidation": [],
  "hint": "…"
}
```

## Fence an agent

```bash
grafeno mcp --db agent.redb --namespace me \
  --allow me,shared-* --read-only
```

| Option | Effect |
| --- | --- |
| `--allow vault,team-*` | Limit the namespaces the agent may use. |
| `--read-only` | Offer only reading tools (`recall` records no accesses; `ingest`, `checkpoint`, `feedback`, `palace_create`, `palace_create_room`, `palace_anchor` and every other writing tool are left out). |
| `--as NAME` | Save `NAME` in `@recorded_by` for the agent's writes, and as the agent of its checkpoints. |
| `--own-only` | With `--as`, only allow changes to records written by that actor. |

## Several agents, one memory

Several agents share one memory through one server that owns the file. Give each agent an account of its own with [accounts and roles](access.md) and a key, and let its MCP process run its tools on the server instead of opening a file:

```bash
grafeno mcp --url http://127.0.0.1:7810 --token "$AGENT_KEY" --namespace team
```

The server checks each agent's rights by its key: an agent that may only read a namespace gets the tools that read there and is refused the others; one with no right on a namespace is refused there. A palace in a namespace only one account may use is that agent's own; a palace in a namespace several may read is shared. Each write is recorded as the agent's account, refusals go to the audit log, and the server takes the writes of every agent on its one writer, so they can work at the same time.

Grafeno Studio shows an agent's palaces in its **Palaces** view, read through these tools and writing nothing. The same tools run over HTTP: `GET /v1/{ns}/tools` lists those the caller may use, and `POST /v1/{ns}/tools/{name}` runs one with a JSON object of arguments and answers as MCP does. GQ runs on `POST /v1/{ns}/query`. The tools check rights by namespace: an account with rules on labels, properties or records uses the API's other routes. On a cluster they run on the leader: a member that is not the leader sends the call on, so agents may point at any member.

To have them work on one request together, taking tasks one at a time instead of each doing the whole job, see [Teams of agents](agent-teams.md).

## Watch the agent's memory as it writes

With the server (`--url`), connect Grafeno Studio or `grafeno shell --url` to the same server and namespace: what the agent stores appears there as it writes it.

With a file of its own, the MCP process opens it directly, and only one process can open a file: while the agent runs, Grafeno Studio or `grafeno shell --db` cannot open it too, and say it is already open. Let the agent's MCP server also serve the HTTP API on the same database, and connect to that instead:

```bash
grafeno mcp --db agent.redb --namespace me --listen 127.0.0.1:7810 --token "$GRAFENO_TOKEN"
```

In the client's configuration, the same arguments go in `args`. Then connect Grafeno Studio to `http://127.0.0.1:7810` with that token, or a console:

```bash
grafeno shell --url http://127.0.0.1:7810 --token "$GRAFENO_TOKEN"
```

What the agent stores appears there at once, in queries and in the change log the graph view follows, and what you write there the agent recalls. `--listen` takes `--token` (or `GRAFENO_TOKEN`) and `--cors-origins`. Without a token, keep the address on `127.0.0.1`.

:::warning Database ownership
A second process on a file that is open is refused, with a message that says how to connect instead. Use different files for separate agents unless they reach the memory through one server's HTTP API.
:::
