// Roda uma vez quando o servidor do Next sobe: liga a fila de envio ao Quadrante (src/lib/envio.ts).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { iniciarFilaPeriodica } = await import("./lib/envio");
  iniciarFilaPeriodica();
}
