import { useEffect, useRef } from 'react';
import { useWeatherTheme, type Season } from '../context/WeatherThemeContext';

interface IceHockeyRinkAnimationProps {
  /** When true (search bar clicked / focused or has text), players scatter and the surface clears away. When false, it returns seamlessly. */
  isScattering: boolean;
  /** Horizontal ratio (0..1) where the user clicked/tapped so clearing radiates directly from that point. */
  meltOriginX?: number;
  /** Safe horizontal inset (px) so goal nets & active play stay clear of left/right buttons. */
  padLeft?: number;
  padRight?: number;
  /** Slightly smaller skater scale for the compact desktop top search pill. */
  compact?: boolean;
  className?: string;
}

type RinkPhase = 'freezing' | 'playing' | 'melting' | 'melted';

interface Skater {
  id: number;
  team: 0 | 1;
  role: 'goalie' | 'forward' | 'wing';
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  stridePhase: number;
  shotSwing: number;
  homeRatio: number;
  laneRatio: number;
  celebrateTimer: number;
}

interface Puck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ownerId: number | null;
  holdTimer: number;
  trail: { x: number; y: number }[];
  spin: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  tint: string;
  kind: 'snow' | 'drop' | 'mist' | 'petal' | 'leaf' | 'sparkle';
  rot: number;
  vrot: number;
}

interface AmbientDrift {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  rot: number;
  vrot: number;
  colorIdx: number;
}

interface FrostCrack {
  xRatio: number;
  yRatio: number;
  segments: Array<{ dx: number; dy: number }>;
}

interface TeamPalette {
  jersey: string;
  stripe: string;
  pants: string;
  helmet: string;
  stick: string;
}

interface SeasonTheme {
  bgStops: [string, string, string, string];
  floorStops: [string, string, string];
  horizonColor: string;
  sheenMid: string;
  sheenPeak: string;
  lineSecondary: string;
  linePrimary: string;
  circleStroke: string;
  centerDot: string;
  creaseFill: string;
  creaseStroke: string;
  netFrame: string;
  netMesh: string;
  goalFlashColors: [string, string];
  rimTop: string;
  rimBottom: string;
  meltEdgeColor: string;
  sprayColors: [string, string];
  mistColor: string;
  dropColor: string;
  usesSticks: boolean;
  hasSkates: boolean;
  ballKind: 'puck' | 'soccer' | 'beach' | 'autumn_ball';
  teams: [TeamPalette, TeamPalette];
  ambientKind: 'snow' | 'petal' | 'sparkle' | 'leaf';
  ambientColors: string[];
  ambientCount: number;
}

const SEASON_THEMES: Record<Season, SeasonTheme> = {
  winter: {
    bgStops: [
      'rgba(30, 88, 128, 0.94)',
      'rgba(42, 118, 162, 0.9)',
      'rgba(84, 168, 214, 0.88)',
      'rgba(24, 72, 110, 0.94)',
    ],
    floorStops: [
      'rgba(224, 242, 254, 0.24)',
      'rgba(186, 230, 253, 0.16)',
      'rgba(12, 74, 110, 0.28)',
    ],
    horizonColor: 'rgba(224, 242, 254, 0.32)',
    sheenMid: 'rgba(224,242,254,0.18)',
    sheenPeak: 'rgba(255,255,255,0.28)',
    lineSecondary: 'rgba(125, 211, 252, 0.56)',
    linePrimary: 'rgba(251, 113, 133, 0.72)',
    circleStroke: 'rgba(186, 230, 253, 0.62)',
    centerDot: 'rgba(251, 113, 133, 0.85)',
    creaseFill: 'rgba(125, 211, 252, 0.28)',
    creaseStroke: 'rgba(251, 113, 133, 0.62)',
    netFrame: '#F43F5E',
    netMesh: 'rgba(241, 245, 249, 0.56)',
    goalFlashColors: ['rgba(251, 113, 133,', 'rgba(125, 211, 252,'],
    rimTop: 'rgba(240, 249, 255, 0.38)',
    rimBottom: 'rgba(186, 230, 253, 0.32)',
    meltEdgeColor: 'rgba(224, 242, 254,',
    sprayColors: ['rgba(240, 249, 255, 0.94)', '#7DD3FC'],
    mistColor: 'rgba(224, 242, 254, 0.26)',
    dropColor: 'rgba(186, 230, 253, 0.88)',
    usesSticks: true,
    hasSkates: true,
    ballKind: 'puck',
    teams: [
      {
        jersey: '#38BDF8',
        stripe: '#E0F2FE',
        pants: '#0C4A6E',
        helmet: '#BAE6FD',
        stick: '#F8FAFC',
      },
      {
        jersey: '#FB7185',
        stripe: '#FFE4E6',
        pants: '#4C0519',
        helmet: '#FECDD3',
        stick: '#FDE68A',
      },
    ],
    ambientKind: 'snow',
    ambientColors: ['rgba(240, 249, 255, 0.78)', 'rgba(186, 230, 253, 0.62)'],
    ambientCount: 14,
  },
  spring: {
    bgStops: [
      'rgba(40, 108, 122, 0.92)',
      'rgba(36, 126, 98, 0.92)',
      'rgba(52, 152, 106, 0.9)',
      'rgba(22, 86, 62, 0.95)',
    ],
    floorStops: [
      'rgba(167, 243, 208, 0.22)',
      'rgba(74, 222, 128, 0.14)',
      'rgba(6, 78, 59, 0.28)',
    ],
    horizonColor: 'rgba(253, 207, 232, 0.42)',
    sheenMid: 'rgba(255,241,242,0.12)',
    sheenPeak: 'rgba(254,249,195,0.22)',
    lineSecondary: 'rgba(240, 253, 244, 0.34)',
    linePrimary: 'rgba(255, 255, 255, 0.62)',
    circleStroke: 'rgba(240, 253, 244, 0.56)',
    centerDot: 'rgba(255, 255, 255, 0.85)',
    creaseFill: 'rgba(240, 253, 244, 0.18)',
    creaseStroke: 'rgba(255, 255, 255, 0.55)',
    netFrame: '#FFFFFF',
    netMesh: 'rgba(240, 253, 244, 0.52)',
    goalFlashColors: ['rgba(244, 114, 182,', 'rgba(56, 189, 248,'],
    rimTop: 'rgba(253, 230, 240, 0.36)',
    rimBottom: 'rgba(134, 239, 172, 0.3)',
    meltEdgeColor: 'rgba(251, 207, 232,',
    sprayColors: ['rgba(251, 207, 232, 0.92)', 'rgba(187, 247, 208, 0.9)'],
    mistColor: 'rgba(253, 232, 240, 0.24)',
    dropColor: 'rgba(244, 114, 182, 0.85)',
    usesSticks: false,
    hasSkates: false,
    ballKind: 'soccer',
    teams: [
      {
        jersey: '#F472B6',
        stripe: '#FCE7F3',
        pants: '#831843',
        helmet: '#FBCFE8',
        stick: '#FFFFFF',
      },
      {
        jersey: '#38BDF8',
        stripe: '#E0F2FE',
        pants: '#0C4A6E',
        helmet: '#BAE6FD',
        stick: '#FFFFFF',
      },
    ],
    ambientKind: 'petal',
    ambientColors: ['rgba(251, 207, 232, 0.92)', 'rgba(255, 241, 242, 0.88)', 'rgba(244, 114, 182, 0.78)'],
    ambientCount: 14,
  },
  summer: {
    bgStops: [
      'rgba(14, 116, 144, 0.94)',
      'rgba(22, 152, 174, 0.9)',
      'rgba(202, 154, 82, 0.92)',
      'rgba(146, 102, 46, 0.95)',
    ],
    floorStops: [
      'rgba(254, 240, 138, 0.24)',
      'rgba(253, 186, 116, 0.16)',
      'rgba(120, 53, 15, 0.24)',
    ],
    horizonColor: 'rgba(186, 230, 253, 0.55)',
    sheenMid: 'rgba(254,240,138,0.16)',
    sheenPeak: 'rgba(255,251,235,0.32)',
    lineSecondary: 'rgba(255, 251, 235, 0.42)',
    linePrimary: 'rgba(255, 255, 255, 0.68)',
    circleStroke: 'rgba(255, 251, 235, 0.54)',
    centerDot: 'rgba(251, 146, 60, 0.88)',
    creaseFill: 'rgba(254, 249, 195, 0.2)',
    creaseStroke: 'rgba(255, 251, 235, 0.58)',
    netFrame: '#FDE68A',
    netMesh: 'rgba(255, 251, 235, 0.48)',
    goalFlashColors: ['rgba(251, 146, 60,', 'rgba(45, 212, 191,'],
    rimTop: 'rgba(186, 230, 253, 0.4)',
    rimBottom: 'rgba(253, 224, 71, 0.34)',
    meltEdgeColor: 'rgba(224, 242, 254,',
    sprayColors: ['rgba(254, 240, 138, 0.92)', 'rgba(153, 246, 228, 0.92)'],
    mistColor: 'rgba(254, 249, 195, 0.26)',
    dropColor: 'rgba(125, 211, 252, 0.88)',
    usesSticks: false,
    hasSkates: false,
    ballKind: 'beach',
    teams: [
      {
        jersey: '#FB7185',
        stripe: '#FEF08A',
        pants: '#9A3412',
        helmet: '#FDE68A',
        stick: '#FFFFFF',
      },
      {
        jersey: '#2DD4BF',
        stripe: '#CCFBF1',
        pants: '#115E59',
        helmet: '#99F6E4',
        stick: '#FFFFFF',
      },
    ],
    ambientKind: 'sparkle',
    ambientColors: ['rgba(254, 249, 195, 0.9)', 'rgba(186, 230, 253, 0.78)'],
    ambientCount: 12,
  },
  autumn: {
    bgStops: [
      'rgba(62, 42, 62, 0.94)',
      'rgba(108, 60, 48, 0.92)',
      'rgba(148, 86, 44, 0.9)',
      'rgba(78, 42, 26, 0.95)',
    ],
    floorStops: [
      'rgba(253, 186, 116, 0.2)',
      'rgba(180, 83, 9, 0.16)',
      'rgba(67, 20, 7, 0.28)',
    ],
    horizonColor: 'rgba(253, 186, 116, 0.36)',
    sheenMid: 'rgba(251,146,60,0.14)',
    sheenPeak: 'rgba(254,215,170,0.24)',
    lineSecondary: 'rgba(253, 186, 116, 0.42)',
    linePrimary: 'rgba(254, 243, 199, 0.6)',
    circleStroke: 'rgba(253, 186, 116, 0.5)',
    centerDot: 'rgba(251, 146, 60, 0.88)',
    creaseFill: 'rgba(251, 146, 60, 0.2)',
    creaseStroke: 'rgba(254, 215, 170, 0.56)',
    netFrame: '#F59E0B',
    netMesh: 'rgba(254, 243, 199, 0.48)',
    goalFlashColors: ['rgba(251, 146, 60,', 'rgba(244, 63, 94,'],
    rimTop: 'rgba(254, 215, 170, 0.34)',
    rimBottom: 'rgba(217, 119, 6, 0.32)',
    meltEdgeColor: 'rgba(253, 186, 116,',
    sprayColors: ['rgba(251, 146, 60, 0.92)', 'rgba(254, 240, 138, 0.9)'],
    mistColor: 'rgba(253, 186, 116, 0.22)',
    dropColor: 'rgba(234, 88, 12, 0.88)',
    usesSticks: true,
    hasSkates: false,
    ballKind: 'autumn_ball',
    teams: [
      {
        jersey: '#F59E0B',
        stripe: '#FEF3C7',
        pants: '#78350F',
        helmet: '#FDE68A',
        stick: '#FEF3C7',
      },
      {
        jersey: '#E11D48',
        stripe: '#FFE4E6',
        pants: '#4C0519',
        helmet: '#FECDD3',
        stick: '#FDE68A',
      },
    ],
    ambientKind: 'leaf',
    ambientColors: ['#FB923C', '#FBBF24', '#F43F5E', '#D97706'],
    ambientCount: 12,
  },
};

const FROST_CRACKS: FrostCrack[] = [
  {
    xRatio: 0.04,
    yRatio: 0.12,
    segments: [
      { dx: 14, dy: 9 },
      { dx: 24, dy: 4 },
      { dx: 30, dy: 12 },
    ],
  },
  {
    xRatio: 0.18,
    yRatio: 0.88,
    segments: [
      { dx: 10, dy: -10 },
      { dx: 20, dy: -6 },
    ],
  },
  {
    xRatio: 0.96,
    yRatio: 0.16,
    segments: [
      { dx: -16, dy: 10 },
      { dx: -26, dy: 5 },
      { dx: -34, dy: 13 },
    ],
  },
  {
    xRatio: 0.82,
    yRatio: 0.9,
    segments: [
      { dx: -12, dy: -11 },
      { dx: -24, dy: -7 },
    ],
  },
];

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.classList.contains('reduced-motion')) return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createSkaters(
  playLeft: number,
  playRight: number,
  iceTop: number,
  iceBottom: number,
  offIce: boolean
): Skater[] {
  const playW = Math.max(80, playRight - playLeft);
  const iceH = Math.max(12, iceBottom - iceTop);
  const defs: Array<{ team: 0 | 1; role: Skater['role']; homeRatio: number; laneRatio: number }> = [
    { team: 0, role: 'goalie', homeRatio: 0.08, laneRatio: 0.56 },
    { team: 0, role: 'wing', homeRatio: 0.27, laneRatio: 0.32 },
    { team: 0, role: 'forward', homeRatio: 0.43, laneRatio: 0.78 },
    { team: 1, role: 'forward', homeRatio: 0.57, laneRatio: 0.35 },
    { team: 1, role: 'wing', homeRatio: 0.73, laneRatio: 0.75 },
    { team: 1, role: 'goalie', homeRatio: 0.92, laneRatio: 0.56 },
  ];

  return defs.map((d, id) => {
    const targetX = playLeft + playW * d.homeRatio;
    const startX = offIce
      ? d.team === 0
        ? playLeft - 28 - (id % 3) * 16
        : playRight + 28 + (id % 3) * 16
      : targetX;
    return {
      id,
      team: d.team,
      role: d.role,
      x: startX,
      y: iceTop + iceH * d.laneRatio,
      vx: 0,
      vy: 0,
      facing: d.team === 0 ? 1 : -1,
      stridePhase: id * 1.15,
      shotSwing: 0,
      homeRatio: d.homeRatio,
      laneRatio: d.laneRatio,
      celebrateTimer: 0,
    };
  });
}

function createAmbientDrifts(width: number, height: number, count: number): AmbientDrift[] {
  return Array.from({ length: count }, (_, i) => ({
    x: Math.random() * Math.max(width, 260),
    y: Math.random() * Math.max(height, 44),
    vx: 6 + Math.random() * 14,
    vy: 6 + Math.random() * 14,
    size: 1.6 + Math.random() * 2.2,
    phase: Math.random() * Math.PI * 2,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 3.2,
    colorIdx: i,
  }));
}

function spawnSpray(particles: Particle[], theme: SeasonTheme, x: number, y: number, dirX: number, count: number) {
  const kind: Particle['kind'] =
    theme.ambientKind === 'petal'
      ? 'petal'
      : theme.ambientKind === 'leaf'
        ? 'leaf'
        : theme.ambientKind === 'sparkle'
          ? 'sparkle'
          : 'snow';
  for (let i = 0; i < count; i++) {
    if (particles.length > 130) particles.shift();
    particles.push({
      x: x + (Math.random() - 0.5) * 4,
      y: y + (Math.random() - 0.5) * 2,
      vx: -dirX * (18 + Math.random() * 48) + (Math.random() - 0.5) * 20,
      vy: -(12 + Math.random() * 34),
      life: 0,
      maxLife: 0.28 + Math.random() * 0.34,
      size: kind === 'leaf' ? 2.2 + Math.random() * 1.4 : kind === 'petal' ? 1.8 + Math.random() * 1.2 : 1.1 + Math.random() * 1.4,
      tint: theme.sprayColors[i % 2],
      kind,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 7,
    });
  }
}

function spawnMeltBurst(
  particles: Particle[],
  theme: SeasonTheme,
  cx: number,
  cy: number,
  radius: number,
  w: number,
  h: number,
  count: number
) {
  for (let i = 0; i < count; i++) {
    if (particles.length > 160) particles.shift();
    const angle = Math.random() * Math.PI * 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * Math.min(radius, h * 0.45);
    if (x < -10 || x > w + 10) continue;
    const isMist = Math.random() < 0.34;
    const burstKind: Particle['kind'] = isMist
      ? 'mist'
      : theme.ambientKind === 'petal'
        ? 'petal'
        : theme.ambientKind === 'leaf'
          ? 'leaf'
          : theme.ambientKind === 'sparkle'
            ? 'sparkle'
            : 'drop';
    particles.push({
      x,
      y: clamp(y, 2, h - 2),
      vx: Math.cos(angle) * (isMist ? 14 : 28) + (Math.random() - 0.5) * 18,
      vy: isMist ? -(16 + Math.random() * 20) : burstKind === 'leaf' || burstKind === 'petal' ? -10 + Math.random() * 34 : 14 + Math.random() * 42,
      life: 0,
      maxLife: isMist ? 0.55 + Math.random() * 0.35 : 0.42 + Math.random() * 0.38,
      size: isMist
        ? 3.5 + Math.random() * 4.5
        : burstKind === 'leaf'
          ? 2.4 + Math.random() * 1.5
          : 1.5 + Math.random() * 2,
      tint: isMist
        ? theme.mistColor
        : theme.ambientKind === 'leaf' || theme.ambientKind === 'petal'
          ? theme.ambientColors[i % theme.ambientColors.length]
          : theme.dropColor,
      kind: burstKind,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 8,
    });
  }
}

function spawnGoalBurst(particles: Particle[], theme: SeasonTheme, x: number, y: number, team: 0 | 1) {
  const accent = theme.teams[team].jersey;
  const kind: Particle['kind'] =
    theme.ambientKind === 'petal'
      ? 'petal'
      : theme.ambientKind === 'leaf'
        ? 'leaf'
        : theme.ambientKind === 'sparkle'
          ? 'sparkle'
          : 'snow';
  for (let i = 0; i < 20; i++) {
    if (particles.length > 140) particles.shift();
    const angle = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.25;
    const speed = 26 + Math.random() * 64;
    particles.push({
      x,
      y: y - 5,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.6 - 20,
      life: 0,
      maxLife: 0.48 + Math.random() * 0.42,
      size: kind === 'leaf' ? 2.4 + Math.random() * 1.2 : 1.5 + Math.random() * 1.6,
      tint: i % 2 === 0 ? accent : 'rgba(255,255,255,0.95)',
      kind,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 7,
    });
  }
}

/** Draw the full-capsule seasonal arena surface with markings & atmospheric details. */
function drawSeasonalBackdrop(
  ctx: CanvasRenderingContext2D,
  season: Season,
  theme: SeasonTheme,
  w: number,
  h: number,
  playLeft: number,
  playRight: number,
  iceTop: number,
  iceBottom: number,
  shimmerPhase: number,
  goalFlash: { side: 0 | 1; alpha: number } | null
) {
  const midX = (playLeft + playRight) / 2;
  const iceH = iceBottom - iceTop;
  const midY = iceTop + iceH * 0.56;

  // Full seasonal backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, theme.bgStops[0]);
  bg.addColorStop(0.42, theme.bgStops[1]);
  bg.addColorStop(0.76, theme.bgStops[2]);
  bg.addColorStop(1, theme.bgStops[3]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle mowed grass stripes for spring meadow
  if (season === 'spring') {
    const stripeW = Math.max(18, (playRight - playLeft) / 10);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
    for (let sx = 0; sx < w; sx += stripeW * 2) {
      ctx.fillRect(sx, iceTop - 2, stripeW, h - iceTop + 2);
    }
  }

  // Soft golden sun reflection near upper-right corner for summer
  if (season === 'summer') {
    const sunX = w * 0.78;
    const sunGrad = ctx.createRadialGradient(sunX, 2, 2, sunX, 2, Math.max(60, h * 1.4));
    sunGrad.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
    sunGrad.addColorStop(0.45, 'rgba(253, 186, 116, 0.14)');
    sunGrad.addColorStop(1, 'rgba(253, 186, 116, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);

    // Gentle animated sea-foam wave ripple along horizon
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let wx = 0; wx <= w; wx += 8) {
      const wy = iceTop - 1.5 + Math.sin(wx * 0.05 + shimmerPhase * 12) * 1.4;
      if (wx === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
  }

  // Floor sheen band separating upper horizon from play surface
  const floorGrad = ctx.createLinearGradient(0, iceTop - 2, 0, h);
  floorGrad.addColorStop(0, theme.floorStops[0]);
  floorGrad.addColorStop(0.55, theme.floorStops[1]);
  floorGrad.addColorStop(1, theme.floorStops[2]);
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, iceTop - 2, w, h - iceTop + 2);

  // Horizon line
  if (season !== 'summer') {
    ctx.strokeStyle = theme.horizonColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, iceTop - 1.5);
    ctx.lineTo(w, iceTop - 1.5);
    ctx.stroke();
  }

  // Animated diagonal shimmer sweep
  const sweepX = (shimmerPhase % 1) * (w + 180) - 90;
  const sheen = ctx.createLinearGradient(sweepX - 55, 0, sweepX + 55, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.48, theme.sheenMid);
  sheen.addColorStop(0.54, theme.sheenPeak);
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Winter-only crystalline frost veins in outer corners
  if (season === 'winter') {
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.32)';
    ctx.lineWidth = 0.85;
    ctx.lineCap = 'round';
    for (const crack of FROST_CRACKS) {
      const sx = w * crack.xRatio;
      const sy = h * crack.yRatio;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      for (const seg of crack.segments) {
        ctx.lineTo(sx + seg.dx, sy + seg.dy);
      }
      ctx.stroke();
    }
  }

  // Secondary painted field lines
  const blueLeft = playLeft + (playRight - playLeft) * 0.33;
  const blueRight = playLeft + (playRight - playLeft) * 0.67;
  ctx.strokeStyle = theme.lineSecondary;
  ctx.lineWidth = season === 'winter' ? 2 : 1.3;
  ctx.beginPath();
  ctx.moveTo(blueLeft, iceTop - 1);
  ctx.lineTo(blueLeft, h);
  ctx.moveTo(blueRight, iceTop - 1);
  ctx.lineTo(blueRight, h);
  ctx.stroke();

  // Center line
  ctx.strokeStyle = theme.linePrimary;
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 2.5]);
  ctx.beginPath();
  ctx.moveTo(midX, iceTop - 1);
  ctx.lineTo(midX, h);
  ctx.stroke();
  ctx.setLineDash([]);

  // Center circle + dot
  ctx.strokeStyle = theme.circleStroke;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(midX, midY, Math.min(20, (playRight - playLeft) * 0.06), Math.max(4, iceH * 0.34), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = theme.centerDot;
  ctx.beginPath();
  ctx.ellipse(midX, midY, 2.5, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Goal creases
  ctx.fillStyle = theme.creaseFill;
  ctx.strokeStyle = theme.creaseStroke;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(playLeft + 10, midY, 9, Math.max(4, iceH * 0.35), 0, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(playRight - 10, midY, 9, Math.max(4, iceH * 0.35), 0, Math.PI / 2, Math.PI * 1.5);
  ctx.fill();
  ctx.stroke();

  // Goal celebration flash
  if (goalFlash && goalFlash.alpha > 0.01) {
    const gx = goalFlash.side === 0 ? playLeft + 12 : playRight - 12;
    const grad = ctx.createRadialGradient(gx, midY, 2, gx, midY, 54);
    const col = theme.goalFlashColors[goalFlash.side];
    grad.addColorStop(0, `${col} ${goalFlash.alpha * 0.72})`);
    grad.addColorStop(1, `${col} 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  // Inner capsule rim highlight
  const rimGrad = ctx.createLinearGradient(0, 0, 0, h);
  rimGrad.addColorStop(0, theme.rimTop);
  rimGrad.addColorStop(0.18, 'rgba(255, 255, 255, 0)');
  rimGrad.addColorStop(0.84, 'rgba(255, 255, 255, 0)');
  rimGrad.addColorStop(1, theme.rimBottom);
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, w, h);
}

function drawGoalNet(
  ctx: CanvasRenderingContext2D,
  theme: SeasonTheme,
  side: 'left' | 'right',
  playLeft: number,
  playRight: number,
  iceTop: number,
  iceBottom: number,
  alpha: number,
  scale: number
) {
  if (alpha <= 0.01) return;
  const baseY = iceTop + (iceBottom - iceTop) * 0.65;
  const netH = 15 * scale;
  const netW = 10.5 * scale;
  const x = side === 'left' ? playLeft + 2 : playRight - 2 - netW;

  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  if (side === 'left') {
    ctx.moveTo(x, baseY);
    ctx.lineTo(x + 2, baseY - netH);
    ctx.lineTo(x + netW, baseY - netH + 1);
    ctx.lineTo(x + netW, baseY);
  } else {
    ctx.moveTo(x + netW, baseY);
    ctx.lineTo(x + netW - 2, baseY - netH);
    ctx.lineTo(x, baseY - netH + 1);
    ctx.lineTo(x, baseY);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = theme.netMesh;
  ctx.lineWidth = 0.7;
  for (let i = 1; i < 4; i++) {
    const mx = x + (netW * i) / 4;
    ctx.beginPath();
    ctx.moveTo(mx, baseY - netH + 1);
    ctx.lineTo(mx, baseY);
    ctx.stroke();
  }
  for (let j = 1; j < 3; j++) {
    const my = baseY - (netH * j) / 3;
    ctx.beginPath();
    ctx.moveTo(x + 1, my);
    ctx.lineTo(x + netW - 1, my);
    ctx.stroke();
  }

  ctx.strokeStyle = theme.netFrame;
  ctx.lineWidth = 1.75;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (side === 'left') {
    ctx.moveTo(x + netW, baseY);
    ctx.lineTo(x + netW, baseY - netH + 1);
    ctx.lineTo(x + 2, baseY - netH);
    ctx.lineTo(x, baseY);
  } else {
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, baseY - netH + 1);
    ctx.lineTo(x + netW - 2, baseY - netH);
    ctx.lineTo(x + netW, baseY);
  }
  ctx.stroke();

  ctx.restore();
}

function drawSkater(
  ctx: CanvasRenderingContext2D,
  theme: SeasonTheme,
  s: Skater,
  alpha: number,
  scale: number
) {
  const palette = theme.teams[s.team];
  const speed = Math.hypot(s.vx, s.vy);
  const lean = clamp(s.vx * 0.0018, -0.25, 0.25);
  const stride = Math.sin(s.stridePhase) * clamp(speed / 90, 0, 1);
  const bob = Math.abs(Math.cos(s.stridePhase)) * clamp(speed / 130, 0, 1) * 1.1;
  const hop = s.celebrateTimer > 0 ? Math.abs(Math.sin(s.celebrateTimer * 18)) * 3.4 : 0;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(s.x, s.y);
  ctx.scale(scale, scale);

  // Ground shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 1, s.role === 'goalie' ? 6.5 : 5.2, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, -hop - bob);
  ctx.scale(s.facing, 1);
  ctx.rotate(s.facing === 1 ? lean : -lean);

  // Stick (Winter ice hockey & Autumn field hockey)
  if (theme.usesSticks) {
    const stickSwing = s.shotSwing > 0 ? -Math.sin(s.shotSwing * Math.PI) * 0.68 : stride * 0.14;
    ctx.save();
    ctx.translate(2.2, -7.2);
    ctx.rotate(stickSwing);
    ctx.strokeStyle = palette.stick;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(7.4, 6.2);
    ctx.lineTo(10.8, 5.7);
    ctx.stroke();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(8.3, 6.05);
    ctx.lineTo(11.1, 5.6);
    ctx.stroke();
    ctx.restore();
  }

  // Legs / skates / shoes
  if (s.role === 'goalie' && theme.hasSkates) {
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(-3.6, -5.2, 3.2, 5.2, 1.1);
    ctx.roundRect(0.4, -5.2, 3.2, 5.2, 1.1);
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(0, 0);
    ctx.moveTo(0.2, 0);
    ctx.lineTo(4.4, 0);
    ctx.stroke();
  } else {
    const kickBoost = !theme.usesSticks && s.shotSwing > 0 ? Math.sin(s.shotSwing * Math.PI) * 3.8 : 0;
    ctx.strokeStyle = palette.pants;
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-1.2, -5.5);
    ctx.lineTo(-2.6 - stride * 2.4, -0.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(1.2, -5.5);
    ctx.lineTo(2.4 + stride * 2.4 + kickBoost, -0.8 - kickBoost * 0.4);
    ctx.stroke();

    ctx.strokeStyle = theme.hasSkates ? '#F1F5F9' : '#0F172A';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-4.1 - stride * 2.4, 0);
    ctx.lineTo(-1.1 - stride * 2.4, 0);
    ctx.moveTo(0.9 + stride * 2.4 + kickBoost, -kickBoost * 0.35);
    ctx.lineTo(3.9 + stride * 2.4 + kickBoost, -kickBoost * 0.35);
    ctx.stroke();
  }

  ctx.fillStyle = palette.pants;
  ctx.beginPath();
  ctx.roundRect(s.role === 'goalie' ? -3.8 : -3, -7.2, s.role === 'goalie' ? 7.6 : 6, 3.2, 1.2);
  ctx.fill();

  ctx.fillStyle = palette.jersey;
  ctx.beginPath();
  ctx.roundRect(s.role === 'goalie' ? -4.2 : -3.4, -12.6, s.role === 'goalie' ? 8.4 : 6.8, 6.2, 2.2);
  ctx.fill();

  ctx.fillStyle = palette.stripe;
  ctx.fillRect(s.role === 'goalie' ? -4.1 : -3.3, -9.8, s.role === 'goalie' ? 8.2 : 6.6, 1.45);

  ctx.fillStyle = palette.pants;
  ctx.beginPath();
  ctx.arc(3.4, -7.6, 1.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FDE6C4';
  ctx.beginPath();
  ctx.arc(0.4, -14.8, 2.55, 0, Math.PI * 2);
  ctx.fill();

  // Helmet (winter/autumn) or sun cap/hair band (spring/summer)
  ctx.fillStyle = palette.helmet;
  ctx.beginPath();
  ctx.arc(0, -15.3, 2.9, Math.PI * 0.92, Math.PI * 2.08);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0.8, -14.6);
  ctx.lineTo(2.9, -14.3);
  ctx.stroke();

  ctx.restore();
}

function drawBallOrPuck(ctx: CanvasRenderingContext2D, theme: SeasonTheme, puck: Puck, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;

  if (puck.trail.length > 1) {
    for (let i = 0; i < puck.trail.length; i++) {
      const pt = puck.trail[i];
      const frac = (i + 1) / puck.trail.length;
      ctx.fillStyle =
        theme.ballKind === 'beach'
          ? `rgba(254, 240, 138, ${frac * 0.4})`
          : theme.ballKind === 'soccer'
            ? `rgba(251, 207, 232, ${frac * 0.36})`
            : theme.ballKind === 'autumn_ball'
              ? `rgba(251, 146, 60, ${frac * 0.38})`
              : `rgba(224, 242, 254, ${frac * 0.42})`;
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, 2.6 * frac, 1.3 * frac, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (theme.ballKind === 'puck') {
    ctx.fillStyle = '#090D16';
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(puck.x, puck.y, 3.2, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (theme.ballKind === 'soccer') {
    ctx.translate(puck.x, puck.y - 1.5);
    ctx.rotate(puck.spin);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(0, 0, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(0, 0, 1.05, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme.ballKind === 'beach') {
    ctx.translate(puck.x, puck.y - 1.8);
    ctx.rotate(puck.spin);
    const cols = ['#FB7185', '#FDE047', '#38BDF8', '#FFFFFF'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 3.4, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#FEF3C7';
    ctx.strokeStyle = '#7C2D12';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.ellipse(puck.x, puck.y - 0.5, 2.8, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawSeasonalAmbientParticle(
  ctx: CanvasRenderingContext2D,
  kind: SeasonTheme['ambientKind'] | Particle['kind'],
  x: number,
  y: number,
  size: number,
  color: string,
  rot: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;

  if (kind === 'petal') {
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 1.1, size * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'leaf') {
    ctx.beginPath();
    ctx.moveTo(-size * 1.25, 0);
    ctx.quadraticCurveTo(0, -size * 0.9, size * 1.25, 0);
    ctx.quadraticCurveTo(0, size * 0.9, -size * 1.25, 0);
    ctx.fill();
  } else if (kind === 'sparkle') {
    ctx.beginPath();
    ctx.moveTo(0, -size * 1.2);
    ctx.lineTo(size * 0.35, -size * 0.35);
    ctx.lineTo(size * 1.2, 0);
    ctx.lineTo(size * 0.35, size * 0.35);
    ctx.lineTo(0, size * 1.2);
    ctx.lineTo(-size * 0.35, size * 0.35);
    ctx.lineTo(-size * 1.2, 0);
    ctx.lineTo(-size * 0.35, -size * 0.35);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'drop') {
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.72, size * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/** Trace a scalloped organic clearing cutout hole around (cx, cy). */
function traceOrganicMeltPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  phase: number
) {
  const steps = 40;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (Math.PI * 2 * i) / steps;
    const wave =
      1 +
      Math.sin(a * 5 + phase * 3.2) * 0.08 +
      Math.cos(a * 3 - phase * 2.1) * 0.06;
    const px = cx + Math.cos(a) * rx * wave;
    const py = cy + Math.sin(a) * ry * wave;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function IceHockeyRinkAnimation({
  isScattering,
  meltOriginX = 0.5,
  padLeft = 48,
  padRight = 48,
  compact = false,
  className = '',
}: IceHockeyRinkAnimationProps) {
  const { activeSeason } = useWeatherTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const iceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scatteringRef = useRef<boolean>(isScattering);
  const seasonRef = useRef<Season>(activeSeason);
  const meltOriginRef = useRef<number>(meltOriginX);
  const wakeRef = useRef<(() => void) | null>(null);
  const returnTimerRef = useRef<number | null>(null);

  useEffect(() => {
    seasonRef.current = activeSeason;
    wakeRef.current?.();
  }, [activeSeason]);

  useEffect(() => {
    meltOriginRef.current = clamp(meltOriginX, 0.08, 0.92);
  }, [meltOriginX]);

  useEffect(() => {
    scatteringRef.current = isScattering;
    if (returnTimerRef.current) {
      window.clearTimeout(returnTimerRef.current);
      returnTimerRef.current = null;
    }

    if (isScattering) {
      wakeRef.current?.();
    } else {
      returnTimerRef.current = window.setTimeout(() => {
        wakeRef.current?.();
      }, 240);
    }

    return () => {
      if (returnTimerRef.current) {
        window.clearTimeout(returnTimerRef.current);
        returnTimerRef.current = null;
      }
    };
  }, [isScattering]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const iceBuffer = document.createElement('canvas');
    iceCanvasRef.current = iceBuffer;
    const iceCtx = iceBuffer.getContext('2d');
    if (!iceCtx) return;

    const reduced = prefersReducedMotion();
    const drawScale = compact ? 0.86 : 1.04;
    let width = 320;
    let height = compact ? 36 : 56;
    let playLeft = padLeft;
    let playRight = width - padRight;
    let iceTop = height - 24;
    let iceBottom = height - 5;

    let phase: RinkPhase = scatteringRef.current ? 'melted' : reduced ? 'playing' : 'freezing';
    let meltProgress = phase === 'melted' ? 1 : phase === 'freezing' ? 0.98 : 0;
    let shimmerPhase = 0;
    let meltWavePhase = 0;
    let meltParticleAccum = 0;
    let faceoffTimer = 0;
    let goalFlash: { side: 0 | 1; alpha: number } | null = null;
    let skaters: Skater[] = [];
    let particles: Particle[] = [];
    let ambient: AmbientDrift[] = [];
    const puck: Puck = {
      x: width / 2,
      y: iceTop + (iceBottom - iceTop) * 0.56,
      vx: 0,
      vy: 0,
      ownerId: null,
      holdTimer: 0,
      trail: [],
      spin: 0,
    };

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      width = rect.width;
      height = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      iceBuffer.width = canvas.width;
      iceBuffer.height = canvas.height;
      iceCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      playLeft = Math.min(padLeft, width * 0.2);
      playRight = Math.max(width - padRight, width * 0.8);
      iceBottom = height - (compact ? 4 : 6);
      iceTop = Math.max(compact ? 14 : 21, iceBottom - (compact ? 14 : 24));

      if (skaters.length === 0) {
        skaters = createSkaters(playLeft, playRight, iceTop, iceBottom, phase === 'freezing' || phase === 'melted');
        puck.x = (playLeft + playRight) / 2;
        puck.y = iceTop + (iceBottom - iceTop) * 0.56;
      } else {
        puck.x = clamp(puck.x, playLeft + 10, playRight - 10);
        puck.y = clamp(puck.y, iceTop + 2, iceBottom - 1.5);
      }

      if (ambient.length === 0) {
        ambient = createAmbientDrifts(width, height, compact ? 10 : 14);
      }
    };

    syncCanvasSize();

    const ro = new ResizeObserver(() => {
      syncCanvasSize();
      if (reduced && !scatteringRef.current) drawFrame();
    });
    ro.observe(canvas);

    const drawFrame = () => {
      const season = seasonRef.current;
      const theme = SEASON_THEMES[season];
      ctx.clearRect(0, 0, width, height);
      if (phase === 'melted' && meltProgress >= 0.99 && particles.length === 0) return;

      const sceneAlpha = clamp(1 - meltProgress * 1.15, 0, 1);

      iceCtx.clearRect(0, 0, width, height);
      if (meltProgress < 0.995) {
        iceCtx.save();
        drawSeasonalBackdrop(iceCtx, season, theme, width, height, playLeft, playRight, iceTop, iceBottom, shimmerPhase, goalFlash);
        drawGoalNet(iceCtx, theme, 'left', playLeft, playRight, iceTop, iceBottom, Math.max(0.25, sceneAlpha), drawScale);
        drawGoalNet(iceCtx, theme, 'right', playLeft, playRight, iceTop, iceBottom, Math.max(0.25, sceneAlpha), drawScale);

        const items: Array<{ y: number; draw: () => void }> = [];
        for (const s of skaters) {
          items.push({
            y: s.y,
            draw: () => drawSkater(iceCtx, theme, s, clamp(sceneAlpha * 1.25 + 0.15, 0, 1), drawScale),
          });
        }
        items.push({
          y: puck.y + 0.5,
          draw: () => drawBallOrPuck(iceCtx, theme, puck, clamp(sceneAlpha * 1.2, 0, 1)),
        });
        items.sort((a, b) => a.y - b.y);
        for (const item of items) item.draw();

        // Ambient seasonal drift (snow, petals, sparkles, or autumn leaves)
        for (let i = 0; i < Math.min(ambient.length, theme.ambientCount); i++) {
          const d = ambient[i];
          const color = theme.ambientColors[d.colorIdx % theme.ambientColors.length];
          const twinkle =
            theme.ambientKind === 'sparkle' ? 0.35 + 0.65 * Math.abs(Math.sin(d.phase * 2.4)) : 0.78;
          iceCtx.globalAlpha = sceneAlpha * twinkle;
          drawSeasonalAmbientParticle(iceCtx, theme.ambientKind, d.x, d.y, d.size, color, d.rot);
        }
        iceCtx.globalAlpha = 1;

        // Organic radial melt / wind-part cutout radiating from the user's tap/click
        if (meltProgress > 0.005) {
          const cx = width * meltOriginRef.current;
          const cy = height * 0.5;
          const maxRx = Math.max(cx, width - cx) * 1.18;
          const maxRy = height * 1.35;
          const eased = meltProgress * meltProgress * (3 - 2 * meltProgress);
          const rx = eased * maxRx;
          const ry = eased * maxRy;

          iceCtx.globalCompositeOperation = 'destination-out';
          traceOrganicMeltPath(iceCtx, cx, cy, rx, ry, meltWavePhase);
          iceCtx.fillStyle = '#000';
          iceCtx.fill();

          iceCtx.globalCompositeOperation = 'source-atop';
          traceOrganicMeltPath(iceCtx, cx, cy, rx + 2, ry + 1.5, meltWavePhase);
          iceCtx.strokeStyle = `${theme.meltEdgeColor} ${(1 - meltProgress) * 0.85})`;
          iceCtx.lineWidth = 4.5;
          iceCtx.stroke();

          iceCtx.globalCompositeOperation = 'source-over';
        }
        iceCtx.restore();

        ctx.drawImage(iceBuffer, 0, 0, width, height);
      }

      // Draw active spray, goal bursts, meltwater drops, petals, leaves & mist on top
      for (const p of particles) {
        const a = 1 - p.life / p.maxLife;
        if (a <= 0.01) continue;
        ctx.save();
        ctx.globalAlpha = a * (p.kind === 'snow' || p.kind === 'sparkle' ? Math.max(0.25, sceneAlpha) : 1);
        drawSeasonalAmbientParticle(ctx, p.kind, p.x, p.y, p.size, p.tint, p.rot);
        ctx.restore();
      }
    };

    const resetForFaceoff = () => {
      puck.x = (playLeft + playRight) / 2;
      puck.y = iceTop + (iceBottom - iceTop) * 0.56;
      puck.vx = (Math.random() > 0.5 ? 1 : -1) * 20;
      puck.vy = (Math.random() - 0.5) * 12;
      puck.ownerId = null;
      puck.holdTimer = 0;
      puck.trail = [];
    };

    let rafId = 0;
    let lastTime = performance.now();

    const stepSimulation = (dt: number) => {
      const theme = SEASON_THEMES[seasonRef.current];
      const iceMidX = (playLeft + playRight) / 2;
      const iceMidY = iceTop + (iceBottom - iceTop) * 0.56;
      shimmerPhase += dt * 0.16;
      meltWavePhase += dt * 2.4;

      if (goalFlash) {
        goalFlash.alpha -= dt * 1.4;
        if (goalFlash.alpha <= 0) goalFlash = null;
      }

      // Advance ambient seasonal particles
      for (const d of ambient) {
        d.phase += dt * 1.8;
        d.rot += d.vrot * dt;
        if (theme.ambientKind === 'sparkle') {
          d.x += Math.sin(d.phase) * 3 * dt;
          d.y += Math.cos(d.phase * 0.7) * 2 * dt;
        } else if (theme.ambientKind === 'petal' || theme.ambientKind === 'leaf') {
          d.x += (d.vx + Math.sin(d.phase) * 14) * dt;
          d.y += (d.vy * 0.75 + Math.cos(d.phase) * 3) * dt;
        } else {
          d.x += Math.sin(d.phase) * 6 * dt;
          d.y += d.vy * dt;
        }
        if (d.y > height + 6) {
          d.y = -4;
          d.x = Math.random() * width;
        }
        if (d.x > width + 8) d.x = -6;
        if (d.x < -8) d.x = width + 6;
      }

      // Phase transitions
      if (scatteringRef.current && phase !== 'melting' && phase !== 'melted') {
        phase = 'melting';
        puck.ownerId = null;
        puck.vx = puck.x < iceMidX ? -240 : 240;
        puck.vy = -6;
        for (const s of skaters) {
          const dir = s.team === 0 ? -1 : 1;
          s.facing = dir;
          s.celebrateTimer = 0;
          s.shotSwing = 0;
          spawnSpray(particles, theme, s.x, s.y, -dir, 5);
        }
        spawnMeltBurst(particles, theme, width * meltOriginRef.current, height * 0.5, 10, width, height, 10);
      } else if (!scatteringRef.current && (phase === 'melting' || phase === 'melted')) {
        phase = 'freezing';
        skaters = createSkaters(playLeft, playRight, iceTop, iceBottom, true);
        puck.x = iceMidX;
        puck.y = iceMidY;
        puck.vx = 0;
        puck.vy = 0;
        puck.ownerId = null;
        puck.holdTimer = 0;
        puck.trail = [];
        faceoffTimer = 0;
      }

      if (phase === 'melting') {
        meltProgress = Math.min(1, meltProgress + dt * 1.65);

        meltParticleAccum += dt;
        if (meltParticleAccum > 0.045 && meltProgress < 0.92) {
          meltParticleAccum = 0;
          const cx = width * meltOriginRef.current;
          const maxRx = Math.max(cx, width - cx) * 1.15;
          const eased = meltProgress * meltProgress * (3 - 2 * meltProgress);
          spawnMeltBurst(particles, theme, cx, height * 0.5, eased * maxRx, width, height, 4);
        }

        for (const s of skaters) {
          const dir = s.team === 0 ? -1 : 1;
          s.facing = dir;
          s.vx += dir * 520 * dt;
          s.vx = clamp(s.vx, -290, 290);
          s.x += s.vx * dt;
          s.stridePhase += dt * 19;
          if (Math.random() < dt * 10) spawnSpray(particles, theme, s.x, s.y, dir, 1);
        }
        puck.x += puck.vx * dt;
        puck.spin += puck.vx * dt * 0.08;
        puck.trail.push({ x: puck.x, y: puck.y });
        if (puck.trail.length > 6) puck.trail.shift();

        if (meltProgress >= 1) {
          phase = 'melted';
        }
      } else if (phase === 'freezing') {
        meltProgress = Math.max(0, meltProgress - dt * 1.9);

        let allArrived = true;
        const playW = playRight - playLeft;
        for (const s of skaters) {
          const targetX = playLeft + playW * s.homeRatio;
          const targetY = iceTop + (iceBottom - iceTop) * s.laneRatio;
          const dx = targetX - s.x;
          const dy = targetY - s.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 3) {
            allArrived = false;
            const speed = clamp(dist * 3.8, 76, 215);
            s.vx = (dx / dist) * speed;
            s.vy = (dy / dist) * speed;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.facing = s.vx >= 0 ? 1 : -1;
            s.stridePhase += dt * (8 + speed * 0.05);
            if (Math.random() < dt * 6) spawnSpray(particles, theme, s.x, s.y, s.facing, 1);
          } else {
            s.vx *= 0.7;
            s.vy *= 0.7;
            s.facing = s.team === 0 ? 1 : -1;
          }
        }
        if (meltProgress <= 0.01 && allArrived) {
          meltProgress = 0;
          phase = 'playing';
          resetForFaceoff();
        }
      } else if (phase === 'playing') {
        meltProgress = 0;
        const playW = playRight - playLeft;

        if (faceoffTimer > 0) {
          faceoffTimer -= dt;
          for (const s of skaters) {
            if (s.celebrateTimer > 0) s.celebrateTimer = Math.max(0, s.celebrateTimer - dt);
            const targetX = playLeft + playW * s.homeRatio;
            const targetY = iceTop + (iceBottom - iceTop) * s.laneRatio;
            s.vx += (targetX - s.x) * 3.2 * dt;
            s.vy += (targetY - s.y) * 3.2 * dt;
            s.vx *= 0.9;
            s.vy *= 0.9;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.facing = s.team === 0 ? 1 : -1;
            s.stridePhase += dt * 5;
          }
          if (faceoffTimer <= 0) resetForFaceoff();
        } else {
          const chasers: [number, number] = [-1, -1];
          const bestDist: [number, number] = [Infinity, Infinity];
          for (const s of skaters) {
            if (s.role === 'goalie') continue;
            const d = Math.hypot(s.x - puck.x, s.y - puck.y);
            if (d < bestDist[s.team]) {
              bestDist[s.team] = d;
              chasers[s.team] = s.id;
            }
          }

          for (const s of skaters) {
            if (s.shotSwing > 0) s.shotSwing = Math.max(0, s.shotSwing - dt * 3.4);
            if (s.celebrateTimer > 0) s.celebrateTimer = Math.max(0, s.celebrateTimer - dt);

            let targetX = playLeft + playW * s.homeRatio;
            let targetY = iceTop + (iceBottom - iceTop) * s.laneRatio;
            let maxSpeed = 90;

            if (s.role === 'goalie') {
              const creaseBase = s.team === 0 ? playLeft + 18 : playRight - 18;
              const push = s.team === 0 ? clamp((puck.x - playLeft - 12) * 0.04, 0, 5) : -clamp((playRight - 12 - puck.x) * 0.04, 0, 5);
              targetX = creaseBase + push;
              targetY = clamp(puck.y, iceTop + 3, iceBottom - 2);
              maxSpeed = 54;
              s.facing = s.team === 0 ? 1 : -1;
            } else if (puck.ownerId === s.id) {
              targetX = s.team === 0 ? playRight - 36 : playLeft + 36;
              targetY = iceMidY + Math.sin(performance.now() * 0.004 + s.id) * 5;
              maxSpeed = 96;
            } else if (chasers[s.team] === s.id) {
              targetX = puck.x + (s.team === 0 ? -7 : 7);
              targetY = puck.y;
              maxSpeed = 106;
            } else {
              const shift = clamp((puck.x - iceMidX) * 0.35, -playW * 0.16, playW * 0.16);
              targetX = clamp(playLeft + playW * s.homeRatio + shift, playLeft + 26, playRight - 26);
              targetY = iceTop + (iceBottom - iceTop) * s.laneRatio;
              maxSpeed = 78;
            }

            const prevDir = Math.sign(s.vx);
            const dx = targetX - s.x;
            const dy = targetY - s.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 2) {
              const accel = s.role === 'goalie' ? 210 : 235;
              s.vx += (dx / dist) * accel * dt;
              s.vy += (dy / dist) * accel * dt;
            }
            s.vx *= 1 - Math.min(0.12, dt * 2.5);
            s.vy *= 1 - Math.min(0.16, dt * 3.4);

            const spd = Math.hypot(s.vx, s.vy);
            if (spd > maxSpeed) {
              s.vx = (s.vx / spd) * maxSpeed;
              s.vy = (s.vy / spd) * maxSpeed;
            }

            s.x = clamp(s.x + s.vx * dt, playLeft + 12, playRight - 12);
            s.y = clamp(s.y + s.vy * dt, iceTop + 2.5, iceBottom - 1.5);

            if (s.role !== 'goalie' && Math.abs(s.vx) > 8) {
              s.facing = s.vx >= 0 ? 1 : -1;
            }
            s.stridePhase += dt * (2.5 + spd * 0.1);

            if (s.role !== 'goalie' && prevDir !== 0 && Math.sign(s.vx) !== prevDir && spd > 28) {
              spawnSpray(particles, theme, s.x, s.y, -Math.sign(s.vx), 3);
            }
          }

          if (puck.ownerId !== null) {
            const owner = skaters[puck.ownerId];
            if (owner) {
              puck.x = clamp(owner.x + owner.facing * 9.5, playLeft + 10, playRight - 10);
              puck.y = clamp(owner.y + 0.6, iceTop + 2, iceBottom - 1.5);
              puck.vx = owner.vx;
              puck.vy = owner.vy;
              puck.spin += owner.vx * dt * 0.08;
              puck.holdTimer -= dt;

              for (const s of skaters) {
                if (s.team !== owner.team && s.role !== 'goalie' && puck.holdTimer < 0.45) {
                  if (Math.hypot(s.x - puck.x, s.y - puck.y) < 10.5 && Math.random() < dt * 2.2) {
                    puck.ownerId = s.id;
                    puck.holdTimer = 0.6 + Math.random() * 0.5;
                    s.shotSwing = 0.65;
                    spawnSpray(particles, theme, puck.x, puck.y, s.facing, 3);
                    break;
                  }
                }
              }

              if (puck.ownerId === owner.id && puck.holdTimer <= 0) {
                const targetNetX = owner.team === 0 ? playRight - 8 : playLeft + 8;
                const distToNet = Math.abs(targetNetX - owner.x);
                const teammate = skaters.find((t) => t.team === owner.team && t.id !== owner.id && t.role !== 'goalie');

                owner.shotSwing = 1;
                puck.ownerId = null;

                if (distToNet < playW * 0.58 || !teammate || Math.random() < 0.58) {
                  const shotSpeed = 148 + Math.random() * 48;
                  const dir = owner.team === 0 ? 1 : -1;
                  puck.vx = dir * shotSpeed;
                  puck.vy = (iceMidY - puck.y) * 1.4 + (Math.random() - 0.5) * 26;
                  spawnSpray(particles, theme, puck.x, puck.y, dir, 4);
                } else {
                  const dx = teammate.x + teammate.facing * 8 - puck.x;
                  const dy = teammate.y - puck.y;
                  const d = Math.max(1, Math.hypot(dx, dy));
                  puck.vx = (dx / d) * 128;
                  puck.vy = (dy / d) * 128;
                  spawnSpray(particles, theme, puck.x, puck.y, Math.sign(puck.vx) || 1, 2);
                }
              }
            } else {
              puck.ownerId = null;
            }
          } else {
            puck.x += puck.vx * dt;
            puck.y += puck.vy * dt;
            puck.spin += puck.vx * dt * 0.08;
            puck.vx *= 1 - Math.min(0.08, dt * 0.55);
            puck.vy *= 1 - Math.min(0.1, dt * 0.7);

            if (puck.y < iceTop + 2) {
              puck.y = iceTop + 2;
              puck.vy = Math.abs(puck.vy) * 0.75;
            } else if (puck.y > iceBottom - 1.5) {
              puck.y = iceBottom - 1.5;
              puck.vy = -Math.abs(puck.vy) * 0.75;
            }

            for (const s of skaters) {
              if (s.role === 'goalie' && Math.hypot(s.x - puck.x, s.y - puck.y) < 9.5) {
                if (Math.random() < 0.72) {
                  const outDir = s.team === 0 ? 1 : -1;
                  puck.vx = outDir * (92 + Math.random() * 44);
                  puck.vy = (Math.random() - 0.5) * 40;
                  puck.x = s.x + outDir * 9;
                  s.shotSwing = 0.85;
                  spawnSpray(particles, theme, puck.x, puck.y, -outDir, 5);
                }
              }
            }

            if (puck.x <= playLeft + 10) {
              goalFlash = { side: 0, alpha: 1 };
              spawnGoalBurst(particles, theme, playLeft + 10, iceMidY, 1);
              for (const s of skaters) if (s.team === 1) s.celebrateTimer = 1.1;
              faceoffTimer = 1.15;
              puck.vx = 0;
              puck.vy = 0;
            } else if (puck.x >= playRight - 10) {
              goalFlash = { side: 1, alpha: 1 };
              spawnGoalBurst(particles, theme, playRight - 10, iceMidY, 0);
              for (const s of skaters) if (s.team === 0) s.celebrateTimer = 1.1;
              faceoffTimer = 1.15;
              puck.vx = 0;
              puck.vy = 0;
            } else {
              const pSpeed = Math.hypot(puck.vx, puck.vy);
              for (const s of skaters) {
                if (s.role === 'goalie') continue;
                if (Math.hypot(s.x - puck.x, s.y - puck.y) < 11.5 && pSpeed < 165) {
                  puck.ownerId = s.id;
                  puck.holdTimer = 0.45 + Math.random() * 0.65;
                  break;
                }
              }
            }
          }

          if (Math.hypot(puck.vx, puck.vy) > 65) {
            puck.trail.push({ x: puck.x, y: puck.y });
            if (puck.trail.length > 6) puck.trail.shift();
          } else if (puck.trail.length > 0) {
            puck.trail.shift();
          }
        }
      }

      // Advance particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        if (p.kind === 'snow') {
          p.vy += 95 * dt;
        } else if (p.kind === 'drop') {
          p.vy += 120 * dt;
        } else if (p.kind === 'petal' || p.kind === 'leaf') {
          p.vy += 28 * dt;
          p.vx *= 0.97;
        } else if (p.kind === 'sparkle') {
          p.vy += 18 * dt;
          p.vx *= 0.96;
        } else {
          p.vx *= 0.96;
        }
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      stepSimulation(dt);
      drawFrame();

      if (phase !== 'melted' || particles.length > 0 || goalFlash) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const wake = () => {
      if (reduced) {
        if (scatteringRef.current) {
          phase = 'melted';
          meltProgress = 1;
        } else {
          phase = 'playing';
          meltProgress = 0;
          skaters = createSkaters(playLeft, playRight, iceTop, iceBottom, false);
        }
        drawFrame();
        return;
      }

      if (!rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      } else if (!scatteringRef.current && phase === 'melting') {
        phase = 'freezing';
      }
    };

    wakeRef.current = wake;

    if (reduced) {
      drawFrame();
    } else if (phase !== 'melted') {
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      wakeRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [padLeft, padRight, compact]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden rounded-full ${className}`}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
