import type { Category, Product } from "@/lib/types";

export function normalizeText(text: string): string {
  // Strip combining diacritical marks (U+0300–U+036F) after NFD
  // decomposition so "café" and "cafe" match the same search query.
  return text
    .toLowerCase()
    .normalize("NFD")
    .split("")
    .filter((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code < 0x0300 || code > 0x036f;
    })
    .join("");
}

export function filterProducts(
  products: Product[],
  category: Category | "todas",
  search: string,
): Product[] {
  const query = normalizeText(search.trim());
  return products.filter((p) => {
    const matchesCategory = category === "todas" || p.category === category;
    const matchesSearch = !query || normalizeText(p.name).includes(query);
    return matchesCategory && matchesSearch;
  });
}
