/** Chữ thường, bỏ dấu tiếng Việt: "Đùi sau" → "dui sau". */
export const normalize = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();

const words = (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Một cụm từ đã tách sẵn, có dấu và không dấu. */
export interface Terms {
  plain: string[];
  accented: string[];
}
export const termsOf = (text: string): Terms => ({
  plain: words(normalize(text)),
  accented: words(text.toLowerCase().normalize('NFC')),
});

/** Điểm giống nhau; -1 khi có từ trong câu tìm không khớp đầu từ nào của tên hay từ khoá. */
export function matchScore(query: Terms, name: Terms, extra: string[] = []) {
  let score = 0;
  for (const [i, token] of query.plain.entries()) {
    if (name.plain.includes(token)) score += 4;
    else if (name.plain.some((w) => w.startsWith(token))) score += 2;
    else if (!extra.some((w) => w.startsWith(token))) return -1;
    if (name.accented.some((w) => w.startsWith(query.accented[i]))) score += 3;
  }
  if (name.plain[0]?.startsWith(query.plain[0])) score += 1;
  return score;
}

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
  const wanted = termsOf(query);
  return rank(
    items,
    (item) =>
      wanted.plain.length
        ? matchScore(wanted, termsOf(item.name), termsOf(keywords(item)).plain)
        : 0,
    usage,
  );
}

/** Bỏ mục có điểm âm, xếp điểm cao trước, bằng điểm thì mục hay dùng trước. */
export function rank<T extends { id: string }>(
  items: T[],
  score: (item: T) => number,
  usage: Map<string, number> = new Map(),
): T[] {
  const popularity = (x: T) => usage.get(x.id) ?? 0;
  return items
    .map((item) => ({ item, score: score(item) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score || popularity(b.item) - popularity(a.item))
    .map((x) => x.item);
}
