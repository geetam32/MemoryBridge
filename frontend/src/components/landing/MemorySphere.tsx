import { useEffect, useRef } from 'react';

// A rippling spherical surface sampled along latitude rings.
const rings = Array.from({ length: 74 }, (_, i) => {
  const latitude = (i / 73 - .5) * Math.PI;
  const radius = Math.cos(latitude);
  const count = Math.ceil(150 * radius) + 6;
  return Array.from({ length: count }, (_, j) => {
    const longitude = j * Math.PI * 2 / count;
    return {
      x: radius * Math.cos(longitude), y: Math.sin(latitude), z: radius * Math.sin(longitude),
      wave: 3 * longitude + 6 * latitude, ripple: 5 * longitude - 4 * latitude,
    };
  });
});

export function MemorySphere({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const tilt = useRef(0);
  const elapsed = useRef(0);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof CanvasRenderingContext2D === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    let frame = 0;
    let last = 0;
    let target = tilt.current;
    const gradient = ctx.createLinearGradient(-160, -90, 150, 120);
    ['#52ebff', '#728aff', '#b77aff', '#fa69fb', '#ffb8ce'].forEach((color, i) =>
      gradient.addColorStop(i / 4, color));

    function draw(now: number) {
      if (!ctx || !canvas || !visible || document.hidden) return;
      if (!paused && !motion.matches) {
        frame = requestAnimationFrame(draw);
        if (now - last < 32) return;
        elapsed.current += Math.min(50, now - last) / 1000;
        tilt.current += (target - tilt.current) * .09;
      }
      last = now;
      const t = elapsed.current;
      const yaw = t * .28;
      const pitch = .44 + .24 * Math.sin(t * .54) + tilt.current;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const scale = canvas.width / 480;
      ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.width / 2);
      ctx.clearRect(-240, -240, 480, 480);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = ctx.fillStyle = gradient;
      ctx.lineWidth = .75;
      for (const ring of rings) {
        ctx.beginPath();
        for (const p of ring) {
          const r = 163 + 14 * Math.sin(p.wave + t) + 8 * Math.sin(p.ripple - t * .75);
          const side = p.x * cy - p.z * sy;
          const depth = p.z * cy + p.x * sy;
          const z = depth * cp + p.y * sp;
          const perspective = r / (1 - z * .15);
          const x = side * perspective;
          const y = (p.y * cp - depth * sp) * perspective;
          const size = 1.45 + z * .85;
          ctx.lineTo(x, y);
          ctx.globalAlpha = .62 + .35 * z;
          ctx.fillRect(x, y, size, size);
        }
        ctx.closePath();
        ctx.globalAlpha = .32;
        ctx.stroke();
      }
    }
    function refresh() {
      cancelAnimationFrame(frame);
      last = 0;
      frame = requestAnimationFrame(draw);
    }
    const bounds = new ResizeObserver(() => {
      canvas.width = canvas.height = Math.min(1100, Math.round(canvas.clientWidth * devicePixelRatio));
      refresh();
    });
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    function move(e: PointerEvent) {
      target = (e.clientY / innerHeight - .5) * 1.3;
    }
    bounds.observe(canvas);
    observer.observe(canvas);
    window.addEventListener('pointermove', move);
    motion.addEventListener('change', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelAnimationFrame(frame);
      bounds.disconnect();
      observer.disconnect();
      window.removeEventListener('pointermove', move);
      motion.removeEventListener('change', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [paused]);

  return <canvas ref={ref} aria-hidden="true" />;
}
