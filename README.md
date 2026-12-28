# GymOS

Ứng dụng cá nhân theo dõi tập luyện, dinh dưỡng và phục hồi. Dữ liệu lưu trên trình duyệt, có thể đồng bộ nhiều thiết bị qua Supabase.

## Chạy

Cần Node.js 22.12 trở lên.

```bash
npm install
npm run dev      # mở http://localhost:5173
```

| Lệnh              | Việc                                          |
| ----------------- | --------------------------------------------- |
| `npm run dev`     | Chạy khi phát triển, tự cập nhật khi sửa code |
| `npm run build`   | Kiểm tra kiểu và build ra `dist/`             |
| `npm run preview` | Xem thử bản build                             |
| `npm test`        | Chạy unit test                                |
| `npm run format`  | Format code                                   |

`dist/` là web tĩnh, đưa lên Vercel, Netlify, GitHub Pages… đều được.

### Tự phát hành lên Netlify

`netlify.toml` đã khai báo sẵn lệnh build. Nối repo với Netlify một lần, từ đó mỗi lần push lên `release` là Netlify chạy test, build và phát hành; test hỏng thì bản đang chạy giữ nguyên.

1. Đã có trang trên Netlify thì nối repo vào **chính trang đó** để giữ địa chỉ và dữ liệu lưu trên máy. Chưa có thì **Add new project → Import an existing project → GitHub**.
2. Chọn repo này, nhánh production là `release`.
3. Có dùng đồng bộ thì thêm hai biến `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` trong **Environment variables**, rồi deploy lại. Không đưa các khoá khác trong `.env` lên đây.

## Stack

Vite, React, TypeScript, Zustand + Immer (dữ liệu), React Router (điều hướng), Vitest. CSS thuần trong `src/styles.css`. Font Archivo (giấy phép OFL) nằm sẵn trong `src/assets/fonts/`.

## Cấu trúc

```
src/
  routes.tsx     Danh sách trang, dùng chung cho menu và router
  types.ts       Kiểu dữ liệu
  data/          Hằng số, dữ liệu khởi tạo, kho bài tập và món ăn (catalog.ts)
  lib/           Hàm tính toán thuần (ngày, số, thống kê, sao lưu) và test
  store/data.ts  Dữ liệu người dùng, tự lưu vào localStorage
  store/prefs.ts Tuỳ chọn khi tập (chuông, giữ sáng màn hình), lưu riêng từng thiết bị
  store/ui.ts    Modal, toast, tab đang chọn, đồng hồ nghỉ
  store/theme.ts Giao diện sáng/tối/theo máy, lưu riêng từng thiết bị
  components/    Thành phần dùng chung
  features/      Mỗi trang một thư mục
```

**Thêm trang mới:** tạo component trong `src/features/`, rồi thêm một dòng vào `src/routes.tsx`. Trang nhiều nội dung thì chia màn con bằng `SubNav`, xem `src/features/recovery/RecoveryPage.tsx`.

**Sửa dữ liệu:** dùng `saveItem`, `removeItem` hoặc `update((d) => { ... })` trong `src/store/data.ts`.

**Thêm bài tập hoặc món vào kho có sẵn:** thêm dòng vào `src/data/catalog.ts`. Dữ liệu người dùng tự nhận mục mới khi mở app (`src/data/upgrade.ts`), giá trị họ đã sửa được giữ nguyên. Không đổi id đã phát hành. Dinh dưỡng là số tham khảo, giá là ước tính.

## Ghi nhanh

Bấm nút **+** ở thanh dưới (điện thoại) hoặc phím `/` (máy tính), gõ một câu rồi Enter:

| Gõ                         | App ghi                     |
| -------------------------- | --------------------------- |
| `3 trứng, 200g cơm`        | Hai món vào bữa đang chọn   |
| `cơm 2 bát ức gà 150g`     | Hai món, không cần dấu phẩy |
| `trưa ăn phở bò, 1 ly sữa` | Hai món vào bữa trưa        |
| `tối qua ăn phở bò`        | Bữa tối hôm qua             |
| `cân 72,4` hoặc `72,4kg`   | Cân nặng                    |
| `ngủ 7h30`                 | Giấc ngủ                    |
| `năng lượng 8, mỏi 3`      | Năng lượng, mỏi toàn thân   |
| `mỏi đùi sau 6, ngực 4`    | Đau mỏi từng nhóm cơ        |

Gộp chung một câu cũng được, có dấu hay không dấu đều hiểu. Ghi nhầm thì bấm **Hoàn tác**. Cách đọc câu nằm trong `src/lib/quickLog.ts`, cách nhận ra món và lượng nằm trong `src/lib/foodText.ts` và `src/lib/foodAmount.ts`.

Lượng hiểu được `nửa`, `rưỡi`, `1/2`, `lạng`, `cân`, `đĩa`, `miếng`, `muỗng canh`... Số từ 30 trở lên mà không kèm đơn vị là gram. Tên gọi khác của món (`ALIASES`) và số gram ước tính của từng đơn vị (`PORTIONS`) nằm trong `src/data/catalog.ts`; đơn vị bạn tự đặt cho món luôn được ưu tiên.

### Ghi buổi tập bằng chữ

**Tập luyện → Ghi bằng chữ**, hoặc nút cùng tên trong buổi đang tập. Mỗi bài một dòng, app hiện cách nó hiểu để bạn xem lại rồi mới lưu:

| Gõ                                                    | App hiểu                                         |
| ----------------------------------------------------- | ------------------------------------------------ |
| `pull up 4 set, set 1 40kg 12 rep, set 2 45kg 12 rep` | Hai set, và báo còn thiếu 2 set                  |
| `bench 60x10 60x8 65x6`                               | Ba set, kg × số lần                              |
| `squat 4x8 80kg`                                      | 4 set × 8 lần, 80 kg                             |
| `plank 3 set 45 giây`                                 | Ba set giữ 45 giây                               |
| `bench khởi động 4x20, 4x25, 4x30, 3x8 60kg`          | Khởi động 4 lần ở 20, 25, 30 kg, rồi 3 set chính |

Thêm được `rir 1`, `khởi động`, `hôm qua` và dòng `Buổi Pull` để đặt tên. `khởi động` (hoặc `kđ`) tính cho cả dãy tạ tăng dần đứng sau, tới set chính; muốn nói rõ thì viết `set chính`. Set khởi động được lưu nhưng không tính vào khối lượng, kỷ lục hay số set. Chạy ngay trên máy, không cần AI. Cách đọc câu và tên gọi tắt của từng bài nằm trong `src/lib/workoutText.ts`.

## Đánh giá tự động

Tính ngay trên máy theo quy tắc cố định, không cần đăng nhập hay AI. Thiếu dữ liệu thì app nói thiếu gì, không đoán.

- **Mức phục hồi** (`src/lib/readiness.ts`): từ giờ ngủ, giai đoạn ngủ và nhịp tim khi ngủ so với mức thường ngày của chính bạn. Tự chấm năng lượng, đau mỏi là không bắt buộc. Đau mỏi chấm theo từng nhóm cơ (`soreMuscles`): nhóm từ 5/10 trở lên thì app gợi ý buổi tránh nhóm đó, không trừ điểm phục hồi chung; chỉ mức "Toàn thân" mới trừ.
- **Đau mỏi sau tập** (`src/lib/soreness.ts`): nối điểm đau mỏi các ngày sau với buổi tập trước đó. Đủ 3 buổi có chấm thì biết nhóm cơ đó nên tập lại sau mấy ngày; đủ 3 buổi có và 3 buổi không có một bài thì biết bài đó có làm mỏi lâu hơn không.
- **Tiền ăn** (`src/lib/foodCost.ts`): tiền ăn thật theo nhật ký, cách bù đạm rẻ nhất, món nên đổi. Giá có sẵn chỉ là ước tính; bấm nút sửa cạnh món để nhập giá đã mua.
- **Nhận xét** (`src/lib/insights.ts`): tiến bộ từng bài (theo sức, hoặc theo khối lượng khi giữ nguyên tạ mà tập nhiều hơn), số set mỗi nhóm cơ, đạm, cân nặng so với mục đích, giấc ngủ, InBody. Muốn đổi ngưỡng thì sửa trong file này.
- **So các nhóm cơ** (`src/lib/muscleCompare.ts`): gộp tiến bộ các bài của từng nhóm rồi so với các nhóm còn lại của chính bạn, để biết nhóm nào tụt lại vì tập ít và nhóm nào tập đủ mà không lên. Cần ít nhất 3 nhóm có bài đủ 3 buổi trải trên 10 ngày.
- **Tập theo khoảng reps** (`suggestIncrease`, `suggestDecrease` trong `src/lib/stats.ts`): giáo án ghi khoảng như 8–12 thì mọi set cùng mức tạ đạt 12, đúng RIR, mới tăng tạ; hai buổi liền không đủ 8 thì lùi. Bài không tạ thì bắt đầu đeo thêm. Lịch 6 buổi (`src/data/weekPlan.ts`) tập theo cách này.
- **Mức tạ nên thử** (`src/lib/load.ts`): bước tăng theo dụng cụ và mức tạ đang tập. Bài có chữ Assisted hoặc "trợ lực" trong tên (kể cả bài tự tạo) ghi số kg **trợ lực**, nên giảm mới là tiến bộ.
- **Tổng kết tuần** (`src/lib/week.ts`): **Nhận xét → Tổng kết tuần**, từ thứ Hai tới Chủ nhật, kèm một hai việc cho tuần sau. Chủ nhật và thứ Hai có lời nhắc ở trang Hôm nay.

## InBody

**Phục hồi → Cơ thể → InBody → Nhập kết quả**: gõ số trên phiếu, hoặc (khi đã đăng nhập và cài Trợ lý AI) chụp phiếu để AI điền rồi xem lại trước khi lưu. Các chỉ số và khoảng hợp lệ nằm trong `src/lib/inbody.ts`; không cần deploy lại hàm `ai`.

## Dùng khi mất mạng

Bản build là PWA (`vite-plugin-pwa`): sau lần mở đầu tiên, app chạy được khi không có mạng. Bản mới tải ngầm và có hiệu lực ở lần mở sau. `npm run dev` không có tính năng này.

## Đồng bộ (không bắt buộc)

1. Chạy `supabase/schema.sql` trong SQL Editor của Supabase.
2. Chép `.env.example` thành `.env` và điền URL cùng khoá publishable.
3. Tạo tài khoản trong Supabase: **Authentication → Users → Add user**, rồi đăng nhập ở trang Cài đặt.

App luôn lưu trên máy trước rồi mới đẩy lên server (`src/store/sync.ts`). Khi cả máy và server đều có thay đổi mới, app gộp theo từng mục (`src/lib/merge.ts`): cùng một mục đổi ở cả hai nơi thì máy đang dùng thắng, một bên xoá một bên sửa thì giữ bản sửa. App chỉ hỏi giữ bản nào ở lần đầu nối một máy đã có dữ liệu riêng vào tài khoản. Đổi `.env` thì phải build lại.

## Giấc ngủ từ Apple Health (không bắt buộc)

Đồng hồ → app của đồng hồ (ví dụ Mi Fitness) → Apple Health → app **Phím tắt** → Supabase → GymOS. Cần iPhone và đăng nhập đồng bộ trước.

1. Chạy `supabase/health.sql` trong SQL Editor của Supabase.
2. Mở GymOS trên iPhone: **Cài đặt → Apple Health → Kết nối**, làm theo hướng dẫn hiện ra.

Phím tắt gửi giấc ngủ (kèm các giai đoạn) và nhịp tim nếu có thêm, trong 7 ngày gần nhất; app đọc ở lần đồng bộ kế tiếp và điền vào nhật ký phục hồi, không đè số bạn tự ghi. Cách tính giờ ngủ nằm trong `src/lib/health.ts`.

## Trợ lý AI (không bắt buộc)

Cần đăng nhập đồng bộ trước. API key nằm trên Supabase, không nằm trong web.

1. Lấy API key của Gemini (Google AI Studio) hoặc Claude (Claude Console).
2. Supabase → **Edge Functions → Secrets**, thêm:
   - `AI_API_KEY`: key vừa lấy. Key `sk-ant-…` dùng Claude, còn lại dùng Gemini.
   - `AI_ALLOWED_EMAIL`: email đăng nhập GymOS. Người khác gọi sẽ bị từ chối.
3. **Edge Functions → Deploy a new function → Via Editor**, đặt tên đúng là `ai`, dán toàn bộ `supabase/functions/ai/index.ts` rồi bấm **Deploy function**.
4. Mở app: **Cài đặt → Trợ lý AI → Kiểm tra kết nối**.

Nút chat nổi ở góc phải có trên mọi trang (`src/features/ai/ChatButton.tsx`), dùng chung hội thoại với thẻ **Hỏi AI** ở trang Nhận xét. Kể món đã ăn, cân nặng, giấc ngủ hoặc đau mỏi thì AI đề xuất (`src/features/ai/ChatLogCard.tsx`), bạn xem lại rồi bấm **Ghi** mới vào nhật ký (`src/store/chatLog.ts`).

**Chụp món ăn** (ở ô Ghi nhanh và form bữa ăn): AI điền thẳng các món vào form để bạn xem lại. Món chưa có trong kho được đánh dấu “món mới” và tự thêm vào kho khi bấm Lưu; bỏ ngang thì kho không đổi. AI đọc sai thì gõ chỗ chưa đúng rồi bấm **Đọc lại**.

Model đang quá tải thì hàm tự thử model dự phòng. Đổi model bằng secret `AI_MODEL` (nhiều model thì cách nhau bằng dấu phẩy); dùng dịch vụ khác tương thích OpenAI bằng `AI_BASE_URL`. Khi có lỗi, xem **Edge Functions → ai → Logs**.

Câu lệnh và định dạng trả lời nằm trong `src/store/ai.ts`, dữ liệu gửi đi do `src/lib/aiContext.ts` chọn. Sửa hai file này không cần deploy lại hàm.

## Dữ liệu

Lưu ở `localStorage`, khoá `gymos-v1`, cùng định dạng với bản `GymOS.html` gốc. Trình duyệt tách dữ liệu theo địa chỉ, nên để chuyển từ bản cũ hoặc sang tên miền khác: **Cài đặt → Xuất dữ liệu JSON**, rồi **Nhập bản sao lưu** ở bản mới.
