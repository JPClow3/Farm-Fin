import { AppModule } from './permissions';

export interface NavRouteConfig {
  href: string;
  label: string;
  module: AppModule;
}

export interface NavSectionConfig {
  title: string;
  items: NavRouteConfig[];
}

// Single source of truth for "Section > Page" breadcrumb context. Mirrors
// Sidebar.tsx's section/label structure (kept separate since Sidebar's own
// list also carries icons and live badge counts).
export const NAV_SECTIONS: NavSectionConfig[] = [
  {
    title: 'Principal',
    items: [
      { href: '/', label: 'Painel', module: 'dashboard' },
      { href: '/fluxo-de-caixa', label: 'Fluxo de caixa', module: 'fluxo-de-caixa' },
    ],
  },
  {
    title: 'Financeiro',
    items: [
      { href: '/contas-a-pagar', label: 'Contas a pagar', module: 'contas-a-pagar' },
      { href: '/contas-a-receber', label: 'Contas a receber', module: 'contas-a-receber' },
      { href: '/conciliacao', label: 'Conciliação bancária', module: 'conciliacao' },
    ],
  },
  {
    title: 'Operação e custos',
    items: [
      { href: '/estoque', label: 'Estoque de insumos', module: 'estoque' },
      { href: '/custos', label: 'Custo por talhão', module: 'custos' },
    ],
  },
  {
    title: 'Contábil e fiscal',
    items: [
      { href: '/dre', label: 'DRE agrícola', module: 'dre' },
      { href: '/lcdpr', label: 'LCDPR', module: 'lcdpr' },
    ],
  },
  {
    title: 'Sistema',
    items: [
      { href: '/cadastros', label: 'Cadastros', module: 'cadastros' },
      { href: '/configuracoes', label: 'Configurações', module: 'configuracoes' },
    ],
  },
  {
    title: 'Atividades acadêmicas',
    items: [
      {
        href: '/atividades/processador-nf',
        label: 'Leitura de NF',
        module: 'processador-nf',
      },
      { href: '/atividades/consulta', label: 'Consulta financeira', module: 'processador-nf' },
      { href: '/atividades/pessoas', label: 'Pessoas', module: 'processador-nf' },
      { href: '/atividades/classificacoes', label: 'Classificações', module: 'processador-nf' },
      {
        href: '/atividades/contas-a-pagar',
        label: 'Registrar contas a pagar',
        module: 'processador-nf',
      },
      {
        href: '/atividades/contas-a-receber',
        label: 'Registrar contas a receber',
        module: 'processador-nf',
      },
    ],
  },
];

export function findNavContext(pathname: string): { section: string; item: NavRouteConfig } | null {
  for (const section of NAV_SECTIONS) {
    const item = section.items.find((i) => i.href === pathname);
    if (item) return { section: section.title, item };
  }
  return null;
}
