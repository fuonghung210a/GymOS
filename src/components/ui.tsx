import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: IconName;
  variant?: 'primary' | 'ghost' | 'danger';
  small?: boolean;
}

export function Button({ icon, variant, small, children, ...rest }: ButtonProps) {
  const className = ['btn', small && 'sm', variant].filter(Boolean).join(' ');
  return (
    <button type="button" className={className} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

/** Nút chỉ có icon cho thao tác phụ trên từng hàng. */
export const IconButton = ({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) => (
  <button
    type="button"
    className="icon-button"
    aria-label={label}
    title={label}
    disabled={disabled}
    onClick={onClick}
  >
    <Icon name={icon} />
  </button>
);

interface RowActionProps {
  onClick: () => void;
  /** Tên mục, để trình đọc màn hình phân biệt các hàng. */
  of?: string;
}
export const EditButton = ({ onClick, of = '' }: RowActionProps) => (
  <IconButton icon="edit" label={`Sửa ${of}`.trim()} onClick={onClick} />
);
export const DeleteButton = ({ onClick, of = '' }: RowActionProps) => (
  <IconButton icon="trash" label={`Xoá ${of}`.trim()} onClick={onClick} />
);
export const HideButton = ({ onClick, of = '' }: RowActionProps) => (
  <IconButton icon="hide" label={`Ẩn ${of}`.trim()} onClick={onClick} />
);

export const RestoreButton = ({ onClick }: { onClick: () => void }) => (
  <Button small onClick={onClick}>
    Hiện lại
  </Button>
);

interface HeadingProps {
  title: string;
  sub?: string;
  action?: ReactNode;
}

export const PageHeader = ({ title, sub, action }: HeadingProps) => (
  <div className="header">
    <div>
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </div>
    {action && <div className="actions">{action}</div>}
  </div>
);

export const CardHead = ({ title, sub, action }: HeadingProps) => (
  <div className="card-head">
    <div>
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
    </div>
    {action}
  </div>
);

/** Một mục của trang: tiêu đề, đường kẻ và nội dung. `panel` thêm nền, dành cho chỗ nhập liệu. */
export const Card = ({
  title,
  sub,
  action,
  panel,
  children,
}: HeadingProps & { panel?: boolean; children: ReactNode }) => (
  <section className={panel ? 'card panel' : 'card'}>
    <CardHead title={title} sub={sub} action={action} />
    {children}
  </section>
);

interface StatProps {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: string;
}

/** Một ô số trong hàng `.stats`. */
export const Stat = ({ label, value, unit, hint }: StatProps) => (
  <div className="stat">
    <span>{label}</span>
    <strong>
      {value} {unit && <small>{unit}</small>}
    </strong>
    {hint && <small>{hint}</small>}
  </div>
);

export function ProgressBar({
  value,
  goal,
  color,
}: {
  value: number;
  goal: number;
  color?: string;
}) {
  const percent = goal ? Math.min(100, Math.max(0, (value / goal) * 100)) : 0;
  return (
    <div className="mini-progress">
      <div style={{ width: `${percent}%`, background: color }} />
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="empty">{children}</div>
);

export function Tabs<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Trên điện thoại dãy nút có thể dài hơn màn hình: cuộn tới nút đang chọn.
    const box = ref.current;
    const active = box?.querySelector<HTMLElement>('.active');
    if (box && active)
      box.scrollLeft = active.offsetLeft - (box.clientWidth - active.offsetWidth) / 2;
  }, [value]);
  return (
    <div ref={ref} className="tabs" role="group" aria-label={label}>
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          className={value === id ? 'active' : ''}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
