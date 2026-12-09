import React, {type ReactNode} from 'react';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import Heading from '@theme/Heading';
import type {Props} from '@theme/MDXComponents/Heading';

const sectionLabels: Record<string, {en: string; es: string}> = {
  'get-started': {en: 'Getting started', es: 'Primeros pasos'},
  concepts: {en: 'Core concept', es: 'Concepto fundamental'},
  gq: {en: 'GQ tutorial', es: 'Tutorial de GQ'},
  vectors: {en: 'Vectors', es: 'Vectores'},
  algorithms: {en: 'Graph algorithms', es: 'Algoritmos de grafos'},
  guides: {en: 'Practical guide', es: 'Guía práctica'},
  clients: {en: 'Client library', es: 'Biblioteca cliente'},
  operations: {en: 'Operations', es: 'Operación'},
  scripts: {en: 'Script reference', es: 'Referencia de scripts'},
  reference: {en: 'Reference', es: 'Referencia'},
  download: {en: 'Download', es: 'Descarga'},
};

function sectionFor(sourceDirName: string, id: string) {
  if (sourceDirName && sourceDirName !== '.') {
    return sourceDirName.split('/')[0];
  }
  return id.split('/')[0];
}

export default function MDXHeading(props: Props): ReactNode {
  const {metadata} = useDoc();
  const {i18n} = useDocusaurusContext();

  if (props.as !== 'h1') {
    return <Heading {...props} />;
  }

  const section = sectionFor(metadata.sourceDirName, metadata.id);
  const locale = i18n.currentLocale === 'es' ? 'es' : 'en';
  const sectionLabel = sectionLabels[section]?.[locale];
  const showSummary = metadata.id !== 'intro' && metadata.description;

  return (
    <header className="docPageHeader">
      {sectionLabel && <span className="docSectionLabel">{sectionLabel}</span>}
      <Heading {...props} />
      {showSummary && <p className="docPageSummary">{metadata.description}</p>}
    </header>
  );
}
