// Декоративный фон: математические и научные фигуры из квадратных точек.
// Точки считаются по настоящим формулам (окружность, синус, парабола, спираль).
// Фон неподвижен, не мешает нажимать кнопки и скрыт от программ чтения с экрана.
// Расположение фигур — в app/globals.css, раздел «Фон с фигурами».

type Point = [number, number];

// Точки кривой: f(t) для t от 0 до 1
function curve(f: (t: number) => Point, n = 400): Point[] {
  return Array.from({ length: n + 1 }, (_, i) => f(i / n));
}

const line = (x1: number, y1: number, x2: number, y2: number) =>
  curve((t) => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t], 120);

const ellipse = (cx: number, cy: number, rx: number, ry: number, angle = 0) =>
  curve((t) => {
    const x = rx * Math.cos(2 * Math.PI * t);
    const y = ry * Math.sin(2 * Math.PI * t);
    return [cx + x * Math.cos(angle) - y * Math.sin(angle), cy + x * Math.sin(angle) + y * Math.cos(angle)];
  });

// Закрашенный круг; keep решает, какие клетки оставить (так получается «растр»)
function disc(cx: number, cy: number, r: number, keep: (x: number, y: number) => boolean = () => true) {
  const points: Point[] = [];
  for (let y = Math.ceil(cy - r); y <= cy + r; y++)
    for (let x = Math.ceil(cx - r); x <= cx + r; x++)
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r && keep(x, y)) points.push([x, y]);
  return points;
}

// Округляем до клеток, убираем повторы и рисуем каждую клетку квадратиком
function cells(points: Point[]): string {
  const unique = new Set(points.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`));
  return [...unique].map((p) => `M${p}h.78v.78h-.78z`).join("");
}

const AXES = cells([...line(0, 30, 60, 30), ...line(30, 0, 30, 60), ...line(57, 27, 60, 30), ...line(57, 33, 60, 30), ...line(27, 3, 30, 0), ...line(33, 3, 30, 0)]);
const CIRCLE = cells(ellipse(30, 30, 24, 24));
const HALF_DISC = cells(disc(30, 30, 18, (x, y) => x < 30 && (y < 30 ? (x + y) % 2 === 0 : x % 2 === 0 && y % 2 === 0)));
const SPIRAL = cells(
  curve((t) => {
    const angle = t * 4.4 * Math.PI;
    const r = 0.6 * Math.exp(0.2 * angle);
    return [40 + r * Math.cos(angle), 20 + r * Math.sin(angle)];
  }, 900).filter(([x, y]) => x > 31 && y < 29),
);

const waveY = (x: number) => 12 - 9 * Math.sin((x / 24) * 2 * Math.PI);
const WAVE_TOP = cells(Array.from({ length: 25 }, (_, i) => [i * 2, waveY(i * 2)]));
const WAVE_BARS = cells(
  Array.from({ length: 25 }, (_, i) => i * 2).flatMap((x) =>
    Array.from({ length: 28 }, (_, y): Point => [x, y]).filter(([, y]) => y > waveY(x) + 1 && y % 2 === 0),
  ),
);

const TRIANGLE = cells([...line(6, 1, 6, 27), ...line(6, 27, 38, 27), ...line(6, 1, 38, 27), ...line(6, 23, 10, 23), ...line(10, 23, 10, 27)]);
const PARABOLA_AXES = cells([...line(0, 30, 36, 30), ...line(18, 0, 18, 34)]);
const PARABOLA = cells(curve((t) => [4 + 28 * t, 30 - ((28 * t - 14) ** 2) / 7]));

const ORBITS = cells([0, 1, 2].flatMap((i) => ellipse(25, 25, 23, 8, (i * Math.PI) / 3)));
const NUCLEUS = cells(disc(25, 25, 3.5));

export default function MathBackground() {
  return (
    <div className="math-bg" aria-hidden="true">
      {/* Оси, окружность, растр и логарифмическая спираль */}
      <svg className="fig fig-axes" viewBox="-1 -1 63 63" fill="currentColor">
        <path className="soft" d={HALF_DISC} />
        <path className="soft" d={AXES} />
        <path d={CIRCLE} />
        <path className="accent" d={SPIRAL} />
      </svg>

      {/* Синус столбиками, как на экране прибора */}
      <svg className="fig fig-wave" viewBox="-1 0 51 29" fill="currentColor">
        <path className="soft" d={WAVE_BARS} />
        <path d={WAVE_TOP} />
      </svg>

      {/* Прямоугольный треугольник */}
      <svg className="fig fig-triangle" viewBox="-1 -1 42 36" fill="currentColor" fontSize="5" fontWeight="700">
        <path d={TRIANGLE} />
        <text x="0" y="16">a</text>
        <text x="19" y="34">b</text>
        <text x="25" y="12">c</text>
      </svg>

      {/* Парабола */}
      <svg className="fig fig-parabola" viewBox="-1 -1 39 37" fill="currentColor">
        <path className="soft" d={PARABOLA_AXES} />
        <path d={PARABOLA} />
      </svg>

      {/* Атом */}
      <svg className="fig fig-atom" viewBox="0 0 51 51" fill="currentColor">
        <path d={ORBITS} />
        <path className="accent" d={NUCLEUS} />
      </svg>

      {/* Формулы: видны только на широких экранах, где есть свободные поля */}
      <p className="formula formula-1">a² + b² = c²</p>
      <p className="formula formula-2">y = sin x</p>
      <p className="formula formula-3">D = b² − 4ac</p>
      <p className="formula formula-4">E = mc²</p>
      <p className="formula formula-5">π ≈ 3,14</p>
    </div>
  );
}
