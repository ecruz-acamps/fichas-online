import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirNucleo } from "@/lib/auth";
import { db } from "@/lib/db";
import { lerDados } from "@/lib/fichas";
import { registrar } from "@/lib/registro";
import { caminhoNucleo, COR_SITUACAO, dataHora, lerParametros, numeroFicha, ROTULO_ENVIO, ROTULO_SITUACAO, situacaoDaFicha, telefone } from "@/lib/regras";
import { formatarContraSenha, linkPessoal, mensagemConfirmacao } from "@/lib/fichaOnlineRegras";
import { linkFicha } from "@/lib/link";
import { lerModelos } from "@/lib/mensagensConfig";
import AcoesFicha from "./AcoesFicha";
import PagamentoFicha from "./PagamentoFicha";
import { whatsappDosComprovantes } from "@/lib/comprovantes";

type Props = { params: Promise<{ missao: string; nucleo: string; numero: string }> };

const simNao = (b: boolean) => (b ? "Sim" : "Não");

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[10rem_1fr] gap-3 py-1.5 text-sm">
      <dt className="text-[var(--ink-soft)]/70">{rotulo}</dt>
      <dd className="whitespace-pre-line">{valor === null || valor === undefined || valor === "" ? "—" : valor}</dd>
    </div>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="card p-4">
      <h2 className="mb-2 font-medium text-[var(--ink)]">{titulo}</h2>
      <dl className="divide-y divide-[var(--line)]">{children}</dl>
    </section>
  );
}

export default async function FichaCompleta({ params }: Props) {
  const p = lerParametros(await params);
  if (!p || p.numero === undefined) notFound();
  const conta = await exigirNucleo(p.nucleo);
  const f = await db.ficha.findUnique({
    where: { missaoId_numero: { missaoId: p.missaoId, numero: p.numero } },
    include: {
      missao: true,
      selfie: { select: { fichaId: true } },
      comprovantes: { select: { id: true, recebidoEm: true, celular: true, nomeContato: true, texto: true, tipo: true, ligadoPor: true }, orderBy: { recebidoEm: "asc" } },
    },
  });
  if (!f || f.nucleo !== p.nucleo) notFound();
  const desistiu =
    f.status === "DISPONIVEL" && Boolean(await db.desistencia.findFirst({ where: { missaoId: p.missaoId, numero: p.numero }, select: { id: true } }));
  const situacao = situacaoDaFicha(f.status, desistiu, f.usadaNoPapel, Boolean(f.papelEm));
  const d = lerDados(f.dados);
  if (d) await registrar(conta, "viu_ficha", { missaoId: p.missaoId, nucleo: p.nucleo, numero: p.numero });
  const [link, modelos, comprovantesLigados] = await Promise.all([linkFicha(f.missao.slug), lerModelos(), whatsappDosComprovantes()]);
  const whatsapp = (texto: string) => (f.celular ? `https://wa.me/55${f.celular}?text=${encodeURIComponent(texto)}` : null);
  const api = `/api/m/${p.missaoId}/${encodeURIComponent(p.nucleo)}/${p.numero}`;

  return (
    <div className="space-y-4">
      <Link href={caminhoNucleo(p.missaoId, p.nucleo)} className="btn-link text-sm">
        ← {p.nucleo}
      </Link>
      <div className="card flex flex-wrap items-start gap-4 p-4">
        {f.selfie && (
          // eslint-disable-next-line @next/next/no-img-element -- imagem protegida, servida pelo próprio app sem cache
          <img src={`${api}/selfie`} alt="Selfie" className="h-36 w-36 rounded-lg object-cover" />
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-mono text-sm text-[var(--sky)]">Ficha nº {numeroFicha(f.numero)}</p>
          <h1 className="page-title">{d?.nome ?? "Ficha ainda não preenchida"}</h1>
          <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${COR_SITUACAO[situacao]}`}>{ROTULO_SITUACAO[situacao]}</span>
          {situacao === "USADA_NO_PAPEL" && (
            <p className="text-sm">
              {f.usadaNoPapel
                ? "A ficha de papel deste nº já está cadastrada no Quadrante: o cartão não abre a ficha online."
                : `Marcada como ficha de papel${f.papelPor ? ` por ${f.papelPor}` : ""}: o cartão não abre a ficha online. A secretaria cadastra a ficha de papel no Quadrante com este nº.`}
            </p>
          )}
          {f.status === "DEVOLVIDA" && f.motivoDevolucao && <p className="text-sm text-[var(--signal)]">Devolvida: {f.motivoDevolucao}</p>}
          {f.envio && (
            <p className={`text-sm ${f.envio === "ERRO" ? "text-[var(--signal)]" : ""}`}>
              {ROTULO_ENVIO[f.envio]}
              {f.envio === "ERRO" && f.envioErro ? `: ${f.envioErro}` : ""}
              {f.envio === "PENDENTE" && f.envioErro ? ` (a última tentativa falhou: ${f.envioErro} Tenta de novo sozinho.)` : ""}
            </p>
          )}
          {d && (
            <p className="text-sm">
              <a href={`${api}/pdf`} target="_blank" rel="noopener" className="btn-link">
                Baixar PDF da ficha
              </a>
            </p>
          )}
        </div>
      </div>

      <AcoesFicha
        missaoId={p.missaoId}
        nucleo={p.nucleo}
        numero={f.numero}
        status={f.status}
        contraSenha={f.status === "APROVADA" ? null : formatarContraSenha(f.contraSenha)}
        nome={d?.nome ?? null}
        admin={conta.admin}
        whatsappAprovada={d ? whatsapp(mensagemConfirmacao(d.nome, f.missao.nome, modelos.confirmacao, `${link}/orientacoes`)) : null}
        textoDevolucao={d ? { nome: d.nome, missao: f.missao.nome, link: linkPessoal(link, f.numero, f.contraSenha), modelo: modelos.devolucao } : null}
        celular={f.celular}
        envio={f.envio}
      />

      {(d || f.comprovantes.length > 0) && (
        <PagamentoFicha
          fichaId={f.id}
          admin={conta.admin}
          comprovantesLigados={Boolean(comprovantesLigados)}
          pagoNoQuadrante={f.pagoNoQuadrante}
          erroQuadrante={f.pagamentoErro}
          conferido={f.pagamentoConferidoEm ? { em: dataHora(f.pagamentoConferidoEm.toISOString()), por: f.pagamentoConferidoPor } : null}
          comprovantes={f.comprovantes.map((c) => ({
            id: c.id,
            recebidoEm: dataHora(c.recebidoEm.toISOString()),
            de: [telefone(c.celular.replace(/^55/, "")), c.nomeContato].filter(Boolean).join(" · "),
            texto: c.texto,
            pdf: c.tipo === "application/pdf",
            ligadoPor: c.ligadoPor,
          }))}
        />
      )}

      {d && (
        <>
          <Secao titulo="Dados pessoais">
            <Linha rotulo="Nascimento" valor={d.nascimento.split("-").reverse().join("/")} />
            <Linha rotulo="Sexo" valor={d.sexo === "MASCULINO" ? "Masculino" : "Feminino"} />
            <Linha rotulo="CPF" valor={d.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")} />
            <Linha rotulo="RG" valor={d.rg} />
            <Linha rotulo="Celular" valor={telefone(d.celular)} />
            <Linha rotulo="Telefone fixo" valor={telefone(d.telefoneFixo)} />
            <Linha rotulo="E-mail" valor={d.email} />
            <Linha rotulo="Rede social" valor={d.redeSocial} />
            <Linha rotulo="Endereço" valor={`${d.endereco}, ${d.numeroEndereco} — ${d.bairro}, ${d.cidade}${d.cep ? ` (CEP ${d.cep})` : ""}`} />
            <Linha rotulo="Altura / peso" valor={[d.altura ? `${String(d.altura).replace(".", ",")} m` : null, d.peso ? `${d.peso} kg` : null].filter(Boolean).join(" · ")} />
            <Linha rotulo="Camiseta" valor={d.camiseta} />
          </Secao>
          <Secao titulo="Vida na Igreja">
            <Linha rotulo="Batizado" valor={simNao(d.batizado)} />
            <Linha rotulo="Primeira comunhão" valor={simNao(d.primeiraComunhao)} />
            <Linha rotulo="Crismado" valor={simNao(d.crismado)} />
            <Linha rotulo="Casou na Igreja" valor={simNao(d.casouNaIgreja)} />
            <Linha rotulo="Segunda união" valor={simNao(d.segundaUniao)} />
            <Linha rotulo="Pastoral" valor={d.pastoral} />
          </Secao>
          <Secao titulo="Saúde">
            <Linha rotulo="Toma remédio" valor={simNao(d.tomaRemedio)} />
            {d.medicacao && (
              <Linha
                rotulo="Medicação"
                valor={[["Jejum", d.medicacao.jejum], ["Manhã", d.medicacao.manha], ["Meio-dia", d.medicacao.meioDia], ["Noite", d.medicacao.noite]]
                  .filter(([, v]) => v)
                  .map(([h, v]) => `${h}: ${v}`)
                  .join("\n")}
              />
            )}
            <Linha rotulo="Alergia a medicação" valor={d.alergiaMedicacao} />
            <Linha rotulo="Restrição médica" valor={d.restricaoMedica} />
            <Linha rotulo="Vício" valor={d.vicio} />
          </Secao>
          <Secao titulo="Responsáveis">
            {d.responsaveis.map((x, i) => (
              <Linha
                key={i}
                rotulo={`${x.nome} (${x.parentesco})`}
                valor={[telefone(x.telefone), [x.endereco, x.bairro].filter(Boolean).join(" - "), x.referencia && `Ref.: ${x.referencia}`].filter(Boolean).join("\n")}
              />
            ))}
          </Secao>
          <Secao titulo="Outras informações">
            <Linha rotulo="Parente ou amigo" valor={d.parenteAmigo} />
            <Linha rotulo="Quem convidou" valor={d.quemConvidou} />
            <Linha rotulo="Por que quer participar" valor={d.motivo} />
          </Secao>
          <Secao titulo="Termos e envio">
            <Linha rotulo="Saúde, LGPD e imagem" valor={d.aceiteSaude && d.aceiteLgpd && d.aceiteImagem ? "Aceitos" : "—"} />
            <Linha rotulo="Assinatura" valor={d.assinatura} />
            <Linha rotulo="Aceite em" valor={dataHora(f.aceiteEm?.toISOString())} />
            <Linha rotulo="Enviada em" valor={dataHora(f.enviadaEm?.toISOString())} />
            {f.aprovadaEm && <Linha rotulo="Aprovada" valor={`${dataHora(f.aprovadaEm.toISOString())} por ${f.aprovadaPor ?? "—"}`} />}
          </Secao>
        </>
      )}
    </div>
  );
}
