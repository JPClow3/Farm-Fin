import React from 'react';
import { Skeleton } from './Skeleton';

export interface KpiCardProps {
  label: string;
  value: string;
  icon?: React.ReactNode;
  iconColor?: 'green' | 'amber' | 'red' | 'blue' | 'terra';
  trend?: {
    value: string;
    direction: 'up' | 'down';
    label?: string;
  };
  subtext?: string;
  className?: string;
  onClick?: () => void;
  loading?: boolean;
  variant?: 'default' | 'highlight' | 'accent';
  featuredBadge?: string;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  icon,
  trend,
  subtext,
  className = '',
  onClick,
  loading = false,
  variant = 'default',
  featuredBadge,
}) => {
  const variantClass =
    variant === 'highlight'
      ? 'kpi-card--highlight'
      : variant === 'accent'
        ? 'kpi-card--accent'
        : '';

  if (loading) {
    return (
      <div className={`kpi-card ${variantClass} ${className}`.trim()}>
        <Skeleton variant="text" width="60%" height={12} />
        <Skeleton variant="title" width="70%" height={24} />
        <Skeleton variant="text" width="45%" height={12} />
      </div>
    );
  }

  return (
    <div
      className={`kpi-card ${variantClass} ${onClick ? 'cursor-pointer' : ''} ${className}`.trim()}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      style={{ cursor: onClick ? 'pointer' : 'default' }}
    >
      {featuredBadge && (
        <span className="kpi-card__featured-badge">{featuredBadge}</span>
      )}
      <div className="kpi-card__header">
        <span className="kpi-card__label">{label}</span>
        {icon && (
          <span className="kpi-card__icon" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <div className="kpi-card__value">{value}</div>
      {(trend || subtext) && (
        <div className="kpi-card__footer">
          {trend && (
            <span className={`kpi-card__trend kpi-card__trend--${trend.direction}`}>
              {trend.direction === 'up' ? '↑' : '↓'} {trend.value}
            </span>
          )}
          {subtext && <span className="kpi-card__subtext">{subtext}</span>}
          {trend?.label && !subtext && <span className="kpi-card__subtext">{trend.label}</span>}
        </div>
      )}
    </div>
  );
};
