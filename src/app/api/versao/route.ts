import { contaDaSessao } from "@/lib/auth";
import { versaoAtual } from "@/lib/atualizacaoSistema";

// Versão no ar. A tela Sistema usa isto para saber quando o reinício terminou: depois da troca, o navegador ainda
// tem o código antigo e as Server Actions dele deixam de existir no build novo.
export async function GET() {
  const conta = await contaDaSessao();
  if (!conta?.admin) return Response.json({ erro: "Só o administrador." }, { status: 403 });
  return Response.json({ versao: await versaoAtual() }, { headers: { "Cache-Control": "no-store" } });
}
