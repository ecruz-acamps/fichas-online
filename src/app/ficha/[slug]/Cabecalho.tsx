// Cabeçalho da ficha online e das orientações, como na ficha de papel: a logo do acampamento à esquerda e o
// "Eu Fui" à direita.
export default function Cabecalho({ titulo, periodo, subtitulo }: { titulo: string; periodo?: string | null; subtitulo?: string }) {
  return (
    <div className="mb-6 flex items-center justify-center gap-3 md:gap-6 print:mb-3" data-cabecalho>
      {/* eslint-disable-next-line @next/next/no-img-element -- logo fixa pequena */}
      <img src="/logo.png" alt="Acampamento São Padre Pio" width={88} height={88} className="h-16 w-16 shrink-0 md:h-22 md:w-22" />
      <div className="min-w-0 text-center">
        <p className="mb-2 text-[0.6rem] uppercase tracking-[0.15em] text-[var(--brass-bright)] md:text-[0.65rem] md:tracking-[0.3em] print:text-[var(--ink)]">
          Acampamento São Padre Pio
        </p>
        <h1 className="font-[var(--font-spectral)] text-2xl text-[var(--paper)] md:text-4xl print:text-[var(--ink)]">{titulo}</h1>
        {periodo && <p className="mt-1 text-sm text-[var(--paper)]/90 print:text-[var(--ink)]" data-periodo>{periodo}</p>}
        {subtitulo && <p className="mt-2 text-sm text-[var(--paper)]/70 print:text-[var(--ink)]">{subtitulo}</p>}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- logo fixa pequena */}
      <img src="/eu-fui.png" alt="Eu Fui" width={120} height={61} className="h-auto w-20 shrink-0 md:w-30" />
    </div>
  );
}
