"use client";

export default function BotaoImprimir() {
  return (
    <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={() => window.print()}>
      Imprimir ou salvar em PDF
    </button>
  );
}
