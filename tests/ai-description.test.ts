import { describe, expect, it, vi, beforeEach } from "vitest";
import { describeProductImage } from "@/lib/groq/describeImage";
import { POST } from "@/app/api/ai/describe/route";

const { create, requireAdmin } = vi.hoisted(() => ({ create: vi.fn(), requireAdmin: vi.fn() }));
vi.mock("groq-sdk", () => ({
  default: class {
    chat = { completions: { create } };
  },
}));
vi.mock("@/lib/supabase/requireAdmin", () => ({ requireAdmin }));

const imageUrls = ["https://example.com/1.jpg", "https://example.com/2.jpg"];
const reply = (content: string | null) => ({ choices: [{ message: { content } }] });

function configureGroq() {
  process.env.GROQ_API_KEY = "test-key";
  process.env.GROQ_VISION_MODEL = "test-model";
}

beforeEach(() => {
  create.mockReset();
  requireAdmin.mockReset().mockResolvedValue({ ok: true });
});

describe("armado del prompt", () => {
  beforeEach(() => {
    configureGroq();
    create.mockResolvedValue(reply("  Una descripción.  "));
  });

  it("manda las reglas del catálogo, los datos conocidos y todas las fotos", async () => {
    const text = await describeProductImage({ imageUrls, productName: "Vestido", category: "Indumentaria" });

    expect(text).toBe("Una descripción.");
    const [request] = create.mock.calls[0];
    expect(request).toMatchObject({ model: "test-model", max_tokens: 300, reasoning_effort: "none" });
    const [system, user] = request.messages;
    expect(system.content).toContain("Nunca mencionás precios");
    expect(system.content).toContain("Nunca inventás materiales, talles ni marcas");
    expect(user.content[0].text).toContain("Datos conocidos del producto: Vestido — Indumentaria.");
    expect(user.content.slice(1)).toEqual(imageUrls.map((url) => ({ type: "image_url", image_url: { url } })));
  });

  it.each([
    [{ productName: "", category: "Cremas" }, "Datos conocidos del producto: Cremas."],
    [{}, "Escribí la descripción a partir de la(s) foto(s)."],
  ])("omite los datos que faltan: %j", async (extra, expected) => {
    await describeProductImage({ imageUrls, ...extra });

    const text = create.mock.calls[0][0].messages[1].content[0].text;
    expect(text.startsWith(expected)).toBe(true);
  });
});

describe("respuesta fallida de Groq", () => {
  beforeEach(configureGroq);

  it.each([
    ["texto vacío", reply("   ")],
    ["contenido null", reply(null)],
    ["sin choices", { choices: [] }],
  ])("lanza un error con %s", async (_caso, response) => {
    create.mockResolvedValue(response);
    await expect(describeProductImage({ imageUrls })).rejects.toThrow("Groq no devolvió una descripción.");
  });

  it("propaga el error del SDK (rate limit, caída, modelo dado de baja)", async () => {
    create.mockRejectedValue(new Error("429 rate_limit_exceeded"));
    await expect(describeProductImage({ imageUrls })).rejects.toThrow("429");
  });
});

describe("POST /api/ai/describe", () => {
  const post = (body: string) =>
    POST(new Request("http://localhost/api/ai/describe", { method: "POST", body }));

  beforeEach(configureGroq);

  it("responde 502 sin filtrar el detalle del proveedor", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    create.mockRejectedValue(new Error("invalid api key test-key"));

    const res = await post(JSON.stringify({ imageUrls }));

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "No se pudo generar la descripción." });
  });

  it("devuelve la descripción cuando todo sale bien", async () => {
    create.mockResolvedValue(reply("Linda."));
    const res = await post(JSON.stringify({ imageUrls }));
    expect(await res.json()).toEqual({ description: "Linda." });
  });

  it("sin sesión responde 401 y no gasta una llamada a Groq", async () => {
    requireAdmin.mockResolvedValue({ ok: false, status: 401, error: "No autenticado." });

    const res = await post(JSON.stringify({ imageUrls }));

    expect(res.status).toBe(401);
    expect(create).not.toHaveBeenCalled();
  });

  it.each([
    ["no es JSON", "hola"],
    ["sin fotos", JSON.stringify({ imageUrls: [] })],
    ["seis fotos", JSON.stringify({ imageUrls: Array(6).fill(imageUrls[0]) })],
    ["una URL inválida", JSON.stringify({ imageUrls: ["no-es-una-url"] })],
  ])("responde 400 si el cuerpo %s", async (_caso, body) => {
    expect((await post(body)).status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it("COMPORTAMIENTO ACTUAL: acepta URLs que no son http y las manda a Groq", async () => {
    create.mockResolvedValue(reply("Linda."));
    await post(JSON.stringify({ imageUrls: ["placeholder:cremas:0"] }));
    expect(create).toHaveBeenCalledOnce();
  });
});

describe("sin configurar Groq (modo demo)", () => {
  it("devuelve un texto marcado como muestra sin llamar al SDK", async () => {
    const text = await describeProductImage({ imageUrls, productName: "Bolso" });

    expect(text).toContain("[Descripción de muestra");
    expect(text).toContain("Bolso");
    expect(create).not.toHaveBeenCalled();
  });
});
