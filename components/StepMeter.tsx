// Шкала шагов [▮▮▮▮]: один блок — один шаг, шаг с ошибкой красный.
// Это украшение: тот же смысл написан словами рядом, поэтому aria-hidden.
export default function StepMeter({ total, wrong }: { total: number; wrong: number | null }) {
  return (
    <span className="meter" aria-hidden="true">
      [
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i + 1 === wrong ? "bad" : undefined} />
      ))}
      ]
    </span>
  );
}
