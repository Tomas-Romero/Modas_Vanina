import { beforeEach, vi } from "vitest";

// Ningún test puede usar credenciales reales ni salir a la red.
beforeEach(() => {
  for (const key of Object.keys(process.env)) {
    if (/^(NEXT_PUBLIC_|CLOUDINARY_|GROQ_|META_|SUPABASE_)/.test(key)) delete process.env[key];
  }
  vi.stubGlobal("fetch", () => {
    throw new Error("Los tests no pueden hacer llamadas de red.");
  });
});
