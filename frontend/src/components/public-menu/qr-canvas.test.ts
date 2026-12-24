import { describe, expect, it, vi } from 'vitest';
import { drawQrCode } from './qr-canvas';

function fakeContext() {
  return {
    fillStyle: '',
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    moveTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    clip: vi.fn(),
    drawImage: vi.fn(),
  };
}

describe('drawQrCode', () => {
  const options = { value: 'https://cafe.example', size: 1000, color: '#123456' };

  it('draws dots outside the finder eyes and leaves room for the logo', () => {
    const plain = fakeContext();
    drawQrCode(plain as unknown as CanvasRenderingContext2D, { ...options, logo: null });
    // Three eyes, each made of three rounded squares.
    expect(plain.closePath).toHaveBeenCalledTimes(9);
    expect(plain.arc.mock.calls.length).toBeGreaterThan(100);
    expect(plain.drawImage).not.toHaveBeenCalled();

    const branded = fakeContext();
    const logo = {} as HTMLImageElement;
    drawQrCode(branded as unknown as CanvasRenderingContext2D, { ...options, logo });
    const nearCentre = branded.arc.mock.calls.filter(
      ([x, y, radius]) => radius < 40 && Math.hypot(x - 500, y - 500) < 100,
    );
    expect(nearCentre).toHaveLength(0);
    expect(branded.drawImage).toHaveBeenCalledWith(
      logo,
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
    );
  });
});
