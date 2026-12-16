# Quadrante Núcleos

App para os **núcleos** acompanharem as **fichas online** do acampamento, com **uma conta por pessoa**. É um sistema
à parte do [Quadrante](https://github.com/ecruz-acamps/quadrante): roda nos mesmos servidores (porta **4009**, ao lado
do Quadrante na 4008) e tem endereço próprio pelo túnel (ex.: `nucleos.movimentocampista.com.br`).

**Não guarda fichas.** Tudo vem na hora do Quadrante, pela API `/api/nucleos/v1` com chave. O banco deste app guarda só:

- as **contas** (nome, e-mail, senha ou login Microsoft, administrador ou não);
- os **núcleos de cada conta** (nomes da lista do Quadrante, `src/lib/nucleos.ts` de lá);
- o **registro** de quem fez o quê (entrar, ver ficha completa/selfie/PDF, cartões, contra-senha, desistência, contas).

## O que o núcleo faz aqui

| Tela | O quê |
|---|---|
| **Início** | Missões com ficha online (aberta, ou com fichas e ainda não encerrada) × núcleos da conta. |
| **Núcleo** | Resumo (recebidas, preenchidas, aguardando, devolvidas, confirmadas, faltam, usadas no papel, desistências) e a lista com nº, nome, celular, situação e pagamento, com busca e filtro por situação. Embaixo, as desistências com motivo. |
| **Ficha** | Ficha completa: dados, vida na Igreja, saúde, responsáveis, termos, a selfie e o **PDF**. A contra-senha (enquanto não confirmada), **Trocar contra-senha** (perdeu o cartão) e **Desistiu (liberar o nº)** com motivo: o nº volta a "não preenchida" com a **mesma contra-senha**, a mesma regra da tela de Fichas online do Quadrante (antes ou depois da confirmação). |
| **Imprimir cartões** | Nº, contra-senha e endereço da ficha online, para recortar e entregar (os não preenchidos; dá para incluir os já preenchidos). |
| **Minha conta** | Trocar (ou criar) a própria senha. |
| **Contas** (administrador) | Criar contas, escolher os núcleos de cada uma, desativar, gerar nova senha provisória. |
| **Registro** (administrador) | Os últimos 500 registros, com filtro por conta. |

Continua **só no Quadrante**: criar as faixas de fichas, abrir e fechar a ficha online, conferir, confirmar e devolver.

No Quadrante, cada pedido chega com o nome e o e-mail de quem fez: a desistência fica gravada como
"Fulano (app dos núcleos)", e a troca de contra-senha, a desistência e a abertura dos cartões avisam no Discord
(canal Mudanças no Quadrante).

Uma conta só abre os núcleos que o administrador marcou: outro núcleo (pela URL, pela selfie ou pelo PDF) responde como
página inexistente. O administrador também só vê as fichas dos núcleos marcados na própria conta.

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
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET` | Opcional: "Entrar com Microsoft". Pode ser o mesmo aplicativo do Entra do Quadrante. |
| `ENTRA_REDIRECT_URI` | `https://nucleos.movimentocampista.com.br/api/auth/microsoft/callback`, cadastrada também no aplicativo do Entra. |
| `COOKIE_SECURE` | `false` só para testar por HTTP na rede local. |

Com Microsoft, só entra quem já tem conta ativa com o mesmo e-mail: ninguém ganha conta sozinho.

## Alta disponibilidade

O app segue o Quadrante: roda só no servidor **ativo**, e o banco das contas (`prisma/nucleos.db`, em modo WAL) entra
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
npm test               # regras puras (src/lib/regras.test.ts)
```

O código que fala com o Quadrante fica em `src/lib/quadrante.ts`; o lado do Quadrante, em `src/lib/nucleosApi.ts`
(rotas) e `src/lib/nucleosApiRegras.ts` (regras) do repositório dele.
