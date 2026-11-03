'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useFarm } from '../../context/FarmContext';
import { ClayButton } from '../ui/ClayButton';
import { ClayModal } from '../ui/ClayModal';
import { ClayInput } from '../ui/ClayInput';
import { User } from '../../lib/types';
import { SEED_USERS } from '../../db/seed';
import {
  Menu,
  Plus,
  Bell,
  Settings,
  LogOut,
  AlertCircle,
  Package,
  ShieldAlert,
  Clock,
  Calendar,
  ChevronDown,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';

import { authClient } from '../../lib/auth-client';
import { getAuthSessionAction } from '../../actions/auth';
import { PeriodCashFlowSparkline } from '../finance/PeriodCashFlowSparkline';
import { formatBRL, formatNumber } from '../../lib/format';

interface HeaderAlert {
  key: string;
  tone: 'danger' | 'warning' | 'info';
  icon: React.ReactNode;
  title: string;
  detail: string;
  href: string;
}

const ALERT_TONE: Record<HeaderAlert['tone'], string> = {
  danger: 'var(--color-danger)',
  warning: 'var(--color-warning)',
  info: 'var(--color-info)',
};

interface HeaderProps {
  onToggleSidebar: () => void;
  onOpenQuickNew: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onToggleSidebar, onOpenQuickNew }) => {
  const router = useRouter();
  const {
    farms,
    activeFarmId,
    setActiveFarmId,
    seasons,
    activeSeasonId,
    setActiveSeasonId,
    periodFilter,
    setPeriodFilter,
    customDateRange,
    setCustomDateRange,
    currentPeriodInfo,
    kpis,
    isLoading,
  } = useFarm();

  const [showCustomDateModal, setShowCustomDateModal] = useState(false);
  const [tempStart, setTempStart] = useState(customDateRange.startDate);
  const [tempEnd, setTempEnd] = useState(customDateRange.endDate);

  const totalAlertCount =
    (kpis.pendingApprovalPayablesCount || 0) +
    (kpis.overduePayablesCount || 0) +
    (kpis.lowStockCount || 0) +
    (kpis.dueTodayPayablesCount || 0) +
    (kpis.dueIn3DaysPayablesCount || 0) +
    (kpis.dueIn7DaysPayablesCount || 0);

  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [currentUser, setCurrentUser] = useState<User>(SEED_USERS[0]);

  const notificationsRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const userMenuButtonRef = useRef<HTMLButtonElement | null>(null);

  // Click outside listener to dismiss dropdowns
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setShowNotifications(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setShowUserMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    // localStorage gives an instant first paint; the server session is the source of truth
    try {
      const savedUser = localStorage.getItem('farmfin_active_user');
      if (savedUser) {
        setCurrentUser(JSON.parse(savedUser));
      }
    } catch {}
    let cancelled = false;
    getAuthSessionAction()
      .then((session) => {
        if (cancelled) return;
        setCurrentUser(session.user);
        try {
          localStorage.setItem('farmfin_active_user', JSON.stringify(session.user));
        } catch {}
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const initials =
    currentUser.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || '?';

  const handleLogout = async () => {
    try {
      await authClient.signOut();
    } catch (e) {
      console.warn('Neon Auth signOut error:', e);
    }
    // Demo sessions live in an httpOnly cookie, so only the server can clear them
    try {
      await fetch('/api/session/demo', { method: 'DELETE' });
    } catch (e) {
      console.warn('Demo session logout error:', e);
    }
    try {
      localStorage.removeItem('farmfin_active_user');
    } catch {}
    router.push('/login');
    router.refresh();
  };

  const handlePeriodChange = (val: string) => {
    if (val === 'personalizado') {
      setTempStart(customDateRange.startDate);
      setTempEnd(customDateRange.endDate);
      setShowCustomDateModal(true);
    } else {
      setPeriodFilter(val as any);
    }
  };

  const handleApplyCustomDate = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomDateRange({ startDate: tempStart, endDate: tempEnd });
    setPeriodFilter('personalizado');
    setShowCustomDateModal(false);
  };

  const alertItems = [
    (kpis.overduePayablesCount || 0) > 0 && {
      key: 'overdue',
      tone: 'danger',
      icon: <AlertCircle size={16} strokeWidth={1.5} />,
      title: `${kpis.overduePayablesCount} ${kpis.overduePayablesCount === 1 ? 'conta vencida' : 'contas vencidas'}`,
      detail: `${formatBRL(kpis.totalOverduePayables)} em atraso`,
      href: '/contas-a-pagar',
    },
    (kpis.dueTodayPayablesCount || 0) > 0 && {
      key: 'today',
      tone: 'warning',
      icon: <Clock size={16} strokeWidth={1.5} />,
      title: `${kpis.dueTodayPayablesCount} ${kpis.dueTodayPayablesCount === 1 ? 'conta vence' : 'contas vencem'} hoje`,
      detail: `${formatBRL(kpis.totalDueTodayPayables)} a quitar`,
      href: '/contas-a-pagar',
    },
    (kpis.pendingApprovalPayablesCount || 0) > 0 && {
      key: 'approval',
      tone: 'warning',
      icon: <ShieldAlert size={16} strokeWidth={1.5} />,
      title: `${kpis.pendingApprovalPayablesCount} aguardando aprovação`,
      detail: 'Despesas que precisam de liberação antes da baixa',
      href: '/contas-a-pagar',
    },
    (kpis.dueIn3DaysPayablesCount || 0) > 0 && {
      key: 'soon',
      tone: 'info',
      icon: <Calendar size={16} strokeWidth={1.5} />,
      title: `${kpis.dueIn3DaysPayablesCount} nos próximos 3 dias`,
      detail: 'Contas a pagar desta semana',
      href: '/contas-a-pagar',
    },
    (kpis.lowStockCount || 0) > 0 && {
      key: 'stock',
      tone: 'warning',
      icon: <Package size={16} strokeWidth={1.5} />,
      title: `${kpis.lowStockCount} ${kpis.lowStockCount === 1 ? 'insumo abaixo' : 'insumos abaixo'} do mínimo`,
      detail: 'Estoque abaixo do nível de segurança',
      href: '/estoque',
    },
  ].filter(Boolean) as HeaderAlert[];

  return (
    <>
      <header className="header">
        {/* Left: menu (mobile) and the working context — fazenda, safra, período */}
        <div className="header__left">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="header-icon-btn hide-desktop"
            aria-label="Abrir menu"
          >
            <Menu size={18} strokeWidth={1.5} />
          </button>

          <select
            value={activeFarmId}
            onChange={(e) => setActiveFarmId(e.target.value)}
            disabled={isLoading}
            className="input select header-select"
            style={{ maxWidth: 'clamp(140px, 34vw, 300px)', textOverflow: 'ellipsis' }}
            aria-label="Fazenda"
            title="Fazenda"
          >
            {farms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} · {formatNumber(f.totalArea)} ha
              </option>
            ))}
          </select>

          <span className="header-divider hide-mobile" />

          <select
            value={activeSeasonId}
            onChange={(e) => setActiveSeasonId(e.target.value)}
            disabled={isLoading}
            className="input select header-select hide-mobile"
            style={{ maxWidth: '260px' }}
            aria-label="Safra"
            title="Safra"
          >
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.isCurrent ? ' (atual)' : ''}
              </option>
            ))}
          </select>

          <span className="header-divider hide-mobile" />

          <select
            value={periodFilter}
            onChange={(e) => handlePeriodChange(e.target.value)}
            className="input select header-select hide-mobile"
            style={{ maxWidth: '180px', minWidth: '148px' }}
            aria-label="Período"
            title="Período"
          >
            <option value="safra">Safra completa</option>
            <option value="mes_atual">Mês atual</option>
            <option value="proximos_30_dias">Próximos 30 dias</option>
            <option value="trimestre">Trimestre atual</option>
            <option value="ano_atual">Ano calendário</option>
            <option value="personalizado">Personalizado</option>
          </select>

          {periodFilter === 'personalizado' && (
            <button
              type="button"
              className="btn btn--sm btn--outline hide-mobile"
              onClick={() => setShowCustomDateModal(true)}
            >
              Editar período
            </button>
          )}

          <span className="header-result hide-mobile">
            <PeriodCashFlowSparkline />
          </span>
        </div>

        {/* Right: new entry, alerts, account */}
        <div className="header__right">
          <ClayButton
            variant="primary"
            size="sm"
            onClick={onOpenQuickNew}
            aria-label="Novo lançamento"
          >
            <Plus size={16} strokeWidth={1.5} />
            <span className="hide-mobile">Novo lançamento</span>
          </ClayButton>

          <div ref={notificationsRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className="header-icon-btn"
              onClick={() => {
                setShowNotifications(!showNotifications);
                if (showUserMenu) setShowUserMenu(false);
              }}
              aria-label={`Alertas${totalAlertCount > 0 ? ` (${totalAlertCount})` : ''}`}
              aria-expanded={showNotifications}
              style={{ background: showNotifications ? 'var(--bg-surface-2)' : undefined }}
            >
              <Bell size={18} strokeWidth={1.5} />
              {totalAlertCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '6px',
                    right: '6px',
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    background: 'var(--color-danger)',
                    boxShadow: '0 0 0 2px var(--bg-page)',
                  }}
                />
              )}
            </button>

            {showNotifications && (
              <div
                className="dropdown__menu"
                style={{ width: 'min(360px, calc(100vw - 24px))', right: 0 }}
              >
                <div
                  className="flex-between"
                  style={{ padding: 'var(--space-2) var(--space-3)', gap: 'var(--space-2)' }}
                >
                  <span style={{ fontWeight: 500, fontSize: 'var(--text-sm)' }}>Alertas</span>
                  <span
                    className="mono"
                    style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}
                  >
                    {totalAlertCount}
                  </span>
                </div>
                <div className="dropdown__divider" />

                <div className="flex-col" style={{ gap: 0, maxHeight: '380px', overflowY: 'auto' }}>
                  {alertItems.map((alert) => (
                    <button
                      key={alert.key}
                      type="button"
                      className="dropdown__item"
                      style={{
                        height: 'auto',
                        padding: 'var(--space-2)',
                        alignItems: 'flex-start',
                      }}
                      onClick={() => {
                        router.push(alert.href);
                        setShowNotifications(false);
                      }}
                    >
                      <span
                        style={{
                          color: ALERT_TONE[alert.tone],
                          display: 'flex',
                          paddingTop: '2px',
                        }}
                      >
                        {alert.icon}
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: 'block', fontWeight: 500 }}>{alert.title}</span>
                        <span
                          style={{
                            display: 'block',
                            fontSize: 'var(--text-xs)',
                            color: 'var(--text-tertiary)',
                            marginTop: '2px',
                          }}
                        >
                          {alert.detail}
                        </span>
                      </span>
                      <ArrowRight
                        size={16}
                        strokeWidth={1.5}
                        style={{ color: 'var(--text-tertiary)', flexShrink: 0, marginTop: '2px' }}
                      />
                    </button>
                  ))}

                  {alertItems.length === 0 && (
                    <div
                      style={{
                        padding: 'var(--space-6) var(--space-4)',
                        textAlign: 'center',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 'var(--space-2)',
                      }}
                    >
                      <CheckCircle2 size={20} strokeWidth={1.5} color="var(--color-success)" />
                      <div style={{ fontWeight: 500, fontSize: 'var(--text-sm)' }}>
                        Nada pendente
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
                        Contas e estoque em dia
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div
            ref={userMenuRef}
            style={{ position: 'relative' }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && showUserMenu) {
                event.stopPropagation();
                setShowUserMenu(false);
                userMenuButtonRef.current?.focus();
              }
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null))
                setShowUserMenu(false);
            }}
          >
            <button
              ref={userMenuButtonRef}
              id="account-menu-trigger"
              type="button"
              aria-label="Menu da conta"
              aria-expanded={showUserMenu}
              aria-controls={showUserMenu ? 'account-menu' : undefined}
              onClick={() => {
                setShowUserMenu(!showUserMenu);
                if (showNotifications) setShowNotifications(false);
              }}
              className="header-icon-btn"
              style={{
                width: 'auto',
                gap: 'var(--space-2)',
                padding: '0 var(--space-2) 0 var(--space-1)',
                background: showUserMenu ? 'var(--bg-surface-2)' : undefined,
                font: 'inherit',
              }}
            >
              <span
                className="avatar-initials"
                style={{ width: '24px', height: '24px', fontSize: '11px' }}
                aria-hidden="true"
              >
                {initials}
              </span>
              <span
                className="hide-mobile"
                style={{
                  fontSize: 'var(--text-sm)',
                  color: 'var(--text-primary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '160px',
                }}
              >
                {currentUser.name}
              </span>
              <ChevronDown size={14} strokeWidth={1.5} color="var(--text-tertiary)" />
            </button>

            {showUserMenu && (
              <div
                id="account-menu"
                role="group"
                aria-label="Opções da conta"
                className="dropdown__menu"
                style={{ width: 'min(260px, calc(100vw - 24px))', right: 0 }}
              >
                <div className="dropdown__header">
                  <div style={{ fontWeight: 500, fontSize: 'var(--text-sm)' }}>
                    {currentUser.name}
                  </div>
                  <div
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--text-tertiary)',
                      marginTop: '2px',
                    }}
                  >
                    {currentUser.email}
                  </div>
                  <div
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--text-secondary)',
                      marginTop: 'var(--space-2)',
                    }}
                  >
                    Perfil {currentUser.role}
                  </div>
                </div>
                <div className="dropdown__divider" />

                <button
                  type="button"
                  className="dropdown__item"
                  onClick={() => {
                    setShowUserMenu(false);
                    router.push('/configuracoes');
                  }}
                >
                  <Settings size={16} strokeWidth={1.5} color="var(--text-tertiary)" />
                  <span>Configurações e permissões</span>
                </button>

                <div className="dropdown__divider" />

                <button
                  type="button"
                  className="dropdown__item dropdown__item--danger"
                  onClick={handleLogout}
                >
                  <LogOut size={16} strokeWidth={1.5} />
                  <span>Sair</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {showCustomDateModal && (
        <ClayModal
          isOpen={true}
          onClose={() => setShowCustomDateModal(false)}
          title="Período personalizado"
          subtitle="Datas inicial e final dos dados financeiros"
        >
          <form
            onSubmit={handleApplyCustomDate}
            className="flex-col"
            style={{ gap: 'var(--space-4)' }}
          >
            <div className="grid-2" style={{ gap: 'var(--space-3)' }}>
              <ClayInput
                label="Data inicial"
                type="date"
                value={tempStart}
                onChange={(e) => setTempStart(e.target.value)}
                required
              />
              <ClayInput
                label="Data final"
                type="date"
                value={tempEnd}
                onChange={(e) => setTempEnd(e.target.value)}
                required
              />
            </div>

            <div className="modal__footer" style={{ marginTop: 'var(--space-4)' }}>
              <ClayButton
                type="button"
                variant="ghost"
                onClick={() => setShowCustomDateModal(false)}
              >
                Cancelar
              </ClayButton>
              <ClayButton type="submit" variant="primary">
                Aplicar
              </ClayButton>
            </div>
          </form>
        </ClayModal>
      )}
    </>
  );
};
