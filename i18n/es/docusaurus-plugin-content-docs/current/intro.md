---
slug: /
sidebar_position: 1
title: Introducción
description: Empieza con Grafeno paso a paso, elige una integración y encuentra la guía adecuada para tu tarea.
---

import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';

# Construye memoria y conocimiento con Grafeno

<p className="introLead">
  Grafeno es un motor de grafos para la memoria de agentes y el conocimiento de aplicaciones. Mantiene entidades, documentos y hechos junto con sus fuentes e historial, y recupera el contexto que necesita un modelo o una aplicación.
</p>

<a className="grafenoHeroLink" href={useBaseUrl('/img/grafeno-banner-es.svg')} aria-label="Abrir la imagen de Grafeno a resolución completa">
  <img className="grafenoHero" src={useBaseUrl('/img/grafeno-banner-es.svg')} alt="Tres anillos de carbono fusionados resaltados en una red de grafeno" />
</a>

<div className="introNote">
  <strong>El motor y la interfaz están separados.</strong> El binario <code>grafeno</code> es el motor y sirve la API HTTP, MCP, la consola y los comandos de administración. <strong>Grafeno Studio</strong> es un cliente visual que se conecta a ese motor.
</div>

## Empieza aquí: crea tu primer grafo

Sigue estos pasos en orden. Al terminar tendrás un motor en ejecución, un grafo pequeño con hechos fechados y los mismos datos abiertos en Studio.

<ol className="learningPath" role="list">
  <li>
    <span className="learningPathNumber" aria-hidden="true">1</span>
    <div>
      <h3>Instala el motor</h3>
      <p>Elige Windows o Linux, instala el binario <code>grafeno</code> y comprueba que inicia.</p>
      <Link to="./get-started/install">Instalar Grafeno <span aria-hidden="true">→</span></Link>
    </div>
  </li>
  <li>
    <span className="learningPathNumber" aria-hidden="true">2</span>
    <div>
      <h3>Crea y consulta datos</h3>
      <p>Construye un grafo de personas y organizaciones, añade una relación fechada y léela en la consola.</p>
      <Link to="./get-started/first-graph">Crear tu primer grafo <span aria-hidden="true">→</span></Link>
    </div>
  </li>
  <li>
    <span className="learningPathNumber" aria-hidden="true">3</span>
    <div>
      <h3>Ábrelo en Studio</h3>
      <p>Conecta la interfaz visual, explora el grafo y edita los mismos datos sin usar la terminal.</p>
      <Link to="./get-started/studio">Continuar con Grafeno Studio <span aria-hidden="true">→</span></Link>
    </div>
  </li>
</ol>

## Elige cómo usarás Grafeno

No necesitas todas las integraciones. Empieza por el camino que corresponde a lo que estás construyendo.

<ul className="docCardGrid" role="list">
  <li>
    <h3>Memoria de agentes</h3>
    <p>Guarda episodios, entidades y hechos, y recupera contexto compacto con procedencia.</p>
    <Link to="./guides/agent-memory">Construir memoria para un agente <span aria-hidden="true">→</span></Link>
    <Link to="./guides/mcp">Conectar por MCP <span aria-hidden="true">→</span></Link>
  </li>
  <li>
    <h3>Backend de una aplicación</h3>
    <p>Lee y escribe datos del grafo desde un servicio o una aplicación web.</p>
    <Link to="./guides/http-api">Usar la API HTTP <span aria-hidden="true">→</span></Link>
    <Link to="./clients/typescript">Usar el cliente TypeScript <span aria-hidden="true">→</span></Link>
  </li>
  <li>
    <h3>Exploración visual</h3>
    <p>Explora, edita y dibuja el grafo; ejecuta GQ, busca en la memoria y administra el acceso.</p>
    <Link to="./get-started/studio">Usar Grafeno Studio <span aria-hidden="true">→</span></Link>
  </li>
  <li>
    <h3>Rust embebido</h3>
    <p>Ejecuta Grafeno dentro del mismo proceso que tu aplicación con los crates <code>grafeno</code> y <code>grafeno-memory</code>.</p>
    <Link to="https://github.com/grafenodb/grafeno">Explorar el repositorio del motor <span aria-hidden="true">↗</span></Link>
  </li>
</ul>

## Entiende el modelo

Estas tres ideas explican el resto de la documentación. Léelas después del primer tutorial o antes de diseñar tu propio esquema.

<ul className="docCardGrid docCardGridThree" role="list">
  <li>
    <h3>1. Modelo de datos</h3>
    <p>Nodos, etiquetas, propiedades, relaciones dirigidas, namespaces y procedencia.</p>
    <Link to="./concepts/data-model">Aprender el modelo de datos <span aria-hidden="true">→</span></Link>
  </li>
  <li>
    <h3>2. Tiempo</h3>
    <p>Separa cuándo fue cierto un hecho de cuándo Grafeno lo aprendió, corrigió o retractó.</p>
    <Link to="./concepts/time">Aprender cómo funciona el tiempo <span aria-hidden="true">→</span></Link>
  </li>
  <li>
    <h3>3. Búsqueda y recuperación</h3>
    <p>Combina texto, vectores y conexiones del grafo, y ajusta el resultado a un presupuesto de tokens.</p>
    <Link to="./concepts/search-and-recall">Aprender búsqueda y recuperación <span aria-hidden="true">→</span></Link>
  </li>
</ul>

## Continúa según tu tarea

<div className="taskRoutes">

- **Escribir consultas de grafos:** sigue el [tutorial de GQ](./gq/index.md) y ten cerca la [referencia de GQ](./reference/gq.md).
- **Trabajar con embeddings:** empieza por [Vectores y embeddings](./vectors/index.md), la búsqueda híbrida y el dimensionamiento de índices.
- **Analizar un grafo:** elige un ejemplo resuelto entre los [algoritmos de grafos](./algorithms/index.md).
- **Proteger una instalación:** configura [usuarios, roles y permisos](./guides/access.md).
- **Ejecutar Grafeno en producción:** usa las guías de [instancias](./operations/instances.md), [respaldos](./operations/backups.md), [clústeres](./operations/cluster.md) y [almacenamiento](./operations/storage.md).
- **Consultar una opción:** abre la [referencia de configuración](./reference/configuration.md).

</div>

## Conoce los límites

- Grafeno almacena embeddings, pero no los calcula; los proporciona el cliente.
- Un clúster replica bases completas y puede colocar namespaces enteros en grupos distintos; no divide un namespace en fragmentos.
- El motor no elige un modelo de lenguaje. La extracción queda en el cliente o en un flujo de extracción revisable.
- Studio es un cliente separado, no una interfaz incorporada al motor.

:::tip ¿Listo para empezar?
Comienza por **[Instalar Grafeno](./get-started/install.md)**. Cada página de primeros pasos termina con el siguiente paso exacto, para que puedas seguir la guía sin saltar entre secciones.
:::
