import React from 'react';
import { Calendar } from 'lucide-react';
import { formatDateDdMmYyyy } from '../utils/dateFormat';

export type UkDateInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>;

/**
 * Standardised day-month-year (DD-MM-YYYY) date input wrapper.
 * Always displays DD-MM-YYYY on screen regardless of browser/OS locale while
 * preserving native calendar picker selection and YYYY-MM-DD state values.
 */
export const UkDateInput: React.FC<UkDateInputProps> = ({
  value,
  className = '',
  disabled,
  onClick,
  ...rest
}) => {
  const rawStr = value !== undefined && value !== null ? String(value).trim() : '';
  const displayLabel = rawStr ? formatDateDdMmYyyy(rawStr) : 'dd-mm-yyyy';
  const layoutClass = className.includes('w-full') ? 'flex' : 'inline-flex';

  return (
    <div
      className={`relative ${layoutClass} items-center justify-between gap-2 tabular-nums select-none ${
        disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`}
    >
      <span className={`whitespace-nowrap truncate ${rawStr ? '' : ' opacity-60'}`}>
        {displayLabel}
      </span>
      <Calendar className="w-3.5 h-3.5 shrink-0 opacity-65 pointer-events-none" />
      <input
        {...rest}
        type="date"
        value={value}
        disabled={disabled}
        onClick={(e) => {
          onClick?.(e);
          if (!disabled) {
            try {
              (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
            } catch {
              // Ignore if browser blocks programmatic showPicker
            }
          }
        }}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
      />
    </div>
  );
};
