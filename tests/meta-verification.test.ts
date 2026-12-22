import { describe, expect, it, vi, beforeEach } from "vitest";
import { publishToFacebookPage } from "@/lib/meta/facebook";
import { publishToInstagram } from "@/lib/meta/instagram";

// Graph API simulada: responde según "MÉTODO ruta" y registra las llamadas.
function graph(routes: Record<string, unknown>) {
  const calls: { key: string; body: URLSearchParams | undefined }[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${new URL(url).pathname.replace(/^\/v[\d.]+\//, "")}`;
    calls.push({ key, body: init?.body as URLSearchParams | undefined });
    const data = routes[key] ?? { error: { message: `ruta no simulada: ${key}` } };
    return Response.json(data);
  });
  return calls;
}

const post = { imageUrl: "https://example.com/a.jpg", caption: "Hola" };

beforeEach(() => {
  process.env.META_ACCESS_TOKEN = "user-token";
  process.env.META_FACEBOOK_PAGE_ID = "page";
  process.env.META_INSTAGRAM_ACCOUNT_ID = "ig";
});

describe("Facebook solo informa éxito si la publicación existe", () => {
  const routes = {
    "GET page": { access_token: "page-token" },
    "POST page/photos": { id: "photo-1" },
    "POST page/feed": { id: "page_post-1" },
  };

  it("sube la foto sin publicar y la adjunta a un post del muro", async () => {
    const calls = graph({ ...routes, "GET page_post-1": { id: "page_post-1" } });

    await expect(publishToFacebookPage(post)).resolves.toEqual({ postId: "page_post-1" });

    expect(calls[1].body?.get("published")).toBe("false");
    expect(calls[2].body?.get("attached_media[0]")).toBe('{"media_fbid":"photo-1"}');
  });

  it("falla si al releer el post no aparece", async () => {
    graph(routes);
    await expect(publishToFacebookPage(post)).rejects.toThrow("No la des por publicada");
  });
});

describe("Instagram solo informa éxito si la publicación existe", () => {
  const routes = {
    "POST ig/media": { id: "container" },
    "GET container": { status_code: "FINISHED" },
    "POST ig/media_publish": { id: "media-1" },
  };

  it("confirma releyendo el contenido publicado", async () => {
    graph({ ...routes, "GET media-1": { id: "media-1" } });
    await expect(publishToInstagram(post)).resolves.toEqual({ postId: "media-1" });
  });

  it("falla si al releer no aparece", async () => {
    graph(routes);
    await expect(publishToInstagram(post)).rejects.toThrow("No la des por publicada");
  });

  it("no publica si Instagram no pudo procesar la imagen", async () => {
    const calls = graph({ ...routes, "GET container": { status_code: "ERROR" } });

    await expect(publishToInstagram(post)).rejects.toThrow("no pudo procesar");
    expect(calls.map((c) => c.key)).not.toContain("POST ig/media_publish");
  });
});
