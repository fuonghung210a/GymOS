export const num = (v: unknown) => Number(v) || 0;

/** Đọc số người dùng gõ, nhận cả dấu phẩy ("72,5"); null nếu trống hoặc không phải số. */
export const parseNum = (text: string) => {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(value) ? value : null;
};

export const fmt = (v: unknown, digits = 0) =>
  num(v).toLocaleString('vi-VN', { maximumFractionDigits: digits });

export const money = (v: number) => fmt(Math.round(v)) + 'đ';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
