import { Modal } from '@/components/form';
import { Icon } from '@/components/Icon';
import { supabase } from '@/lib/supabase';
import { useSync } from '@/store/sync';
import { closeModal, openModal } from '@/store/ui';
import { ClearChat, CoachChat } from './AiCards';

function ChatPanel() {
  const email = useSync((s) => s.email);
  return (
    <Modal title="Hỏi AI">
      {email ? (
        <div className="chat-panel">
          <div className="chat-note">
            <small className="muted">Dựa trên nhật ký 14 ngày gần nhất. AI có thể sai.</small>
            <ClearChat />
          </div>
          <CoachChat />
        </div>
      ) : (
        <p className="chat-signin muted">
          <a href="#/settings" onClick={closeModal}>
            Đăng nhập ở Cài đặt
          </a>{' '}
          để dùng AI.
        </p>
      )}
    </Modal>
  );
}

/** Nút nổi ở góc phải mọi trang, mở cùng hội thoại với thẻ Hỏi AI ở trang Nhận xét. */
export const ChatButton = () =>
  supabase && (
    <button
      type="button"
      className="chat-button"
      aria-label="Hỏi AI"
      title="Hỏi AI"
      aria-haspopup="dialog"
      onClick={() => openModal(<ChatPanel />)}
    >
      <Icon name="chat" />
    </button>
  );
