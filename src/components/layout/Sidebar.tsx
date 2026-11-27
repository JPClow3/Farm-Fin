'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useFarm } from '../../context/FarmContext';
import { getAuthSessionAction } from '../../actions/auth';
import { canViewModule, AppModule } from '../../lib/permissions';
import { UserRoleType } from '../../lib/types';
import { Skeleton } from '../ui/Skeleton';
import { buildInfo } from '../../lib/buildInfo';
import {
  LayoutDashboard,
  TrendingUp,
  CreditCard,
  CircleDollarSign,
  Building2,
  Package,
  Sprout,
  FileSpreadsheet,
  Landmark,
  FolderKanban,
  Settings,
  X,
  ScanText,
  Search,
  Users,
  Tags,
  ArrowDownCircle,
  ArrowUpCircle,
} from 'lucide-react';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

interface NavItemConfig {
  href: string;
  label: string;
  icon: React.ReactNode;
  badgeCount?: number;
  module: AppModule;
}

interface NavSection {
  title: string;
  items: NavItemConfig[];
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const pathname = usePathname();
  const { kpis, activeFarm, activeSeason, seasons, activeSeasonId, setActiveSeasonId } = useFarm();
  const [role, setRole] = useState<UserRoleType | null>(null);

  useEffect(() => {
    let cancelled = false;
    getAuthSessionAction()
      .then((session) => {
        if (!cancelled) setRole(session.role);
      })
      .catch(() => {
        if (!cancelled) setRole('Produtor');
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const allSections: NavSection[] = [
    {
      title: 'Principal',
      items: [
        {
          href: '/',
          label: 'Painel',
          icon: <LayoutDashboard size={16} strokeWidth={1.5} />,
          module: 'dashboard',
        },
        {
          href: '/fluxo-de-caixa',
          label: 'Fluxo de caixa',
          icon: <TrendingUp size={16} strokeWidth={1.5} />,
          module: 'fluxo-de-caixa',
        },
      ],
    },
    {
      title: 'Financeiro',
      items: [
        {
          href: '/contas-a-pagar',
          label: 'Contas a pagar',
          icon: <CreditCard size={16} strokeWidth={1.5} />,
          badgeCount: kpis.overduePayablesCount > 0 ? kpis.overduePayablesCount : undefined,
          module: 'contas-a-pagar',
        },
        {
          href: '/contas-a-receber',
          label: 'Contas a receber',
          icon: <CircleDollarSign size={16} strokeWidth={1.5} />,
          module: 'contas-a-receber',
        },
        {
          href: '/conciliacao',
          label: 'Conciliação bancária',
          icon: <Building2 size={16} strokeWidth={1.5} />,
          badgeCount:
            (kpis.pendingReconciliationCount || 0) > 0
              ? kpis.pendingReconciliationCount
              : undefined,
          module: 'conciliacao',
        },
      ],
    },
    {
      title: 'Operação e custos',
      items: [
        {
          href: '/estoque',
          label: 'Estoque de insumos',
          icon: <Package size={16} strokeWidth={1.5} />,
          badgeCount: kpis.lowStockCount > 0 ? kpis.lowStockCount : undefined,
          module: 'estoque',
        },
        {
          href: '/custos',
          label: 'Custo por talhão',
          icon: <Sprout size={16} strokeWidth={1.5} />,
          module: 'custos',
        },
      ],
    },
    {
      title: 'Contábil e fiscal',
      items: [
        {
          href: '/dre',
          label: 'DRE agrícola',
          icon: <FileSpreadsheet size={16} strokeWidth={1.5} />,
          module: 'dre',
        },
        {
          href: '/lcdpr',
          label: 'LCDPR',
          icon: <Landmark size={16} strokeWidth={1.5} />,
          module: 'lcdpr',
        },
      ],
    },
    {
      title: 'Sistema',
      items: [
        {
          href: '/cadastros',
          label: 'Cadastros',
          icon: <FolderKanban size={16} strokeWidth={1.5} />,
          module: 'cadastros',
        },
        {
          href: '/configuracoes',
          label: 'Configurações',
          icon: <Settings size={16} strokeWidth={1.5} />,
          module: 'configuracoes',
        },
      ],
    },
    {
      title: 'Atividades acadêmicas',
      items: [
        {
          href: '/atividades/processador-nf',
          label: 'Leitura de NF',
          icon: <ScanText size={16} strokeWidth={1.5} />,
          module: 'processador-nf',
        },
        {
          href: '/atividades/consulta',
          label: 'Consulta financeira',
          icon: <Search size={16} strokeWidth={1.5} />,
          module: 'processador-nf',
        },
        {
          href: '/atividades/pessoas',
          label: 'Pessoas',
          icon: <Users size={16} strokeWidth={1.5} />,
          module: 'processador-nf',
        },
        {
          href: '/atividades/produtos',
          label: 'Produtos das notas',
          icon: <Package size={16} strokeWidth={1.5} />,
          module: 'processador-nf',
        },
        {
          href: '/atividades/classificacoes',
          label: 'Classificações',
          icon: <Tags size={16} strokeWidth={1.5} />,
          module: 'processador-nf',
        },
        {
          href: '/atividades/contas-a-pagar',
          label: 'Registrar contas a pagar',
          icon: <ArrowUpCircle size={16} strokeWidth={1.5} />,
          module: 'processador-nf',
        },
        {
          href: '/atividades/contas-a-receber',
          label: 'Registrar contas a receber',
          icon: <ArrowDownCircle size={16} strokeWidth={1.5} />,
          module: 'processador-nf',
        },
      ],
    },
  ];

  // Until the role resolves we don't know which modules are visible, so we
  // render neutral skeleton placeholders below instead of flashing every
  // item (then hiding some) or flashing an empty sidebar.
  const sections: NavSection[] = role
    ? allSections
        .map((sec) => ({
          ...sec,
          items: sec.items.filter((item) => canViewModule(role, item.module)),
        }))
        .filter((sec) => sec.items.length > 0)
    : [];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="modal-overlay"
          style={{ zIndex: 'calc(var(--z-overlay) - 1)' }}
          onClick={onClose}
        />
      )}

      <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Navegação">
        <div className="sidebar__logo" style={{ justifyContent: 'space-between' }}>
          <div className="flex-row" style={{ gap: 'var(--space-2)' }}>
            <span className="sidebar__logo-icon" aria-hidden="true">
              <Sprout size={14} strokeWidth={2} />
            </span>
            <span className="sidebar__logo-text">Farm-Fin</span>
          </div>

          <button
            type="button"
            className="header-icon-btn hide-desktop"
            onClick={onClose}
            aria-label="Fechar menu"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {/* On mobile the header has no room for the safra, so it lives in the drawer */}
        <div
          className="hide-desktop"
          style={{
            flexDirection: 'column',
            gap: 'var(--space-1)',
            padding: '0 var(--space-2)',
            marginBottom: 'var(--space-5)',
          }}
        >
          <span style={{ fontSize: 'var(--text-sm)', fontWeight: 500 }}>
            {activeFarm?.name || 'Fazenda'}
          </span>
          <select
            id="mobile-drawer-safra-select"
            value={activeSeasonId}
            onChange={(e) => setActiveSeasonId(e.target.value)}
            className="input select"
            style={{ height: '36px', minHeight: '36px' }}
            aria-label="Safra"
          >
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.isCurrent ? ' (atual)' : ''}
              </option>
            ))}
          </select>
        </div>

        <nav className="sidebar__nav">
          {role === null &&
            Array.from({ length: 4 }).map((_, secIdx) => (
              <div key={secIdx} className="sidebar__section">
                <div style={{ padding: '0 var(--space-2)', marginBottom: 'var(--space-1)' }}>
                  <Skeleton variant="text" width="64px" height={12} />
                </div>
                {Array.from({ length: 2 }).map((_, itemIdx) => (
                  <div
                    key={itemIdx}
                    className="flex-row"
                    style={{ gap: '10px', height: '32px', padding: '0 var(--space-2)' }}
                  >
                    <Skeleton variant="text" width={16} height={16} />
                    <Skeleton variant="text" width="60%" height={12} />
                  </div>
                ))}
              </div>
            ))}

          {sections.map((sec) => (
            <div key={sec.title} className="sidebar__section">
              <div className="sidebar__section-label">{sec.title}</div>
              {sec.items.map((item) => {
                const isActive = pathname === item.href;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`nav-item ${isActive ? 'active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={onClose}
                  >
                    <span className="nav-item__icon">{item.icon}</span>
                    <span
                      style={{
                        flex: 1,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.label}
                    </span>
                    {item.badgeCount !== undefined && (
                      <span className="nav-item__badge" aria-label={`${item.badgeCount} pendentes`}>
                        {item.badgeCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div
          className="mono"
          style={{
            marginTop: 'auto',
            padding: 'var(--space-6) var(--space-2) 0',
            fontSize: 'var(--text-xs)',
            color: 'var(--text-tertiary)',
          }}
        >
          v{buildInfo.version}
          {activeSeason?.name ? ` · ${activeSeason.name}` : ''}
        </div>
      </aside>
    </>
  );
};
