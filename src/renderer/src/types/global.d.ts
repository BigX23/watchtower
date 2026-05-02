import type { JSX as ReactJSX } from 'react';
import type { OpsDeckApi } from '../../../preload/index.js';

declare global {
  // React 19 removed the ambient global JSX namespace. Restore the bits we use.
  namespace JSX {
    type Element = ReactJSX.Element;
    type ElementClass = ReactJSX.ElementClass;
    type IntrinsicElements = ReactJSX.IntrinsicElements;
  }

  interface Window {
    opsdeck: OpsDeckApi;
  }
}

export {};
