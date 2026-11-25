'use client';

import { SimpleLayout } from 'src/layouts/simple';

import { RouteErrorContent } from 'src/components/load-error';

// ----------------------------------------------------------------------

export default function Error({ error, retry, reset }) {
  return (
    <SimpleLayout slotProps={{ content: { compact: true } }}>
      <RouteErrorContent error={error} retry={retry} reset={reset} />
    </SimpleLayout>
  );
}
