import { describe, expect, it, vi, beforeEach } from "vitest";
import { fakeSupabase } from "./fakeSupabase";
import { filterProducts, normalizeText } from "@/lib/catalog-filter";
import { productFormSchema } from "@/lib/validation/product";
import type { Product } from "@/lib/types";

const supabase = vi.hoisted(() => ({ configured: false, client: undefined as unknown }));
vi.mock("@/lib/supabase/server", () => ({
  hasSupabaseConfig: () => supabase.configured,
  createClient: async () => supabase.client,
}));

const input = {
  name: "Vestido Lila",
  category: "indumentaria" as const,
  subcategory: "",
  images: ["https://example.com/a.jpg"],
  availability: "en_stock" as const,
};

describe("normalización al guardar un producto", () => {
  beforeEach(() => {
    vi.resetModules();
    supabase.configured = false;
  });

  it.each(["createProduct", "updateProduct"] as const)(
    "%s manda subcategoría vacía como null y descripción ausente como texto vacío",
    async (fn) => {
      const fake = fakeSupabase(() => ({ id: "nuevo" }));
      Object.assign(supabase, { configured: true, client: fake.client });
      const products = await import("@/lib/data/products");

      if (fn === "createProduct") await products.createProduct(input);
      else await products.updateProduct("abc", input);

      expect(fake.queries[0].payload).toEqual({ ...input, subcategory: null, description: "" });
    },
  );

  it("en modo demo un producto nuevo nace visible y queda primero", async () => {
    const products = await import("@/lib/data/products");

    const id = await products.createProduct(input);

    const [first] = await products.getVisibleProducts();
    expect(first).toMatchObject({ id, hidden: false, subcategory: null, description: "" });
  });

  it("actualizar un producto inexistente en modo demo falla", async () => {
    const products = await import("@/lib/data/products");
    await expect(products.updateProduct("no-existe", input)).rejects.toThrow("Producto no encontrado.");
  });
});

describe("validación del formulario de producto", () => {
  it.each([
    ["nombre de una letra", { name: "a" }],
    ["sin fotos", { images: [] }],
    ["categoría inventada", { category: "juguetes" }],
    ["disponibilidad inventada", { availability: "quizas" }],
  ])("rechaza %s", (_caso, override) => {
    expect(productFormSchema.safeParse({ ...input, ...override }).success).toBe(false);
  });

  it("descarta campos que el formulario no puede cambiar (hidden, id)", () => {
    const parsed = productFormSchema.parse({ ...input, hidden: true, id: "otro" });
    expect(parsed).not.toHaveProperty("hidden");
    expect(parsed).not.toHaveProperty("id");
  });
});

describe("búsqueda del catálogo", () => {
  const product = (name: string, category: Product["category"]) => ({ name, category }) as Product;
  const products = [
    product("Perfume Ámbar", "perfumeria"),
    product("Crema de Ámbar", "cremas"),
    product("Sweater Otoño", "indumentaria"),
  ];

  it("ignora mayúsculas y tildes", () => {
    expect(normalizeText("ÁMBAR Otoño")).toBe("ambar otono");
  });

  it("combina categoría y texto, ignorando espacios sobrantes", () => {
    expect(filterProducts(products, "todas", "  ambar ")).toHaveLength(2);
    expect(filterProducts(products, "cremas", "ambar")).toEqual([products[1]]);
    expect(filterProducts(products, "tuppers", "")).toEqual([]);
  });
});
