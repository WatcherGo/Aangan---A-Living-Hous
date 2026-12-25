import React, { useEffect, useRef } from 'react';
import { PetActionId, SavedPet } from '../../types/pet';

export type PetRoomState = 'idle' | PetActionId;

interface PetRoomCanvasProps {
  pet: SavedPet;
  roomState: PetRoomState;
}

interface Particle {
  kind: 'z' | 'sparkle' | 'dust' | 'crumb';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

const ROOM_W = 160;
const ROOM_H = 120;
const FLOOR_Y = 96;
const SPRITE_DRAW_SIZE = 56;

function drawPixelZ(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  big: boolean,
) {
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.fillStyle = '#1E2819';
  if (big) {
    // 5x5 pixel Z
    ctx.fillRect(px, py, 5, 1);
    ctx.fillRect(px + 3, py + 1, 1, 1);
    ctx.fillRect(px + 2, py + 2, 1, 1);
    ctx.fillRect(px + 1, py + 3, 1, 1);
    ctx.fillRect(px, py + 4, 5, 1);
  } else {
    // 3x3 pixel z
    ctx.fillRect(px, py, 3, 1);
    ctx.fillRect(px + 1, py + 1, 1, 1);
    ctx.fillRect(px, py + 2, 3, 1);
  }
}

function drawPixelSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bright: boolean,
) {
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.fillStyle = bright ? '#F6F2E8' : '#1E2819';
  ctx.fillRect(px, py - 2, 1, 5);
  ctx.fillRect(px - 2, py, 5, 1);
}

function drawPixelBall(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const bx = Math.round(x) - 5;
  const by = Math.round(y) - 9;
  // Outline
  ctx.fillStyle = '#1D1B18';
  ctx.fillRect(bx + 2, by, 6, 1);
  ctx.fillRect(bx + 1, by + 1, 8, 8);
  ctx.fillRect(bx, by + 2, 10, 6);
  ctx.fillRect(bx + 2, by + 9, 6, 1);
  // Ball fill
  ctx.fillStyle = '#B93524';
  ctx.fillRect(bx + 2, by + 1, 6, 8);
  ctx.fillRect(bx + 1, by + 2, 8, 6);
  // Pixel highlight
  ctx.fillStyle = '#F6F2E8';
  ctx.fillRect(bx + 2, by + 2, 2, 2);
}

function drawFoodBowl(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const bx = Math.round(x) - 8;
  const by = Math.round(y) - 8;
  // Kibble pile
  ctx.fillStyle = '#1D1B18';
  ctx.fillRect(bx + 3, by, 10, 2);
  ctx.fillStyle = '#F4B41B';
  ctx.fillRect(bx + 4, by + 1, 2, 2);
  ctx.fillRect(bx + 7, by, 3, 3);
  ctx.fillRect(bx + 11, by + 1, 2, 2);
  // Bowl rim & body
  ctx.fillStyle = '#1D1B18';
  ctx.fillRect(bx + 1, by + 2, 14, 6);
  ctx.fillRect(bx, by + 4, 16, 4);
  ctx.fillStyle = '#B93524';
  ctx.fillRect(bx + 2, by + 3, 12, 4);
  ctx.fillRect(bx + 1, by + 5, 14, 2);
  ctx.fillStyle = '#F6F2E8';
  ctx.fillRect(bx + 3, by + 4, 3, 1);
}

export const PetRoomCanvas: React.FC<PetRoomCanvasProps> = ({ pet, roomState }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spriteImgRef = useRef<HTMLImageElement | null>(null);
  const roomStateRef = useRef<PetRoomState>(roomState);
  roomStateRef.current = roomState;

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        spriteImgRef.current = img;
      }
    };
    img.src = pet.sprite.spriteDataUrl;
    return () => {
      cancelled = true;
    };
  }, [pet.sprite.spriteDataUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let particleTimer = 0;

    // Pet kinematics
    let petX = ROOM_W / 2;
    let petDir: 1 | -1 = 1;
    let ballX = 122;
    let ballVx = -42;

    const particles: Particle[] = [];

    const spawnParticle = (kind: Particle['kind'], x: number, y: number) => {
      if (particles.length >= 18) particles.shift();
      if (kind === 'z') {
        particles.push({
          kind,
          x,
          y,
          vx: 4,
          vy: -12,
          life: 0,
          maxLife: 1.8,
          size: Math.random() > 0.4 ? 1 : 0,
        });
      } else if (kind === 'sparkle') {
        particles.push({
          kind,
          x: x + (Math.random() - 0.5) * 34,
          y: y - 10 + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 10,
          vy: -14 - Math.random() * 8,
          life: 0,
          maxLife: 1.0,
          size: Math.random() > 0.5 ? 1 : 0,
        });
      } else if (kind === 'crumb') {
        particles.push({
          kind,
          x: x + (Math.random() - 0.5) * 10,
          y: y - 8,
          vx: (Math.random() - 0.5) * 20,
          vy: -16 - Math.random() * 10,
          life: 0,
          maxLife: 0.65,
          size: 2,
        });
      } else {
        particles.push({
          kind: 'dust',
          x,
          y: FLOOR_Y - 2,
          vx: -petDir * (12 + Math.random() * 10),
          vy: -6 - Math.random() * 6,
          life: 0,
          maxLife: 0.45,
          size: 2,
        });
      }
    };

    const drawRoomBackground = () => {
      // Flat LCD background
      ctx.fillStyle = '#D4DEB3';
      ctx.fillRect(0, 0, ROOM_W, ROOM_H);

      // Minimal pixel window on back wall
      ctx.fillStyle = '#C6D1A3';
      ctx.fillRect(16, 14, 28, 22);
      ctx.fillStyle = '#1E2819';
      ctx.fillRect(16, 14, 28, 1);
      ctx.fillRect(16, 35, 28, 1);
      ctx.fillRect(16, 14, 1, 22);
      ctx.fillRect(43, 14, 1, 22);
      ctx.fillRect(29, 14, 2, 22);
      ctx.fillRect(16, 24, 28, 2);

      // Pixel floor
      ctx.fillStyle = '#C6D1A3';
      ctx.fillRect(0, FLOOR_Y, ROOM_W, ROOM_H - FLOOR_Y);
      ctx.fillStyle = '#1E2819';
      ctx.fillRect(0, FLOOR_Y, ROOM_W, 2);

      // Simple pixel mat
      ctx.fillStyle = '#B8C492';
      ctx.fillRect(48, FLOOR_Y + 5, 64, 8);
      ctx.fillStyle = '#1E2819';
      ctx.fillRect(48, FLOOR_Y + 5, 64, 1);
      ctx.fillRect(48, FLOOR_Y + 12, 64, 1);
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      if (!reducedMotion) {
        elapsed += dt;
        particleTimer += dt;
      }

      const state = roomStateRef.current;
      const isZoomies =
        pet.behavior.energyStyle === 'zoomies' || pet.behavior.energyLevel >= 0.7;

      let bounceY = 0;
      let scaleX = 1;
      let scaleY = 1;
      let ballY = FLOOR_Y;

      if (state === 'sleep') {
        petX += (ROOM_W / 2 - petX) * Math.min(1, dt * 6);
        const breath = reducedMotion ? 0 : Math.sin(elapsed * 2.2) * 0.04;
        scaleX = 1.14 + breath;
        scaleY = 0.82 - breath;

        if (!reducedMotion && particleTimer >= 0.75) {
          particleTimer = 0;
          spawnParticle('z', petX + 16, FLOOR_Y - 36);
        }
      } else if (state === 'pet') {
        petX += (ROOM_W / 2 - petX) * Math.min(1, dt * 8);
        const hop = reducedMotion ? 0 : Math.abs(Math.sin(elapsed * 6.5));
        bounceY = hop * 6;
        scaleX = 1 + (1 - hop) * 0.08 - hop * 0.04;
        scaleY = 1 - (1 - hop) * 0.08 + hop * 0.06;

        if (!reducedMotion && particleTimer >= 0.28) {
          particleTimer = 0;
          spawnParticle('sparkle', petX, FLOOR_Y - 34);
        }
      } else if (state === 'feed') {
        const bowlX = 114;
        const standX = 76;
        petX += (standX - petX) * Math.min(1, dt * 6);
        petDir = 1;
        const nibble = reducedMotion ? 0 : Math.abs(Math.sin(elapsed * 7.5));
        bounceY = nibble * 3;
        scaleX = 1 + nibble * 0.06;
        scaleY = 1 - nibble * 0.07;

        if (!reducedMotion && particleTimer >= 0.42) {
          particleTimer = 0;
          spawnParticle('crumb', bowlX, FLOOR_Y);
        }
      } else if (state === 'play') {
        const speed = isZoomies ? 88 : 54;
        if (!reducedMotion) {
          ballX += ballVx * dt;
          if (ballX <= 22) {
            ballX = 22;
            ballVx = Math.abs(ballVx);
          } else if (ballX >= ROOM_W - 22) {
            ballX = ROOM_W - 22;
            ballVx = -Math.abs(ballVx);
          }
          ballY = FLOOR_Y - Math.abs(Math.sin(elapsed * 5.2)) * 18;

          const diff = ballX - petX;
          if (Math.abs(diff) > 10) {
            petDir = diff >= 0 ? 1 : -1;
            petX += petDir * speed * dt;
          }
        }
        const gallop = reducedMotion ? 0 : Math.abs(Math.sin(elapsed * (isZoomies ? 12 : 8)));
        bounceY = gallop * (isZoomies ? 10 : 7);
        scaleX = 1 + (1 - gallop) * 0.1 - gallop * 0.05;
        scaleY = 1 - (1 - gallop) * 0.09 + gallop * 0.08;

        if (!reducedMotion && particleTimer >= (isZoomies ? 0.18 : 0.34)) {
          particleTimer = 0;
          spawnParticle(isZoomies ? 'dust' : 'sparkle', petX, FLOOR_Y - 26);
        }
      } else {
        // IDLE state driven by learned behavior
        const habit = pet.behavior.idleHabit;
        if (habit === 'curled_nap' || pet.behavior.energyStyle === 'sleepy') {
          petX += (ROOM_W / 2 - petX) * Math.min(1, dt * 4);
          const breath = reducedMotion ? 0 : Math.sin(elapsed * 2.5) * 0.03;
          scaleX = 1.04 + breath;
          scaleY = 0.96 - breath;
        } else if (habit === 'wander' || isZoomies) {
          if (!reducedMotion) {
            const patrolSpeed = isZoomies ? 36 : 20;
            petX += petDir * patrolSpeed * dt;
            if (petX >= 118) {
              petX = 118;
              petDir = -1;
            } else if (petX <= 42) {
              petX = 42;
              petDir = 1;
            }
          }
          const step = reducedMotion ? 0 : Math.abs(Math.sin(elapsed * 5.5));
          bounceY = step * 3;
          scaleX = 1 + (1 - step) * 0.04;
          scaleY = 1 - (1 - step) * 0.04;
        } else {
          // window_watch or sit_alert
          petX += (ROOM_W / 2 - petX) * Math.min(1, dt * 4);
          if (!reducedMotion) {
            petDir = Math.floor(elapsed / 2.2) % 2 === 0 ? 1 : -1;
          }
          const bob = reducedMotion ? 0 : Math.abs(Math.sin(elapsed * 3.0));
          bounceY = bob * 2;
          scaleX = 1 + (1 - bob) * 0.03;
          scaleY = 1 - (1 - bob) * 0.03;
        }
      }

      // Update particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.kind === 'crumb') {
          pt.vy += 45 * dt;
        }
        if (pt.life >= pt.maxLife) {
          particles.splice(i, 1);
        }
      }

      // Draw frame
      ctx.imageSmoothingEnabled = false;
      drawRoomBackground();

      if (state === 'feed') {
        drawFoodBowl(ctx, 114, FLOOR_Y);
      } else if (state === 'play') {
        drawPixelBall(ctx, ballX, ballY);
      }

      // Ground shadow under pet
      const shadowWidth = Math.max(18, Math.round(32 - bounceY));
      ctx.fillStyle = '#AEB987';
      ctx.fillRect(
        Math.round(petX - shadowWidth / 2),
        FLOOR_Y + 1,
        shadowWidth,
        2,
      );

      // Draw pixel pet sprite anchored at bottom center
      const spriteImg = spriteImgRef.current;
      if (spriteImg) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(Math.round(petX), Math.round(FLOOR_Y - bounceY));
        ctx.scale(petDir * scaleX, scaleY);
        ctx.drawImage(
          spriteImg,
          -SPRITE_DRAW_SIZE / 2,
          -SPRITE_DRAW_SIZE,
          SPRITE_DRAW_SIZE,
          SPRITE_DRAW_SIZE,
        );
        ctx.restore();
      }

      // Draw pixel particles
      for (const pt of particles) {
        if (pt.kind === 'z') {
          drawPixelZ(ctx, pt.x, pt.y, pt.size === 1);
        } else if (pt.kind === 'sparkle') {
          drawPixelSparkle(ctx, pt.x, pt.y, pt.size === 1);
        } else if (pt.kind === 'crumb') {
          ctx.fillStyle = '#F4B41B';
          ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 2, 2);
        } else {
          ctx.fillStyle = '#AEB987';
          ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 2, 2);
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    if (reducedMotion) {
      renderFrame(performance.now());
    } else {
      rafId = window.requestAnimationFrame(renderFrame);
    }

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [pet, roomState]);

  return (
    <canvas
      ref={canvasRef}
      width={ROOM_W}
      height={ROOM_H}
      aria-label={`${pet.name} animated pixel room`}
      className="pixel-img w-full h-full object-contain block"
    />
  );
};
