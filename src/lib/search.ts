/** Chữ thường, bỏ dấu tiếng Việt: "Đùi sau" → "dui sau". */
export const normalize = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();

const words = (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * Lọc và xếp hạng: mọi từ trong câu tìm phải khớp đầu một từ của mục.
 * Ưu tiên khớp trọn từ, khớp đúng dấu, rồi tới mục hay dùng.
 */
export function search<T extends { id: string; name: string }>(
  items: T[],
  query: string,
  keywords: (item: T) => string = () => '',
  usage: Map<string, number> = new Map(),
): T[] {
  const exact = words(query.toLowerCase().normalize('NFC'));
  const tokens = words(normalize(query));
  const popularity = (x: T) => usage.get(x.id) ?? 0;
  if (!tokens.length) return [...items].sort((a, b) => popularity(b) - popularity(a));

  return items
    .map((item) => {
      const name = words(normalize(item.name));
      const extra = words(normalize(keywords(item)));
      const accented = words(item.name.toLowerCase().normalize('NFC'));
      let score = 0;
      for (const [i, token] of tokens.entries()) {
        if (name.includes(token)) score += 4;
        else if (name.some((w) => w.startsWith(token))) score += 2;
        else if (!extra.some((w) => w.startsWith(token))) return { item, score: -1 };
        if (accented.some((w) => w.startsWith(exact[i]))) score += 3;
      }
      if (name[0]?.startsWith(tokens[0])) score += 1;
      return { item, score };
    })
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score || popularity(b.item) - popularity(a.item))
    .map((x) => x.item);
}
