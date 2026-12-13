import React, { useRef } from 'react';
import { Calendar } from 'lucide-react';
import { formatDateDdMmYyyy } from '../utils/dateFormat';

export type DayMonthYearDateInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type'
>;

/**
 * Renders dates strictly in day-month-year (DD-MM-YYYY) format regardless of browser locale,
 * while preserving underlying ISO YYYY-MM-DD value/onChange/min/max semantics and native picker support.
 */
export const DayMonthYearDateInput: React.FC<DayMonthYearDateInputProps> = ({
  value,
  className = '',
  disabled,
  onClick,
  ...rest
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rawValue = value === undefined || value === null ? '' : String(value);
  const formattedDisplay = rawValue ? formatDateDdMmYyyy(rawValue) : 'dd-mm-yyyy';
  const isBlockWidth = /\bw-full\b|\bflex-1\b|\bblock\b/.test(className);

  const handleInputClick = (e: React.MouseEvent<HTMLInputElement>) => {
    if (!disabled) {
      const el = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
      if (typeof el.showPicker === 'function') {
        try {
          el.showPicker();
        } catch {
          // Ignore cross-origin iframe picker restriction; native input click still activates
        }
      }
    }
    if (onClick) {
      onClick(e);
    }
  };

  return (
    <div
      className={`relative ${isBlockWidth ? 'flex' : 'inline-flex'} items-center justify-between gap-2 select-none focus-within:ring-2 focus-within:ring-amber-400/60 ${
        disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`}
    >
      <span
        className={`font-mono tabular-nums whitespace-nowrap truncate ${
          rawValue ? '' : 'opacity-60'
        }`}
      >
        {formattedDisplay}
      </span>
      <Calendar className="w-3.5 h-3.5 opacity-65 shrink-0 pointer-events-none" />
      <input
        {...rest}
        ref={inputRef}
        type="date"
        value={value}
        disabled={disabled}
        onClick={handleInputClick}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed z-10"
      />
    </div>
  );
};
