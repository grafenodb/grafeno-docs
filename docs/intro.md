---
slug: /
sidebar_position: 1
title: Introduction
description: Start with Grafeno step by step, choose an integration, and find the right guide for your task.
---

import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';

# Build memory and knowledge with Grafeno

<p className="introLead">
  Grafeno is a graph engine for agent memory and application knowledge. It keeps entities, documents and facts together with their sources and history, then retrieves the context a model or application needs.
</p>

<a className="grafenoHeroLink" href={useBaseUrl('/img/grafeno-banner.svg')} aria-label="Open the full-resolution Grafeno image">
  <img className="grafenoHero" src={useBaseUrl('/img/grafeno-banner.svg')} alt="Three fused carbon rings highlighted in a graphene network" />
</a>

<div className="introNote">
  <strong>Engine and interface are separate.</strong> The <code>grafeno</code> binary is the engine and serves the HTTP API, MCP, console and administration commands. <strong>Grafeno Studio</strong> is a visual client that connects to that engine.
</div>

## Start here: create your first graph

Follow these steps in order. At the end you will have a running engine, a small graph with dated facts, and the same data open in Studio.

<ol className="learningPath" role="list">
  <li>
    <span className="learningPathNumber" aria-hidden="true">1</span>
    <div>
      <h3>Install the engine</h3>
      <p>Choose Windows or Linux, install the <code>grafeno</code> binary, and verify that it starts.</p>
      <Link to="./get-started/install">Install Grafeno <span aria-hidden="true">→</span></Link>
    </div>
  </li>
  <li>
    <span className="learningPathNumber" aria-hidden="true">2</span>
    <div>
      <h3>Create and query data</h3>
      <p>Build a graph of people and organizations, add a dated relationship, and read it back in the console.</p>
      <Link to="./get-started/first-graph">Create your first graph <span aria-hidden="true">→</span></Link>
    </div>
  </li>
  <li>
    <span className="learningPathNumber" aria-hidden="true">3</span>
    <div>
      <h3>Open it in Studio</h3>
      <p>Connect the visual interface, explore the graph, and edit the same data without using the terminal.</p>
      <Link to="./get-started/studio">Continue with Grafeno Studio <span aria-hidden="true">→</span></Link>
    </div>
  </li>
</ol>

## Choose how you will use Grafeno

You do not need every integration. Start with the path that matches what you are building.

<ul className="docCardGrid" role="list">
  <li>
    <h3>Agent memory</h3>
    <p>Store episodes, entities and facts, then recall compact context with provenance.</p>
    <Link to="./guides/agent-memory">Build memory for an agent <span aria-hidden="true">→</span></Link>
    <Link to="./guides/mcp">Connect over MCP <span aria-hidden="true">→</span></Link>
  </li>
  <li>
    <h3>Application backend</h3>
    <p>Read and write graph data from a service or web application.</p>
    <Link to="./guides/http-api">Use the HTTP API <span aria-hidden="true">→</span></Link>
    <Link to="./clients/typescript">Use the TypeScript client <span aria-hidden="true">→</span></Link>
  </li>
  <li>
    <h3>Visual exploration</h3>
    <p>Browse, edit and draw the graph, run GQ, search memory and administer access.</p>
    <Link to="./get-started/studio">Use Grafeno Studio <span aria-hidden="true">→</span></Link>
  </li>
  <li>
    <h3>Embedded Rust</h3>
    <p>Run Grafeno in the same process as your application with the <code>grafeno</code> and <code>grafeno-memory</code> crates.</p>
    <Link to="https://github.com/grafenodb/grafeno">Explore the engine repository <span aria-hidden="true">↗</span></Link>
  </li>
</ul>

## Understand the model

These three ideas explain the rest of the documentation. Read them after the first tutorial or before designing your own schema.

<ul className="docCardGrid docCardGridThree" role="list">
  <li>
    <h3>1. Data model</h3>
    <p>Nodes, labels, properties, directed relationships, namespaces and provenance.</p>
    <Link to="./concepts/data-model">Learn the data model <span aria-hidden="true">→</span></Link>
  </li>
  <li>
    <h3>2. Time</h3>
    <p>Separate when a fact was true from when Grafeno learned it, corrected it or retracted it.</p>
    <Link to="./concepts/time">Learn how time works <span aria-hidden="true">→</span></Link>
  </li>
  <li>
    <h3>3. Search and recall</h3>
    <p>Combine text, vectors and graph connections, then fit the result into a token budget.</p>
    <Link to="./concepts/search-and-recall">Learn search and recall <span aria-hidden="true">→</span></Link>
  </li>
</ul>

## Continue by task

<div className="taskRoutes">

- **Write graph queries:** follow the [GQ tutorial](./gq/index.md), then keep the [GQ reference](./reference/gq.md) nearby.
- **Work with embeddings:** start with [Vectors and embeddings](./vectors/index.md), hybrid search and index sizing.
- **Analyze a graph:** choose a worked example from the [graph algorithms](./algorithms/index.md).
- **Secure an installation:** configure [users, roles and permissions](./guides/access.md).
- **Run Grafeno in production:** use the guides for [instances](./operations/instances.md), [backups](./operations/backups.md), [clusters](./operations/cluster.md) and [storage](./operations/storage.md).
- **Look up a setting:** open the [configuration reference](./reference/configuration.md).

</div>

## Know the boundaries

- Grafeno stores embeddings but does not compute them; the client supplies them.
- A cluster replicates complete databases and can place whole namespaces on different groups; it does not split one namespace into shards.
- The engine does not choose a language model. Extraction stays in the client or in a reviewable extraction workflow.
- Studio is a separate client, not an interface built into the engine.

:::tip Ready to begin?
Start with **[Install Grafeno](./get-started/install.md)**. Each getting-started page ends with the exact next step, so you can follow the guide without jumping between sections.
:::
