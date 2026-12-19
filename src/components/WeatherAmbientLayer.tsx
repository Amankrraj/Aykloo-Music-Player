import { useEffect, useRef } from 'react';
import { useWeatherTheme } from '../context/WeatherThemeContext';

interface WeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  length: number;
  phase: number;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.classList.contains('reduced-motion')) return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Subtle, non-blocking atmospheric background layer driven by the live weather
 * condition (rain streaks, storm shimmer, gentle snowflakes, fog veil, sunlit
 * clear wash, or clear night starlight).
 */
export function WeatherAmbientLayer() {
  const { activeCondition, isDay } = useWeatherTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isAnimatedParticles =
      activeCondition === 'rain' ||
      activeCondition === 'storm' ||
      activeCondition === 'snow' ||
      (activeCondition === 'clear' && !isDay);

    if (!isAnimatedParticles || prefersReducedMotion()) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const count =
      activeCondition === 'storm'
        ? 56
        : activeCondition === 'rain'
          ? 38
          : activeCondition === 'snow'
            ? 34
            : 28; // clear night subtle stars

    const particles: WeatherParticle[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx:
        activeCondition === 'rain' || activeCondition === 'storm'
          ? activeCondition === 'storm'
            ? -120
            : -65
          : activeCondition === 'snow'
            ? (Math.random() - 0.5) * 18
            : 0,
      vy:
        activeCondition === 'rain' || activeCondition === 'storm'
          ? (activeCondition === 'storm' ? 460 : 340) + Math.random() * 140
          : activeCondition === 'snow'
            ? 18 + Math.random() * 28
            : 0,
      size: activeCondition === 'snow' ? 1.4 + Math.random() * 2.2 : 0.8 + Math.random() * 1.3,
      alpha:
        activeCondition === 'rain'
          ? 0.14 + Math.random() * 0.16
          : activeCondition === 'storm'
            ? 0.18 + Math.random() * 0.2
            : activeCondition === 'snow'
              ? 0.18 + Math.random() * 0.26
              : 0.14 + Math.random() * 0.24,
      length: activeCondition === 'storm' ? 18 + Math.random() * 14 : 12 + Math.random() * 10,
      phase: Math.random() * Math.PI * 2,
    }));

    let rafId = 0;
    let last = performance.now();
    let stormFlash = 0;
    let nextFlashIn = 6 + Math.random() * 8;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      ctx.clearRect(0, 0, width, height);

      if (activeCondition === 'storm') {
        nextFlashIn -= dt;
        if (nextFlashIn <= 0) {
          stormFlash = 0.12;
          nextFlashIn = 7 + Math.random() * 10;
        }
        if (stormFlash > 0.002) {
          ctx.fillStyle = `rgba(199, 210, 254, ${stormFlash})`;
          ctx.fillRect(0, 0, width, height);
          stormFlash *= 0.88;
        }
      }

      if (activeCondition === 'rain' || activeCondition === 'storm') {
        ctx.lineCap = 'round';
        for (const p of particles) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y > height + 24 || p.x < -30) {
            p.x = Math.random() * (width + 120);
            p.y = -20 - Math.random() * 60;
          }
          ctx.strokeStyle = `rgba(186, 230, 253, ${p.alpha})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 0.032, p.y + p.length);
          ctx.stroke();
        }
      } else if (activeCondition === 'snow') {
        for (const p of particles) {
          p.phase += dt * 1.4;
          p.x += (p.vx + Math.sin(p.phase) * 14) * dt;
          p.y += p.vy * dt;
          if (p.y > height + 10) {
            p.y = -10;
            p.x = Math.random() * width;
          }
          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;
          ctx.fillStyle = `rgba(224, 242, 254, ${p.alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Clear night soft starlight shimmer
        for (const p of particles) {
          p.phase += dt * (0.9 + (p.size * 0.4));
          const a = p.alpha * (0.45 + Math.sin(p.phase) * 0.55);
          ctx.fillStyle = `rgba(224, 231, 255, ${a})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [activeCondition, isDay]);

  return (
    <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-[1] overflow-hidden">
      {/* Subtle Weather-Driven Radial Atmospheric Wash */}
      <div
        className="absolute inset-0 transition-[background,opacity] duration-1000"
        style={{
          background:
            activeCondition === 'fog' || activeCondition === 'cloudy'
              ? 'radial-gradient(ellipse at 50% -6%, rgba(var(--weather-tint-rgb), 0.22) 0%, rgba(var(--weather-glow-rgb), 0.08) 42%, transparent 72%)'
              : 'radial-gradient(ellipse at 50% -10%, rgba(var(--weather-tint-rgb), var(--weather-tint-alpha, 0.14)) 0%, rgba(var(--weather-glow-rgb), 0.05) 40%, transparent 70%)',
        }}
      />
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
