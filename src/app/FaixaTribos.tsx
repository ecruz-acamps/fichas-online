// Faixa fina com as cores do anel da logo (as cores das tribos), igual à do Quadrante.
const CORES = ["#765810", "#034CAB", "#000000", "#FE0113", "#6EAB06", "#F4E031", "#9C4E9A", "#FF7D01"];

export default function FaixaTribos({ className = "h-1" }: { className?: string }) {
  return (
    <div className={`flex w-full shrink-0 ${className}`} aria-hidden>
      {CORES.map((c) => (
        <span key={c} className="flex-1" style={{ background: c }} />
      ))}
    </div>
  );
}
