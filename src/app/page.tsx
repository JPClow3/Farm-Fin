'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useFarm, GlobalPeriodFilterType } from '../context/FarmContext';
import { useToast } from '../context/ToastContext';
import { KpiCard } from '../components/ui/KpiCard';
import { ClayCard } from '../components/ui/ClayCard';
import { ClayButton } from '../components/ui/ClayButton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Skeleton } from '../components/ui/Skeleton';
import { ClayModal } from '../components/ui/ClayModal';
import { ClaySelect } from '../components/ui/ClaySelect';
import { ClayInput } from '../components/ui/ClayInput';
import { Payable } from '../lib/types';
import { getDashboardKPIs } from '../actions/analytics';
import { getCashFlowReport, CashFlowRow } from '../actions/finance';
import { getTodayDateString } from '../lib/dateUtils';
import { formatBRL, formatDate, formatNumber, formatPercent } from '../lib/format';
import {
  DashboardWidgetConfig,
  DashboardWidgetId,
  loadDashboardWidgetConfigs,
  saveDashboardWidgetConfigs,
} from '../lib/dashboardWidgets';
import { ExecutiveAlertsPanel } from '../components/dashboard/ExecutiveAlertsPanel';
import { QuickActionsWidget } from '../components/dashboard/QuickActionsWidget';
import { UpcomingReceivablesWidget } from '../components/dashboard/UpcomingReceivablesWidget';
import { CustomizeDashboardModal } from '../components/dashboard/CustomizeDashboardModal';
import { SafraProgress } from '../components/dashboard/SafraProgress';
import {
  SlidersHorizontal,
  GripVertical,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  Check,
} from 'lucide-react';

const CashFlowChart = dynamic(
  () => import('../components/charts/CashFlowChart').then((m) => m.CashFlowChart),
  { loading: () => <Skeleton variant="card" height={280} />, ssr: false }
);
const CostBreakdownChart = dynamic(
  () => import('../components/charts/CostBreakdownChart').then((m) => m.CostBreakdownChart),
  { loading: () => <Skeleton variant="card" height={280} />, ssr: false }
);

/** Relative weight of a half-width widget when two sit side by side. */
const WIDGET_WEIGHT: Partial<Record<DashboardWidgetId, number>> = {
  cash_flow_chart: 2,
  upcoming_payables: 1.4,
  alerts_panel: 2,
  farm_fields: 2,
};

const CardLink: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => (
  <Link
    href={href}
    className="flex-row"
    style={{ gap: 'var(--space-1)', fontSize: 'var(--text-sm)', flexShrink: 0 }}
  >
    {children}
    <ArrowRight size={14} strokeWidth={1.5} />
  </Link>
);

export default function DashboardPage() {
  const {
    activeFarm,
    activeSeason,
    activePayables,
    activeSeasonPayables,
    periodFilteredPayables,
    activeFields,
    bankAccounts,
    payPayable,
    activeFarmId,
    periodFilter,
    setPeriodFilter,
    currentPeriodInfo,
    kpis,
  } = useFarm();

  const { addToast } = useToast();
  const todayStr = useMemo(() => getTodayDateString(), []);

  // Widget Configuration State
  const [widgets, setWidgets] = useState<DashboardWidgetConfig[]>([]);
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [showCustomizeModal, setShowCustomizeModal] = useState<boolean>(false);
  const [draggedWidgetId, setDraggedWidgetId] = useState<DashboardWidgetId | null>(null);

  useEffect(() => {
    setWidgets(loadDashboardWidgetConfigs());
  }, []);

  // Payment Modal State
  const [selectedPayable, setSelectedPayable] = useState<Payable | null>(null);
  const [paymentAccount, setPaymentAccount] = useState<string>(bankAccounts[0]?.id || '');
  const [paymentDate, setPaymentDate] = useState<string>(todayStr);

  // Live KPIs: null until the first response, so cards show a placeholder rather than R$ 0,00
  const [liveKpis, setLiveKpis] = useState<{
    totalPayables: number;
    totalReceivables: number;
    totalDespesasMes: number;
    totalReceitasMes: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLiveKpis(null);
    getDashboardKPIs(activeFarmId).then((res) => {
      if (!cancelled && res.success && res.data) setLiveKpis(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [activeFarmId]);

  // Monthly cash flow (3 months back, current, 4 projected) for the main chart
  const [cashFlowRows, setCashFlowRows] = useState<CashFlowRow[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    setCashFlowRows(null);
    getCashFlowReport('mensal', activeFarmId)
      .then((res) => {
        if (!cancelled) setCashFlowRows(res.success ? res.data || [] : []);
      })
      .catch(() => {
        if (!cancelled) setCashFlowRows([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeFarmId]);

  const cashFlowData = useMemo(
    () =>
      (cashFlowRows || []).map((r) => ({
        month: r.period.replace(' (Atual)', '').replace(' (Proj)', ''),
        inflow: r.inflows,
        outflow: r.outflows,
        balance: r.finalBalance,
        isCurrent: r.period.includes('(Atual)'),
        isProjected: r.isProjected,
      })),
    [cashFlowRows]
  );
  const projectedClosing = cashFlowData.length ? cashFlowData[cashFlowData.length - 1] : null;

  // Season spend grouped by the last segment of the category ("Insumos > Fertilizantes")
  const costCategories = useMemo(() => {
    const totals = new Map<string, number>();
    for (const p of activeSeasonPayables || []) {
      if (p.status === 'cancelado') continue;
      const label = (p.category || 'Sem categoria').split('>').pop()!.trim() || 'Sem categoria';
      totals.set(label, (totals.get(label) || 0) + (p.amount || 0));
    }
    return Array.from(totals, ([label, amount]) => ({ label, amount }));
  }, [activeSeasonPayables]);

  const upcomingPayables = useMemo(() => {
    const sourceList = periodFilteredPayables || activePayables;
    return sourceList.filter((p) => p.status === 'pendente' || p.status === 'vencido').slice(0, 5);
  }, [periodFilteredPayables, activePayables]);

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPayable) return;

    const bankId = paymentAccount || bankAccounts[0]?.id;
    await payPayable(selectedPayable.id, bankId, selectedPayable.amount, paymentDate);

    addToast({
      type: 'success',
      title: 'Pagamento registrado',
      message: `Baixa de ${formatBRL(selectedPayable.amount)} registrada no banco.`,
    });
    setSelectedPayable(null);
  };

  const openPayment = (item: Payable) => {
    setSelectedPayable(item);
    setPaymentAccount(bankAccounts[0]?.id || '');
    setPaymentDate(todayStr);
  };

  const handleOpenPayFromAlert = (payableId: string) => {
    const item = activePayables.find((p) => p.id === payableId);
    if (item) openPayment(item);
  };

  // Reorder and Drag-and-Drop Handlers
  const handleMoveWidget = (id: DashboardWidgetId, direction: 'up' | 'down') => {
    const activeList = [...widgets].sort((a, b) => a.order - b.order);
    const index = activeList.findIndex((w) => w.id === id);
    if (index === -1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= activeList.length) return;

    const temp = activeList[index];
    activeList[index] = activeList[targetIndex];
    activeList[targetIndex] = temp;

    const reordered = activeList.map((w, idx) => ({ ...w, order: idx }));
    setWidgets(reordered);
    saveDashboardWidgetConfigs(reordered);
  };

  const handleDragStart = (id: DashboardWidgetId) => {
    setDraggedWidgetId(id);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (targetId: DashboardWidgetId) => {
    if (!draggedWidgetId || draggedWidgetId === targetId) return;

    const sorted = [...widgets].sort((a, b) => a.order - b.order);
    const sourceIndex = sorted.findIndex((w) => w.id === draggedWidgetId);
    const targetIndex = sorted.findIndex((w) => w.id === targetId);

    if (sourceIndex === -1 || targetIndex === -1) return;

    const [moved] = sorted.splice(sourceIndex, 1);
    sorted.splice(targetIndex, 0, moved);

    const reordered = sorted.map((w, idx) => ({ ...w, order: idx }));
    setWidgets(reordered);
    saveDashboardWidgetConfigs(reordered);
    setDraggedWidgetId(null);
  };

  const periodFilterOptions: { key: GlobalPeriodFilterType; label: string }[] = [
    { key: 'safra', label: 'Safra' },
    { key: 'mes_atual', label: 'Mês atual' },
    { key: 'proximos_30_dias', label: 'Próximos 30 dias' },
    { key: 'trimestre', label: 'Trimestre' },
    { key: 'ano_atual', label: 'Ano' },
    { key: 'personalizado', label: 'Personalizado' },
  ];

  const renderWidgetContent = (widget: DashboardWidgetConfig) => {
    switch (widget.id) {
      case 'kpi_cards':
        return (
          <div className="grid-4">
            <KpiCard
              label="A receber no período"
              loading={!liveKpis}
              value={formatBRL(liveKpis?.totalReceivables)}
              subtext={`${formatBRL(liveKpis?.totalReceitasMes)} recebidos no mês`}
            />
            <KpiCard
              label="A pagar no período"
              loading={!liveKpis}
              value={formatBRL(liveKpis?.totalPayables)}
              subtext={`${formatBRL(liveKpis?.totalDespesasMes)} pagos no mês`}
            />
            <KpiCard
              label="Saldo em caixa"
              value={formatBRL(kpis?.totalBankBalance)}
              subtext={`${bankAccounts?.length || 0} ${bankAccounts?.length === 1 ? 'conta bancária' : 'contas bancárias'}`}
            />
            <KpiCard
              label="Margem líquida estimada"
              value={formatPercent(kpis?.estimatedCropMargin)}
              subtext={`Custo médio ${formatBRL(kpis?.averageCostPerHectare)}/ha`}
            />
          </div>
        );

      case 'alerts_panel':
        return <ExecutiveAlertsPanel onPayPayable={handleOpenPayFromAlert} />;

      case 'cash_flow_chart':
        return (
          <ClayCard style={{ height: '100%' }}>
            <div className="card-header">
              <div>
                <h2 className="card-title">Fluxo de caixa mensal</h2>
                {projectedClosing ? (
                  <p className="card-subtitle">
                    Saldo projetado em {projectedClosing.month}{' '}
                    <span className="mono" style={{ color: 'var(--text-primary)' }}>
                      {formatBRL(projectedClosing.balance)}
                    </span>
                  </p>
                ) : (
                  <p className="card-subtitle">Entradas e saídas, realizadas e projetadas</p>
                )}
              </div>
              <CardLink href="/fluxo-de-caixa">Detalhes</CardLink>
            </div>
            {cashFlowRows === null ? (
              <Skeleton variant="card" height={280} />
            ) : (
              <CashFlowChart data={cashFlowData} />
            )}
          </ClayCard>
        );

      case 'cost_breakdown_chart':
        return (
          <ClayCard style={{ height: '100%' }}>
            <div className="card-header">
              <div>
                <h2 className="card-title">Custos da safra</h2>
                <p className="card-subtitle">Despesas por categoria</p>
              </div>
              <CardLink href="/custos">Custos</CardLink>
            </div>
            <CostBreakdownChart categories={costCategories} />
          </ClayCard>
        );

      case 'quick_actions':
        return <QuickActionsWidget />;

      case 'upcoming_payables':
        return (
          <ClayCard style={{ height: '100%' }}>
            <div className="card-header">
              <div>
                <h2 className="card-title">Próximos pagamentos</h2>
                <p className="card-subtitle">Pendentes e vencidas no período</p>
              </div>
              <CardLink href="/contas-a-pagar">
                Todas <span className="mono">{activePayables?.length || 0}</span>
              </CardLink>
            </div>

            {upcomingPayables.length === 0 ? (
              <p
                style={{
                  color: 'var(--text-tertiary)',
                  fontSize: 'var(--text-sm)',
                  textAlign: 'center',
                  padding: 'var(--space-6)',
                }}
              >
                Nenhuma conta pendente no período
              </p>
            ) : (
              <ul style={{ listStyle: 'none' }}>
                {upcomingPayables.map((item, idx) => (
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
                        {item.description}
                      </div>
                      <div
                        className="truncate-1"
                        style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}
                      >
                        {item.supplierName} · vence{' '}
                        <span className="mono">{formatDate(item.dueDate)}</span>
                      </div>
                    </div>

                    <div className="flex-row" style={{ gap: 'var(--space-3)', flexShrink: 0 }}>
                      <div style={{ textAlign: 'right' }}>
                        <div className="mono" style={{ fontWeight: 500 }}>
                          {formatBRL(item.amount)}
                        </div>
                        <StatusBadge status={item.status} />
                      </div>
                      {item.status !== 'pago' && (
                        <ClayButton variant="ghost" size="sm" onClick={() => openPayment(item)}>
                          Baixar
                        </ClayButton>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ClayCard>
        );

      case 'upcoming_receivables':
        return <UpcomingReceivablesWidget />;

      case 'farm_fields':
        return (
          <ClayCard>
            <div className="card-header">
              <div>
                <h2 className="card-title">Talhões</h2>
                <p className="card-subtitle">
                  <span className="mono">{formatNumber(activeFarm?.totalArea)}</span> ha no total
                </p>
              </div>
              <CardLink href="/cadastros">Gerenciar</CardLink>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                columnGap: 'var(--space-6)',
              }}
            >
              {(activeFields || []).map((field) => (
                <div
                  key={field.id}
                  className="flex-between"
                  style={{
                    gap: 'var(--space-3)',
                    padding: 'var(--space-3) 0',
                    borderBottom: '1px solid var(--hairline)',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="truncate-1" style={{ fontWeight: 500 }}>
                      {field.name}
                    </div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
                      {field.currentCrop} · solo {field.soilType?.toLowerCase()}
                    </div>
                  </div>
                  <span className="mono" style={{ flexShrink: 0 }}>
                    {formatNumber(field.area)} ha
                  </span>
                </div>
              ))}
            </div>
          </ClayCard>
        );

      default:
        return null;
    }
  };

  const visibleWidgets = useMemo(() => {
    return [...widgets].filter((w) => w.isVisible).sort((a, b) => a.order - b.order);
  }, [widgets]);

  // Consecutive half-width widgets pair into one row; the heavier one takes 2/3
  const widgetRows = useMemo(() => {
    const rows: DashboardWidgetConfig[][] = [];
    for (const widget of visibleWidgets) {
      const last = rows[rows.length - 1];
      if (
        !isEditMode &&
        widget.columnSpan === 'half' &&
        last &&
        last.length === 1 &&
        last[0].columnSpan === 'half'
      ) {
        last.push(widget);
      } else {
        rows.push([widget]);
      }
    }
    return rows;
  }, [visibleWidgets, isEditMode]);

  const renderWidget = (widget: DashboardWidgetConfig) => {
    const index = visibleWidgets.findIndex((w) => w.id === widget.id);
    return (
      <div
        key={widget.id}
        draggable={isEditMode}
        onDragStart={() => handleDragStart(widget.id)}
        onDragOver={handleDragOver}
        onDrop={() => handleDrop(widget.id)}
        style={{
          minWidth: 0,
          borderRadius: 'var(--radius-xl)',
          outline: isEditMode ? '1px dashed var(--hairline-strong)' : 'none',
          outlineOffset: '4px',
        }}
      >
        {isEditMode && (
          <div
            className="flex-between"
            style={{ marginBottom: 'var(--space-2)', padding: '0 var(--space-1)' }}
          >
            <div className="flex-row" style={{ gap: 'var(--space-2)', fontSize: 'var(--text-sm)' }}>
              <GripVertical
                size={16}
                strokeWidth={1.5}
                color="var(--text-tertiary)"
                style={{ cursor: 'grab' }}
              />
              {widget.title}
            </div>

            <div className="flex-row" style={{ gap: 'var(--space-1)' }}>
              <ClayButton
                size="sm"
                variant="outline"
                iconOnly
                onClick={() => handleMoveWidget(widget.id, 'up')}
                disabled={index === 0}
                aria-label="Mover para cima"
              >
                <ArrowUp size={16} strokeWidth={1.5} />
              </ClayButton>
              <ClayButton
                size="sm"
                variant="outline"
                iconOnly
                onClick={() => handleMoveWidget(widget.id, 'down')}
                disabled={index === visibleWidgets.length - 1}
                aria-label="Mover para baixo"
              >
                <ArrowDown size={16} strokeWidth={1.5} />
              </ClayButton>
            </div>
          </div>
        )}

        {renderWidgetContent(widget)}
      </div>
    );
  };

  return (
    <div className="flex-col page-enter" style={{ gap: 'var(--space-6)' }}>
      <div className="page-header" style={{ marginBottom: 0, alignItems: 'flex-end' }}>
        <div className="page-title-group" style={{ gap: 'var(--space-3)' }}>
          <div>
            <h1 className="page-title">{activeFarm?.name || 'Painel'}</h1>
            <p className="page-subtitle">
              {activeSeason?.name
                ? `Safra ${activeSeason.name.replace(/^Safra\s+/i, '')}`
                : 'Safra'}
              {periodFilter !== 'safra' && (
                <>
                  {' · '}
                  {currentPeriodInfo.label}{' '}
                  <span className="mono">
                    {formatDate(currentPeriodInfo.startDate)} a{' '}
                    {formatDate(currentPeriodInfo.endDate)}
                  </span>
                </>
              )}
            </p>
          </div>
          {activeSeason?.startDate && activeSeason?.endDate && (
            <SafraProgress startDate={activeSeason.startDate} endDate={activeSeason.endDate} />
          )}
        </div>

        <div className="flex-row" style={{ gap: 'var(--space-2)' }}>
          <ClayButton
            variant={isEditMode ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setIsEditMode(!isEditMode)}
          >
            {isEditMode ? <Check size={16} strokeWidth={1.5} /> : null}
            {isEditMode ? 'Concluir' : 'Organizar'}
          </ClayButton>

          <ClayButton variant="ghost" size="sm" onClick={() => setShowCustomizeModal(true)}>
            <SlidersHorizontal size={16} strokeWidth={1.5} />
            Personalizar
          </ClayButton>
        </div>
      </div>

      <div className="filter-pills" role="group" aria-label="Período">
        {periodFilterOptions.map((opt) => (
          <button
            key={opt.key}
            type="button"
            className={`filter-pill ${periodFilter === opt.key ? 'active' : ''}`}
            aria-pressed={periodFilter === opt.key}
            onClick={() => setPeriodFilter(opt.key)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {isEditMode && (
        <p
          style={{
            fontSize: 'var(--text-sm)',
            color: 'var(--text-secondary)',
            marginTop: 'calc(var(--space-2) * -1)',
          }}
        >
          Arraste os blocos pela alça ou use as setas para mudar a ordem
        </p>
      )}

      <div className="flex-col" style={{ gap: 'var(--space-6)' }}>
        {widgetRows.map((row) =>
          row.length === 1 ? (
            renderWidget(row[0])
          ) : (
            <div
              key={row.map((w) => w.id).join('+')}
              className="dashboard-pair"
              style={{
                display: 'grid',
                gridTemplateColumns: row
                  .map((w) => `minmax(0, ${WIDGET_WEIGHT[w.id] ?? 1}fr)`)
                  .join(' '),
                gap: 'var(--space-6)',
                alignItems: 'stretch',
              }}
            >
              {row.map(renderWidget)}
            </div>
          )
        )}
      </div>

      {selectedPayable && (
        <ClayModal
          isOpen={true}
          onClose={() => setSelectedPayable(null)}
          title="Baixa de pagamento"
          subtitle={selectedPayable.description}
        >
          <form
            onSubmit={handleConfirmPayment}
            className="flex-col"
            style={{ gap: 'var(--space-4)' }}
          >
            <dl
              style={{
                display: 'grid',
                gridTemplateColumns: 'auto 1fr',
                gap: 'var(--space-2) var(--space-4)',
                padding: 'var(--space-4)',
                background: 'var(--bg-surface-2)',
                borderRadius: 'var(--radius-md)',
                fontSize: 'var(--text-sm)',
              }}
            >
              <dt style={{ color: 'var(--text-secondary)' }}>Fornecedor</dt>
              <dd style={{ textAlign: 'right' }}>{selectedPayable.supplierName}</dd>
              <dt style={{ color: 'var(--text-secondary)' }}>Valor</dt>
              <dd className="mono" style={{ textAlign: 'right', fontSize: 'var(--text-md)' }}>
                {formatBRL(selectedPayable.amount)}
              </dd>
            </dl>

            <ClaySelect
              label="Conta de débito"
              options={bankAccounts.map((b) => ({
                value: b.id,
                label: `${b.bankName} · saldo ${formatBRL(b.balance)}`,
              }))}
              value={paymentAccount}
              onChange={(e) => setPaymentAccount(e.target.value)}
              required
            />

            <ClayInput
              label="Data do pagamento"
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              required
            />

            <div className="modal__footer">
              <ClayButton type="button" variant="ghost" onClick={() => setSelectedPayable(null)}>
                Cancelar
              </ClayButton>
              <ClayButton type="submit" variant="primary">
                Confirmar baixa
              </ClayButton>
            </div>
          </form>
        </ClayModal>
      )}

      <CustomizeDashboardModal
        isOpen={showCustomizeModal}
        onClose={() => setShowCustomizeModal(false)}
        widgets={widgets}
        onSave={(newWidgets) => {
          setWidgets(newWidgets);
          addToast({
            type: 'success',
            title: 'Painel atualizado',
            message: 'Preferências de blocos salvas.',
          });
        }}
      />
    </div>
  );
}
