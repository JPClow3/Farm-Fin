'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useFarm } from '../../context/FarmContext';
import { ClayCard } from '../ui/ClayCard';
import { formatBRL, formatDate, formatNumber } from '../../lib/format';

export const UpcomingReceivablesWidget: React.FC = () => {
  const { activeReceivables } = useFarm();

  const upcomingReceivables = useMemo(() => {
    return activeReceivables
      .filter((r) => r.status === 'pendente' || r.status === 'vencido')
      .slice(0, 5);
  }, [activeReceivables]);

  return (
    <ClayCard style={{ height: '100%' }}>
      <div className="card-header">
        <div>
          <h2 className="card-title">Próximos recebimentos</h2>
          <p className="card-subtitle">Contratos de grãos com recebimento previsto</p>
        </div>
        <Link
          href="/contas-a-receber"
          className="flex-row"
          style={{ gap: 'var(--space-1)', fontSize: 'var(--text-sm)', flexShrink: 0 }}
        >
          Todos <span className="mono">{activeReceivables?.length || 0}</span>
          <ArrowRight size={14} strokeWidth={1.5} />
        </Link>
      </div>

      {upcomingReceivables.length === 0 ? (
        <p
          style={{
            color: 'var(--text-tertiary)',
            fontSize: 'var(--text-sm)',
            textAlign: 'center',
            padding: 'var(--space-6)',
          }}
        >
          Nenhum recebimento pendente na safra
        </p>
      ) : (
        <ul style={{ listStyle: 'none' }}>
          {upcomingReceivables.map((item, idx) => (
            <li
              key={item.id}
              className="flex-between"
              style={{
                gap: 'var(--space-3)',
                padding: 'var(--space-3) 0',
                borderTop: idx === 0 ? 'none' : '1px solid var(--hairline)',
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="truncate-1" style={{ fontWeight: 500 }}>
                  {item.customerName}
                </div>
                <div
                  className="truncate-1"
                  style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}
                >
                  {item.contractType ? `${item.contractType} · ` : ''}vence{' '}
                  <span className="mono">{formatDate(item.dueDate)}</span>
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div className="mono" style={{ fontWeight: 500 }}>
                  {formatBRL(item.totalAmount)}
                </div>
                <div
                  className="mono"
                  style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}
                >
                  {formatNumber(item.bagsQuantity)} sc × {formatBRL(item.unitPrice)}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ClayCard>
  );
};
