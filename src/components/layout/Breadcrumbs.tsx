'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { findNavContext } from '../../lib/navigation';

export const Breadcrumbs: React.FC = () => {
  const pathname = usePathname();
  const context = findNavContext(pathname || '/');

  if (!context || context.item.href === '/') {
    return null;
  }

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex-row items-center"
      style={{
        gap: 'var(--space-1)',
        fontSize: 'var(--text-xs)',
        color: 'var(--text-tertiary)',
        marginBottom: 'var(--space-3)',
      }}
    >
      <Link
        href="/"
        className="flex-row items-center"
        style={{ color: 'var(--text-tertiary)', textDecoration: 'none' }}
      >
        Painel
      </Link>
      <ChevronRight size={12} strokeWidth={1.5} aria-hidden="true" />
      <span>{context.section}</span>
      <ChevronRight size={12} strokeWidth={1.5} aria-hidden="true" />
      <span style={{ color: 'var(--text-secondary)' }} aria-current="page">
        {context.item.label}
      </span>
    </nav>
  );
};
