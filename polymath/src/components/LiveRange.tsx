import React from 'react';

interface LiveRangeProps {
  id?: string;
  ariaLabel?: string;
  testId?: string;
  label?: string;
  valueText?: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (val: number) => void;
  className?: string;
}

export const LiveRange: React.FC<LiveRangeProps> = ({
  id,
  ariaLabel,
  testId,
  label,
  valueText,
  min,
  max,
  step = 1,
  value,
  onChange,
  className = '',
}) => {
  const span = Math.max(1e-9, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100));

  return (
    <div className={`space-y-1 ${className}`}>
      {(label || valueText) && (
        <div className="flex items-center justify-between text-[11px]">
          {label && (
            <span style={{ color: 'var(--pm-muted)' }}>{label}</span>
          )}
          {valueText && (
            <span
              className="font-mono tabular-nums font-medium"
              style={{ color: 'var(--pm-text)' }}
            >
              {valueText}
            </span>
          )}
        </div>
      )}
      <input
        id={id}
        data-testid={testId}
        aria-label={ariaLabel || label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.max(min, Math.min(max, value))}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--fill': `${pct}%` } as React.CSSProperties}
        className="w-full pm-range"
      />
    </div>
  );
};
