'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFarm } from '../../context/FarmContext';
import { ClayCard } from '../ui/ClayCard';
import { ClayButton } from '../ui/ClayButton';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { formatBRL, formatDate, formatNumber } from '../../lib/format';

export interface AlertItemData {
  id: string;
  type: 'overdue' | 'due_today' | 'due_soon' | 'approval' | 'stock' | 'barter_fix' | 'reconcile';
  severity: 'critical' | 'high' | 'warning' | 'info';
  title: string;
  subtitle: string;
  amountOrQuantity?: string;
  actionLabel: string;
  actionRoute?: string;
  onAction?: () => void;
  kind: string;
}

interface ExecutiveAlertsPanelProps {
  onPayPayable?: (payableId: string) => void;
}

export const ExecutiveAlertsPanel: React.FC<ExecutiveAlertsPanelProps> = ({ onPayPayable }) => {
  const router = useRouter();
  const { activePayables, activeReceivables, activeStockItems, bankStatements, approvePayable } =
    useFarm();

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const topAlerts = useMemo<AlertItemData[]>(() => {
    const alerts: (AlertItemData & { priorityScore: number })[] = [];

    // 1. Contas Vencidas (Priority 100 - Critical)
    const overduePayables = activePayables.filter(
      (p) => p.status === 'vencido' || (p.status === 'pendente' && p.dueDate < todayStr)
    );
    overduePayables.forEach((p) => {
      alerts.push({
        id: `overdue-${p.id}`,
        type: 'overdue',
        severity: 'critical',
        priorityScore: 100,
        kind: 'Vencida',
        title: p.description,
        subtitle: `${p.supplierName} · venceu ${formatDate(p.dueDate)}`,
        amountOrQuantity: formatBRL(p.amount),
        actionLabel: 'Pagar',
        onAction: () => {
          if (onPayPayable) onPayPayable(p.id);
          else router.push('/contas-a-pagar');
        },
      });
    });

    // 2. Contas que vencem hoje (Priority 90 - High)
    const dueTodayPayables = activePayables.filter(
      (p) => (p.status === 'pendente' || p.status === 'vencido') && p.dueDate === todayStr
    );
    dueTodayPayables.forEach((p) => {
      alerts.push({
        id: `today-${p.id}`,
        type: 'due_today',
        severity: 'high',
        priorityScore: 90,
        kind: 'Vence hoje',
        title: p.description,
        subtitle: p.supplierName,
        amountOrQuantity: formatBRL(p.amount),
        actionLabel: 'Pagar',
        onAction: () => {
          if (onPayPayable) onPayPayable(p.id);
          else router.push('/contas-a-pagar');
        },
      });
    });

    // 3. Despesas aguardando aprovação da diretoria (Priority 85 - High)
    const pendingApprovals = activePayables.filter(
      (p) =>
        p.requiresApproval &&
        p.approvalStatus !== 'aprovado' &&
        p.status !== 'pago' &&
        p.status !== 'cancelado'
    );
    pendingApprovals.forEach((p) => {
      alerts.push({
        id: `approval-${p.id}`,
        type: 'approval',
        severity: 'high',
        priorityScore: 85,
        kind: 'Aprovação',
        title: p.description,
        subtitle: `${p.supplierName} · aguarda a diretoria`,
        amountOrQuantity: formatBRL(p.amount),
        actionLabel: 'Aprovar',
        onAction: async () => {
          await approvePayable(p.id, 'Diretoria Financeira');
        },
      });
    });

    // 4. Insumos abaixo do estoque mínimo (Priority 80 - Warning)
    const lowStock = activeStockItems.filter((s) => s.quantity <= s.minQuantity);
    lowStock.forEach((s) => {
      alerts.push({
        id: `stock-${s.id}`,
        type: 'stock',
        severity: 'warning',
        priorityScore: 80,
        kind: 'Estoque',
        title: s.name,
        subtitle: `Mínimo ${formatNumber(s.minQuantity)} ${s.unit}`,
        amountOrQuantity: `${formatNumber(s.quantity)} ${s.unit}`,
        actionLabel: 'Repor',
        actionRoute: '/estoque',
        onAction: () => router.push('/estoque'),
      });
    });

    // 5. Contas a vencer nos próximos 3 dias (Priority 70 - Warning)
    const dueIn3Days = activePayables.filter((p) => {
      if (p.status === 'pago' || p.status === 'cancelado') return false;
      const pParts = p.dueDate.split('-');
      const tParts = todayStr.split('-');
      if (pParts.length === 3 && tParts.length === 3) {
        const pUtc = Date.UTC(
          parseInt(pParts[0], 10),
          parseInt(pParts[1], 10) - 1,
          parseInt(pParts[2], 10)
        );
        const tUtc = Date.UTC(
          parseInt(tParts[0], 10),
          parseInt(tParts[1], 10) - 1,
          parseInt(tParts[2], 10)
        );
        const diff = Math.round((pUtc - tUtc) / (1000 * 60 * 60 * 24));
        return diff >= 1 && diff <= 3;
      }
      return false;
    });
    dueIn3Days.forEach((p) => {
      alerts.push({
        id: `due3-${p.id}`,
        type: 'due_soon',
        severity: 'warning',
        priorityScore: 70,
        kind: 'A vencer',
        title: p.description,
        subtitle: `${p.supplierName} · vence ${formatDate(p.dueDate)}`,
        amountOrQuantity: formatBRL(p.amount),
        actionLabel: 'Ver',
        actionRoute: '/contas-a-pagar',
        onAction: () => router.push('/contas-a-pagar'),
      });
    });

    // 6. Contratos de Grãos a Fixar / Barter Aberto (Priority 60 - Info)
    const openFixings = activeReceivables.filter(
      (r) =>
        r.status === 'pendente' &&
        (r.priceFixingStatus === 'a_fixar' || r.barterStatus === 'aberto')
    );
    openFixings.forEach((r) => {
      alerts.push({
        id: `fix-${r.id}`,
        type: 'barter_fix',
        severity: 'info',
        priorityScore: 60,
        kind: 'A fixar',
        title: r.description,
        subtitle: r.customerName,
        amountOrQuantity: `${formatNumber(r.bagsQuantity)} sc`,
        actionLabel: 'Fixar preço',
        actionRoute: '/contas-a-receber',
        onAction: () => router.push('/contas-a-receber'),
      });
    });

    // 7. Extratos pendentes de conciliação bancária (Priority 50 - Info)
    const unmatchedStmts = bankStatements.filter((stmt) => !stmt.matched);
    if (unmatchedStmts.length > 0) {
      alerts.push({
        id: 'unmatched-stmts-group',
        type: 'reconcile',
        severity: 'info',
        priorityScore: 50,
        kind: 'Conciliação',
        title: `${unmatchedStmts.length} transações sem conciliação`,
        subtitle: 'Lançamentos do extrato ainda não validados',
        amountOrQuantity: `${unmatchedStmts.length} itens`,
        actionLabel: 'Conciliar',
        actionRoute: '/conciliacao',
        onAction: () => router.push('/conciliacao'),
      });
    }

    // Sort by priorityScore desc
    alerts.sort((a, b) => b.priorityScore - a.priorityScore);

    // Limit to Top 5
    return alerts.slice(0, 5);
  }, [
    activePayables,
    activeReceivables,
    activeStockItems,
    bankStatements,
    todayStr,
    onPayPayable,
    router,
    approvePayable,
  ]);

  const severityColor: Record<AlertItemData['severity'], string> = {
    critical: 'var(--color-danger)',
    high: 'var(--color-warning)',
    warning: 'var(--color-warning)',
    info: 'var(--color-info)',
  };

  return (
    <ClayCard style={{ height: '100%' }}>
      <div className="card-header">
        <div>
          <h2 className="card-title">Alertas</h2>
          <p className="card-subtitle">
            {topAlerts.length > 0
              ? `${topAlerts.length} ${topAlerts.length === 1 ? 'ponto pede' : 'pontos pedem'} atenção agora`
              : 'Contas, estoque e contratos da safra'}
          </p>
        </div>
        <Link
          href="/contas-a-pagar"
          className="flex-row"
          style={{ gap: 'var(--space-1)', fontSize: 'var(--text-sm)', flexShrink: 0 }}
        >
          Contas a pagar
          <ArrowRight size={14} strokeWidth={1.5} />
        </Link>
      </div>

      {topAlerts.length === 0 ? (
        <div
          className="flex-row"
          style={{
            gap: 'var(--space-3)',
            padding: 'var(--space-4)',
            background: 'var(--bg-surface-2)',
            borderRadius: 'var(--radius-md)',
          }}
        >
          <CheckCircle2 size={16} strokeWidth={1.5} color="var(--color-success)" />
          <div>
            <p style={{ fontWeight: 500 }}>Nada urgente no momento</p>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
              Contas, estoque e contratos em dia para esta fazenda e safra
            </p>
          </div>
        </div>
      ) : (
        <ul style={{ listStyle: 'none' }}>
          {topAlerts.map((alert, idx) => (
            <li
              key={alert.id}
              style={{
                display: 'grid',
                gridTemplateColumns: '8px minmax(0, 1fr) auto auto',
                alignItems: 'center',
                columnGap: 'var(--space-3)',
                padding: 'var(--space-3) 0',
                borderTop: idx === 0 ? 'none' : '1px solid var(--hairline)',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: severityColor[alert.severity],
                }}
              />
              <div style={{ minWidth: 0 }}>
                <div className="truncate-1" style={{ fontWeight: 500 }}>
                  {alert.title}
                </div>
                <div
                  className="truncate-1"
                  style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}
                >
                  <span style={{ color: 'var(--text-secondary)' }}>{alert.kind}</span>
                  {' · '}
                  {alert.subtitle}
                </div>
              </div>
              {alert.amountOrQuantity ? (
                <span className="mono" style={{ fontWeight: 500, textAlign: 'right' }}>
                  {alert.amountOrQuantity}
                </span>
              ) : (
                <span />
              )}
              <ClayButton variant="ghost" size="sm" onClick={alert.onAction}>
                {alert.actionLabel}
              </ClayButton>
            </li>
          ))}
        </ul>
      )}
    </ClayCard>
  );
};
