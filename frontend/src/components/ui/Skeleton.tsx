interface SkeletonProps {
  height?: string;
  width?: string;
  borderRadius?: string;
}

export function Skeleton({
  height = '20px',
  width = '100%',
  borderRadius = 'var(--radius-sm)',
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      style={{
        height,
        width,
        borderRadius,
        background: 'linear-gradient(90deg, #e9eaf0 25%, #f4f5f9 50%, #e9eaf0 75%)',
      }}
    />
  );
}
