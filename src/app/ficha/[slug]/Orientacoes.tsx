// "Prepare sua bagagem": a última folha da ficha de papel (o que levar, regras, saída e encerramento). O fixo está
// aqui; saída, encerramento e telefone são da missão (Missões, no app). Sem "use client": serve à página pública
// /ficha/<slug>/orientacoes e à tela de ficha enviada.

export type DadosOrientacoes = { missao: string; saida: string | null; encerramento: string | null; telefone: string | null };

const LEVAR: React.ReactNode[] = [
  "Roupas suficientes para os 5 dias, incluindo roupas de frio;",
  "Toalhas de banho e produtos de higiene pessoal;",
  "Um par de botinas;",
  <>
    Lanterna, <strong>repelente</strong>, <strong>capa de chuva</strong>;
  </>,
  <>
    Roupas de cama (<strong>individuais</strong>), cobertor e travesseiro;
  </>,
  <span key="remedio" className="rounded bg-[var(--sky)]/15 px-1">
    Caso use medicamento controlado, não se esqueça de trazer junto;
  </span>,
  <>
    E o mais importante: <strong>Bíblia e terço</strong>.
  </>,
];

function Destaque({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="rounded-lg bg-[var(--sky)]/15 p-3 text-center text-sm">
      <p className="font-semibold text-[var(--ink)]">{titulo}</p>
      <p className="whitespace-pre-line text-[var(--ink)]">{texto}</p>
    </div>
  );
}

export default function Orientacoes({ d }: { d: DadosOrientacoes }) {
  const tel = d.telefone && <strong className="text-[var(--signal)]">{d.telefone}</strong>;
  return (
    <div className="space-y-4 text-left text-sm leading-relaxed text-[var(--ink-soft)]" data-orientacoes>
      <div>
        <h2 className="font-[var(--font-spectral)] text-2xl text-[var(--ink)]">Parabéns!</h2>
        <p>
          Você tomou uma importante decisão para sua vida: se inscreveu para o <strong>{d.missao}</strong>.{" "}
          <em className="font-semibold text-[var(--ink)]">Prepare sua “bagagem”, abra seu coração, e…</em>
        </p>
      </div>

      <div>
        <h3 className="mb-1 font-semibold text-[var(--ink)]">Não esqueça de levar:</h3>
        <ul className="list-disc space-y-0.5 pl-5">
          {LEVAR.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      </div>

      <p>
        Lembramos que no acampamento as refeições e a hospedagem são no mesmo local. Ninguém poderá se ausentar do local durante o
        acampamento.
      </p>
      <p>
        No local do acampamento temos um espaço de evangelização com artigos religiosos, livros e guloseimas. Aceitamos pagamentos em{" "}
        <strong>
          <em>dinheiro</em>
        </strong>
        !
      </p>
      <p>
        Por favor, não usar roupa colada, curta, decotada, transparente, minissaia, regata, bermuda, shorts…, enfim, nada que seja imodesto (se
        usar vestido, que seja abaixo do joelho). <strong>Não levar joias e relógios. É proibido o uso de celular e rádio.</strong>
      </p>
      <p>
        <strong className="text-[var(--ink)]">
          <em>Observação:</em>
        </strong>{" "}
        <em>
          em caso de desistência, a taxa de inscrição não será devolvida. Será considerada como uma doação para ajuda de custo.
          {tel && <> Em caso de alguma dúvida, entre em contato pelo telefone </>}
        </em>
        {tel}
        {tel && "."}
      </p>

      {d.saida && <Destaque titulo="Saída" texto={d.saida} />}

      <p>
        É necessário identificar toda a bagagem com o seu nome completo e telefone para contato.
        {tel && (
          <>
            {" "}
            Caso seja preciso falar com os seus familiares por imprevistos <strong>urgentes</strong> durante o acampamento, entraremos em contato
            pelo telefone {tel} (de preferência pelo WhatsApp).
          </>
        )}
      </p>

      {d.encerramento && <Destaque titulo="Encerramento" texto={d.encerramento} />}

      <p>
        Os pertences dos campistas devem ser retirados após a Santa Missa de encerramento. Caso o campista perca ou esqueça algum pertence no
        local, deverá procurar os contatos acima.
      </p>
      <p className="text-right font-semibold text-[var(--ink)]">Que Deus o abençoe.</p>
      <p className="font-semibold text-[var(--signal)]">
        <span className="underline">ATENÇÃO</span>: estas informações são suas, guarde-as! Elas são importantes para você se preparar bem para
        viver a experiência do acampamento.
      </p>
    </div>
  );
}
