import type { ReactNode } from 'react';

type Props = { label: string; className?: string; children: ReactNode };

export const DesktopIcon = ({ label, className, children }: Props) => (
  <div className={className}>
    {children}
    <span data-part="desktop-icon-label">{label}</span>
  </div>
);

export const MainframeHdIcon = () => (
  <svg width={40} height={32} viewBox="0 0 40 32" aria-hidden>
    <rect x={0.5} y={0.5} width={39} height={31} fill="#C9C9C9" stroke="#000" strokeWidth={1} />
    <rect x={0.5} y={0.5} width={39} height={8} fill="#E9E9E9" stroke="#000" strokeWidth={1} />
    <line x1={6} y1={22} x2={34} y2={22} stroke="#888" strokeWidth={1} />
    <circle cx={34} cy={4.5} r={1.5} fill="#2FAE3A" />
  </svg>
);

export const TrashIcon = () => (
  <svg width={30} height={36} viewBox="0 0 30 36" aria-hidden>
    <rect x={2.5} y={6.5} width={25} height={28} fill="#D6D6D6" stroke="#000" strokeWidth={1} />
    <rect x={0.5} y={0.5} width={29} height={6} fill="#E9E9E9" stroke="#000" strokeWidth={1} />
    <line x1={10} y1={12} x2={10} y2={32} stroke="#999" strokeWidth={1} />
    <line x1={15} y1={12} x2={15} y2={32} stroke="#999" strokeWidth={1} />
    <line x1={20} y1={12} x2={20} y2={32} stroke="#999" strokeWidth={1} />
  </svg>
);
