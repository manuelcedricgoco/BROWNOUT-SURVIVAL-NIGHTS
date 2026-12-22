import { describe, expect, it } from 'vitest';
import { AdaptiveQuality } from '../src/scenes/AdaptiveQuality';
import { FrameMonitor } from '../src/scenes/FrameMonitor';
import { GRAPHICS_LEVELS, graphicsPreset, guessLevel } from '../src/scenes/graphics';

describe('graphics levels', () => {
  it('ask more of the device with every step', () => {
    const [low, medium, high] = GRAPHICS_LEVELS.map((level) => graphicsPreset(level, false));
    for (const key of ['pixelRatio', 'viewDistance', 'itemDistance', 'particles'] as const) {
      expect(low?.[key]).toBeLessThan(medium?.[key] ?? 0);
      expect(medium?.[key]).toBeLessThan(high?.[key] ?? 0);
    }
  });

  it('reduce shadows, particles and resolution on phones', () => {
    const desktop = graphicsPreset('high', false);
    const phone = graphicsPreset('high', true);
    expect(phone.shadowMap).toBeLessThan(desktop.shadowMap);
    expect(phone.particles).toBeLessThan(desktop.particles);
    expect(phone.pixelRatio).toBeLessThan(desktop.pixelRatio);
  });

  it('start lower on weak devices and phones', () => {
    expect(guessLevel({ phone: true, cores: 4, memory: 2 })).toBe('low');
    expect(guessLevel({ phone: true, cores: 8, memory: 8 })).toBe('medium');
    expect(guessLevel({ phone: false, cores: 4, memory: 8 })).toBe('medium');
    expect(guessLevel({ phone: false, cores: 12, memory: undefined })).toBe('high');
  });
});

describe('automatic quality', () => {
  it('lowers the resolution first and the level after that', () => {
    const quality = new AdaptiveQuality(false, 'high', () => 1);
    expect(quality.adjust(20)).toBe(true);
    expect(quality.level).toBe('high');
    expect(quality.pixelRatio).toBeLessThan(1);
    for (let round = 0; round < 30; round += 1) quality.adjust(20);
    expect(quality.level).toBe('low');
    expect(quality.scale).toBeCloseTo(0.6);
    // Nothing is left to lower.
    expect(quality.adjust(20)).toBe(false);
  });

  it('gives resolution back, but never more than the screen has', () => {
    const quality = new AdaptiveQuality(true, 'medium', () => 1);
    quality.adjust(20);
    for (let round = 0; round < 30; round += 1) quality.adjust(60);
    expect(quality.pixelRatio).toBe(1);
    expect(quality.adjust(60)).toBe(false);
  });

  it('leaves a chosen level alone', () => {
    const quality = new AdaptiveQuality(false, 'high', () => 1);
    quality.setQuality('medium');
    expect(quality.adjust(5)).toBe(false);
    expect(quality.level).toBe('medium');
    quality.setQuality('auto');
    expect(quality.level).toBe('high');
  });
});

describe('frame monitor', () => {
  it('reports the average and the slowest frame every two seconds', () => {
    const monitor = new FrameMonitor();
    const reports = [];
    for (let frame = 0; frame < 118; frame += 1) reports.push(monitor.add(1 / 64));
    expect(reports.every((report) => report === null)).toBe(true);
    const report = monitor.add(0.25);
    expect(report?.fps).toBeCloseTo(119 / (118 / 64 + 0.25));
    expect(report?.slowest).toBeCloseTo(250);
  });

  it('forgets the window after the page was hidden', () => {
    const monitor = new FrameMonitor();
    monitor.add(1.9);
    monitor.reset();
    expect(monitor.add(0.2)).toBeNull();
  });
});
