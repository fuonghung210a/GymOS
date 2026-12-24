import { clearAi } from '@/store/ai';
import { clearLogs } from '@/store/data';
import { toast } from '@/store/ui';

export function confirmClearLogs() {
  const ok = confirm(
    'Xoá toàn bộ nhật ký tập, ăn, phục hồi, số đo, InBody, kho supplement và buổi tập đang diễn ra? Giáo án, kho thực phẩm, bảng giá và mục tiêu sẽ được giữ.',
  );
  if (!ok) return;
  clearLogs();
  clearAi();
  toast('Đã bắt đầu với nhật ký trống');
}
