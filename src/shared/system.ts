import { z } from 'zod';

export const SshAuthSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('agent') }),
  z.object({ kind: z.literal('keyfile'), path: z.string().min(1) }),
  z.object({ kind: z.literal('password') }),
]);
export type SshAuth = z.infer<typeof SshAuthSchema>;

export const SavedSystemSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string().min(1),
  hostname: z.string().min(1),
  port: z.number().int().min(1).max(65535).default(22),
  username: z.string().min(1),
  auth: SshAuthSchema,
  jumpHostId: z.string().uuid().nullable().default(null),
  tags: z.array(z.string()).default([]),
  createdAt: z.string().datetime(),
});
export type SavedSystem = z.infer<typeof SavedSystemSchema>;
