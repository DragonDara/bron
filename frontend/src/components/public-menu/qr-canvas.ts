import qrcode from 'qrcode-generator';

const QUIET_ZONE = 4;
const EYE_SIZE = 7;

export interface QrDrawOptions {
  value: string;
  size: number;
  color: string;
  logo: HTMLImageElement | null;
}

/** Top-left module of each finder "eye". */
function eyeOrigins(count: number): Array<[number, number]> {
  return [
    [0, 0],
    [0, count - EYE_SIZE],
    [count - EYE_SIZE, 0],
  ];
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: number,
  radius: number,
) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + side, y, x + side, y + side, radius);
  context.arcTo(x + side, y + side, x, y + side, radius);
  context.arcTo(x, y + side, x, y, radius);
  context.arcTo(x, y, x + side, y, radius);
  context.closePath();
  context.fill();
}

/** Draws Biztro's QR style: dotted modules, rounded eyes and an optional round logo. */
export function drawQrCode(
  context: CanvasRenderingContext2D,
  { value, size, color, logo }: QrDrawOptions,
): void {
  const qr = qrcode(0, logo ? 'H' : 'M');
  qr.addData(value);
  qr.make();
  const count = qr.getModuleCount();
  const cell = size / (count + 2 * QUIET_ZONE);
  const offset = QUIET_ZONE * cell;
  const center = size / 2;
  const logoRadius = logo ? size * 0.11 : 0;

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  context.fillStyle = color;

  const origins = eyeOrigins(count);
  const inEye = (row: number, column: number) =>
    origins.some(
      ([top, left]) =>
        row >= top && row < top + EYE_SIZE && column >= left && column < left + EYE_SIZE,
    );

  for (let row = 0; row < count; row += 1) {
    for (let column = 0; column < count; column += 1) {
      if (!qr.isDark(row, column) || inEye(row, column)) continue;
      const x = offset + (column + 0.5) * cell;
      const y = offset + (row + 0.5) * cell;
      if (logo && Math.hypot(x - center, y - center) < logoRadius + cell / 2) continue;
      context.beginPath();
      context.arc(x, y, cell * 0.45, 0, 2 * Math.PI);
      context.fill();
    }
  }

  for (const [row, column] of origins) {
    const x = offset + column * cell;
    const y = offset + row * cell;
    context.fillStyle = color;
    roundedRect(context, x, y, EYE_SIZE * cell, 2 * cell);
    context.fillStyle = '#ffffff';
    roundedRect(context, x + cell, y + cell, 5 * cell, cell);
    context.fillStyle = color;
    roundedRect(context, x + 2 * cell, y + 2 * cell, 3 * cell, 0.75 * cell);
  }

  if (logo) {
    const radius = logoRadius - cell / 2;
    context.save();
    context.beginPath();
    context.arc(center, center, radius, 0, 2 * Math.PI);
    context.clip();
    context.drawImage(logo, center - radius, center - radius, 2 * radius, 2 * radius);
    context.restore();
  }
}
