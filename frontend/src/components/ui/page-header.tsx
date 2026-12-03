import React from 'react';
import { Badge, type BadgeTone } from './badge';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: { label: string; tone?: BadgeTone };
  action?: React.ReactNode;
  back?: React.ReactNode;
}

/** Título grande del sistema (34/41, bold), con subtítulo y acciones a la derecha. */
export function PageHeader({ title, subtitle, badge, action, back }: PageHeaderProps) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <div className="flex min-w-0 items-center gap-3">
        {back}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="large-title">{title}</h1>
            {badge && (
              <Badge tone={badge.tone ?? 'success'} dot>
                {badge.label}
              </Badge>
            )}
          </div>
          {subtitle && <p className="mt-0.5 text-[15px] leading-5 text-label-2">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
