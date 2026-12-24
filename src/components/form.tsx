import {
  useEffect,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { closeModal } from '@/store/ui';
import { levelOf, type Level } from '@/data/constants';
import { parseNum } from '@/lib/format';
import { Icon } from './Icon';
import { Button, IconButton } from './ui';

export type FormValues = Record<string, string>;

interface ModalProps {
  title: string;
  children: ReactNode;
  wide?: boolean;
  /** Nội dung tự đặt con trỏ, ví dụ ô Ghi nhanh. */
  ownFocus?: boolean;
}

/** Hộp thoại giữa màn hình trên máy tính, bảng trượt từ dưới lên trên điện thoại. */
export function Modal({ title, children, wide, ownFocus }: ModalProps) {
  const sheetRef = useRef<HTMLElement>(null);

  useEffect(() => {
    // Màn hình cảm ứng: không tự mở bàn phím che mất form.
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const sheet = sheetRef.current;
    if (!ownFocus)
      (touch
        ? sheet
        : sheet?.querySelector<HTMLElement>('form :is(input,select,textarea)')
      )?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeModal();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [ownFocus]);

  return (
    <div className="modal-shade" onClick={(e) => e.target === e.currentTarget && closeModal()}>
      <section
        ref={sheetRef}
        tabIndex={-1}
        className={wide ? 'modal-card wide' : 'modal-card'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-top">
          <h2>{title}</h2>
          <IconButton icon="x" label="Đóng" onClick={closeModal} />
        </div>
        {children}
      </section>
    </div>
  );
}

interface FormModalProps {
  title: string;
  children: ReactNode;
  onSubmit: (values: FormValues, form: HTMLFormElement) => void;
  submitLabel?: string;
  wide?: boolean;
  ownFocus?: boolean;
}

export const FormModal = ({
  title,
  children,
  onSubmit,
  submitLabel = 'Lưu',
  wide,
  ownFocus,
}: FormModalProps) => (
  <Modal title={title} wide={wide} ownFocus={ownFocus}>
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        onSubmit(Object.fromEntries(new FormData(form)) as FormValues, form);
      }}
    >
      {children}
      <div className="modal-footer">
        <Button variant="ghost" onClick={closeModal}>
          Huỷ
        </Button>
        <Button variant="primary" type="submit">
          {submitLabel}
        </Button>
      </div>
    </form>
  </Modal>
);

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  /** Chú thích nhỏ cạnh nhãn. */
  note?: string;
  name: string;
}

export const Field = ({ label, note, name, ...rest }: FieldProps) => (
  <div className="field">
    <label htmlFor={`f_${name}`}>
      {label}
      {note && <small>{note}</small>}
    </label>
    <input id={`f_${name}`} name={name} required {...rest} />
  </div>
);

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  name: string;
}

export const TextArea = ({ label, name, ...rest }: TextAreaProps) => (
  <div className="field">
    <label htmlFor={`f_${name}`}>{label}</label>
    <textarea id={`f_${name}`} name={name} rows={3} {...rest} />
  </div>
);

/** Ô nhập số; mặc định không âm, bước 0.1. Chạm vào là bôi đen để gõ đè luôn. */
export const NumberField = (props: FieldProps) => (
  <Field
    type="number"
    inputMode="decimal"
    min="0"
    step="0.1"
    onFocus={(e) => e.target.select()}
    {...props}
  />
);

const show = (value: number | undefined) =>
  value === undefined ? '' : String(value).replace('.', ',');

interface NumberInputProps {
  label: string;
  value: number | undefined;
  onChange: (value: number) => void;
  className?: string;
  placeholder?: string;
  whole?: boolean;
}

/** Ô số gõ tự do, nhận cả dấu phẩy; ghi lại khi rời ô hoặc bấm Enter. */
export const NumberInput = ({
  label,
  value,
  onChange,
  className,
  placeholder,
  whole,
}: NumberInputProps) => (
  <input
    // Dựng lại khi giá trị đã lưu thay đổi.
    key={value}
    aria-label={label}
    className={className}
    type="text"
    autoComplete="off"
    inputMode={whole ? 'numeric' : 'decimal'}
    enterKeyHint="done"
    placeholder={placeholder}
    defaultValue={show(value)}
    onFocus={(e) => e.target.select()}
    onKeyDown={(e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      e.currentTarget.blur();
    }}
    onBlur={(e) => {
      const next = parseNum(e.target.value);
      e.target.value = show(value);
      if (next !== null && next !== value) onChange(next);
    }}
  />
);

interface StepperProps {
  label: string;
  value: number | undefined;
  onChange: (value: number) => void;
  step: number;
  min: number;
  max: number;
  /** Điểm xuất phát khi chưa có số, ví dụ cân nặng lần trước. */
  fallback?: number;
  hint?: ReactNode;
}

/** Số lớn với nút − và +, bấm được bằng ngón cái. */
export function Stepper({
  label,
  value,
  onChange,
  step,
  min,
  max,
  fallback = min,
  hint,
}: StepperProps) {
  const set = (next: number) =>
    onChange(Math.min(max, Math.max(min, Math.round(next * 100) / 100)));
  const current = value ?? fallback;
  return (
    <div className="stepper">
      <div className="stepper-label">
        <span>{label}</span>
        {hint}
      </div>
      <div className="stepper-control">
        <button
          type="button"
          aria-label={`Giảm ${label}`}
          disabled={value !== undefined && value <= min}
          onClick={() => set(current - step)}
        >
          <Icon name="minus" />
        </button>
        <NumberInput
          label={label}
          value={value}
          placeholder={show(fallback)}
          whole={Number.isInteger(step)}
          onChange={set}
        />
        <button
          type="button"
          aria-label={`Tăng ${label}`}
          disabled={value !== undefined && value >= max}
          onClick={() => set(current + step)}
        >
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}

interface ScaleProps {
  label: string;
  value: number | undefined;
  max: number;
  onChange: (value: number) => void;
  /** Tên từng khoảng điểm, luôn hiện dưới các số để biết chọn số nào. */
  levels?: Level[];
  /** Giải thích ý nghĩa: của số đang chọn, hoặc cách chấm khi chưa chọn. */
  hint: string;
}

/** Thang điểm chọn bằng một chạm. */
export function Scale({ label, value, max, onChange, levels, hint }: ScaleProps) {
  const level = levels && value !== undefined ? levelOf(levels, value) : undefined;
  return (
    <div className="scale" role="group" aria-label={label}>
      <div className="stepper-label">
        <span>{label}</span>
      </div>
      <div className="scale-steps">
        {Array.from({ length: max + 1 }, (_, i) => (
          <button
            key={i}
            type="button"
            aria-label={[label, i, levels && levelOf(levels, i).name]
              .filter((x) => x !== undefined)
              .join(' ')}
            aria-pressed={value === i}
            onClick={() => onChange(i)}
          >
            {i}
          </button>
        ))}
      </div>
      {levels && (
        <div className="scale-levels" aria-hidden="true">
          {levels.map((x, i) => (
            <span
              key={x.name}
              className={x === level ? 'active' : ''}
              style={{ flexGrow: x.upTo - (levels[i - 1]?.upTo ?? -1) }}
            >
              {x.name}
            </span>
          ))}
        </div>
      )}
      <p className="scale-hint">
        {level ? (
          <>
            <b>{level.name}:</b> {level.detail}
          </>
        ) : (
          hint
        )}
      </p>
    </div>
  );
}

interface SelectFieldProps {
  label: string;
  name: string;
  options: [value: string, label: string][];
  defaultValue?: string;
  onChange?: (value: string) => void;
}

export const SelectField = ({ label, name, options, defaultValue, onChange }: SelectFieldProps) => (
  <div className="field">
    <label htmlFor={`f_${name}`}>{label}</label>
    <select
      id={`f_${name}`}
      name={name}
      defaultValue={defaultValue}
      onChange={(e) => onChange?.(e.target.value)}
    >
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
  </div>
);

export const sameLabel = (values: string[]) => values.map((v): [string, string] => [v, v]);
