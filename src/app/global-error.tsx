'use client';

import '@/styles/globals.css';
import ErrorPage from './error';

/** The last net: a crash in the layout itself, so it brings its own document. */
export default function GlobalError(
  props: React.ComponentProps<typeof ErrorPage>,
): React.JSX.Element {
  return (
    <html lang="en" data-theme="dark">
      <body>
        <ErrorPage {...props} />
      </body>
    </html>
  );
}
