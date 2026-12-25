/** Giới hạn để cả yêu cầu vẫn nằm trong mức hàm `ai` trên Supabase chấp nhận. */
const MAX_LENGTH = 150_000;
// Đọc giấy tờ thì câu lệnh gửi kèm rất ngắn, nên ảnh được phép lớn hơn.
const MAX_DOCUMENT = 185_000;

const PHOTO_STEPS = [
  [1024, 0.7],
  [1024, 0.55],
  [896, 0.55],
  [768, 0.6],
  [640, 0.6],
  [512, 0.5],
];
/** Chữ nhỏ cần nhiều điểm ảnh hơn là màu đẹp: giữ kích thước, giảm chất lượng trước. */
const DOCUMENT_STEPS = [
  [2000, 0.6],
  [1800, 0.5],
  [1600, 0.5],
  [1400, 0.5],
  [1200, 0.5],
  [1024, 0.5],
];

/** Thu nhỏ ảnh ngay trên máy thành JPEG. Vẽ lại nên vị trí chụp trong ảnh gốc không bị gửi đi. */
export async function shrinkPhoto(file: File, isDocument = false): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    for (const [size, quality] of isDocument ? DOCUMENT_STEPS : PHOTO_STEPS) {
      const scale = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= (isDocument ? MAX_DOCUMENT : MAX_LENGTH)) return data;
    }
    throw new Error('Ảnh quá lớn');
  } finally {
    URL.revokeObjectURL(url);
  }
}
