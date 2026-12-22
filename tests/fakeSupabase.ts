export interface Query {
  table: string;
  op: "select" | "insert" | "update" | "delete";
  payload?: Record<string, unknown>;
  filters: [string, unknown][];
}

/** Doble mínimo del query builder de Supabase: registra cada consulta y responde con `reply`. */
export function fakeSupabase(reply: (query: Query) => unknown = () => null) {
  const queries: Query[] = [];

  function from(table: string) {
    const query: Query = { table, op: "select", filters: [] };
    queries.push(query);

    const builder = {
      select: () => builder,
      order: () => builder,
      single: () => builder,
      maybeSingle: () => builder,
      eq: (column: string, value: unknown) => {
        query.filters.push([column, value]);
        return builder;
      },
      in: (column: string, value: unknown) => {
        query.filters.push([column, value]);
        return builder;
      },
      insert: (payload: Record<string, unknown>) => {
        Object.assign(query, { op: "insert", payload });
        return builder;
      },
      update: (payload: Record<string, unknown>) => {
        Object.assign(query, { op: "update", payload });
        return builder;
      },
      delete: () => {
        query.op = "delete";
        return builder;
      },
      then: (resolve: (value: { data: unknown; error: null }) => unknown) =>
        resolve({ data: reply(query), error: null }),
    };
    return builder;
  }

  return { client: { from }, queries };
}
