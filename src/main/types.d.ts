// Vite extends import.meta with bundler-time helpers like glob().
// We declare the shape here so the main-process tsconfig can typecheck without
// pulling in vite/client (which also pulls DOM types we don't want in main).
interface ImportMeta {
  glob<T = unknown>(
    pattern: string,
    options?: {
      query?: string;
      import?: string;
      eager?: boolean;
    },
  ): Record<string, T>;
}
