import type { Exercise, ExerciseKind, Food } from '@/types';

// Danh mục đi kèm app. Thêm mục mới: thêm một dòng, app tự bổ sung vào dữ liệu đang có.
// Không đổi id đã phát hành: nhật ký của người dùng trỏ tới id này.

const rows = (table: string) =>
  table
    .trim()
    .split('\n')
    .map((line) => line.split('|').map((cell) => cell.trim()));

// id | tên | nhóm chính | nhóm phụ | kiểu vận động | dụng cụ | cách tính (w: tạ, b: không tạ, t: giây) | cue
const EXERCISES = `
RDL|Romanian Deadlift|Đùi sau|Mông|Hip hinge|Tạ đòn|w|Đẩy hông ra sau, giữ tạ sát chân và lưng trung lập.
LC|Lying Leg Curl|Đùi sau||Knee flexion|Máy|w|Giữ hông ổn định, co gối có kiểm soát.
SQ|Barbell Squat|Đùi trước|Mông|Squat|Tạ đòn|w|Siết thân người, gối đi theo hướng mũi chân.
HT|Hip Thrust|Mông|Đùi sau|Hip extension|Tạ đòn|w|Siết mông ở đỉnh, không ưỡn quá mức lưng.
LP|Leg Press|Đùi trước|Mông|Squat|Máy|w|Giữ lưng áp đệm, kiểm soát độ sâu.
BP|Bench Press|Ngực|Tay sau|Horizontal push|Tạ đòn|w|Ổn định bả vai, hạ tạ có kiểm soát.
ROW|Seated Cable Row|Lưng|Tay trước|Horizontal pull|Cáp|w|Kéo khuỷu về sau, giữ cổ trung lập.
LAT|Lat Pulldown|Lưng|Tay trước|Vertical pull|Cáp|w|Kéo khuỷu xuống, không giật người.
OHP|Overhead Press|Vai|Tay sau|Vertical push|Tạ đòn|w|Giữ thân người ổn định.
LR|Lateral Raise|Vai||Abduction|Tạ đơn|w|Dẫn chuyển động bằng khuỷu tay.
BC|Biceps Curl|Tay trước||Elbow flexion|Tạ đơn|w|Không đung đưa người.
PD|Triceps Pushdown|Tay sau||Elbow extension|Cáp|w|Giữ khuỷu sát thân.
CALF|Standing Calf Raise|Bắp chân||Ankle extension|Máy|w|Kiểm soát biên độ.
CR|Crunch|Bụng||Core|Không tạ|b|Cuộn thân trên, không kéo cổ.
BE|Back Extension|Mông|Đùi sau|Hip hinge|Không tạ|b|Gập từ khớp hông nếu tập trung mông và đùi sau.
incline-bp|Incline Bench Press|Ngực|Vai|Incline push|Tạ đòn|w|Ghế dốc khoảng 30 độ, hạ thanh về phần trên ngực.
decline-bp|Decline Bench Press|Ngực|Tay sau|Horizontal push|Tạ đòn|w|Khoá chân chắc, hạ thanh về phần dưới ngực.
db-bp|Dumbbell Bench Press|Ngực|Tay sau|Horizontal push|Tạ đơn|w|Hạ hai tạ đều nhau, cổ tay thẳng trên khuỷu.
db-incline-bp|Incline Dumbbell Press|Ngực|Vai|Incline push|Tạ đơn|w|Ghế dốc khoảng 30 độ, không khoá mạnh khuỷu.
incline-press|Incline Machine Press|Ngực|Vai|Incline push|Máy|w|Chỉnh ghế để tay cầm ngang phần trên ngực.
smith-incline|Incline Smith Machine Press|Ngực|Vai|Incline push|Máy|w|Ghế dốc khoảng 30 độ, đặt chốt an toàn trước khi tập.
chest-press|Machine Chest Press|Ngực|Tay sau|Horizontal push|Máy|w|Chỉnh ghế để tay cầm ngang giữa ngực.
smith-bp|Smith Machine Bench Press|Ngực|Tay sau|Horizontal push|Máy|w|Đặt chốt an toàn trước khi tập.
pec-deck|Pec Deck Fly|Ngực||Fly|Máy|w|Khuỷu hơi gập cố định, ép ngực ở cuối.
db-fly|Dumbbell Fly|Ngực||Fly|Tạ đơn|w|Mở tay theo vòng cung, dừng khi ngực căng vừa.
cable-fly|Cable Crossover|Ngực||Fly|Cáp|w|Giữ thân người yên, hai tay gặp nhau trước ngực.
low-cable-fly|Low-to-High Cable Fly|Ngực|Vai|Fly|Cáp|w|Kéo từ dưới lên ngang mắt, không nhún vai.
push-up|Hít đất (Push-up)|Ngực|Tay sau|Horizontal push|Không tạ|b|Thân thành một đường thẳng, khuỷu chếch khoảng 45 độ.
incline-push-up|Hít đất kê tay cao|Ngực|Tay sau|Horizontal push|Không tạ|b|Kê tay lên ghế, dễ hơn hít đất thường.
dip|Xà kép (Dip)|Ngực|Tay sau|Vertical push|Không tạ|b|Nghiêng người về trước để dồn vào ngực.
assisted-dip|Assisted Dip|Ngực|Tay sau|Vertical push|Máy|b|Giảm dần mức trợ lực theo thời gian, hơi nghiêng người về trước.
deadlift|Conventional Deadlift|Lưng|Đùi sau|Hip hinge|Tạ đòn|w|Thanh sát ống chân, siết lưng trước khi kéo.
bb-row|Barbell Row|Lưng|Tay trước|Horizontal pull|Tạ đòn|w|Gập hông giữ lưng thẳng, kéo thanh về bụng.
pendlay-row|Pendlay Row|Lưng|Tay trước|Horizontal pull|Tạ đòn|w|Đặt tạ xuống sàn sau mỗi lần kéo.
t-bar-row|T-Bar Row|Lưng|Tay trước|Horizontal pull|Tạ đòn|w|Ngực mở, kéo khuỷu sát thân.
db-row|One-arm Dumbbell Row|Lưng|Tay trước|Horizontal pull|Tạ đơn|w|Kéo khuỷu về phía hông, không xoay người.
chest-row|Chest-supported Row|Lưng|Tay trước|Horizontal pull|Máy|w|Ngực áp đệm, ép bả vai ở cuối.
upper-row|Upper Back Seated Cable Row|Lưng|Vai|Horizontal pull|Cáp|w|Tay cầm rộng, khuỷu mở ra ngoài, kéo về ngực và ép bả vai.
machine-row|Machine Row|Lưng|Tay trước|Horizontal pull|Máy|w|Không ngả người lấy đà.
pull-up|Kéo xà (Pull-up)|Lưng|Tay trước|Vertical pull|Không tạ|b|Hạ bả vai trước, kéo ngực về phía xà.
chin-up|Kéo xà ngửa tay (Chin-up)|Lưng|Tay trước|Vertical pull|Không tạ|b|Lòng bàn tay hướng về mình, không đung đưa.
assisted-pull-up|Assisted Pull-up|Lưng|Tay trước|Vertical pull|Máy|b|Giảm dần mức trợ lực theo thời gian.
close-lat|Close-grip Lat Pulldown|Lưng|Tay trước|Vertical pull|Cáp|w|Kéo tay cầm về phần trên ngực.
single-lat|Single-arm Lat Pulldown|Lưng|Tay trước|Vertical pull|Cáp|w|Kéo khuỷu về phía hông, giữ thân không xoay.
straight-pulldown|Straight-arm Pulldown|Lưng||Shoulder extension|Cáp|w|Tay gần thẳng, kéo từ xô chứ không từ tay.
db-pullover|Dumbbell Pullover|Lưng|Ngực|Shoulder extension|Tạ đơn|w|Giữ xương sườn không bung lên.
shrug|Dumbbell Shrug|Lưng||Scapular elevation|Tạ đơn|w|Nhún thẳng lên, không xoay vai.
db-ohp|Seated Dumbbell Press|Vai|Tay sau|Vertical push|Tạ đơn|w|Lưng áp ghế, khuỷu hơi hướng ra trước.
arnold|Arnold Press|Vai|Tay sau|Vertical push|Tạ đơn|w|Xoay cổ tay mượt trong lúc đẩy.
shoulder-press|Machine Shoulder Press|Vai|Tay sau|Vertical push|Máy|w|Chỉnh ghế để tay cầm ngang vai.
cable-lr|Cable Lateral Raise|Vai||Abduction|Cáp|w|Nâng tới ngang vai, hạ chậm.
machine-lr|Machine Lateral Raise|Vai||Abduction|Máy|w|Đẩy bằng khuỷu, vai không nhún.
front-raise|Front Raise|Vai||Shoulder flexion|Tạ đơn|w|Nâng tới ngang mắt, không lấy đà.
rear-fly|Rear Delt Fly|Vai|Lưng|Reverse fly|Tạ đơn|w|Gập người, mở tay sang ngang.
reverse-pec|Reverse Pec Deck|Vai|Lưng|Reverse fly|Máy|w|Khuỷu hơi gập, không ép bả vai quá mức.
face-pull|Face Pull|Vai|Lưng|Reverse fly|Cáp|w|Kéo dây về ngang trán, xoay tay ra ngoài.
upright-row|Upright Row|Vai|Lưng|Vertical pull|Tạ đòn|w|Tay cầm rộng, dừng khi khuỷu ngang vai.
pike-push-up|Pike Push-up|Vai|Tay sau|Vertical push|Không tạ|b|Hông cao, hạ đỉnh đầu về phía sàn.
bb-curl|Barbell Curl|Tay trước||Elbow flexion|Tạ đòn|w|Khuỷu cố định cạnh thân.
ez-curl|EZ-bar Curl|Tay trước||Elbow flexion|Tạ đòn|w|Cầm phần cong để cổ tay thoải mái.
hammer|Hammer Curl|Tay trước||Elbow flexion|Tạ đơn|w|Lòng bàn tay hướng vào nhau.
incline-curl|Incline Dumbbell Curl|Tay trước||Elbow flexion|Tạ đơn|w|Ngả ghế, để tay buông thẳng ở điểm cuối.
preacher|Preacher Curl|Tay trước||Elbow flexion|Máy|w|Nách áp đệm, không duỗi giật.
cable-curl|Cable Curl|Tay trước||Elbow flexion|Cáp|w|Giữ lực căng suốt biên độ.
bayesian-curl|Bayesian Curl|Tay trước||Elbow flexion|Cáp|w|Quay lưng về máy, khuỷu hơi ở sau thân, duỗi hết rồi cuốn.
conc-curl|Concentration Curl|Tay trước||Elbow flexion|Tạ đơn|w|Khuỷu tựa vào đùi trong.
rope-pd|Rope Pushdown|Tay sau||Elbow extension|Cáp|w|Tách dây ở cuối chuyển động.
oh-ext|Overhead Triceps Extension|Tay sau||Elbow extension|Cáp|w|Khuỷu hướng lên, thân không ưỡn.
db-oh-ext|Dumbbell Overhead Extension|Tay sau||Elbow extension|Tạ đơn|w|Hạ tạ sau đầu có kiểm soát.
skull|Skull Crusher|Tay sau||Elbow extension|Tạ đòn|w|Hạ thanh về trán hoặc sau đầu, khuỷu không bè.
close-bp|Close-grip Bench Press|Tay sau|Ngực|Horizontal push|Tạ đòn|w|Tay cầm rộng bằng vai.
tri-kickback|Triceps Kickback|Tay sau||Elbow extension|Tạ đơn|w|Cánh tay trên song song sàn.
bench-dip|Bench Dip|Tay sau|Ngực|Vertical push|Không tạ|b|Hông sát ghế, dừng khi vai căng.
diamond-push-up|Hít đất kim cương|Tay sau|Ngực|Horizontal push|Không tạ|b|Hai bàn tay chụm dưới ngực.
front-squat|Front Squat|Đùi trước|Mông|Squat|Tạ đòn|w|Khuỷu cao, thân thẳng.
hack-squat|Hack Squat|Đùi trước|Mông|Squat|Máy|w|Lưng áp đệm, gối theo hướng mũi chân.
smith-squat|Smith Machine Squat|Đùi trước|Mông|Squat|Máy|w|Đặt chân hơi trước thanh.
goblet|Goblet Squat|Đùi trước|Mông|Squat|Tạ đơn|w|Ôm tạ sát ngực, xuống giữa hai gối.
leg-ext|Leg Extension|Đùi trước||Knee extension|Máy|w|Siết đùi ở đỉnh, hạ chậm.
split-squat|Bulgarian Split Squat|Đùi trước|Mông|Lunge|Tạ đơn|w|Chân sau kê ghế, thân hơi nghiêng trước.
lunge|Walking Lunge|Đùi trước|Mông|Lunge|Tạ đơn|w|Bước dài vừa, gối sau gần chạm sàn.
reverse-lunge|Reverse Lunge|Đùi trước|Mông|Lunge|Tạ đơn|w|Bước lùi, dồn lực vào chân trước.
step-up|Step-up|Đùi trước|Mông|Lunge|Tạ đơn|w|Đẩy bằng chân trên bục, không nhún chân dưới.
bw-squat|Squat không tạ|Đùi trước|Mông|Squat|Không tạ|b|Gót chân giữ trên sàn.
wall-sit|Wall Sit|Đùi trước||Isometric|Không tạ|t|Đùi song song sàn, lưng áp tường.
seated-lc|Seated Leg Curl|Đùi sau||Knee flexion|Máy|w|Đệm đùi giữ chặt, co gối hết biên độ.
db-rdl|Dumbbell Romanian Deadlift|Đùi sau|Mông|Hip hinge|Tạ đơn|w|Tạ trượt sát đùi, gối hơi chùng.
sl-rdl|Single-leg Romanian Deadlift|Đùi sau|Mông|Hip hinge|Tạ đơn|w|Hông vuông với sàn, giữ thăng bằng.
good-morning|Good Morning|Đùi sau|Lưng|Hip hinge|Tạ đòn|w|Bắt đầu thật nhẹ, lưng trung lập.
nordic|Nordic Curl|Đùi sau||Knee flexion|Không tạ|b|Hạ người chậm nhất có thể.
sumo-dl|Sumo Deadlift|Mông|Đùi sau|Hip hinge|Tạ đòn|w|Chân rộng, gối đẩy theo mũi chân.
machine-ht|Machine Hip Thrust|Mông|Đùi sau|Hip extension|Máy|w|Dừng một nhịp ở đỉnh.
glute-bridge|Glute Bridge|Mông|Đùi sau|Hip extension|Không tạ|b|Đẩy qua gót, siết mông ở đỉnh.
kickback|Cable Glute Kickback|Mông||Hip extension|Cáp|w|Đá ra sau bằng mông, không ưỡn lưng.
abduction|Hip Abduction|Mông||Abduction|Máy|w|Mở gối có kiểm soát, dừng ở cuối.
adduction|Hip Adduction|Đùi sau||Adduction|Máy|w|Khép gối có kiểm soát, không để tạ kéo bung ra.
pull-through|Cable Pull-through|Mông|Đùi sau|Hip hinge|Cáp|w|Đẩy hông ra sau rồi siết mông đứng lên.
seated-calf|Seated Calf Raise|Bắp chân||Ankle extension|Máy|w|Dừng một nhịp ở điểm thấp nhất.
press-calf|Leg Press Calf Raise|Bắp chân||Ankle extension|Máy|w|Gối hơi chùng, chỉ di chuyển cổ chân.
bw-calf|Nhón gót không tạ|Bắp chân||Ankle extension|Không tạ|b|Đứng mép bậc để tăng biên độ.
plank|Plank|Bụng||Isometric|Không tạ|t|Siết bụng và mông, hông không võng.
side-plank|Side Plank|Bụng||Isometric|Không tạ|t|Hông nâng cao, tính thời gian mỗi bên.
hollow|Hollow Hold|Bụng||Isometric|Không tạ|t|Lưng dưới ép sát sàn.
cable-crunch|Cable Crunch|Bụng||Core|Cáp|w|Cuộn sống lưng, hông giữ yên.
leg-raise|Hanging Leg Raise|Bụng||Core|Không tạ|b|Cuộn xương chậu lên, không đung đưa.
lying-raise|Nằm nâng chân (Lying Leg Raise)|Bụng||Core|Không tạ|b|Giữ lưng dưới sát sàn.
ab-wheel|Ab Wheel Rollout|Bụng|Lưng|Core|Khác|b|Siết bụng trước khi lăn ra.
russian-twist|Russian Twist|Bụng||Rotation|Không tạ|b|Xoay từ thân trên, không chỉ vung tay.
dead-bug|Dead Bug|Bụng||Core|Không tạ|b|Hạ tay chân đối diện thật chậm.
mountain|Mountain Climber|Bụng||Core|Không tạ|t|Vai ở trên cổ tay, hông thấp.
kb-swing|Kettlebell Swing|Mông|Đùi sau|Hip hinge|Khác|w|Lực từ hông, tay chỉ dẫn hướng.
burpee|Burpee|Đùi trước|Ngực|Full body|Không tạ|b|Giữ nhịp đều, tiếp đất nhẹ.
`;

const KINDS: Record<string, ExerciseKind> = { w: 'weight', b: 'bodyweight', t: 'time' };

export const exerciseCatalog: Exercise[] = rows(EXERCISES).map(
  ([id, name, group, secondary, pattern, equipment, kind, cue]) => ({
    id,
    name,
    group,
    secondary,
    pattern,
    equipment,
    kind: KINDS[kind],
    cue,
  }),
);

// Dinh dưỡng là giá trị tham khảo, làm tròn; món nấu sẵn chênh nhiều theo từng quán. Giá là ước tính.
// id | tên | loại | khẩu phần g | kcal | đạm | tinh bột | béo | giá | đơn vị | g mỗi đơn vị
const FOODS = `
chicken|Ức gà sống|Thịt cá trứng|100|120|23|0|2.6|8500||
eggs|Trứng gà (1 quả)|Thịt cá trứng|50|72|6.3|0.4|4.8|3000|quả|50
pork|Thịt lợn nạc sống|Thịt cá trứng|100|143|21|0|6|12000||
rice|Cơm trắng chín|Tinh bột|100|130|2.7|28|0.3|2500|bát|150
milk|Sữa tươi không đường (180ml)|Sữa|180|113|5.8|8.5|6.1|7300|hộp|180
bread|Bánh mì sandwich trắng|Tinh bột|100|265|9|49|3.2|9000|lát|28
banana|Chuối (phần ăn được)|Trái cây|100|89|1.1|23|0.3|5000|quả|100
whey|Whey isolate (1 serving)|Bổ sung|30|114|25|1|1|27000|serving|30
oats|Yến mạch khô|Tinh bột|100|389|16.9|66|6.9|15000|muỗng|10
chicken-cooked|Ức gà chín|Thịt cá trứng|100|165|31|0|3.6|12000||
chicken-thigh|Đùi gà bỏ da chín|Thịt cá trứng|100|179|24.8|0|8.2|11000||
chicken-wing|Cánh gà chín|Thịt cá trứng|100|254|23.8|0|16.9|12000|cái|40
beef-lean|Thịt bò nạc sống|Thịt cá trứng|100|131|21.5|0|4.6|28000||
beef-cooked|Thịt bò nạc chín|Thịt cá trứng|100|201|30|0|8|38000||
beef-shank|Bắp bò luộc|Thịt cá trứng|100|190|31|0|6.5|38000||
pork-cooked|Thịt lợn nạc chín|Thịt cá trứng|100|195|29|0|8|17000||
pork-belly|Thịt ba chỉ luộc|Thịt cá trứng|100|393|19|0|35|18000||
pork-rib|Sườn lợn nướng|Thịt cá trứng|100|310|24|4|22|22000||
duck|Thịt vịt chín|Thịt cá trứng|100|201|23.5|0|11.2|16000||
egg-white|Lòng trắng trứng|Thịt cá trứng|33|17|3.6|0.2|0.1|2000|quả|33
fried-egg|Trứng ốp la|Thịt cá trứng|46|90|6.3|0.4|6.8|3500|quả|46
duck-egg|Trứng vịt|Thịt cá trứng|70|130|9|1|9.6|4000|quả|70
balut|Trứng vịt lộn|Thịt cá trứng|65|118|9|2.6|8|8000|quả|65
quail-egg|Trứng cút|Thịt cá trứng|9|14|1.2|0|1|800|quả|9
salmon|Cá hồi sống|Thịt cá trứng|100|208|20|0|13.4|45000||
tilapia|Cá rô phi chín|Thịt cá trứng|100|128|26|0|2.7|12000||
basa|Cá basa phi lê sống|Thịt cá trứng|100|90|15|0|3|8000||
mackerel|Cá thu chín|Thịt cá trứng|100|205|24|0|12|25000||
tuna-can|Cá ngừ hộp ngâm nước|Thịt cá trứng|100|116|25.5|0|0.8|25000|hộp|120
shrimp|Tôm luộc|Thịt cá trứng|100|99|24|0.2|0.3|30000||
squid|Mực hấp|Thịt cá trứng|100|112|19|3.8|1.7|32000||
crab|Thịt cua|Thịt cá trứng|100|97|19|0|1.5|50000||
clam|Nghêu hấp (thịt)|Thịt cá trứng|100|148|25.6|5.1|2|20000||
sausage|Xúc xích|Thịt cá trứng|100|290|12|4|25|16000|cây|40
cha-lua|Chả lụa|Thịt cá trứng|100|215|17|5|14|18000|lát|25
tofu|Đậu phụ|Thịt cá trứng|100|95|9.5|2|5.5|3500|bìa|120
fried-tofu|Đậu phụ rán|Thịt cá trứng|100|270|18.8|8.9|20.2|5000|bìa|100
brown-rice|Cơm gạo lứt chín|Tinh bột|100|112|2.6|24|0.9|3500|bát|150
sticky-rice|Xôi trắng|Tinh bột|100|170|3.5|37|0.4|5000|gói|200
sweet-potato|Khoai lang luộc|Tinh bột|100|86|1.6|20|0.1|3000|củ|150
potato|Khoai tây luộc|Tinh bột|100|87|1.9|20|0.1|3000|củ|150
taro|Khoai môn luộc|Tinh bột|100|142|0.5|34.6|0.1|4000||
corn|Ngô luộc|Tinh bột|100|96|3.4|21|1.5|5000|bắp|130
cassava|Sắn luộc|Tinh bột|100|150|1.3|36|0.3|2500||
bun|Bún tươi|Tinh bột|100|110|1.7|25.5|0.1|2000|bát|180
pho-noodle|Bánh phở tươi|Tinh bột|100|140|2.4|32|0.4|2500||
mien|Miến khô|Tinh bột|100|351|0.2|86|0.1|8000||
pasta|Mì Ý chín|Tinh bột|100|158|5.8|31|0.9|5000||
instant-noodle|Mì gói|Tinh bột|75|340|7|50|13|4500|gói|75
baguette|Bánh mì không|Tinh bột|90|245|8|49|2|4000|ổ|90
wholemeal|Bánh mì nguyên cám|Tinh bột|100|247|13|41|3.4|12000|lát|30
rice-paper|Bánh tráng khô|Tinh bột|100|340|4|80|0.5|6000|lá|10
granola|Granola|Tinh bột|100|460|11|60|20|25000|muỗng|12
pho-bo|Phở bò|Món ăn|500|450|25|58|13|50000|tô|500
pho-ga|Phở gà|Món ăn|500|420|24|58|10|45000|tô|500
bun-bo|Bún bò Huế|Món ăn|550|520|28|60|18|50000|tô|550
bun-cha|Bún chả|Món ăn|450|560|28|62|22|45000|phần|450
bun-rieu|Bún riêu|Món ăn|500|430|20|56|14|40000|tô|500
bun-thit|Bún thịt nướng|Món ăn|450|550|25|68|20|40000|tô|450
bun-dau|Bún đậu mắm tôm|Món ăn|450|680|28|65|34|45000|phần|450
hu-tieu|Hủ tiếu Nam Vang|Món ăn|500|430|24|58|11|45000|tô|500
mi-quang|Mì Quảng|Món ăn|450|520|26|60|19|40000|tô|450
banh-canh|Bánh canh|Món ăn|500|420|20|60|11|40000|tô|500
com-tam|Cơm tấm sườn|Món ăn|400|640|30|78|22|45000|đĩa|400
com-ga|Cơm gà|Món ăn|400|620|32|75|21|45000|đĩa|400
com-rang|Cơm rang thập cẩm|Món ăn|350|600|18|80|23|40000|đĩa|350
banh-mi-thit|Bánh mì thịt|Món ăn|200|450|18|52|19|25000|ổ|200
banh-mi-trung|Bánh mì trứng|Món ăn|170|400|15|50|15|20000|ổ|170
xoi-man|Xôi mặn|Món ăn|250|520|16|75|17|25000|gói|250
goi-cuon|Gỏi cuốn|Món ăn|70|75|4.5|10|1.8|8000|cuốn|70
nem-ran|Nem rán (chả giò)|Món ăn|50|140|4.5|11|8.5|7000|cái|50
banh-bao|Bánh bao nhân thịt|Món ăn|120|290|10|42|9|15000|cái|120
banh-cuon|Bánh cuốn nhân thịt|Món ăn|250|380|12|55|12|30000|đĩa|250
banh-xeo|Bánh xèo|Món ăn|200|400|12|38|22|30000|cái|200
bo-luc-lac|Bò lúc lắc|Món ăn|250|420|32|12|27|80000|đĩa|250
thit-kho|Thịt kho trứng|Món ăn|200|430|24|8|33|35000|phần|200
ca-kho|Cá kho|Món ăn|150|230|24|7|12|30000|phần|150
dau-sot|Đậu phụ sốt cà chua|Món ăn|200|210|14|10|13|20000|phần|200
canh-chua|Canh chua cá|Món ăn|300|140|13|11|5|25000|bát|300
rau-xao|Rau muống xào tỏi|Món ăn|150|120|4|7|9|20000|đĩa|150
chao|Cháo thịt|Món ăn|400|280|13|42|6|25000|bát|400
salad-uc-ga|Salad ức gà|Món ăn|300|280|30|14|12|50000|phần|300
pizza|Pizza|Món ăn|100|266|11|33|10|35000|miếng|110
burger|Hamburger bò|Món ăn|200|500|25|40|26|50000|cái|200
fries|Khoai tây chiên|Món ăn|100|312|3.4|41|15|25000|phần|110
fried-chicken|Gà rán|Món ăn|100|260|21|9|16|30000|miếng|120
broccoli|Bông cải xanh luộc|Rau củ|100|35|2.4|7|0.4|6000||
morning-glory|Rau muống luộc|Rau củ|100|25|3|3.5|0.3|2500||
cabbage|Bắp cải luộc|Rau củ|100|23|1.3|5.5|0.1|2500||
spinach|Rau chân vịt|Rau củ|100|23|2.9|3.6|0.4|6000||
lettuce|Xà lách|Rau củ|100|15|1.4|2.9|0.2|4000||
cucumber|Dưa chuột|Rau củ|100|15|0.7|3.6|0.1|2500|quả|150
tomato|Cà chua|Rau củ|100|18|0.9|3.9|0.2|3000|quả|100
carrot|Cà rốt|Rau củ|100|41|0.9|9.6|0.2|2500|củ|100
pumpkin|Bí đỏ luộc|Rau củ|100|26|1|6.5|0.1|2500||
mushroom|Nấm|Rau củ|100|28|2.7|5|0.4|8000||
green-bean|Đậu que luộc|Rau củ|100|35|1.9|7.9|0.3|4000||
bean-sprout|Giá đỗ|Rau củ|100|30|3|5.9|0.2|2000||
apple|Táo|Trái cây|100|52|0.3|14|0.2|7000|quả|180
orange|Cam|Trái cây|100|47|0.9|12|0.1|4000|quả|150
mango|Xoài chín|Trái cây|100|60|0.8|15|0.4|5000|quả|250
papaya|Đu đủ|Trái cây|100|43|0.5|11|0.3|3000|miếng|150
watermelon|Dưa hấu|Trái cây|100|30|0.6|7.6|0.2|2000|miếng|200
pineapple|Dứa|Trái cây|100|50|0.5|13|0.1|3000|miếng|100
dragon-fruit|Thanh long|Trái cây|100|57|1.2|13|0.4|4000|quả|300
guava|Ổi|Trái cây|100|68|2.6|14|1|3000|quả|150
grape|Nho|Trái cây|100|69|0.7|18|0.2|10000|quả|5
strawberry|Dâu tây|Trái cây|100|32|0.7|7.7|0.3|20000|quả|15
avocado|Bơ|Trái cây|100|160|2|8.5|14.7|7000|quả|200
durian|Sầu riêng|Trái cây|100|147|1.5|27|5.3|15000|múi|50
sweet-milk|Sữa tươi có đường (180ml)|Sữa|180|140|5.4|17|5.8|7300|hộp|180
skim-milk|Sữa tách béo|Sữa|100|35|3.4|5|0.1|4000|ly|200
soy-milk|Sữa đậu nành không đường|Sữa|100|38|3.3|2|1.9|3000|ly|200
yogurt|Sữa chua có đường|Sữa|100|98|3.5|15|2.7|7000|hộp|100
yogurt-plain|Sữa chua không đường|Sữa|100|63|3.8|5|3.3|7000|hộp|100
greek-yogurt|Sữa chua Hy Lạp|Sữa|100|97|9|3.9|5|18000|hộp|100
cheese|Phô mai lát|Sữa|20|62|3.6|1|4.8|5000|lát|20
peanut|Đậu phộng rang|Hạt và béo|100|585|24|21.5|49.7|8000|muỗng|15
peanut-butter|Bơ đậu phộng|Hạt và béo|100|588|25|20|50|18000|muỗng|16
almond|Hạnh nhân|Hạt và béo|100|579|21|21.6|49.9|28000|hạt|1.2
cashew|Hạt điều|Hạt và béo|100|553|18|30|44|28000|hạt|1.6
walnut|Óc chó|Hạt và béo|100|654|15|14|65|35000||
chia|Hạt chia|Hạt và béo|100|486|16.5|42|30.7|25000|muỗng|12
olive-oil|Dầu ô liu|Hạt và béo|100|884|0|0|100|22000|muỗng|14
cooking-oil|Dầu ăn|Hạt và béo|100|884|0|0|100|5000|muỗng|14
butter|Bơ lạt|Hạt và béo|100|717|0.9|0.1|81|25000|muỗng|14
whey-concentrate|Whey concentrate|Bổ sung|30|120|24|3|1.5|20000|serving|30
casein|Casein|Bổ sung|33|120|24|4|1|30000|serving|33
mass|Mass gainer|Bổ sung|100|380|20|70|2.5|25000|serving|150
protein-bar|Protein bar|Bổ sung|60|210|20|22|7|45000|thanh|60
honey|Mật ong|Đồ uống và khác|100|304|0.3|82|0|20000|muỗng|20
sugar|Đường|Đồ uống và khác|100|387|0|100|0|2500|muỗng|12
dark-choc|Socola đen|Đồ uống và khác|100|598|7.8|46|43|40000|miếng|10
black-coffee|Cà phê đen không đường|Đồ uống và khác|100|2|0.1|0|0|8000|ly|200
milk-coffee|Cà phê sữa đá|Đồ uống và khác|200|150|3|25|4|25000|ly|200
milk-tea|Trà sữa trân châu|Đồ uống và khác|500|450|4|80|13|45000|ly|500
coconut-water|Nước dừa|Đồ uống và khác|100|19|0.7|3.7|0.2|5000|quả|300
orange-juice|Nước cam|Đồ uống và khác|100|45|0.7|10.4|0.2|8000|ly|200
sugarcane|Nước mía|Đồ uống và khác|100|65|0|16|0|3500|ly|300
coke|Nước ngọt có ga|Đồ uống và khác|330|139|0|35|0|10000|lon|330
beer|Bia|Đồ uống và khác|330|142|1.6|12|0|15000|lon|330
`;

export const foodCatalog: Food[] = rows(FOODS).map(
  ([id, name, category, gram, kcal, p, c, f, price, unit, unitGram]) => ({
    id,
    name,
    category,
    gram: Number(gram),
    kcal: Number(kcal),
    p: Number(p),
    c: Number(c),
    f: Number(f),
    price: Number(price),
    unit,
    unitGram: Number(unitGram),
  }),
);

// id | các tên gọi khác, cách nhau bằng dấu phẩy. Tên gọi trùng hẳn câu gõ
// đứng trên cả món hay dùng, nên chỉ thêm chữ chung chung ("gà") khi thứ tự trong kho cho ra món lạ.
const ALIASES = `
eggs|Trứng luộc, Trứng lòng đào
fried-egg|Trứng chiên, Trứng rán, Trứng ốp
chicken-thigh|Gà, Thịt gà, Gà luộc, Đùi gà
fried-chicken|Gà chiên
beef-lean|Bò
pork-belly|Ba rọi, Thịt ba rọi, Ba chỉ
cha-lua|Giò lụa, Giò
tofu|Đậu, Đậu phụ luộc
fried-tofu|Đậu rán, Đậu chiên, Đậu phụ chiên
corn|Bắp, Bắp luộc, Bắp ngô
cassava|Khoai mì
instant-noodle|Mì, Mì ăn liền
baguette|Bánh mì, Bánh mì đặc ruột
xoi-man|Xôi gà, Xôi thịt
nem-ran|Nem
thit-kho|Thịt kho tàu, Thịt kho hột vịt
ca-kho|Cá kho tộ
com-ga|Cơm gà xối mỡ
chao|Cháo, Cháo gà
morning-glory|Rau, Rau luộc
yogurt|Yaourt
peanut|Lạc
pineapple|Thơm, Khóm
banh-mi-trung|Bánh mì ốp la
cooking-oil|Dầu
milk-coffee|Bạc xỉu
coke|Coca, Pepsi, Nước ngọt
`;

export const foodAliases: Record<string, string[]> = Object.fromEntries(
  rows(ALIASES).map(([id, names]) => [id, names.split(',').map((x) => x.trim())]),
);

// các id | đơn vị và số gram ước tính, ngoài đơn vị chính của món ở bảng trên.
const PORTIONS = `
rice brown-rice|đĩa 250, tô 300, phần 200, muỗng 20, nắm 100
sticky-rice|bát 150, đĩa 200, phần 200, nắm 100
bun|đĩa 200, tô 250, phần 200
pho-noodle|bát 180, tô 200
pasta|đĩa 250, phần 250, bát 180
oats granola|bát 40, cốc 80, nắm 25
bread wholemeal|miếng 28
chicken chicken-cooked|lát 20, cái 180
chicken-thigh|cái 100, miếng 50, lát 20, con 700
fried-chicken|cái 120, con 700
thit-kho|miếng 40, bát 200
ca-kho|miếng 80, khúc 100, con 100
bo-luc-lac|miếng 20
beef-lean beef-cooked beef-shank|miếng 25, lát 15
pork pork-cooked pork-belly duck|miếng 25, lát 15
pork-rib|miếng 40, cái 40
cha-lua|miếng 25, khoanh 40
salmon mackerel basa tilapia|miếng 120, khúc 120, lát 100
shrimp|con 12
squid|con 80
crab|con 100
tofu|miếng 30
fried-tofu|miếng 25
morning-glory cabbage spinach lettuce green-bean bean-sprout broccoli pumpkin|đĩa 150, bát 100
sweet-potato potato taro cassava|miếng 50
grape|chùm 150
strawberry|hộp 250
mango apple orange pineapple dragon-fruit avocado guava|miếng 40
watermelon papaya|đĩa 250
peanut|nắm 30, đĩa 50
almond cashew walnut|nắm 30
milk sweet-milk|ly 180, bịch 220
skim-milk soy-milk|bịch 220
coke|chai 390, ly 250
beer|ly 330, chai 330
`;

/** Gram của các đơn vị phụ theo từng món. Đơn vị không có ở đây thì tính như đơn vị chính. */
export const foodPortions: Record<string, [unit: string, grams: number][]> = {};
for (const [ids, portions] of rows(PORTIONS))
  for (const id of ids.split(' '))
    foodPortions[id] = portions.split(',').map((x) => {
      const [unit, grams] = x.trim().split(' ');
      return [unit, Number(grams)];
    });
