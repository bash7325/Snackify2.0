// A short confetti burst drawn on a temporary full-screen canvas.
// No library needed; the canvas removes itself when the pieces have fallen.

const COLORS = ['#ff3b3b', '#ff7a59', '#ffc107', '#ffffff', '#20c997'];
const PIECES = 140;
const BUTTERS = 10;   // every so often a piece is a tiny butter instead of paper
const DURATION_MS = 2600;

// Load the butter once so it's ready by the time anyone submits
let butterImage: HTMLImageElement | null = null;
function getButterImage(): HTMLImageElement {
  if (!butterImage) {
    butterImage = new Image();
    butterImage.src = 'assets/snackify-logo.webp';
  }
  return butterImage;
}
if (typeof window !== 'undefined') {
  getButterImage();
}

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  angle: number;
  spin: number;
  butter: boolean;
}

export function launchConfetti(): void {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    zIndex: '2000'
  });
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const ratio = window.devicePixelRatio || 1;
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.scale(ratio, ratio);

  // Two bursts from the bottom corners, aimed up and toward the middle
  const butter = getButterImage();
  const pieces: Piece[] = Array.from({ length: PIECES + BUTTERS }, (_, i) => {
    const fromLeft = i % 2 === 0;
    const isButter = i >= PIECES;
    const angle = (fromLeft ? -60 : -120) * Math.PI / 180 + (Math.random() - 0.5) * 0.7;
    const speed = 9 + Math.random() * 9;
    return {
      x: fromLeft ? 0 : width,
      y: height,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 1.4,
      size: isButter ? 26 + Math.random() * 10 : 6 + Math.random() * 6,
      color: COLORS[i % COLORS.length],
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * (isButter ? 0.15 : 0.3),
      butter: isButter
    };
  });

  const start = performance.now();
  const frame = (now: number) => {
    const elapsed = now - start;
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, elapsed - DURATION_MS * 0.7) / (DURATION_MS * 0.3));

    for (const p of pieces) {
      p.vy += 0.35;   // gravity
      p.vx *= 0.99;   // air drag
      p.x += p.vx;
      p.y += p.vy;
      p.angle += p.spin;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      if (p.butter) {
        // Skip butters until the image has loaded rather than drawing nothing-squares
        if (butter.complete && butter.naturalWidth > 0) {
          ctx.drawImage(butter, -p.size / 2, -p.size / 2, p.size, p.size);
        }
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      }
      ctx.restore();
    }

    if (elapsed < DURATION_MS) {
      requestAnimationFrame(frame);
    } else {
      canvas.remove();
    }
  };
  requestAnimationFrame(frame);
}
