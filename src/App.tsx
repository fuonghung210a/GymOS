import { Fragment, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import { ChatButton } from '@/features/ai/ChatButton';
import { openQuickLog } from '@/features/log/QuickLog';
import { StartWorkoutForm } from '@/features/training/forms';
import { RestBar } from '@/features/training/RestTimer';
import { isOn, routes, SECTIONS } from '@/routes';
import { downloadBackup } from '@/lib/backup';
import { isFinished, useData, useSaved } from '@/store/data';
import { useSync } from '@/store/sync';
import { setTheme, useTheme } from '@/store/theme';
import { hideToast, openModal, useUi } from '@/store/ui';

function ThemeToggle() {
  const dark = useTheme((s) => s.resolved === 'dark');
  const label = dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={label}
      title={label}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  );
}

/** Bắt đầu buổi tập, hoặc quay lại buổi đang dở. */
function WorkoutButton({ onDone }: { onDone: () => void }) {
  const draft = useData((d) => d.draft);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  if (draft && pathname === '/training') return null;
  return (
    <Button
      variant="primary"
      icon="dumbbell"
      onClick={() => {
        if (draft) navigate('/training');
        else openModal(<StartWorkoutForm />);
        onDone();
      }}
    >
      {!draft ? 'Bắt đầu tập' : isFinished(draft) ? 'Tiếp tục sửa' : 'Tiếp tục tập'}
    </Button>
  );
}

function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const name = useData((d) => d.goals.name);
  const synced = useSync((s) => Boolean(s.email));
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <aside className={open ? 'side open' : 'side'}>
      <div className="brand">
        <span className="logo">
          <Icon name="dumbbell" />
        </span>
        GymOS
      </div>
      <div className="side-actions">
        <WorkoutButton onDone={onNavigate} />
        <Button icon="plus" onClick={openQuickLog} aria-keyshortcuts="/">
          Ghi nhanh <kbd>/</kbd>
        </Button>
      </div>
      {SECTIONS.map((section) => (
        <Fragment key={section}>
          <div className="nav-label">{section}</div>
          <nav className="nav" aria-label={section}>
            {routes
              .filter((r) => r.section === section)
              .map((r) => (
                <button
                  key={r.path}
                  type="button"
                  className={[isOn(r, pathname) && 'active', r.tab && 'in-tabbar']
                    .filter(Boolean)
                    .join(' ')}
                  aria-current={isOn(r, pathname) ? 'page' : undefined}
                  onClick={() => {
                    navigate(r.path);
                    onNavigate();
                  }}
                >
                  <Icon name={r.icon} />
                  {r.label}
                </button>
              ))}
          </nav>
        </Fragment>
      ))}
      <div className="profile">
        <div>
          <b>{name}</b>
          <small>{synced ? 'Đồng bộ với server' : 'Lưu trên thiết bị'}</small>
        </div>
        <ThemeToggle />
      </div>
    </aside>
  );
}

function TabBar({
  menuOpen,
  setMenuOpen,
}: {
  menuOpen: boolean;
  setMenuOpen: (v: boolean) => void;
}) {
  const hasDraft = useData((d) => Boolean(d.draft));
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const inMenu = !routes.some((r) => r.tab && r.path === pathname);
  const tabs = routes
    .filter((r) => r.tab)
    .map((r) => {
      const active = pathname === r.path;
      return (
        <button
          key={r.path}
          type="button"
          className={active && !menuOpen ? 'active' : ''}
          aria-current={active ? 'page' : undefined}
          onClick={() => {
            navigate(r.path);
            setMenuOpen(false);
          }}
        >
          <Icon name={r.icon} />
          {r.short ?? r.label}
          {r.path === '/training' && hasDraft && (
            <span className="tab-dot" role="img" aria-label="Có buổi tập đang diễn ra" />
          )}
        </button>
      );
    });
  return (
    <nav className="tabbar" aria-label="Điều hướng chính">
      {tabs.slice(0, 2)}
      <button
        type="button"
        className="tab-log"
        aria-label="Ghi nhanh"
        onClick={() => {
          setMenuOpen(false);
          openQuickLog();
        }}
      >
        <Icon name="plus" />
      </button>
      {tabs.slice(2)}
      <button
        type="button"
        className={menuOpen || inMenu ? 'active' : ''}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(!menuOpen)}
      >
        <Icon name={menuOpen ? 'x' : 'menu'} />
        Thêm
      </button>
    </nav>
  );
}

function Toast() {
  const message = useUi((s) => s.toast);
  const visible = useUi((s) => s.toastVisible);
  const undo = useUi((s) => s.toastUndo);
  return (
    <div className={visible ? 'toast show' : 'toast'}>
      <span role="status">{message}</span>
      {visible && undo && (
        <button
          type="button"
          onClick={() => {
            undo();
            hideToast();
          }}
        >
          Hoàn tác
        </button>
      )}
    </div>
  );
}

/** Bộ nhớ trình duyệt đầy: số mới ghi chỉ còn trong trang đang mở, nên phải báo rõ. */
function SaveWarning() {
  const ok = useSaved((s) => s.ok);
  const synced = useSync((s) => s.status === 'synced');
  if (ok) return null;
  return (
    <div className="banner save-warning" role="alert">
      <p>
        <b>Chưa lưu được vào máy này, bộ nhớ trình duyệt đã đầy.</b>{' '}
        {synced
          ? 'Thay đổi vẫn được đưa lên server. Hãy xuất dữ liệu để giữ thêm một bản.'
          : 'Đóng app lúc này sẽ mất phần vừa ghi. Hãy xuất dữ liệu ra tệp trước.'}
      </p>
      <Button small onClick={() => downloadBackup(useData.getState())}>
        Xuất dữ liệu JSON
      </Button>
    </div>
  );
}

export function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const modal = useUi((s) => s.modal);
  // Qua ngày mới thì vẽ lại mọi trang: các trang tự đọc today() lúc vẽ.
  useUi((s) => s.day);
  const { pathname } = useLocation();

  useEffect(() => {
    // Giữ ngoặc nhọn: scrollTo có thể trả về Promise, React sẽ tưởng là hàm dọn dẹp.
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    // Phím "/" mở Ghi nhanh từ mọi trang, trừ khi đang gõ hoặc đang mở hộp thoại.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || useUi.getState().modal) return;
      if ((e.target as HTMLElement).closest?.('input,select,textarea')) return;
      e.preventDefault();
      openQuickLog();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <div className="shell">
        <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />
        <div
          className={menuOpen ? 'mobile-overlay open' : 'mobile-overlay'}
          onClick={() => setMenuOpen(false)}
        />
        <main className="main">
          <SaveWarning />
          <Routes>
            {routes.map(({ path, nested, Page }) => (
              <Route key={path} path={nested ? `${path}/*` : path} element={<Page />} />
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      <RestBar />
      <ChatButton />
      <TabBar menuOpen={menuOpen} setMenuOpen={setMenuOpen} />
      {modal}
      <Toast />
    </>
  );
}
