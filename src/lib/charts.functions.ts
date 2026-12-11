import { createServerFn } from "@tanstack/react-start";
import type postgres from "postgres";
import { z } from "zod";
import { themeSchema } from "@/lib/theme";

const dataSchema = z.object({
  title: z.string().max(200),
  cols: z.number().int().min(1).max(10),
  rows: z.number().int().min(1).max(10),
  count: z.number().int().min(1).max(100).optional(),
  showNames: z.boolean(),
  cells: z.array(z.any()).max(100),
  // Invalid or tampered theme data falls back to the default instead of rejecting the save.
  theme: themeSchema.optional().catch(undefined),
});

export const createChart = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ data: dataSchema }).parse(d))
  .handler(async ({ data }) => {
    const { getDb } = await import("@/lib/db.server");
    const sql = getDb();
    const rows = await sql<{ id: string; edit_token: string }[]>`
      INSERT INTO public.charts (data)
      VALUES (${sql.json(data.data as postgres.JSONValue)})
      RETURNING id, edit_token
    `;
    const row = rows[0];
    if (!row) throw new Error("Failed to create chart");
    return { id: row.id, token: row.edit_token };
  });

export const saveChart = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), token: z.string().uuid(), data: dataSchema }).parse(d))
  .handler(async ({ data }) => {
    const { getDb } = await import("@/lib/db.server");
    const sql = getDb();
    const rows = await sql<{ id: string }[]>`
      UPDATE public.charts
      SET data = ${sql.json(data.data as postgres.JSONValue)}, updated_at = now()
      WHERE id = ${data.id}::uuid AND edit_token = ${data.token}::uuid
      RETURNING id
    `;
    return { ok: rows.length > 0 };
  });

export const getChart = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { getDb } = await import("@/lib/db.server");
    const sql = getDb();
    const rows = await sql<{ data: unknown }[]>`
      SELECT data
      FROM public.charts
      WHERE id = ${data.id}::uuid
      LIMIT 1
    `;
    const row = rows[0];
    return row ? (row.data as any) : null;
  });

/** Opens a chart for editing from its private edit link; returns null unless the edit key matches. */
export const openChartForEdit = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), token: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { getDb } = await import("@/lib/db.server");
    const sql = getDb();
    const rows = await sql<{ data: unknown }[]>`
      SELECT data
      FROM public.charts
      WHERE id = ${data.id}::uuid AND edit_token = ${data.token}::uuid
      LIMIT 1
    `;
    const row = rows[0];
    return row ? (row.data as any) : null;
  });
