import { z } from 'zod';

export const WORKSPACE_SCHEMA_VERSION = 1;

export const PaneRefSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('terminal'), systemId: z.string().uuid().nullable() }),
  z.object({ kind: z.literal('browser'), url: z.string().url().nullable() }),
  z.object({ kind: z.literal('broken'), reason: z.string() }),
]);
export type PaneRef = z.infer<typeof PaneRefSchema>;

export const TabSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  pane: PaneRefSchema,
});
export type Tab = z.infer<typeof TabSchema>;

export type LayoutNode =
  | { kind: 'tabs'; id: string; tabs: Tab[]; activeTabId: string | null }
  | {
      kind: 'split';
      id: string;
      direction: 'horizontal' | 'vertical';
      ratio: number;
      a: LayoutNode;
      b: LayoutNode;
    };

export const LayoutNodeSchema: z.ZodType<LayoutNode> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('tabs'),
      id: z.string().uuid(),
      tabs: z.array(TabSchema),
      activeTabId: z.string().uuid().nullable(),
    }),
    z.object({
      kind: z.literal('split'),
      id: z.string().uuid(),
      ratio: z.number().min(0.05).max(0.95),
      direction: z.enum(['horizontal', 'vertical']),
      a: LayoutNodeSchema,
      b: LayoutNodeSchema,
    }),
  ]),
);

export const WorkspaceSchema = z.object({
  schemaVersion: z.literal(WORKSPACE_SCHEMA_VERSION),
  id: z.string().uuid(),
  name: z.string().min(1),
  color: z.string().nullable().default(null),
  layout: LayoutNodeSchema,
  createdAt: z.string().datetime(),
});
export type Workspace = z.infer<typeof WorkspaceSchema>;
