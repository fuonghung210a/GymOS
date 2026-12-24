import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, Card } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { fmt } from '@/lib/format';
import { nutrientsOf } from '@/lib/stats';
import {
  aiErrorText,
  askCoach,
  requestAdvice,
  requestMealIdeas,
  testAi,
  useAi,
  type AdviceTopic,
} from '@/store/ai';
import { useData } from '@/store/data';
import { useSync } from '@/store/sync';
import { openModal, setUi, toast, useUi } from '@/store/ui';
import { MealForm } from '@/features/nutrition/forms';
import { ChatLogCard } from './ChatLogCard';

const timeLabel = (at: number) =>
  new Date(at).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

const showError = (error: unknown) => toast(aiErrorText(error));

/** Khung chung: chưa đăng nhập thì chỉ đường, đăng nhập rồi thì có nút hỏi AI. */
function AiCard({
  title,
  sub,
  action,
  children,
}: {
  title: string;
  sub: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const email = useSync((s) => s.email);
  if (!supabase) return null;
  return (
    <Card title={title} sub={sub} action={email && action}>
      <div className="ai-body">
        {email ? (
          children
        ) : (
          <p className="muted">
            <a href="#/settings">Đăng nhập ở Cài đặt</a> để dùng AI.
          </p>
        )}
      </div>
    </Card>
  );
}

const Waiting = () => (
  <p className="muted" role="status">
    AI đang đọc dữ liệu, thường mất vài giây…
  </p>
);

const RunButton = ({
  busy,
  again,
  onClick,
}: {
  busy?: boolean;
  again: boolean;
  onClick: () => void;
}) => (
  <Button small icon="bot" disabled={busy} onClick={onClick}>
    {busy ? 'Đang hỏi…' : again ? 'Hỏi lại' : 'Hỏi AI'}
  </Button>
);

interface AdviceCardProps {
  topic: AdviceTopic;
  title: string;
  /** Mô tả điều AI sẽ làm, hiện khi chưa có kết quả. */
  intro: string;
  scope: string;
  days?: number;
}

export function AdviceCard({ topic, title, intro, scope, days }: AdviceCardProps) {
  const saved = useAi((s) => s.advice[topic]);
  const busy = useAi((s) => s.busy[topic]);
  return (
    <AiCard
      title={title}
      sub={saved ? `Dữ liệu ${saved.scope}, hỏi lúc ${timeLabel(saved.at)}` : `Dữ liệu ${scope}`}
      action={
        <RunButton
          busy={busy}
          again={Boolean(saved)}
          onClick={() => requestAdvice(topic, scope, days).catch(showError)}
        />
      }
    >
      {busy && <Waiting />}
      {!busy && !saved && <p className="muted">{intro}</p>}
      {!busy && saved && (
        <>
          <p className="ai-summary">{saved.value.summary}</p>
          <dl>
            {saved.value.points.map((x, i) => (
              <div key={i}>
                <dt>{x.title}</dt>
                <dd>{x.detail}</dd>
              </div>
            ))}
          </dl>
          {saved.value.actions.length > 0 && (
            <>
              <h3 className="section-title">Nên làm</h3>
              <ul>
                {saved.value.actions.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </>
          )}
          <p className="footnote">AI có thể sai, chỉ nên dùng để tham khảo.</p>
        </>
      )}
    </AiCard>
  );
}

export function MealIdeasCard({ date }: { date: string }) {
  const saved = useAi((s) => (s.meals?.scope === date ? s.meals : null));
  const busy = useAi((s) => s.busy.meals);
  const foods = useData((d) => d.foods);
  return (
    <AiCard
      title="AI gợi ý bữa tiếp theo"
      sub={saved ? `Hỏi lúc ${timeLabel(saved.at)}` : 'Dựa trên phần còn thiếu trong ngày'}
      action={
        <RunButton
          busy={busy}
          again={Boolean(saved)}
          onClick={() => requestMealIdeas(date).catch(showError)}
        />
      }
    >
      {busy && <Waiting />}
      {!busy && !saved && (
        <p className="muted">Chọn món trong kho của bạn để bù phần đạm và calo còn thiếu.</p>
      )}
      {!busy &&
        saved?.value.map((idea, i) => {
          const total = nutrientsOf(idea.items, foods);
          return (
            <div className="row-item" key={i}>
              <div className="grow">
                <b>{idea.title}</b>
                <small>
                  {fmt(total.kcal)} kcal · {fmt(total.p, 1)}g đạm. {idea.reason}
                </small>
              </div>
              <Button
                small
                icon="plus"
                onClick={() => openModal(<MealForm date={date} items={idea.items} />)}
              >
                Ghi
              </Button>
            </div>
          );
        })}
    </AiCard>
  );
}

const EXAMPLES = ['Hôm nay mình nên tập gì?', 'Tuần này mình ăn đủ đạm chưa?'];

export const ClearChat = () => {
  const some = useAi((s) => s.chat.length > 0);
  return (
    some && (
      <Button small variant="ghost" onClick={() => useAi.setState({ chat: [] })}>
        Xoá hội thoại
      </Button>
    )
  );
};

/** Hội thoại và ô hỏi, dùng chung cho thẻ ở trang Nhận xét và khung chat nổi. */
export function CoachChat() {
  const chat = useAi((s) => s.chat);
  const asking = useAi((s) => s.asking);
  const busy = useAi((s) => s.busy.chat);
  const question = useUi((s) => s.chatText);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Chỉ khung chat nổi có vùng cuộn riêng; ở trang Nhận xét dòng này không làm gì.
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [chat.length, asking]);

  const send = async (value: string) => {
    const text = value.trim();
    if (!text || busy) return;
    setUi({ chatText: '' });
    try {
      await askCoach(text);
    } catch (error) {
      // Trả lại câu hỏi để gửi lại, trừ khi đã gõ câu khác.
      if (!useUi.getState().chatText) setUi({ chatText: text });
      showError(error);
    }
  };
  return (
    <>
      <div className="ai-chat" aria-live="polite" ref={listRef}>
        {chat.map((x, i) => (
          <div key={x.id ?? i}>
            <b>{x.question}</b>
            <p>{x.answer}</p>
            <ChatLogCard turn={x} />
          </div>
        ))}
        {busy && (
          <div>
            <b>{asking}</b>
            <Waiting />
          </div>
        )}
        {!chat.length && !busy && (
          <div className="combo-chips">
            {EXAMPLES.map((x) => (
              <Button small key={x} onClick={() => void send(x)}>
                {x}
              </Button>
            ))}
          </div>
        )}
      </div>
      <form
        className="ai-ask"
        onSubmit={(e) => {
          e.preventDefault();
          void send(question);
        }}
      >
        <input
          aria-label="Hỏi AI hoặc kể để ghi nhật ký"
          placeholder="Hỏi, hoặc kể: trưa ăn phở bò"
          autoComplete="off"
          enterKeyHint="send"
          maxLength={500}
          value={question}
          onChange={(e) => setUi({ chatText: e.target.value })}
        />
        <Button variant="primary" type="submit" disabled={busy || !question.trim()}>
          Gửi
        </Button>
      </form>
    </>
  );
}

export const CoachCard = () => (
  <AiCard title="Hỏi AI" sub="Dựa trên nhật ký 14 ngày gần nhất" action={<ClearChat />}>
    <CoachChat />
  </AiCard>
);

export function AiSettingsCard() {
  const [busy, setBusy] = useState(false);
  const test = async () => {
    setBusy(true);
    try {
      await testAi();
      toast('AI đã sẵn sàng');
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AiCard title="Trợ lý AI" sub="Chỉ chạy khi bạn bấm hỏi">
      <Button icon="bot" disabled={busy} onClick={() => void test()}>
        {busy ? 'Đang kiểm tra…' : 'Kiểm tra kết nối'}
      </Button>
      <p className="footnote">
        Khi hỏi, app gửi phần nhật ký liên quan (tập, ghi chú, ăn, cân nặng, số đo, InBody, giấc
        ngủ, nhịp tim, supplement), tên các món trong kho hoặc ảnh bạn chọn tới nhà cung cấp AI bạn
        đã chọn. Tên và email không được gửi kèm, trừ khi chính ảnh bạn chọn có in tên.
      </p>
    </AiCard>
  );
}
