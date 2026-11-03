import React from 'react';
import { calculateDateDifferenceDays, getTodayDateString } from '../../lib/dateUtils';
import { formatDate, formatNumber } from '../../lib/format';

interface SafraProgressProps {
  startDate: string;
  endDate: string;
}

/**
 * Where today falls inside the active safra: a hairline from plantio to
 * fechamento with a marker on today. Farm-Fin's one signature detail.
 */
export const SafraProgress: React.FC<SafraProgressProps> = ({ startDate, endDate }) => {
  const today = getTodayDateString();
  const totalDays = Math.max(calculateDateDifferenceDays(endDate, startDate), 1);
  const elapsed = calculateDateDifferenceDays(today, startDate);
  const clamped = Math.min(Math.max(elapsed, 0), totalDays);
  const pct = (clamped / totalDays) * 100;

  const status =
    elapsed < 0
      ? `Começa em ${formatNumber(-elapsed)} dias`
      : elapsed > totalDays
        ? 'Safra encerrada'
        : `Dia ${formatNumber(elapsed + 1)} de ${formatNumber(totalDays + 1)}`;

  return (
    <div
      className="mono"
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto minmax(120px, 1fr) auto',
        alignItems: 'center',
        gap: 'var(--space-3)',
        fontSize: 'var(--text-xs)',
        color: 'var(--text-tertiary)',
        maxWidth: '560px',
      }}
    >
      <span>{formatDate(startDate)}</span>
      <div
        role="progressbar"
        aria-label={`Andamento da safra: ${status}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        style={{ position: 'relative', height: '12px' }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: '50%',
            height: '1px',
            background: 'var(--hairline-strong)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 0,
            width: `${pct}%`,
            top: 'calc(50% - 1px)',
            height: '2px',
            borderRadius: '1px',
            background: 'var(--color-primary-600)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: `${pct}%`,
            top: '50%',
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            background: 'var(--bg-surface-1)',
            boxShadow: '0 0 0 2px var(--color-primary-600)',
            transform: 'translate(-50%, -50%)',
          }}
        />
      </div>
      <span>{formatDate(endDate)}</span>
      <span style={{ gridColumn: '1 / -1', color: 'var(--text-secondary)' }}>{status}</span>
    </div>
  );
};
