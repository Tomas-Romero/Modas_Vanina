import { describe, expect, it, vi, beforeEach } from "vitest";
import { fakeSupabase } from "./fakeSupabase";
import { isOfferActive, type Offer } from "@/lib/types";

const supabase = vi.hoisted(() => ({ configured: false, client: undefined as unknown }));
vi.mock("@/lib/supabase/server", () => ({
  hasSupabaseConfig: () => supabase.configured,
  createClient: async () => supabase.client,
}));

beforeEach(() => {
  vi.resetModules();
  supabase.configured = false;
});

function useFake(reply?: Parameters<typeof fakeSupabase>[0]) {
  const fake = fakeSupabase(reply);
  Object.assign(supabase, { configured: true, client: fake.client });
  return fake;
}

const offer = (starts_at: string, ends_at: string | null): Offer => ({
  id: "o",
  title: "Oferta",
  product_ids: [],
  starts_at,
  ends_at,
  position: 0,
});

describe("oferta activa", () => {
  const window = offer("2026-06-01T00:00:00Z", "2026-06-30T00:00:00Z");

  it.each([
    ["antes de empezar", "2026-05-31T23:59:59Z", false],
    ["en el instante de inicio", "2026-06-01T00:00:00Z", true],
    ["en el instante de fin", "2026-06-30T00:00:00Z", true],
    ["después del fin", "2026-06-30T00:00:01Z", false],
  ])("%s", (_caso, now, expected) => {
    expect(isOfferActive(window, new Date(now))).toBe(expected);
  });

  it("sin fecha de fin no vence", () => {
    expect(isOfferActive(offer("2026-01-01T00:00:00Z", null), new Date("2040-01-01"))).toBe(true);
  });

  // BUG conocido: <input type="date"> guarda medianoche UTC, que en Argentina
  // son las 21:00 del día anterior. Al corregirlo, este test debe pasar a `true`.
  it("COMPORTAMIENTO ACTUAL (bug): el último día elegido ya figura vencida", () => {
    const untilDec31 = offer("2026-12-01T00:00:00Z", "2026-12-31T00:00:00Z");
    expect(isOfferActive(untilDec31, new Date("2026-12-31T12:00:00-03:00"))).toBe(false);
  });
});

describe("productos ocultos", () => {
  it("el catálogo público no los muestra y vuelven al hacerlos visibles", async () => {
    const products = await import("@/lib/data/products");
    const isListed = async () => (await products.getVisibleProducts()).some((p) => p.id === "sample-1");

    await products.setProductHidden("sample-1", true);
    expect(await isListed()).toBe(false);
    await products.setProductHidden("sample-1", false);
    expect(await isListed()).toBe(true);
  });

  it("con Supabase el catálogo filtra hidden = false además de RLS", async () => {
    const fake = useFake(() => []);
    const products = await import("@/lib/data/products");

    await products.getVisibleProducts();

    expect(fake.queries[0].filters).toContainEqual(["hidden", false]);
  });

  // BUG conocido: la home arma las ofertas con esta función. RLS lo tapa para
  // visitantes anónimos, pero no en modo demo ni con la admin logueada.
  it("COMPORTAMIENTO ACTUAL (bug): una oferta sigue trayendo productos ocultos", async () => {
    const products = await import("@/lib/data/products");
    await products.setProductHidden("sample-1", true);

    const [fromOffer] = await products.getProductsByIds(["sample-1"]);

    expect(fromOffer).toMatchObject({ id: "sample-1", hidden: true });
  });
});

describe("orden de las ofertas", () => {
  it("subir una oferta intercambia posiciones con la vecina", async () => {
    const fake = useFake(() => [
      { id: "a", position: 0 },
      { id: "b", position: 1 },
    ]);
    const offers = await import("@/lib/data/offers");

    await offers.moveOfferPosition("b", "up");

    const updates = fake.queries.filter((q) => q.op === "update");
    expect(updates.map((q) => [q.filters[0][1], q.payload?.position])).toEqual([
      ["b", 0],
      ["a", 1],
    ]);
  });

  it("subir la primera no escribe nada", async () => {
    const fake = useFake(() => [{ id: "a", position: 0 }]);
    const offers = await import("@/lib/data/offers");

    await offers.moveOfferPosition("a", "up");

    expect(fake.queries.filter((q) => q.op === "update")).toEqual([]);
  });

  // BUG conocido: con Supabase toda oferta nueva nace en la posición 0, así que
  // intercambiar dos de ellas no cambia nada. El modo demo no lo reproduce.
  it("COMPORTAMIENTO ACTUAL (bug): reordenar dos ofertas nuevas no hace nada", async () => {
    const creating = useFake(() => ({ id: "x" }));
    const offers = await import("@/lib/data/offers");
    await offers.createOffer({ title: "Uno", product_ids: ["p"] });
    await offers.createOffer({ title: "Dos", product_ids: ["p"] });
    expect(creating.queries.map((q) => q.payload?.position)).toEqual([0, 0]);

    const moving = useFake(() => [
      { id: "a", position: 0 },
      { id: "b", position: 0 },
    ]);
    await offers.moveOfferPosition("b", "up");

    expect(moving.queries.filter((q) => q.op === "update").map((q) => q.payload?.position)).toEqual([0, 0]);
  });
});
