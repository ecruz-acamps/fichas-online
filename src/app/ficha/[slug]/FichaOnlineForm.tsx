"use client";

import PagamentoPix from "./PagamentoPix";
import Orientacoes, { type DadosOrientacoes } from "./Orientacoes";
import type { PixDaFicha } from "@/lib/pagamento";
import { useEffect, useRef, useState, useTransition } from "react";
import { buscarCepFichaOnline, entrarFichaOnline, enviarFichaOnline, type AcessoFicha } from "@/lib/actionsFicha";
import { formatarCep, situacaoCep } from "@/lib/cep";
import { CAMISETAS } from "@/lib/regras";
import CampoSelfie from "./CampoSelfie";
import { MAX_RESPONSAVEIS, lerLinkPessoal, numeroFicha, type DadosFichaOnline } from "@/lib/fichaOnlineRegras";

type Missao = { id: number; nome: string; tipo: string; valor: number | null; pixChave: string | null; contato: string | null };
type Acesso = Extract<AcessoFicha, { ok: true }>;

const MEDIDAS: Record<string, string> = {
  PP: "A=68cm x L=47cm", P: "A=71cm x L=49cm", M: "A=73cm x L=52cm", G: "A=75cm x L=57cm",
  GG: "A=78cm x L=60cm", X1: "A=80cm x L=65cm", X2: "A=82cm x L=67cm", X3: "A=86cm x L=69cm",
};

// valores já enviados (reabrir a ficha devolvida ou corrigir antes da conferência)
function valoresIniciais(d: DadosFichaOnline | null): Record<string, string> {
  if (!d) return {};
  const v: Record<string, string> = {
    nome: d.nome, temRedeSocial: d.redeSocial ? "Sim" : "Não", redeSocial: d.redeSocial ?? "", cep: d.cep ? formatarCep(d.cep) : "", endereco: d.endereco,
    numeroEndereco: d.numeroEndereco, bairro: d.bairro, cidade: d.cidade, telefoneFixo: d.telefoneFixo ?? "", celular: d.celular,
    email: d.email ?? "", nascimento: d.nascimento, altura: d.altura ? String(d.altura).replace(".", ",") : "",
    peso: d.peso ? String(d.peso).replace(".", ",") : "", sexo: d.sexo, pastoral: d.pastoral ?? "",
    tomaRemedio: d.tomaRemedio ? "Sim" : "Não", medJejum: d.medicacao?.jejum ?? "", medManha: d.medicacao?.manha ?? "",
    medMeioDia: d.medicacao?.meioDia ?? "", medNoite: d.medicacao?.noite ?? "", temAlergia: d.alergiaMedicacao ? "Sim" : "Não",
    alergiaMedicacao: d.alergiaMedicacao ?? "", restricaoMedica: d.restricaoMedica ?? "", vicio: d.vicio ?? "",
    parenteAmigo: d.parenteAmigo ?? "", quemConvidou: d.quemConvidou ?? "", motivo: d.motivo, camiseta: d.camiseta,
    rg: d.rg ?? "", cpf: d.cpf,
  };
  for (const k of ["batizado", "primeiraComunhao", "crismado", "casouNaIgreja", "segundaUniao"] as const) v[k] = d[k] ? "on" : "";
  d.responsaveis.forEach((r, i) => {
    const n = i + 1;
    Object.assign(v, {
      [`resp${n}Nome`]: r.nome, [`resp${n}Parentesco`]: r.parentesco, [`resp${n}Endereco`]: r.endereco,
      [`resp${n}Bairro`]: r.bairro, [`resp${n}Referencia`]: r.referencia, [`resp${n}Telefone`]: r.telefone,
    });
  });
  return v;
}

function Campo({ rotulo, erro, className = "", children }: { rotulo: string; erro?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="font-medium text-[var(--ink)]">{rotulo}</span>
      {children}
      {erro && (
        <span role="alert" className="mt-1 block text-xs text-[var(--signal)]">
          {erro}
        </span>
      )}
    </label>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-4 p-5">
      <h2 className="font-[var(--font-spectral)] text-lg text-[var(--ink)]">{titulo}</h2>
      {children}
    </section>
  );
}

export default function FichaOnlineForm({
  missao,
  pix,
  orientacoes,
  linkOrientacoes,
  previa = false,
}: {
  missao: Missao;
  pix: PixDaFicha | null;
  orientacoes: DadosOrientacoes;
  linkOrientacoes: string;
  // pré-visualização (/ficha/<slug>/previa, com login): a ficha em branco, sem nº nem contra-senha; nada é enviado
  previa?: boolean;
}) {
  const [acesso, setAcesso] = useState<Acesso | null>(
    previa ? { ok: true, numero: 0, contraSenha: "", status: "DISPONIVEL", dados: null, motivoDevolucao: null, temSelfie: false } : null,
  );
  const [erroAcesso, setErroAcesso] = useState("");
  const [erro, setErro] = useState("");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviada, setEnviada] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [remedio, setRemedio] = useState("");
  const [alergia, setAlergia] = useState("");
  const [rede, setRede] = useState("");
  const [selfie, setSelfie] = useState<Blob | null>(null);
  const [cepMsg, setCepMsg] = useState<string | null>(null);
  const cepPedido = useRef(0);
  // nº já preenchido quando o link pessoal não abriu a ficha (contra-senha trocada, link cortado)
  const [numeroDoLink, setNumeroDoLink] = useState("");

  // doLink: o nº do link pessoal, para deixar preenchido se não abrir
  function abrir(fd: FormData, doLink?: string) {
    start(async () => {
      setErroAcesso("");
      const r = await entrarFichaOnline(null, fd);
      if ("ok" in r && r.ok) {
        setAcesso(r);
        const d = r.dados;
        setRemedio(d ? (d.tomaRemedio ? "Sim" : "Não") : "");
        setAlergia(d ? (d.alergiaMedicacao ? "Sim" : "Não") : "");
        setRede(d ? (d.redeSocial ? "Sim" : "Não") : "");
      } else {
        const erro = "error" in r ? r.error : "Não foi possível abrir a ficha.";
        if (doLink) setNumeroDoLink(doLink);
        setErroAcesso(doLink ? "Este link não abriu a ficha (a contra-senha pode ter sido trocada). Digite a contra-senha do cartão ou peça uma nova ao seu núcleo." : erro);
      }
    });
  }

  // link pessoal (…/ficha/sen-25#012-ABCD2345, mandado pelo núcleo no WhatsApp): abre a ficha sem digitar nada
  useEffect(() => {
    const l = previa ? null : lerLinkPessoal(window.location.hash);
    if (!l) return;
    const fd = new FormData();
    fd.set("missaoId", String(missao.id));
    fd.set("numero", String(l.numero));
    fd.set("contraSenha", l.contraSenha);
    abrir(fd, numeroFicha(l.numero));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir a página
  }, []);
  const pessoa = missao.tipo === "SENIOR" ? "Seniorista" : "Campista";

  if (enviada) {
    return (
      <div className="card space-y-3 p-6 text-center">
        <div className="text-4xl" aria-hidden>
          🙏
        </div>
        <h2 className="font-[var(--font-spectral)] text-2xl text-[var(--ink)]">Ficha enviada!</h2>
        <p className="text-sm text-[var(--ink-soft)]">
          Obrigado, {enviada.split(" ")[0]}! O seu núcleo vai conferir a sua ficha e, quando estiver tudo certo, você recebe a confirmação da
          inscrição pelo WhatsApp. Enquanto isso, dá para entrar de novo com o mesmo número e contra-senha para corrigir algo.
        </p>
        {pix && <PagamentoPix pix={pix} valor={missao.valor} contato={missao.contato} numero={acesso?.numero} missao={missao.nome} />}
        <div className="border-t border-[var(--line)] pt-4">
          <Orientacoes d={orientacoes} />
          <a href={linkOrientacoes} target="_blank" rel="noopener" className="btn-link mt-3 inline-block text-sm">
            Abrir estas orientações para salvar ou imprimir
          </a>
        </div>
        {previa && (
          <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={() => setEnviada(null)}>
            Voltar ao formulário (pré-visualização)
          </button>
        )}
      </div>
    );
  }

  if (!acesso) {
    return (
      <form
        className="card mx-auto max-w-md space-y-4 p-6"
        onSubmit={(e) => {
          e.preventDefault();
          abrir(new FormData(e.currentTarget));
        }}
      >
        <input type="hidden" name="missaoId" value={missao.id} />
        <p className="text-sm text-[var(--ink-soft)]">
          Digite o <strong>número da ficha</strong> e a <strong>contra-senha</strong> que você recebeu do seu núcleo.
        </p>
        <Campo rotulo="Nº da ficha">
          <input
            key={numeroDoLink}
            name="numero"
            defaultValue={numeroDoLink}
            inputMode="numeric"
            required
            autoComplete="off"
            className="input mt-1"
            placeholder="Ex.: 012"
          />
        </Campo>
        <Campo rotulo="Contra-senha">
          <input name="contraSenha" required autoComplete="off" autoCapitalize="characters" className="input mt-1 uppercase tracking-widest" placeholder="Ex.: ABCD-2345" />
        </Campo>
        {erroAcesso && (
          <p role="alert" className="text-sm text-[var(--signal)]">
            {erroAcesso}
          </p>
        )}
        <button disabled={pending} className="btn-primary w-full py-2">
          {pending ? "Abrindo a sua ficha…" : "Abrir minha ficha"}
        </button>
      </form>
    );
  }

  const v = valoresIniciais(acesso.dados);

  // CEP completo → busca no servidor (ViaCEP, com a BrasilAPI de reserva) e preenche rua, bairro e cidade
  async function buscarCep(cep: string, form: HTMLFormElement | null) {
    const pedido = ++cepPedido.current;
    setCepMsg("Buscando o endereço…");
    const r = await buscarCepFichaOnline(missao.id, cep).catch(() => ({ tipo: "falhou" as const }));
    if (pedido !== cepPedido.current) return; // já digitou outro CEP
    if (r.tipo !== "encontrado") {
      setCepMsg(
        r.tipo === "nao-encontrado" || r.tipo === "invalido"
          ? `CEP ${formatarCep(cep)} não encontrado. Confira os números ou preencha o endereço.`
          : "Não foi possível buscar o CEP agora. Preencha o endereço.",
      );
      return;
    }
    const campo = (n: string) => form?.elements.namedItem(n) as HTMLInputElement | null;
    if (r.dados.endereco && campo("endereco")) campo("endereco")!.value = r.dados.endereco;
    if (r.dados.bairro && campo("bairro")) campo("bairro")!.value = r.dados.bairro;
    if (campo("cidade")) campo("cidade")!.value = r.dados.cidade;
    setErros((e) => {
      const resto = { ...e };
      for (const k of ["cep", "endereco", "bairro", "cidade"]) if (k !== "endereco" || r.dados.endereco) delete resto[k];
      return resto;
    });
    setCepMsg(r.dados.endereco ? "Endereço preenchido pelo CEP. Confira e complete o número." : "Cidade preenchida pelo CEP. Complete a rua e o bairro.");
    (r.dados.endereco ? campo("numeroEndereco") : campo("endereco"))?.focus();
  }
  const txt = (name: string, rotulo: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, className = "") => (
    <Campo rotulo={rotulo} erro={erros[name]} className={className}>
      <input name={name} defaultValue={v[name] ?? ""} maxLength={200} className="input mt-1" {...props} />
    </Campo>
  );
  const area = (name: string, rotulo: string, rows = 3) => (
    <Campo rotulo={rotulo} erro={erros[name]}>
      <textarea name={name} defaultValue={v[name] ?? ""} rows={rows} maxLength={2000} className="input mt-1" />
    </Campo>
  );
  const simNao = (name: string, rotulo: string, valor: string, onChange: (x: string) => void) => (
    <div className="text-sm">
      <span className="font-medium text-[var(--ink)]">{rotulo}</span>
      <div className="mt-1 flex gap-5">
        {["Não", "Sim"].map((o) => (
          <label key={o} className="flex items-center gap-2">
            <input type="radio" name={name} value={o} checked={valor === o} onChange={() => onChange(o)} />
            {o}
          </label>
        ))}
      </div>
      {erros[name] && <span className="mt-1 block text-xs text-[var(--signal)]">{erros[name]}</span>}
    </div>
  );
  const marca = (name: string, rotulo: string) => (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={v[name] === "on"} />
      {rotulo}
    </label>
  );
  const aceite = (name: string, children: React.ReactNode) => (
    <div className="space-y-2 rounded border border-[var(--line)] p-3 text-xs leading-relaxed text-[var(--ink-soft)]">
      {children}
      <label className="flex items-start gap-2 text-sm font-medium text-[var(--ink)]">
        <input type="checkbox" name={name} className="mt-1" />
        Li e concordo
      </label>
      {erros[name] && <span className="block text-xs text-[var(--signal)]">{erros[name]}</span>}
    </div>
  );

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        if (previa) {
          // mostra a tela de ficha enviada (Pix e orientações) sem mandar nada
          setEnviada(String(fd.get("nome") ?? "").trim() || "Nome da pessoa");
          window.scrollTo({ top: 0 });
          return;
        }
        if (selfie) fd.set("selfie", selfie, "selfie.jpg");
        setErro("");
        start(async () => {
          const r = await enviarFichaOnline(null, fd);
          if ("ok" in r && r.ok) {
            setEnviada(r.nome);
            window.scrollTo({ top: 0 });
          } else if ("error" in r) {
            setErro(r.error);
            setErros(r.erros ?? {});
          }
        });
      }}
    >
      <input type="hidden" name="missaoId" value={missao.id} />
      <input type="hidden" name="numero" value={acesso.numero} />
      <input type="hidden" name="contraSenha" value={acesso.contraSenha} />

      <div className="card flex items-center justify-between p-4">
        <span className="text-sm text-[var(--ink-soft)]">Ficha de inscrição</span>
        <span className="font-[var(--font-plex-mono)] text-lg font-semibold text-[var(--ink)]">Nº {previa ? "___" : numeroFicha(acesso.numero)}</span>
      </div>
      {acesso.motivoDevolucao && (
        <div role="alert" className="rounded border border-[var(--amber)]/50 bg-[var(--amber-soft)] p-3 text-sm text-[var(--ink)]">
          <strong>O seu núcleo pediu uma correção:</strong> {acesso.motivoDevolucao}
        </div>
      )}
      {acesso.status === "ENVIADA" && (
        <p className="rounded border border-[var(--sky)]/40 bg-[var(--sky-soft)] p-3 text-sm text-[var(--ink)]">
          Esta ficha já foi enviada e aguarda a conferência. Você pode corrigir e enviar de novo.
        </p>
      )}
      <p className="text-sm text-[var(--paper)]/80">
        Pedimos para preencher a ficha <strong>completamente</strong>, com todos os dados pedidos.
      </p>

      <Secao titulo="Dados pessoais">
        {txt("nome", "Nome completo *", { maxLength: 150, autoComplete: "name" })}
        {simNao("temRedeSocial", "Tem rede social?", rede, setRede)}
        {rede === "Sim" && txt("redeSocial", "Qual o nome do seu perfil?")}
        <Campo rotulo="CEP" erro={erros.cep}>
          <input
            name="cep"
            defaultValue={v.cep ?? ""}
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="00000-000"
            maxLength={14}
            className="input mt-1 sm:max-w-[12rem]"
            onChange={(e) => {
              const s = situacaoCep(e.target.value);
              e.target.value = s.texto;
              if (s.tipo === "completo") return void buscarCep(s.cep, e.target.form);
              cepPedido.current++;
              setCepMsg(s.tipo === "excesso" ? `O CEP tem 8 números; este tem ${s.digitos}. Confira.` : null);
            }}
          />
          {cepMsg && <span className="mt-1 block text-xs text-[var(--ink-soft)]">{cepMsg}</span>}
        </Campo>
        <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
          {txt("endereco", "Endereço (rua) *", { autoComplete: "address-line1" })}
          {txt("numeroEndereco", "Nº *", { maxLength: 20 })}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {txt("bairro", "Bairro *")}
          {txt("cidade", "Cidade *", { autoComplete: "address-level2" })}
          {txt("celular", "Celular (com DDD) *", { inputMode: "tel", autoComplete: "tel" })}
          {txt("telefoneFixo", "Telefone fixo", { inputMode: "tel" })}
        </div>
        {txt("email", "E-mail", { type: "email", autoComplete: "email" })}
        <div className="grid gap-3 sm:grid-cols-4">
          {txt("nascimento", "Nascimento *", { type: "date" }, "sm:col-span-2")}
          {txt("altura", "Altura (m)", { inputMode: "decimal", placeholder: "1,70" })}
          {txt("peso", "Peso (kg)", { inputMode: "decimal", placeholder: "70" })}
        </div>
        <div className="text-sm">
          <span className="font-medium text-[var(--ink)]">Sexo *</span>
          <div className="mt-1 flex gap-5">
            {[["FEMININO", "Feminino"], ["MASCULINO", "Masculino"]].map(([val, r]) => (
              <label key={val} className="flex items-center gap-2">
                <input type="radio" name="sexo" value={val} defaultChecked={v.sexo === val} />
                {r}
              </label>
            ))}
          </div>
          {erros.sexo && <span className="mt-1 block text-xs text-[var(--signal)]">{erros.sexo}</span>}
        </div>
      </Secao>

      <Secao titulo="Selfie *">
        <CampoSelfie
          temSelfie={acesso.temSelfie}
          erro={erros.selfie}
          onChange={(b) => {
            setSelfie(b);
            setErros((e) => {
              const resto = { ...e };
              delete resto.selfie;
              return resto;
            });
          }}
        />
      </Secao>

      <Secao titulo="Vida na Igreja">
        <div className="grid gap-2 sm:grid-cols-2">
          {marca("batizado", "Sou batizado(a)")}
          {marca("primeiraComunhao", "Fiz a 1ª comunhão")}
          {marca("crismado", "Sou crismado(a)")}
          {marca("casouNaIgreja", "Casei na Igreja")}
          {marca("segundaUniao", "Vivo uma segunda união")}
        </div>
        {area("pastoral", "Participa de algum movimento ou pastoral? Qual e em qual paróquia?", 2)}
      </Secao>

      <Secao titulo="Saúde">
        {simNao("tomaRemedio", "Toma remédio? *", remedio, setRemedio)}
        {remedio === "Sim" && (
          <div className="space-y-3 rounded border border-[var(--line)] p-3">
            <p className="text-xs text-[var(--ink-soft)]">
              Escreva o remédio e a quantidade em cada horário. Caso use medicamento controlado, não se esqueça de trazer junto.
            </p>
            {erros.medicacao && <p className="text-xs text-[var(--signal)]">{erros.medicacao}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              {txt("medJejum", "Jejum", { placeholder: "Ex.: Puran 50mg - 1 comprimido" })}
              {txt("medManha", "Manhã")}
              {txt("medMeioDia", "Meio-dia")}
              {txt("medNoite", "Noite")}
            </div>
          </div>
        )}
        {simNao("temAlergia", "Possui alergia a alguma medicação?", alergia, setAlergia)}
        {alergia === "Sim" && txt("alergiaMedicacao", "Qual?")}
        {txt("restricaoMedica", "Tem alguma restrição médica? Qual?")}
        {txt("vicio", "Tem algum vício? Qual?")}
      </Secao>

      <Secao titulo="Sobre o acampamento">
        {area("parenteAmigo", "Tem algum parente ou amigo que fará este acampamento? Quem (nome completo e contato) e grau de parentesco?", 2)}
        {txt("quemConvidou", "Quem lhe convidou para fazer o acampamento?")}
        {area("motivo", "O que o levou a querer participar deste acampamento? *", 3)}
        <Campo rotulo="Tamanho da camiseta *" erro={erros.camiseta}>
          {/* o mesmo desenho da ficha de papel: onde se mede a altura e a largura */}
          <div className="mt-1 flex flex-col gap-3 sm:flex-row sm:items-start" data-camiseta>
            {/* eslint-disable-next-line @next/next/no-img-element -- imagem fixa pequena, da ficha de papel */}
            <img
              src="/camiseta-medidas.png"
              alt="Camiseta: a altura é medida do ombro até a barra; a largura, de um lado ao outro"
              width={136}
              height={162}
              className="shrink-0 self-center rounded border border-[var(--line)] bg-white p-1"
            />
            <div className="w-full space-y-2">
              <table className="w-full text-xs">
                <thead className="text-left text-[var(--ink-soft)]/70">
                  <tr>
                    <th className="py-0.5 pr-2">Tamanho</th>
                    <th className="py-0.5 pr-2">Altura</th>
                    <th className="py-0.5">Largura</th>
                  </tr>
                </thead>
                <tbody>
                  {CAMISETAS.filter((c) => MEDIDAS[c]).map((c) => {
                    const [a, l] = MEDIDAS[c].match(/\d+cm/g) ?? [];
                    return (
                      <tr key={c} className="border-t border-[var(--line)]">
                        <td className="py-0.5 pr-2 font-semibold">{c}</td>
                        <td className="py-0.5 pr-2">{a}</td>
                        <td className="py-0.5">{l}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <select name="camiseta" defaultValue={v.camiseta ?? ""} className="input">
                <option value="">Escolha o tamanho</option>
                {CAMISETAS.filter((c) => MEDIDAS[c]).map((c) => (
                  <option key={c} value={c}>
                    {c} ({MEDIDAS[c]})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Campo>
      </Secao>

      <Secao titulo="Dados obrigatórios">
        <div className="grid gap-3 sm:grid-cols-2">
          {txt("cpf", "CPF *", { inputMode: "numeric", placeholder: "000.000.000-00" })}
          {txt("rg", "RG", { maxLength: 30 })}
        </div>
        <p className="text-xs text-[var(--ink-soft)]">
          Pessoas responsáveis pelo {pessoa.toLowerCase()} (pais, irmãos, tios, avós, esposa, esposo, filhos), para contato caso haja algum
          contratempo durante o acampamento. Informe pelo menos uma.
        </p>
        {Array.from({ length: MAX_RESPONSAVEIS }, (_, i) => i + 1).map((n) => (
          <fieldset key={n} className="space-y-3 rounded border border-[var(--line)] p-3">
            <legend className="px-1 text-xs font-semibold text-[var(--ink-soft)]">Responsável {n}{n === 1 ? " *" : ""}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {txt(`resp${n}Nome`, "Nome")}
              {txt(`resp${n}Parentesco`, "Parentesco", { maxLength: 60 })}
              {txt(`resp${n}Endereco`, "Endereço")}
              {txt(`resp${n}Bairro`, "Bairro")}
              {txt(`resp${n}Referencia`, "Ponto de referência")}
              {txt(`resp${n}Telefone`, "Celular / fone fixo", { inputMode: "tel" })}
            </div>
          </fieldset>
        ))}
      </Secao>

      <Secao titulo="Termos">
        <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
          {missao.valor !== null && <>O valor da inscrição é de <strong>R$ {missao.valor.toFixed(2).replace(".", ",")}</strong>.</>}
          {pix ? (
            <> O pagamento pode ser feito pelo Pix abaixo (Associação dos Campistas São Padre Pio){missao.contato && <> ou em dinheiro com o Setor Financeiro ({missao.contato})</>}</>
          ) : (
            <>
              {missao.pixChave && <> O pagamento pode ser feito por PIX <strong>{missao.pixChave}</strong> (Associação dos Campistas São Padre Pio)</>}
              {missao.contato && <> ou em dinheiro com o Setor Financeiro ({missao.contato}). No caso de PIX, envie o comprovante identificado para {missao.contato}</>}
            </>
          )}
          . Em caso de desistência, a taxa de inscrição não será devolvida.
        </p>
        {pix && <PagamentoPix pix={pix} valor={missao.valor} contato={missao.contato} numero={acesso?.numero} missao={missao.nome} />}
        {aceite(
          "aceiteSaude",
          <p>
            Declaro estar em boas condições físicas para participar deste acampamento, e isento a Arquidiocese de Florianópolis (CNPJ
            83.932.343/0001-11), a Associação dos Campistas São Padre Pio (CNPJ 27.883.687/0001-07), o Diretor Espiritual, a Coordenação
            Geral e demais coordenadores desta missão de toda e qualquer responsabilidade sobre minha saúde em geral.
          </p>,
        )}
        {aceite(
          "aceiteLgpd",
          <p>
            <strong>Lei Geral de Proteção de Dados (LGPD).</strong> Manifesto livre, informada e inequívoca concordância com o tratamento dos
            meus dados pessoais preenchidos nesta ficha de inscrição para a finalidade específica a que ela se destina, em conformidade com a
            Lei nº 13.709/2018. Estou ciente de que, além da secretaria do acampamento, o núcleo que me entregou esta ficha tem acesso aos
            dados preenchidos e à selfie, para acompanhar a minha inscrição.
          </p>,
        )}
        {aceite(
          "aceiteImagem",
          <>
            <p>
              <strong>Uso de imagem.</strong> Durante o acampamento e na missa de encerramento, a equipe organizadora e a Comunicação do
              acampamento poderão realizar registros fotográficos e audiovisuais com finalidade pastoral, evangelizadora, informativa e
              institucional. Autorizo o uso da minha imagem e voz nas redes sociais oficiais do Acampamento São Padre Pio, das paróquias
              locais e de grupos ligados ao acampamento; em materiais impressos ou digitais de conteúdo pastoral e de divulgação de futuros
              acampamentos; e em apresentações internas e públicas do acampamento.
            </p>
            <p>Esta autorização é concedida sem que dela decorra qualquer obrigação de pagamento, indenização ou ressarcimento.</p>
          </>,
        )}
        <Campo rotulo="Assinatura: digite seu nome completo *" erro={erros.assinatura}>
          <input name="assinatura" maxLength={150} autoComplete="off" className="input mt-1 font-[var(--font-spectral)] text-lg italic" />
        </Campo>
        <p className="text-xs text-[var(--ink-soft)]">
          Ao enviar, o aceite fica registrado com a data e a hora, valendo como a assinatura da ficha.
        </p>
      </Secao>

      {erro && (
        <p role="alert" className="rounded border border-[var(--signal)]/50 bg-[var(--signal)]/10 p-3 text-sm text-[var(--signal)]">
          {erro}
        </p>
      )}
      <button disabled={pending} className="btn-primary w-full py-3 text-base">
        {pending ? "Enviando…" : previa ? "Enviar ficha (pré-visualização: só mostra a tela final)" : "Enviar ficha"}
      </button>
    </form>
  );
}
