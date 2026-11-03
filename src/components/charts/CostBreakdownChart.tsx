'use client';

import React from 'react';
import { formatBRL, formatPercent } from '../../lib/format';

export interface CostCategory {
  label: string;
  amount: number;
}

interface CostBreakdownChartProps {
  categories?: CostCategory[];
  /** Rows shown before the rest is folded into "Outros". */
  limit?: number;
}

/**
 * Ranked list of cost categories with thin share bars. The largest category
 * carries the accent; the rest sit in neutral steps.
 */
export const CostBreakdownChart: React.FC<CostBreakdownChartProps> = ({
  categories = [],
  limit = 5,
}) => {
  const sorted = [...categories].filter((c) => c.amount > 0).sort((a, b) => b.amount - a.amount);
  const total = sorted.reduce((sum, c) => sum + c.amount, 0);

  if (sorted.length === 0 || total === 0) {
    return (
      <p
        style={{
          color: 'var(--text-tertiary)',
          fontSize: 'var(--text-sm)',
          textAlign: 'center',
          padding: 'var(--space-6)',
        }}
      >
        Nenhuma despesa lançada na safra
      </p>
    );
  }

  const rows =
    sorted.length > limit
      ? [
          ...sorted.slice(0, limit - 1),
          {
            label: 'Outros',
            amount: sorted.slice(limit - 1).reduce((sum, c) => sum + c.amount, 0),
          },
        ]
      : sorted;

  return (
    <div className="flex-col" style={{ gap: 'var(--space-4)' }}>
      <div>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
          Total lançado
        </div>
        <div className="mono" style={{ fontSize: 'var(--text-xl)', fontWeight: 500 }}>
          {formatBRL(total)}
        </div>
      </div>

      <ul className="flex-col" style={{ gap: 'var(--space-3)', listStyle: 'none' }}>
        {rows.map((cat, idx) => {
          const share = (cat.amount / total) * 100;
          return (
            <li key={cat.label}>
              <div
                className="flex-between"
                style={{ fontSize: 'var(--text-sm)', gap: 'var(--space-3)' }}
              >
                <span className="truncate-1">{cat.label}</span>
                <span className="mono" style={{ color: 'var(--text-secondary)', flexShrink: 0 }}>
                  {formatPercent(share, 0)}
                </span>
              </div>
              <div
                title={formatBRL(cat.amount)}
                style={{
                  marginTop: 'var(--space-1)',
                  height: '4px',
                  borderRadius: '2px',
                  background: 'var(--bg-surface-3)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${share}%`,
                    height: '100%',
                    borderRadius: '2px',
                    background:
                      idx === 0 ? 'var(--color-primary-600)' : 'var(--color-secondary-400)',
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
