import { useEffect, useRef } from 'react';

type Context = CanvasRenderingContext2D;
type Rib = [number, number, number, number, number, number];

// Cubic curves radiating from the thorax. The end points trace the scalloped edges.
const forewing: Rib[] = [
  [55, -121, 198, -190, 286, -202],
  [70, -98, 211, -195, 306, -197],
  [119, -142, 265, -174, 309, -161],
  [62, -45, 256, -180, 288, -106],
  [106, -90, 235, -93, 267, -72],
  [126, -44, 196, -98, 249, -38],
  [60, -20, 198, -37, 222, -11],
  [85, -19, 141, -9, 199, 5],
  [73, 33, 145, 34, 165, 14],
];
const hindwing: Rib[] = [
  [69, 2, 141, -13, 175, 4],
  [77, 18, 151, -20, 188, 32],
  [81, 10, 182, -5, 197, 72],
  [106, 30, 165, 20, 190, 110],
  [49, 43, 171, 47, 171, 144],
  [75, 45, 135, 94, 138, 168],
  [83, 107, 82, 129, 102, 182],
  [47, 81, 58, 152, 69, 168],
  [38, 59, 3, 139, 49, 158],
];

const colors = [
  ['#311096', '#2520ca', '#3161fa', '#89bdff', '#604aff'],
  ['#2c0c7f', '#3b02cc', '#4932ff', '#9053ff', '#7e13ef'],
  ['#48078c', '#6114df', '#c822fa', '#ff649f', '#ffa466'],
  ['#2c136e', '#3421c4', '#7015f8', '#d540ff', '#ff6687'],
];

function noise() {
  let seed = 5943;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function dot(ctx: Context, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fill();
}

function point(a: number, b: number, c: number, t: number) {
  const s = 1 - t;
  return t * (3 * s * s * a + 3 * s * t * b + t * t * c);
}

// Render the silk and fine dust once, at higher resolution than the displayed wing.
function wingTexture(ribs: Rib[], palette: number[]) {
  const canvas = document.createElement('canvas');
  canvas.width = 360 * 3;
  canvas.height = 270 * 3;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(3, 3);
  ctx.translate(10, ribs === forewing ? 232 : 50);
  const random = noise();

  for (let i = 0; i < ribs.length - 1; i++) {
    const start = ribs[i];
    const end = ribs[i + 1];
    const ink = ctx.createLinearGradient(0, 0, end[4], end[5]);
    const light = ctx.createLinearGradient(0, 0, end[4], end[5]);
    colors[palette[i]].forEach((color, k) => ink.addColorStop(k / 4, color));
    light.addColorStop(0, '#9d70ff');
    light.addColorStop(0.48, '#e0e5ff');
    light.addColorStop(1, '#fffaff');
    for (let j = 0; j < 165; j++) {
      const t = j / 164;
      const fringe = j % 11 === 0;
      const jitter = fringe ? 18 : 3;
      const bend = Math.sin(Math.PI * t);
      const [a, b, c, d, x, y] = start.map((v, k) => {
        const spread = (random() - 0.5) * jitter;
        const curl = k === 3 ? 17 * Math.sin(2 * Math.PI * t) : 0;
        const arc = k === 4 ? 6 : k === 5 ? (i > 3 ? 6 : -4) : 0;
        return v + (end[k] - v) * t + spread + curl + bend * arc;
      });
      const sheen = j % 12 === 0 || j === 164;
      ctx.strokeStyle = sheen ? light : ink;
      ctx.globalAlpha = sheen ? 0.7 : 0.16 + random() * 0.62;
      ctx.lineWidth = fringe ? 0.38 : 0.34 + random() * 0.86;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(a, b, c, d, x, y);
      ctx.stroke();

      for (let k = 0; k < 5; k++) {
        const u = k === 0 ? 1 : Math.sqrt(random());
        const drift = fringe ? 30 : 5;
        ctx.globalAlpha = 0.32 + random() * 0.68;
        ctx.fillStyle = random() > 0.58 ? ink : '#fffcff';
        dot(ctx, point(a, c, x, u) + (random() - 0.5) * drift,
          point(b, d, y, u) + (random() - 0.5) * drift, 0.18 + random() ** 4 * 1.3);
      }
    }
  }
  return canvas;
}

function drawBody(ctx: Context) {
  const shell = ctx.createLinearGradient(-7, 0, 7, 0);
  shell.addColorStop(0, '#2b0e77');
  shell.addColorStop(0.33, '#a784ff');
  shell.addColorStop(0.6, '#4f22bc');
  shell.addColorStop(1, '#241566');
  ctx.fillStyle = shell;
  ctx.strokeStyle = '#6635cf';
  ctx.lineWidth = 1.35;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.bezierCurveTo(side * 6, -53, side * 18, -87, side * 53, -105);
    ctx.stroke();
    dot(ctx, side * 53, -105, 2.2);
  }
  ctx.beginPath();
  ctx.ellipse(0, 26, 5, 45, 0, 0, Math.PI * 2);
  ctx.ellipse(0, -6, 8, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  dot(ctx, 0, -29, 6);
}

// Sample one still frame so particles meet the same wing geometry used in the hero.
function assemble(ctx: Context) {
  const size = ctx.canvas.width;
  const pixels = ctx.getImageData(0, 0, size, size).data;
  const random = noise();
  const sparks: Array<{
    x: number;
    y: number;
    spin: number;
    delay: number;
    radius: number;
    color: string;
  }> = [];
  for (let i = 0; i < 9600; i++) {
    const x = random(), y = random();
    const offset = (Math.floor(y * size) * size + Math.floor(x * size)) * 4;
    if (pixels[offset + 3] < 54) continue;
    sparks.push({
      x, y, spin: random() * 6.28, delay: random() * .35, radius: .15 + random() * .55,
      color: `rgb(${pixels[offset]},${pixels[offset+1]},${pixels[offset+2]})`,
    });
  }
  return (time: number) => {
    const width = ctx.canvas.width;
    ctx.save();
    ctx.setTransform(width, 0, 0, width, 0, 0);
    const blend = Math.min(1, Math.max(0, (time - 1.8) / .65));
    ctx.globalCompositeOperation = 'destination-in';
    ctx.globalAlpha = blend;
    ctx.fillRect(0, 0, 1, 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1 - blend;
    for (const spark of sparks) {
      const left = Math.max(0, 1 - (time / 2.25 - spark.delay) / .65);
      const distance = left * left * spark.radius;
      const angle = spark.spin + left * 2.6;
      ctx.fillStyle = spark.color;
      ctx.fillRect(spark.x + distance * Math.cos(angle), spark.y + distance * Math.sin(angle), .005, .005);
    }
    ctx.restore();
  };
}

export function MemoryButterfly({ paused, finale = false }: { paused: boolean; finale?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const layers = useRef<HTMLCanvasElement[] | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof CanvasRenderingContext2D === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const random = noise();
    const dust = Array.from({ length: 235 }, () => ({
      x: (random() - 0.5) * 635,
      y: (random() - 0.5) * 575,
      z: random() - 0.5,
      phase: random() * 2 * Math.PI,
      size: 0.45 + random() ** 4 * 2.25,
    }));
    const target = { ...pointer.current };
    let particles: ReturnType<typeof assemble> | undefined;
    let visible = !finale;
    let frame = 0;
    let last = 0;

    function draw(ctx: Context, size: number) {
      const time = finale ? Math.max(0, elapsed.current - 2.45) : elapsed.current;
      const { x, y } = pointer.current;
      const scale = size / 668;
      ctx.setTransform(scale, 0, 0, scale, size / 2, size / 2);
      ctx.clearRect(-335, -335, 670, 670);
      for (const p of dust) {
        const wave = Math.sin(time * 1.3 + p.phase);
        ctx.fillStyle = p.z > 0.3 ? '#ff926c' : p.z < 0 ? '#7734ef' : '#485af5';
        ctx.globalAlpha = (0.46 + 0.32 * wave) * (1 - (p.x / 330) ** 6);
        dot(ctx, p.x + x * p.z * 38 + wave * 7, p.y + y * p.z * 38 +
          10 * Math.cos(time * 0.8 + p.phase), p.size);
      }
      ctx.globalAlpha = 1;
      ctx.translate(-58 + x * 7, 40 + y * 7 + Math.sin(time * 1.6) * 8);
      ctx.rotate(0.43 + 0.032 * Math.sin(time * 1.2) + x * 0.053);
      const pitch = 0.16 + y * 0.2;
      const yaw = 0.125 + x * 0.21 + Math.sin(time * 1.1) * 0.042;
      const beat = time * 2.65;
      layers.current ??= [
        wingTexture(hindwing, [1, 0, 0, 1, 3, 2, 2, 1]),
        wingTexture(forewing, [1, 2, 2, 3, 1, 0, 0, 1]),
      ];
      layers.current.forEach((layer, index) => {
        for (const side of [-1, 1]) {
          ctx.save();
          // Project a hinged wing onto the view plane. Hindwings trail each stroke.
          const phase = beat + index * 0.44;
          const fold = 0.36 - 0.33 * Math.cos(phase) + 0.08 * Math.sin(phase * 2);
          const angle = fold - side * yaw;
          ctx.transform(side * Math.cos(angle), -Math.sin(angle) * Math.sin(pitch),
            0, Math.cos(pitch), 0, index ? -6 : 3);
          ctx.drawImage(layer, -10, index ? -232 : -50, 360, 270);
          ctx.fillStyle = '#fff';
          const ribs = index ? forewing : hindwing;
          for (let j = 0; j < 48; j++) {
            const [a, b, c, d, ex, ey] = ribs[j % ribs.length];
            const u = (time * (0.1 + (j % 4) * 0.025) + j * 0.618) % 1;
            ctx.globalAlpha = Math.sin(Math.PI * u);
            dot(ctx, point(a, c, ex, u), point(b, d, ey, u), j % 7 ? 0.85 : 1.8);
          }
          ctx.restore();
        }
      });
      drawBody(ctx);
    }

    const animate = (now: number) => {
      frame = 0;
      if (!visible || document.hidden) return;
      const playing = !paused && !motion.matches && (!finale || elapsed.current < 4.8);
      if (playing) {
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
        elapsed.current += dt;
        last = now;
        pointer.current.x += (target.x - pointer.current.x) * (1 - Math.exp(-5 * dt));
        pointer.current.y += (target.y - pointer.current.y) * (1 - Math.exp(-5 * dt));
        frame = requestAnimationFrame(animate);
      }
      if (!canvas.width) return;
      draw(ctx, canvas.width);
      if (finale && playing && elapsed.current < 2.45) {
        particles ??= assemble(ctx);
        particles(elapsed.current);
      } else {
        particles = undefined;
      }
    };
    const refresh = () => {
      cancelAnimationFrame(frame);
      last = 0;
      frame = requestAnimationFrame(animate);
    };
    const resize = () => {
      const size = Math.min(1600, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)));
      if (canvas.width !== size) canvas.width = canvas.height = size;
      refresh();
    };
    const move = (event: PointerEvent) => {
      target.x = (event.clientX / window.innerWidth) * 2 - 1;
      target.y = (event.clientY / window.innerHeight) * 2 - 1;
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    const bounds = new ResizeObserver(resize);
    observer.observe(canvas);
    bounds.observe(canvas);
    motion.addEventListener('change', refresh);
    window.addEventListener('pointermove', move);
    document.addEventListener('visibilitychange', refresh);
    resize();
    return () => {
      observer.disconnect();
      bounds.disconnect();
      motion.removeEventListener('change', refresh);
      window.removeEventListener('pointermove', move);
      document.removeEventListener('visibilitychange', refresh);
      cancelAnimationFrame(frame);
    };
  }, [paused, finale]);

  return <canvas ref={ref} aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%' }} />;
}
