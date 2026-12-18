import { useEffect, useRef } from 'react';

export const hubs = [[115, 344], [183, 215], [295, 137], [423, 147], [535, 230], [585, 357]];

type Point = { x: number; y: number; z: number; size: number };
type Curve = [Point, Point, Point, Point];

// Seed the geometry so the tree keeps its shape when the language or selection changes.
function growTree() {
  let seed = 123;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const spread = (range: number) => (random() - .5) * range;
  const point = (x: number, y: number, z: number, size = 0) => ({ x, y, z, size });
  return hubs.map(([x, y], index) => {
    const leaves: Point[] = [];
    const twigs: Curve[] = [];
    const strands: Curve[] = [];
    const hub = point(x, y, 0);
    for (let i = 0; i < 25; i++) {
      const base = point(350 + spread(46), 561, spread(42));
      const fork = point(350 + (x - 350) * .12 + spread(36), 386 + spread(90), spread(68));
      strands.push([base, point(295 + spread(80), 495, spread(75)),
        point(395 + spread(60), 466, spread(45)), fork]);
      strands.push([fork, point(fork.x + spread(55), y * .26 + fork.y * .74, spread(65)),
        point(x + (350 - x) * .3, y + 40 + spread(76), spread(75)), hub]);
      const angle = random() * Math.PI * 2;
      const radius = 45 + random() * 207;
      const root = point(350 + Math.cos(angle) * radius, 567 + Math.sin(angle) * radius * .18, spread(65), 1);
      strands.push([base, point(base.x + spread(48), 580, 0),
        point(root.x + spread(70), root.y + spread(22), 0), root]);
      leaves.push(root);
    }

    // Fan out into smaller clusters, with the outer branches growing sideways.
    function branch(start: Point, angle: number, length: number, level: number) {
      const end = point(start.x + Math.sin(angle) * length, start.y - Math.cos(angle) * length,
        start.z + spread(length * 1.4), random() * 1.9 + .65);
      twigs.push([start, point(start.x, start.y - length * .4, start.z),
        point(end.x, end.y + length * .35, end.z), end]);
      leaves.push(end);
      if (level > 0) {
        for (const shift of [-.94, 0, .94]) {
          branch(end, angle + shift + spread(.65), length * (.52 + random() * .19), level - 1);
        }
      } else {
        for (let i = 0; i < 5; i++) {
          leaves.push(point(end.x + spread(33), end.y + spread(33), end.z + spread(48), random() * 1.8 + .4));
        }
      }
    }
    for (let i = 0; i < 11; i++) {
      branch(hub, (index - 2.5) * .37 + (i - 5) * .34, 25 + random() * 27, 3);
    }
    return { leaves, strands, twigs };
  });
}

type Projected = { x: number; y: number };
function pulse(ctx: CanvasRenderingContext2D, curve: Projected[], t: number) {
  const u = 1 - t;
  const axis = (k: 'x' | 'y') => u ** 3 * curve[0][k] + 3 * u * u * t * curve[1][k]
    + 3 * u * t * t * curve[2][k] + t ** 3 * curve[3][k];
  ctx.moveTo(axis('x') + 2.4, axis('y'));
  ctx.arc(axis('x'), axis('y'), 2.4, 0, 2 * Math.PI);
}

export function NetworkTree({ active, paused }: { active: number; paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const tree = useRef<ReturnType<typeof growTree>>();
  const clock = useRef(0);
  const lean = useRef(0);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof CanvasRenderingContext2D === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const branches = tree.current ??= growTree();
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    let frame = 0;
    let last = 0;
    let target = lean.current;

    function render(context: CanvasRenderingContext2D, width: number) {
      const t = clock.current;
      const angle = .25 * Math.sin(t * .42) + lean.current;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      // Keep the six junctions registered with their stationary HTML controls.
      const project = (p: Point) => ({
        x: p.x + sin * p.z,
        y: p.y + (p.y - 340) * p.z * cos / 1200,
      });
      const scale = width / 700;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, 700, 700);
      context.globalCompositeOperation = 'lighter';
      branches.forEach(({ strands, leaves, twigs }, i) => {
        const selected = active === i;
        const color = selected ? '#ffcd7c' : ['#31bfff', '#26f5dc', '#65cbff', '#91a7ff', '#47fbdc', '#568bff'][i];
        context.strokeStyle = context.fillStyle = color;
        const signals: Projected[][] = [];
        for (const curves of [twigs, strands]) {
          context.beginPath();
          context.globalAlpha = curves === strands ? .21 : .28;
          context.lineWidth = curves === strands ? 1.15 : .78;
          curves.forEach((curve, j) => {
            const [a,b,c,d] = curve.map(project);
            context.moveTo(a.x, a.y);
            context.bezierCurveTo(b.x,b.y,c.x,c.y,d.x,d.y);
            if (selected && curves === strands && j < 18) signals.push([a,b,c,d]);
          });
          context.stroke();
        }
        leaves.forEach(p => {
          const v = project(p);
          context.globalAlpha = .5 + .32 * Math.sin(p.x + p.z + t * 1.6);
          context.fillRect(v.x, v.y, p.size, p.size);
        });
        if (selected) {
          context.beginPath();
          context.globalAlpha = .95;
          signals.forEach((curve, j) => {
            const progress = (t * .52 + Math.floor(j / 3) / 6) % 1;
            const part = Math.floor(progress * 3);
            if ((j + 1) % 3 === part) pulse(context, curve, part ? progress * 3 - part : 1 - progress * 3);
          });
          context.shadowColor = color;
          context.shadowBlur = 12;
          context.fill();
          context.shadowBlur = 0;
        }
      });
    }

    function draw(now: number) {
      if (!visible || document.hidden || !ctx || !canvas) return;
      if (!paused && !motion.matches) {
        frame = requestAnimationFrame(draw);
        if (now - last < 40) return;
        clock.current += Math.min(now - last, 60) / 1000;
        lean.current += (target - lean.current) * .09;
      }
      last = now;
      render(ctx, canvas.width);
    }
    function refresh() {
      cancelAnimationFrame(frame);
      last = 0;
      frame = requestAnimationFrame(draw);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    const resize = new ResizeObserver(() => {
      canvas.width = canvas.height = Math.min(1400, Math.round(canvas.clientWidth * devicePixelRatio));
      refresh();
    });
    const move = (e: PointerEvent) => { target = (e.clientX / innerWidth - .5) * .75; };
    observer.observe(canvas);
    resize.observe(canvas);
    window.addEventListener('pointermove', move);
    document.addEventListener('visibilitychange', refresh);
    motion.addEventListener('change', refresh);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      window.removeEventListener('pointermove', move);
      document.removeEventListener('visibilitychange', refresh);
      motion.removeEventListener('change', refresh);
    };
  }, [active, paused]);
  return <canvas ref={ref} aria-hidden="true" />;
}
