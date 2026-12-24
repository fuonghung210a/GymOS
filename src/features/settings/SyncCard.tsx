import { useState } from 'react';
import { Field, FormModal } from '@/components/form';
import { Button, Card } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { signIn, signOut, syncNow, useSync } from '@/store/sync';
import { closeModal, openModal, toast } from '@/store/ui';

function SignInForm() {
  const [busy, setBusy] = useState(false);
  const submit = async (email: string, password: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await signIn(email, password);
      closeModal();
      toast('Đã đăng nhập');
    } catch (error) {
      const wrong = (error as { code?: string }).code === 'invalid_credentials';
      toast(wrong ? 'Sai email hoặc mật khẩu' : 'Không đăng nhập được, hãy thử lại');
    } finally {
      setBusy(false);
    }
  };
  return (
    <FormModal
      title="Đăng nhập"
      submitLabel={busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
      onSubmit={(v) => void submit(v.email, v.password)}
    >
      <Field label="Email" name="email" type="email" autoComplete="username" />
      <Field label="Mật khẩu" name="password" type="password" autoComplete="current-password" />
    </FormModal>
  );
}

const STATUS = {
  idle: 'Chưa đồng bộ',
  syncing: 'Đang đồng bộ…',
  synced: 'Đã đồng bộ',
  offline: 'Mất mạng, sẽ tự đồng bộ sau',
  error: 'Lỗi đồng bộ, hãy thử lại',
};

export function SyncCard() {
  const { email, status } = useSync();
  if (!supabase) return null;

  const leave = () =>
    signOut().then(
      () => toast('Đã đăng xuất'),
      () => toast('Không đăng xuất được, hãy thử lại'),
    );

  return (
    <Card
      title="Đồng bộ nhiều thiết bị"
      sub={email ?? 'Đăng nhập để lưu dữ liệu lên server'}
      action={
        email && <span className={status === 'synced' ? 'pos' : 'muted'}>{STATUS[status]}</span>
      }
    >
      <div className="actions">
        {email ? (
          <>
            <Button variant="primary" onClick={() => void syncNow()}>
              Đồng bộ ngay
            </Button>
            <Button variant="ghost" onClick={() => void leave()}>
              Đăng xuất
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={() => openModal(<SignInForm />)}>
            Đăng nhập
          </Button>
        )}
      </div>
    </Card>
  );
}
