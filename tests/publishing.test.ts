import { describe, expect, it, vi, beforeEach } from "vitest";
import { publishToSocialAction } from "@/app/admin/productos/actions";
import { buildSocialCaption } from "@/lib/meta/caption";
import type { Product } from "@/lib/types";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getProductById: vi.fn(),
  instagram: vi.fn(),
  facebook: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/requireAdmin", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/data/products", () => ({ getProductById: mocks.getProductById }));
vi.mock("@/lib/meta/instagram", () => ({
  hasInstagramConfig: () => true,
  publishToInstagram: mocks.instagram,
}));
vi.mock("@/lib/meta/facebook", () => ({
  hasFacebookConfig: () => true,
  publishToFacebookPage: mocks.facebook,
}));

const product: Product = {
  id: "p1",
  name: "Perfume Ámbar",
  category: "perfumeria",
  subcategory: null,
  images: ["https://example.com/a.jpg"],
  description: "",
  availability: "en_stock",
  hidden: false,
  created_at: "2026-01-01T00:00:00Z",
};
const both = { instagram: true, facebook: true };

beforeEach(() => {
  mocks.requireAdmin.mockReset().mockResolvedValue({ ok: true });
  mocks.getProductById.mockReset().mockResolvedValue(product);
  mocks.instagram.mockReset().mockResolvedValue({ postId: "ig-1" });
  mocks.facebook.mockReset().mockResolvedValue({ postId: "fb-1" });
});

describe("texto de la publicación", () => {
  it("usa un texto por defecto sin descripción y hashtags sin tildes", () => {
    const caption = buildSocialCaption(product);
    expect(caption).toContain("Nueva pieza de Perfumería ya disponible.");
    expect(caption).toContain("#Perfumeria #ModasVanina #SanRafael");
  });

  it("respeta la descripción cargada", () => {
    expect(buildSocialCaption({ ...product, description: "Amaderado." })).toContain("Amaderado.");
  });
});

describe("qué se publica en redes", () => {
  it("sin sesión no publica nada", async () => {
    mocks.requireAdmin.mockResolvedValue({ ok: false, status: 401, error: "No autenticado." });

    expect(await publishToSocialAction("p1", both)).toEqual({ ok: false, error: "No autenticado." });
    expect(mocks.instagram).not.toHaveBeenCalled();
    expect(mocks.facebook).not.toHaveBeenCalled();
  });

  it("rechaza productos sin foto pública", async () => {
    mocks.getProductById.mockResolvedValue({ ...product, images: ["placeholder:perfumeria:0"] });

    expect(await publishToSocialAction("p1", both)).toMatchObject({ ok: false });
    expect(mocks.facebook).not.toHaveBeenCalled();
  });

  it("que falle una red no impide publicar en la otra", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.instagram.mockRejectedValue(new Error("Token vencido"));

    expect(await publishToSocialAction("p1", both)).toEqual({
      ok: true,
      result: {
        instagram: { ok: false, error: "Token vencido" },
        facebook: { ok: true, postId: "fb-1" },
      },
    });
  });

  it("publica solo en la red elegida", async () => {
    await publishToSocialAction("p1", { instagram: false, facebook: true });
    expect(mocks.instagram).not.toHaveBeenCalled();
    expect(mocks.facebook).toHaveBeenCalledOnce();
  });

  it("COMPORTAMIENTO ACTUAL: permite publicar un producto oculto", async () => {
    mocks.getProductById.mockResolvedValue({ ...product, hidden: true });
    await publishToSocialAction("p1", both);
    expect(mocks.facebook).toHaveBeenCalledOnce();
  });
});
