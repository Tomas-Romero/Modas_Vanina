import { describe, expect, it, vi, beforeEach } from "vitest";
import { requireAdmin } from "@/lib/supabase/requireAdmin";

const supabase = vi.hoisted(() => ({ configured: false, user: null as unknown }));
vi.mock("@/lib/supabase/server", () => ({
  hasSupabaseConfig: () => supabase.configured,
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: supabase.user } }) } }),
}));

beforeEach(() => {
  Object.assign(supabase, { configured: true, user: null });
});

describe("quién puede usar el panel", () => {
  it("sin sesión responde 401", async () => {
    expect(await requireAdmin()).toMatchObject({ ok: false, status: 401 });
  });

  // No hay lista de admins: la única barrera es que Supabase no permita registrarse.
  it("COMPORTAMIENTO ACTUAL: cualquier usuario autenticado es admin", async () => {
    supabase.user = { id: "cualquiera", email: "extrano@example.com" };
    expect(await requireAdmin()).toEqual({ ok: true });
  });

  it("COMPORTAMIENTO ACTUAL: sin Supabase configurado queda abierto (modo demo)", async () => {
    supabase.configured = false;
    expect(await requireAdmin()).toEqual({ ok: true });
  });
});
