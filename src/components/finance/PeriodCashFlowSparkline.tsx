'use client';

import React, { useMemo } from 'react';
import { useFarm } from '../../context/FarmContext';
import { formatBRL, formatBRLCompact } from '../../lib/format';

/**
 * Net result (entradas − saídas) of the active period, shown in the header as a
 * quiet figure. The full breakdown sits in the tooltip.
 */
export const PeriodCashFlowSparkline: React.FC = () => {
  const { periodFilteredReceivables, periodFilteredPayables, currentPeriodInfo } = useFarm();

  const { totalInflow, totalOutflow, netBalance } = useMemo(() => {
    const inflow = periodFilteredReceivables.reduce((sum, r) => sum + (r.totalAmount || 0), 0);
    const outflow = periodFilteredPayables.reduce((sum, p) => sum + (p.amount || 0), 0);
    return { totalInflow: inflow, totalOutflow: outflow, netBalance: inflow - outflow };
  }, [periodFilteredReceivables, periodFilteredPayables]);

  const isPositive = netBalance >= 0;
  const tooltipText = `Resultado do período (${currentPeriodInfo.label})\nEntradas: ${formatBRL(totalInflow)}\nSaídas: ${formatBRL(totalOutflow)}\nResultado: ${formatBRL(netBalance)}`;

  return (
    <div className="period-sparkline-pill" title={tooltipText}>
      <span className="period-sparkline-pill__label">Resultado</span>
      <span
        className={`period-sparkline-pill__net ${
          isPositive
            ? 'period-sparkline-pill__net--positive'
            : 'period-sparkline-pill__net--negative'
        }`}
      >
        {isPositive ? '+' : '−'}
        {formatBRLCompact(Math.abs(netBalance))}
      </span>
    </div>
  );
};
