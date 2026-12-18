import { useEffect, useRef, type RefObject } from 'react';

// Project a twisted ribbon of threads. Each side carries the same voice envelope.
export function VoiceRibbon({ audio, levels }: { audio: RefObject<HTMLAudioElement>; levels: number[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const player = audio.current;
    if (!el || !player || typeof CanvasRenderingContext2D === 'undefined') return;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    let frame = 0;
    let last = 0;
    let entrance = 0;
    let volume = 0;

    function render(now: number) {
      if (!ctx || !player || !el || !visible || document.hidden) return;
      if (!motion.matches && (!player.paused || entrance < 3 || volume > .01)) {
        frame = requestAnimationFrame(render);
        if (now - last < 31) return;
        entrance = Math.min(3, entrance + Math.min(50, now - last) / 1000);
      }
      last = now;
      const position = motion.matches ? 0 : player.currentTime;
      const level = player.paused ? 0 : (levels[Math.floor(position * 25)] ?? 0) / 32;
      volume += ((motion.matches ? 0 : level) - volume) * .3;
      const phase = (motion.matches ? 0 : (1 - entrance / 3) ** 3 * -3) + position * 2.8;
      const { width, height } = el;
      ctx.clearRect(0, 0, width, height);
      const color = ctx.createLinearGradient(0, 0, width, 0);
      ['#ff9256','#ff566a','#e43191','#9a38b8','#cf36a9','#ff596f','#ffb552'].forEach((c,i) =>
        color.addColorStop(i / 6, c));
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(.8, width / 1600);
      const samples = Math.min(340, Math.ceil(width / 3));
      for (let i = 0; i < 88; i++) {
        const v = i / 87 * 2 - 1;
        ctx.beginPath();
        for (let j = 0; j <= samples; j++) {
          const x = j / samples;
          const distance = Math.abs(x - .5) * 2;
          const twist = distance * 12 + phase * .5 + v * 1.9 + x * 2;
          const radius = (.32 + .68 * Math.sin(Math.PI * distance) ** 2) * (.25 + volume * .14);
          const z = radius * Math.cos(twist);
          const lift = .13 * Math.sin(x * 17 + phase + 1.3) + radius * Math.sin(twist);
          const y = lift * (1 - .24 * v * v) / (1 - z * .54);
          ctx.lineTo(width * x, height * (.5 + y * Math.tanh(distance * 8)));
        }
        ctx.globalAlpha = i % 9 === 0 ? .82 : .34;
        ctx.stroke();
      }
    }

    function refresh() {
      cancelAnimationFrame(frame);
      last = 0;
      frame = requestAnimationFrame(render);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    const resize = new ResizeObserver(() => {
      const scale = Math.min(2, devicePixelRatio);
      el.width = Math.round(el.clientWidth * scale);
      el.height = Math.round(el.clientHeight * scale);
      refresh();
    });
    resize.observe(el);
    observer.observe(el);
    player.addEventListener('playing', refresh);
    player.addEventListener('ended', refresh);
    motion.addEventListener('change', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
      player.removeEventListener('playing', refresh);
      player.removeEventListener('ended', refresh);
      motion.removeEventListener('change', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [audio, levels]);

  return <canvas ref={canvas} aria-hidden="true" />;
}
