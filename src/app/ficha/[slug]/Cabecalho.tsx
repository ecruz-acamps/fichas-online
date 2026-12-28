import { existsSync } from "node:fs";
import path from "node:path";

// Cabeçalho da ficha online e das orientações: a logo do acampamento à esquerda e a da Arquidiocese de
// Florianópolis à direita. A da arquidiocese aparece quando o arquivo public/arquidiocese.png existe.
const temArquidiocese = () => existsSync(path.join(process.cwd(), "public", "arquidiocese.png"));

export default function Cabecalho({ titulo, subtitulo }: { titulo: string; subtitulo?: string }) {
  const arquidiocese = temArquidiocese();
  return (
    <div className="mb-6 flex items-center justify-center gap-3 md:gap-6 print:mb-3" data-cabecalho>
      {/* eslint-disable-next-line @next/next/no-img-element -- logo fixa pequena */}
      <img src="/logo.png" alt="Acampamento São Padre Pio" width={88} height={88} className="h-16 w-16 shrink-0 md:h-22 md:w-22" />
      <div className="min-w-0 text-center">
        <p className="mb-2 text-[0.6rem] uppercase tracking-[0.15em] text-[var(--brass-bright)] md:text-[0.65rem] md:tracking-[0.3em] print:text-[var(--ink)]">Acampamento São Padre Pio</p>
        <h1 className="font-[var(--font-spectral)] text-2xl text-[var(--paper)] md:text-4xl print:text-[var(--ink)]">{titulo}</h1>
        {subtitulo && <p className="mt-2 text-sm text-[var(--paper)]/70 print:text-[var(--ink)]">{subtitulo}</p>}
      </div>
      {arquidiocese && (
        // eslint-disable-next-line @next/next/no-img-element -- logo fixa pequena
        <img
          src="/arquidiocese.png"
          alt="Arquidiocese de Florianópolis"
          width={88}
          height={88}
          className="h-16 w-16 shrink-0 rounded-full bg-white object-contain p-1 md:h-22 md:w-22"
        />
      )}
    </div>
  );
}
