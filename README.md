# Quadrante Núcleos

App da **ficha online** do acampamento, com **uma conta por pessoa** para os núcleos. É um sistema à parte do
[Quadrante](https://github.com/ecruz-acamps/quadrante): roda nos mesmos servidores (porta **4009**, ao lado do Quadrante
na 4008) e tem endereço próprio pelo túnel (ex.: `nucleos.movimentocampista.com.br`).

**A ficha online mora aqui.** O app gera as contra-senhas, recebe o formulário público (`/ficha/<missão>`), guarda as
fichas e as selfies, e o próprio núcleo confere e aprova. O Quadrante só fica sabendo de duas coisas:

- **quantas fichas cada núcleo recebeu** (as faixas de números), para nenhuma ficha de papel usar um nº já entregue;
- **as fichas aprovadas**, que lá viram neocampista com o mesmo nº e o PDF da ficha.

Depois de aprovada, desistência e correção são no Quadrante (tela Fichas). *(O envio ao Quadrante entra no passo 2:
por enquanto a ficha aprovada fica "Na fila para o Quadrante".)*

## Como funciona

1. **Administrador › Missões**: libera a missão (nome, datas, valor e PIX vêm do Quadrante), cria as **faixas** de cada
   núcleo (ex.: ANGELINA 1 a 40) e **abre** a ficha online. Cada nº ganha uma contra-senha. Um nº que já é de outro
   núcleo não é tomado; um nº ainda não preenchido pode ser excluído.
2. **Núcleo › Imprimir cartões**: nº, contra-senha e endereço da ficha, para recortar e entregar.
3. **Neocampista**: abre o endereço, digita nº e contra-senha, preenche, tira a selfie e assina. Pode voltar e
   corrigir enquanto o núcleo não aprovou. O CPF não pode repetir na mesma missão.
4. **Núcleo › Ficha**: confere a ficha completa, a selfie e o PDF, e **aprova** ou **devolve** com o motivo (a pessoa
   vê o motivo ao entrar de novo; há link para avisar pelo WhatsApp). Antes da aprovação, o núcleo também troca a
   contra-senha (perdeu o cartão) e marca **desistência**: os dados e a selfie são apagados e o nº volta livre, com a
   mesma contra-senha.

## Telas

| Tela | O quê |
|---|---|
| **Início** | Missões liberadas × núcleos da conta, com quantas fichas cada um tem. |
| **Núcleo** | Resumo (recebidas, preenchidas, aguardando o núcleo, devolvidas, aprovadas, faltam, desistências) e a lista com nº, nome, celular, situação e envio ao Quadrante, com busca e filtro. Embaixo, as desistências com motivo. |
| **Ficha** | Ficha completa, selfie, PDF, aprovar, devolver, trocar contra-senha, desistência. |
| **Imprimir cartões** | Os nºs não preenchidos (dá para incluir os preenchidos e ainda não aprovados). |
| **Minha conta** | Trocar (ou criar) a própria senha. |
| **Missões** (administrador) | Liberar missão, abrir/fechar a ficha online, criar faixas, excluir nº não preenchido. |
| **Contas** (administrador) | Criar contas, escolher os núcleos de cada uma, desativar, gerar nova senha provisória. |
| **Registro** (administrador) | Os últimos 500 registros (entrar, ver ficha/selfie/PDF, aprovar, devolver, desistência, faixas, contas). |

Uma conta só abre os núcleos que o administrador marcou: outro núcleo (pela URL, pela selfie ou pelo PDF) responde como
página inexistente. O administrador também só vê as fichas dos núcleos marcados na própria conta. O administrador pode
ainda **apagar o preenchimento** de uma ficha não aprovada (teste ou envio por engano), sem registrar desistência.

## Instalação (no servidor do Quadrante)

Precisa do Node 22 e do pm2, que o instalador do Quadrante já deixa prontos.

```bash
sudo -u quadrante -i
git clone https://github.com/ecruz-acamps/fichas-online.git /opt/quadrante-nucleos
cd /opt/quadrante-nucleos
cp .env.example .env          # preencha (veja abaixo)
npm ci
npx prisma migrate deploy
npm run build
pm2 start ecosystem.config.cjs && pm2 save
npm run criar-admin -- seu@email.com "Seu Nome"   # mostra a senha provisória
```

1. No Quadrante, **Configurações › App dos núcleos › Gerar chave**. Cole em `QUADRANTE_CHAVE` no `.env` deste app e
   reinicie (`pm2 restart quadrante-nucleos`).
2. No painel da Cloudflare, no mesmo túnel do Quadrante, acrescente o endereço público
   `nucleos.movimentocampista.com.br` → `http://localhost:4009`.
3. Entre com o administrador, troque a senha em **Minha conta** e crie as contas em **Contas**.

### Variáveis (.env)

| Variável | Para que serve |
|---|---|
| `DATABASE_URL` | `file:./nucleos.db` (relativo a `prisma/`). |
| `AUTH_SECRET` | Assina os cookies de sessão (`openssl rand -hex 32`). O mesmo nos dois servidores. |
| `QUADRANTE_URL` | Quadrante deste mesmo servidor: `http://127.0.0.1:4008`. |
| `QUADRANTE_CHAVE` | Chave gerada no Quadrante (Configurações › App dos núcleos), `nqk_…`. |
| `APP_URL` | Endereço público deste app, para o link dos cartões: `https://nucleos.movimentocampista.com.br`. Sem ele, usa o endereço de quem está acessando. |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET` | Opcional: "Entrar com Microsoft". Pode ser o mesmo aplicativo do Entra do Quadrante. |
| `ENTRA_REDIRECT_URI` | `https://nucleos.movimentocampista.com.br/api/auth/microsoft/callback`, cadastrada também no aplicativo do Entra. |
| `COOKIE_SECURE` | `false` só para testar por HTTP na rede local. |

Com Microsoft, só entra quem já tem conta ativa com o mesmo e-mail: ninguém ganha conta sozinho.

## Alta disponibilidade

O app segue o Quadrante: roda só no servidor **ativo**, e o banco (`prisma/nucleos.db`, com contas, fichas e selfies, em modo WAL) entra
na réplica do Litestream, como o do Quadrante. **Ainda falta** ligar isso no `quadrante-ha` (repositório do
Quadrante): acrescentar este banco ao `litestream.yml` gerado, restaurá-lo na promoção, subir/parar o
`quadrante-nucleos` no pm2 junto com o Quadrante e copiar este `.env` para a reserva. Até lá, numa troca de servidor
o app precisa ser instalado e o banco copiado à mão.

## Desenvolvimento

```bash
npm install
cp .env.example .env   # DATABASE_URL="file:./dev.db", AUTH_SECRET, QUADRANTE_URL do seu Quadrante de testes
npx prisma migrate dev
npm run dev            # http://localhost:3009
npm test               # regras puras (src/lib/*.test.ts)
```

O código que fala com o Quadrante fica em `src/lib/quadrante.ts`; o lado do Quadrante, em `src/lib/nucleosApi.ts`
do repositório dele. A ficha: `src/lib/fichas.ts`, `fichaOnlineRegras.ts`, `actionsFicha.ts` (formulário público) e
`pdfFichaOnline.ts`.
