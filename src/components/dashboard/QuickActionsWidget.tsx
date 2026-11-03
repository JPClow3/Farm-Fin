'use client';

import React from 'react';
import Link from 'next/link';
import { ClayCard } from '../ui/ClayCard';
import {
  CreditCard,
  CircleDollarSign,
  PackagePlus,
  Receipt,
  FileSpreadsheet,
  TrendingUp,
} from 'lucide-react';

interface QuickActionsWidgetProps {
  onOpenQuickNew?: () => void;
}

export const QuickActionsWidget: React.FC<QuickActionsWidgetProps> = ({ onOpenQuickNew }) => {
  const actions = [
    {
      label: 'Novo pagamento',
      desc: 'Despesa ou insumo',
      icon: CreditCard,
      onClick: onOpenQuickNew,
      href: onOpenQuickNew ? undefined : '/contas-a-pagar',
    },
    {
      label: 'Nova venda',
      desc: 'Contrato spot ou futuro',
      icon: CircleDollarSign,
      href: '/contas-a-receber',
    },
    {
      label: 'Movimentar estoque',
      desc: 'Entrada ou aplicação',
      icon: PackagePlus,
      href: '/estoque',
    },
    {
      label: 'Conciliar banco',
      desc: 'Importar extrato OFX',
      icon: Receipt,
      href: '/conciliacao',
    },
    {
      label: 'DRE da safra',
      desc: 'Resultado e margem',
      icon: FileSpreadsheet,
      href: '/dre',
    },
    {
      label: 'Fluxo de caixa',
      desc: 'Projeção mensal',
      icon: TrendingUp,
      href: '/fluxo-de-caixa',
    },
  ];

  const itemStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    height: '48px',
    padding: '0 var(--space-3)',
    borderRadius: 'var(--radius-md)',
    color: 'var(--text-primary)',
    textDecoration: 'none',
    minWidth: 0,
    background: 'transparent',
    border: 'none',
    font: 'inherit',
    textAlign: 'left',
    width: '100%',
    cursor: 'pointer',
  };

  return (
    <ClayCard style={{ height: '100%' }}>
      <div className="card-header">
        <h2 className="card-title">Atalhos</h2>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
          gap: 'var(--space-1)',
          margin: '0 calc(var(--space-3) * -1)',
        }}
      >
        {actions.map((act) => {
          const Icon = act.icon;
          const inner = (
            <>
              <Icon
                size={16}
                strokeWidth={1.5}
                color="var(--text-tertiary)"
                style={{ flexShrink: 0 }}
              />
              <span style={{ minWidth: 0 }}>
                <span
                  className="truncate-1"
                  style={{ display: 'block', fontSize: 'var(--text-sm)' }}
                >
                  {act.label}
                </span>
                <span
                  className="truncate-1"
                  style={{
                    display: 'block',
                    fontSize: 'var(--text-xs)',
                    color: 'var(--text-tertiary)',
                  }}
                >
                  {act.desc}
                </span>
              </span>
            </>
          );

          return act.href ? (
            <Link key={act.label} href={act.href} className="quick-action-item" style={itemStyle}>
              {inner}
            </Link>
          ) : (
            <button
              key={act.label}
              type="button"
              onClick={act.onClick}
              className="quick-action-item"
              style={itemStyle}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </ClayCard>
  );
};
