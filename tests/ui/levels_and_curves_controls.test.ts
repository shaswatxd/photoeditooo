import { describe, it, expect } from 'vitest';
import { Adjustments } from '../../src/core/filters/Adjustments';
import {
  LEVELS_MAX_GAMMA,
  LEVELS_MIN_GAMMA,
  clampGamma,
  gammaToInputPos,
  gammaToMidtoneRatio,
  inputPosToGamma,
  insertOrSelectCurvePoint,
  midtoneRatioToGamma,
  moveCurvePoint,
  nudgeCurvePoint,
  pickInputLevelsHandle,
  pickOutputLevelsHandle,
  stepGammaByDirection,
} from '../../src/core/filters/levelsAndCurvesMath';

describe('Levels multi-handle track math', () => {
  it('places gamma=1.0 at the exact midpoint between black and white', () => {
    expect(gammaToMidtoneRatio(1.0)).toBeCloseTo(0.5, 6);
    expect(gammaToInputPos(0, 1.0, 255)).toBeCloseTo(127.5, 6);
    expect(gammaToInputPos(40, 1.0, 220)).toBeCloseTo(130, 6);
  });

  it('matches createLevelsLut so the midtone handle maps to ~50% output', () => {
    for (const gamma of [0.5, 0.75, 1.0, 1.5, 2.0, 3.0]) {
      const inBlack = 20;
      const inWhite = 230;
      const midPos = Math.round(gammaToInputPos(inBlack, gamma, inWhite));
      const lut = Adjustments.createLevelsLut(inBlack, gamma, inWhite, 0, 255);
      expect(Math.abs(lut[midPos] - 128)).toBeLessThanOrEqual(4);
    }
  });

  it('round-trips gamma <-> midtone position across [inBlack, inWhite]', () => {
    for (const gamma of [0.25, 0.6, 1.0, 1.45, 2.5, 6.0]) {
      const pos = gammaToInputPos(30, gamma, 210);
      expect(inputPosToGamma(pos, 30, 210)).toBeCloseTo(gamma, 1);
    }
    expect(midtoneRatioToGamma(0.25)).toBe(2.0);
    expect(midtoneRatioToGamma(0.5)).toBe(1.0);
    expect(clampGamma(99)).toBe(LEVELS_MAX_GAMMA);
    expect(clampGamma(0.01)).toBe(LEVELS_MIN_GAMMA);
    expect(clampGamma(Number.NaN)).toBe(1.0);
  });

  it('steps gamma left to brighten (increase gamma) and right to darken (decrease gamma)', () => {
    const brighter = stepGammaByDirection(1.0, -1, false);
    const darker = stepGammaByDirection(1.0, 1, false);
    expect(brighter).toBeGreaterThan(1.0);
    expect(darker).toBeLessThan(1.0);
    expect(gammaToInputPos(0, brighter, 255)).toBeLessThan(gammaToInputPos(0, 1.0, 255));
    expect(gammaToInputPos(0, darker, 255)).toBeGreaterThan(gammaToInputPos(0, 1.0, 255));
    expect(stepGammaByDirection(LEVELS_MAX_GAMMA, -1, true)).toBe(LEVELS_MAX_GAMMA);
    expect(stepGammaByDirection(LEVELS_MIN_GAMMA, 1, true)).toBe(LEVELS_MIN_GAMMA);
  });

  it('picks the nearest input handle without locking out overlapping handles', () => {
    expect(pickInputLevelsHandle(5, 0, 1.0, 255)).toBe('black');
    expect(pickInputLevelsHandle(128, 0, 1.0, 255)).toBe('gamma');
    expect(pickInputLevelsHandle(250, 0, 1.0, 255)).toBe('white');
    // When gamma is pinned to extreme left, clicking left picks black and right picks gamma
    expect(pickInputLevelsHandle(90, 100, LEVELS_MAX_GAMMA, 255)).toBe('black');
    expect(pickInputLevelsHandle(115, 100, LEVELS_MAX_GAMMA, 255)).toBe('gamma');
    // When black and white meet at 254/255, clicking left grabs black and right grabs white
    expect(pickInputLevelsHandle(250, 254, 1.0, 255)).toBe('black');
    expect(pickInputLevelsHandle(255, 254, 1.0, 255)).toBe('white');
  });

  it('picks the nearest output handle including coinciding endpoints', () => {
    expect(pickOutputLevelsHandle(10, 0, 255)).toBe('outBlack');
    expect(pickOutputLevelsHandle(240, 0, 255)).toBe('outWhite');
    expect(pickOutputLevelsHandle(0, 0, 0)).toBe('outWhite');
    expect(pickOutputLevelsHandle(255, 255, 255)).toBe('outBlack');
  });
});

describe('Curves control point interactions', () => {
  it('selects an existing point within hitRadius or inserts sorted interior points', () => {
    const base = [
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ];
    const added = insertOrSelectCurvePoint(base, 128, 160);
    expect(added.points).toEqual([
      { x: 0, y: 0 },
      { x: 128, y: 160 },
      { x: 255, y: 255 },
    ]);
    expect(added.selectedIndex).toBe(1);

    const selected = insertOrSelectCurvePoint(added.points, 132, 155, 12);
    expect(selected.points).toBe(added.points);
    expect(selected.selectedIndex).toBe(1);
  });

  it('locks endpoint x-coordinates and keeps interior points strictly ordered between neighbors', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 64, y: 40 },
      { x: 192, y: 215 },
      { x: 255, y: 255 },
    ];

    // Endpoint x stays pinned at 0 / 255 while y moves
    const movedStart = moveCurvePoint(pts, 0, 50, 30);
    expect(movedStart.points[0]).toEqual({ x: 0, y: 30 });
    const movedEnd = moveCurvePoint(pts, 3, 200, 220);
    expect(movedEnd.points[3]).toEqual({ x: 255, y: 220 });

    // Dragging point 1 past point 2 clamps safely to x=191 so selectedIndex stays 1
    const clampedInterior = moveCurvePoint(pts, 1, 240, 100);
    expect(clampedInterior.selectedIndex).toBe(1);
    expect(clampedInterior.points[1]).toEqual({ x: 191, y: 100 });
  });

  it('nudges selected control points cleanly within bounds', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 128, y: 128 },
      { x: 255, y: 255 },
    ];
    const nudged = nudgeCurvePoint(pts, 1, -10, 10);
    expect(nudged.points[1]).toEqual({ x: 118, y: 138 });
  });
});
