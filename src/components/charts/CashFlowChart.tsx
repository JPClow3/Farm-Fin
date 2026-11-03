'use client';

import React, { useState } from 'react';
import { formatBRL, formatBRLCompact } from '../../lib/format';

interface CashFlowMonthData {
  month: string;
  inflow: number;
  outflow: number;
  balance: number;
  isCurrent?: boolean;
  isProjected?: boolean;
}

interface CashFlowChartProps {
  data?: CashFlowMonthData[];
  scenario?: 'realista' | 'otimista' | 'pessimista' | 'personalizado';
  isPreCalculated?: boolean;
  height?: number;
}

/**
 * Mirrored monthly cash flow: entradas rise above the axis, saídas hang below.
 * Past months sit in neutral steps, the current month carries the accent and
 * projected months are hatched, so the eye lands on "now" and reads forward.
 */
export const CashFlowChart: React.FC<CashFlowChartProps> = ({
  data = [],
  scenario = 'realista',
  isPreCalculated = true,
  height = 280,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const multiplier = isPreCalculated
    ? 1.0
    : scenario === 'otimista'
      ? 1.15
      : scenario === 'pessimista'
        ? 0.85
        : 1.0;
  const outMultiplier = isPreCalculated ? 1.0 : scenario === 'pessimista' ? 1.08 : 1.0;

  const rows = data.map((d) => ({
    ...d,
    inflow: d.inflow * multiplier,
    outflow: d.outflow * outMultiplier,
    balance: d.balance * multiplier,
  }));

  if (rows.length === 0) {
    return (
      <div
        style={{
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-tertiary)',
          fontSize: 'var(--text-sm)',
          borderRadius: 'var(--radius-md)',
          background: 'var(--bg-surface-2)',
        }}
      >
        Sem movimentos no período
      </div>
    );
  }

  const maxIn = Math.max(...rows.map((d) => d.inflow), 1);
  const maxOut = Math.max(...rows.map((d) => d.outflow), 1);
  const scaleMax = Math.max(maxIn, maxOut);
  // Each half gets the same scale so heights compare honestly across the axis
  const half = (height - 24) / 2;

  const barColor = (row: (typeof rows)[number], kind: 'in' | 'out') => {
    if (row.isCurrent)
      return kind === 'in' ? 'var(--color-primary-600)' : 'var(--color-primary-300)';
    return kind === 'in' ? 'var(--color-secondary-500)' : 'var(--color-secondary-300)';
  };

  const hatch =
    'repeating-linear-gradient(135deg, transparent 0 3px, rgba(255, 255, 255, 0.55) 3px 5px)';

  return (
    <div style={{ width: '100%' }}>
      <div
        className="flex-row flex-wrap"
        style={{
          gap: 'var(--space-4)',
          marginBottom: 'var(--space-4)',
          fontSize: 'var(--text-xs)',
          color: 'var(--text-secondary)',
        }}
      >
        <LegendSwatch color="var(--color-secondary-500)" label="Entradas" />
        <LegendSwatch color="var(--color-secondary-300)" label="Saídas" />
        <LegendSwatch color="var(--color-primary-600)" label="Mês atual" />
        <LegendSwatch color="var(--color-secondary-400)" label="Projetado" hatched={hatch} />
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
        {/* Y axis */}
        <div
          className="mono"
          aria-hidden="true"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            height: height - 24,
            fontSize: '11px',
            color: 'var(--text-tertiary)',
            textAlign: 'right',
            minWidth: '56px',
          }}
        >
          <span>{formatBRLCompact(scaleMax)}</span>
          <span>0</span>
          <span>−{formatBRLCompact(scaleMax)}</span>
        </div>

        <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
          {/* Grid: top, axis, bottom */}
          <div
            aria-hidden="true"
            style={{ position: 'absolute', inset: `0 0 24px 0`, pointerEvents: 'none' }}
          >
            {[0, 50, 100].map((pct) => (
              <div
                key={pct}
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: `${pct}%`,
                  borderTop:
                    pct === 50 ? '1px solid var(--hairline-strong)' : '1px dashed var(--hairline)',
                }}
              />
            ))}
          </div>

          <div
            role="list"
            aria-label="Fluxo de caixa mensal"
            style={{ display: 'flex', height, position: 'relative' }}
          >
            {rows.map((row, idx) => {
              const inH = Math.max((row.inflow / scaleMax) * half, row.inflow > 0 ? 2 : 0);
              const outH = Math.max((row.outflow / scaleMax) * half, row.outflow > 0 ? 2 : 0);
              const isHovered = hoveredIdx === idx;
              const shortMonth = row.month.split(/[\s/]/)[0];

              return (
                <div
                  key={row.month}
                  role="listitem"
                  aria-label={`${row.month}: entradas ${formatBRL(row.inflow)}, saídas ${formatBRL(row.outflow)}`}
                  tabIndex={0}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onFocus={() => setHoveredIdx(idx)}
                  onBlur={() => setHoveredIdx(null)}
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    position: 'relative',
                    borderRadius: 'var(--radius-sm)',
                    background: isHovered ? 'rgba(31, 29, 26, 0.03)' : 'transparent',
                    transition: 'background-color var(--transition-fast)',
                    outline: 'none',
                  }}
                >
                  <div
                    style={{
                      height: half,
                      width: '100%',
                      display: 'flex',
                      alignItems: 'flex-end',
                      justifyContent: 'center',
                    }}
                  >
                    <div
                      style={{
                        width: '44%',
                        maxWidth: '28px',
                        height: inH,
                        borderRadius: '3px 3px 0 0',
                        backgroundColor: barColor(row, 'in'),
                        backgroundImage: row.isProjected ? hatch : undefined,
                      }}
                    />
                  </div>
                  <div
                    style={{
                      height: half,
                      width: '100%',
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'center',
                    }}
                  >
                    <div
                      style={{
                        width: '44%',
                        maxWidth: '28px',
                        height: outH,
                        borderRadius: '0 0 3px 3px',
                        backgroundColor: barColor(row, 'out'),
                        backgroundImage: row.isProjected ? hatch : undefined,
                      }}
                    />
                  </div>
                  <span
                    className="mono"
                    style={{
                      marginTop: 'auto',
                      height: '24px',
                      display: 'flex',
                      alignItems: 'flex-end',
                      fontSize: '11px',
                      color:
                        row.isCurrent || isHovered ? 'var(--text-primary)' : 'var(--text-tertiary)',
                    }}
                  >
                    {shortMonth}
                  </span>

                  {isHovered && (
                    <div
                      role="tooltip"
                      style={{
                        position: 'absolute',
                        bottom: 'calc(100% - 8px)',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        background: 'var(--color-neutral-900)',
                        color: 'var(--text-inverse)',
                        padding: 'var(--space-2) var(--space-3)',
                        borderRadius: 'var(--radius-md)',
                        fontSize: 'var(--text-xs)',
                        whiteSpace: 'nowrap',
                        zIndex: 10,
                        pointerEvents: 'none',
                        display: 'grid',
                        gridTemplateColumns: 'auto auto',
                        columnGap: 'var(--space-3)',
                        rowGap: '2px',
                      }}
                    >
                      <span style={{ gridColumn: '1 / -1', fontWeight: 500, marginBottom: '2px' }}>
                        {row.month}
                        {row.isProjected ? ' · projetado' : ''}
                      </span>
                      <span style={{ opacity: 0.7 }}>Entradas</span>
                      <span className="mono" style={{ textAlign: 'right' }}>
                        {formatBRL(row.inflow)}
                      </span>
                      <span style={{ opacity: 0.7 }}>Saídas</span>
                      <span className="mono" style={{ textAlign: 'right' }}>
                        {formatBRL(row.outflow)}
                      </span>
                      <span style={{ opacity: 0.7 }}>Saldo</span>
                      <span className="mono" style={{ textAlign: 'right' }}>
                        {formatBRL(row.balance)}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

const LegendSwatch: React.FC<{ color: string; label: string; hatched?: string }> = ({
  color,
  label,
  hatched,
}) => (
  <span className="flex-row" style={{ gap: 'var(--space-2)' }}>
    <span
      aria-hidden="true"
      style={{
        width: '8px',
        height: '8px',
        borderRadius: '2px',
        backgroundColor: color,
        backgroundImage: hatched,
        display: 'inline-block',
      }}
    />
    {label}
  </span>
);
