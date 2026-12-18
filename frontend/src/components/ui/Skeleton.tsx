import type { CSSProperties } from 'react';

interface SkeletonProps {
  height?: string;
  width?: string;
  borderRadius?: string;
  animate?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function Skeleton({
  height = '20px',
  width = '100%',
  borderRadius = 'var(--radius-sm)',
  animate = true,
  className = '',
  style,
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`ui-skeleton ${animate ? 'ui-skeleton-animated' : ''} ${className}`.trim()}
      style={{
        height,
        width,
        borderRadius,
        ...style,
      }}
    />
  );
}
