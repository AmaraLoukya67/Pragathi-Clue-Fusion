import { useEffect, useRef } from 'react';

interface FloatingGlyph {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  symbol: string;
  color: string;
  kind: 'symbol' | 'puzzle';
  rotation: number;
  vRot: number;
}

const SYMBOLS = ['{ }', '< />', '0x1F', 'λ', 'O(1)', '&&', '=>', 'SQL', 'AI', '::'];

export function CyberBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pointer = { x: width * 0.5, y: height * 0.35, active: false };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const glyphCount = Math.min(24, Math.max(12, Math.floor((width * height) / 76000)));
    const glyphs: FloatingGlyph[] = Array.from({ length: glyphCount }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.12 - Math.random() * 0.22,
      size: idx % 3 === 0 ? 19 + Math.random() * 7 : 12 + Math.random() * 4,
      alpha: 0.1 + Math.random() * 0.1,
      symbol: SYMBOLS[idx % SYMBOLS.length],
      color: idx % 2 === 0 ? '2, 132, 199' : '79, 70, 229',
      kind: idx % 4 === 0 ? 'puzzle' : 'symbol',
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.004,
    }));

    const circuitNodes = Array.from({ length: 16 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.14,
      vy: (Math.random() - 0.5) * 0.14,
    }));

    const drawPuzzlePiece = (
      x: number,
      y: number,
      size: number,
      rot: number,
      color: string,
      alpha: number
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.strokeStyle = `rgba(${color}, ${alpha})`;
      ctx.lineWidth = 1.3;
      const s = size * 0.5;
      ctx.beginPath();
      ctx.moveTo(-s, -s);
      ctx.lineTo(-s * 0.25, -s);
      ctx.arc(0, -s, s * 0.25, Math.PI, 0, false);
      ctx.lineTo(s, -s);
      ctx.lineTo(s, -s * 0.25);
      ctx.arc(s, 0, s * 0.25, -Math.PI / 2, Math.PI / 2, false);
      ctx.lineTo(s, s);
      ctx.lineTo(-s, s);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    };

    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let rafId = 0;

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      if (pointer.active) {
        const grad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 320);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
        grad.addColorStop(0.5, 'rgba(99, 102, 241, 0.05)');
        grad.addColorStop(1, 'rgba(244, 248, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Soft daylight circuit grid
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.06)';
      ctx.lineWidth = 1;
      const gridStep = 96;
      for (let gx = 0; gx < width; gx += gridStep) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 0; gy < height; gy += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      for (let i = 0; i < circuitNodes.length; i++) {
        const a = circuitNodes[i];
        if (!prefersReduced) {
          a.x += a.vx;
          a.y += a.vy;
          if (a.x < 0 || a.x > width) a.vx *= -1;
          if (a.y < 0 || a.y > height) a.vy *= -1;
        }
        ctx.fillStyle = 'rgba(2, 132, 199, 0.2)';
        ctx.beginPath();
        ctx.arc(a.x, a.y, 2, 0, Math.PI * 2);
        ctx.fill();

        for (let j = i + 1; j < circuitNodes.length; j++) {
          const b = circuitNodes[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist < 200) {
            ctx.strokeStyle = `rgba(37, 99, 235, ${(1 - dist / 200) * 0.1})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const g of glyphs) {
        if (!prefersReduced) {
          g.x += g.vx;
          g.y += g.vy;
          g.rotation += g.vRot;
          if (g.y < -40) {
            g.y = height + 40;
            g.x = Math.random() * width;
          }
          if (g.x < -40) g.x = width + 40;
          if (g.x > width + 40) g.x = -40;
        }

        if (g.kind === 'puzzle') {
          drawPuzzlePiece(g.x, g.y, g.size, g.rotation, g.color, g.alpha);
        } else {
          ctx.font = `600 ${Math.round(g.size)}px "JetBrains Mono", monospace`;
          ctx.fillStyle = `rgba(${g.color}, ${g.alpha})`;
          ctx.fillText(g.symbol, g.x, g.y);
        }
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-gradient-to-br from-[#F8FBFF] via-[#EFF6FF] to-[#EEF2FF]">
      <div
        className="absolute -top-32 left-1/4 h-[480px] w-[480px] rounded-full opacity-45 blur-[120px]"
        style={{ background: 'radial-gradient(circle, rgba(125,211,252,0.45), transparent 70%)' }}
      />
      <div
        className="absolute bottom-0 right-1/5 h-[440px] w-[440px] rounded-full opacity-35 blur-[130px]"
        style={{ background: 'radial-gradient(circle, rgba(196,181,253,0.42), transparent 70%)' }}
      />
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />
    </div>
  );
}
