import React, {type ComponentProps, type ReactNode} from 'react';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import OriginalMDXComponents from '@theme-original/MDXComponents';

function ResponsiveTable(props: ComponentProps<'table'>): ReactNode {
  const {i18n} = useDocusaurusContext();
  const label =
    i18n.currentLocale === 'es'
      ? 'Tabla de datos; desplázate horizontalmente si es necesario'
      : 'Data table; scroll horizontally when needed';

  return (
    <div className="docTableRegion" role="region" aria-label={label} tabIndex={0}>
      <table {...props} />
    </div>
  );
}

const MDXComponents = {
  ...OriginalMDXComponents,
  table: ResponsiveTable,
};

export default MDXComponents;
