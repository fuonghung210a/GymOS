/** Lưu vào máy; trả về false khi bộ nhớ trình duyệt đã đầy hoặc bị chặn, thay vì làm hỏng thao tác. */
export function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error) {
    console.warn(`Không lưu được ${key}`, error);
    return false;
  }
}
