---
title: Skills for agents
description: Install the Grafeno skills so that coding agents use their memory on their own, alone or as a team on one request.
---

# Skills for agents

Connecting Grafeno as an MCP server gives an agent the tools; it does not
make the agent use them. Left alone, agents rarely recall before deciding,
rarely record what they decided, and, when several get the same request,
each does the whole job. The Grafeno skills are short instructions that
agents load when their task comes up and that tell them when and how to
use each tool.

A skill is a folder with a `SKILL.md`: a name, a description that says
when it applies, and the instructions. Agents that read skills keep only
the descriptions in mind and load a skill when it applies, so four skills
cost little until they are used.

| Skill | When it applies | What it asks |
| --- | --- | --- |
| `grafeno-memory` | every session | resume the last checkpoint, recall before deciding, remember decisions once with a stable name, verify memories against the code, checkpoint before stopping |
| `grafeno-team` | several agents on one request or repository | join the request's goal before working, plan it as tasks or claim them, hold a task by its lease, wait with `events_sync`, stop when the goal is completed |
| `grafeno-palace` | projects with many memories | enter the room of the task, anchor memories in their room, walk and route between topics |
| `grafeno-engrams` | after a task that used several memories; facts about three or more things | report the memories used together, validate checked tasks, record hyperedges |

The skills live in the [grafeno-skills](https://github.com/grafenodb/grafeno-skills) repository.

## Install them

### 1. Connect Grafeno

The skills use the `memory` and `collaboration` tool profiles. Set the
agent's MCP server as in [MCP for agents](mcp.md), with both profiles and
a name for the agent:

```bash
grafeno mcp --url http://127.0.0.1:7810 --token "$GRAFENO_KEY" \
  --namespace myproject --profile memory,collaboration --as ana-agent
```

Each person's agent gets its own key and name; agents working on the same
project use the same namespace.

### 2. Copy the skills

Agents read skills from a `skills/` folder in their configuration folder:
in the home folder for every project, or in a repository for that project
only. Most read the shared `.agents/skills`; some read a folder of their
own, such as `.claude/skills`. The installer copies the four skills into
both (run it again to update them):

```bash
git clone https://github.com/grafenodb/grafeno-skills
sh grafeno-skills/install.sh              # ~/.agents/skills and ~/.claude/skills
sh grafeno-skills/install.sh --project    # ./.agents/skills and ./.claude/skills
sh grafeno-skills/install.sh --dir <another skills folder>
```

On Windows:

```powershell
git clone https://github.com/grafenodb/grafeno-skills
.\grafeno-skills\install.ps1
.\grafeno-skills\install.ps1 -Project
```

Installed in a repository (`--project`), the skills travel with it:
everyone who clones it, and every agent working in it, gets them.

### 3. Check

Start the agent in the project and ask what it knows about it. It should
call `resume` and `context` before answering; with others working on the
same request, its first call is `goal_join`.

## A team on one request

With `grafeno-team`, agents of different people given the same request
("build me a notes app") work as one:

1. Each calls `goal_join` with the request. The first opens the goal and
   plans it as tasks (`task_create` with `goal` and `depends_on`); the
   others join it.
2. Each claims a task (`task_claim`), works under its lease, writes
   checkpoints, and ends it. An agent that waits uses
   `events_sync {wait_seconds: 60}` instead of asking again and again.
3. If an agent stops or crashes, its lease runs out and another takes the
   task over from its last checkpoint; the slow one, when it comes back,
   is refused (`stale`) and does not overwrite the work.
4. When every task is done, one agent closes the goal with `goal_end`.
   The others see `goal.completed` and stop; an agent that joins later is
   told the work is done.

[Teams of agents](agent-teams.md) explains it in full: setting it up,
tasks and leases, waiting, files, shared knowledge, watching the team in
Grafeno Studio and what it costs.

## Write your own

A skill of your own sits beside these: a folder with a `SKILL.md` whose
front matter has `name` and `description`. Say in the description when
it applies, in words the agent will recognize from the task; keep the
instructions to what the agent should do and in which order, with the
exact tool calls.

```markdown
---
name: release-notes
description: Write release notes from Grafeno memory. Use when the user asks for release notes or a changelog.
---

1. `recall {query: "decisions since the last release", limit: 20}`.
2. Group them by feature; keep only what users will notice.
3. `remember {name: "release-<version>", text: "<the notes>"}`.
```
