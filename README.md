# Quadrante Núcleos

App da **ficha online** do acampamento, com **uma conta por pessoa** para os núcleos. É um sistema à parte do
[Quadrante](https://github.com/ecruz-acamps/quadrante): roda nos mesmos servidores (porta **4009**, ao lado do Quadrante
na 4008) e tem endereço próprio pelo túnel (ex.: `nucleos.movimentocampista.com.br`).

**A ficha online mora aqui.** O app gera as contra-senhas, recebe o formulário público (`/ficha/<missão>`), guarda as
fichas e as selfies, e o próprio núcleo confere e aprova. O Quadrante só fica sabendo de duas coisas:

- **quantas fichas cada núcleo recebeu** (as faixas de números), para nenhuma ficha de papel usar um nº já entregue;
- **as fichas aprovadas**, que lá viram neocampista com o mesmo nº e o PDF da ficha.

Depois de aprovada, desistência e correção são no Quadrante (tela Fichas).

## Conversa com o Quadrante

A fila (`src/lib/envio.ts`) roda logo depois de cada mudança e, de garantia, a cada 2 minutos (`src/instrumentation.ts`):

- **Ficha aprovada** → `POST /api/nucleos/v1/missoes/<id>/fichas/<nº>` com os dados, a selfie e quem aprovou. Lá ela vira
  neocampista PENDENTE com o PDF no OneDrive. Se o Quadrante estiver fora do ar, a ficha fica **Na fila** e vai sozinha
  depois. Se ele **recusar** (nº já é ficha de papel de outra pessoa, CPF em outra ficha), a ficha fica **O Quadrante
  recusou**, com o motivo: o administrador resolve e usa **Mandar de novo ao Quadrante**, ou registra a desistência aqui.
- **Números** → `POST /api/nucleos/v1/missoes/<id>/numeros` com todos os números da missão, o núcleo e se já foram
  preenchidos (sem contra-senha nem dados). A resposta traz:
  - os nºs aprovados que o Quadrante **liberou** (desistência ou ficha excluída em Fichas): aqui o nº volta livre, com a
    mesma contra-senha, e a desistência aparece na lista do núcleo com o motivo e quem marcou;
  - os nºs que o Quadrante já usou em **ficha de papel**: o cartão deixa de abrir a ficha e some da impressão.

## Fichas online criadas no Quadrante (migração)

Missão que já tinha ficha online no Quadrante (antes do app) aparece em **Missões** com **Trazer as fichas do
Quadrante**, no lugar de "Liberar" e das faixas (`src/lib/migracao.ts`, uma vez por missão). O Quadrante não tem mais
o formulário público nem a conferência: até a migração, essas fichas ficam paradas lá (ninguém preenche nem confere),
então **migre cada missão logo depois de atualizar os dois sistemas**:

1. o Quadrante fecha a ficha online dele e manda as fichas, com as **mesmas contra-senhas** (os cartões já entregues
   continuam valendo), os dados, a situação e as desistências; o app busca as selfies uma a uma;
2. o app grava tudo de uma vez (se algo falhar, nada fica gravado e dá para repetir). Não preenchida, aguardando e
   devolvida seguem iguais; **confirmada no Quadrante** fica aprovada e "no Quadrante" (não vai de novo). Números sem
   núcleo no Quadrante recebem o núcleo que o administrador escolher (a confirmada usa o núcleo dela em Fichas);
3. a ficha online fica aberta aqui se estava aberta lá (o endereço antigo do Quadrante, `/ficha/...`, sempre manda para cá);
4. a sincronização avisa o Quadrante, que apaga as contra-senhas e os dados das fichas ainda não confirmadas.

Em **Missões** aparece a hora da última sincronização (ou a falha) e o botão **Sincronizar agora**. A primeira
sincronização de uma missão desliga, no Quadrante, a ficha online antiga dela; se a missão ainda tiver fichas online
criadas lá, o Quadrante recusa até elas serem migradas para o app.

## Como funciona

1. **Administrador › Missões**: libera a missão (nome, datas, valor e PIX vêm do Quadrante), cria as **faixas** de cada
   núcleo (ex.: ANGELINA 1 a 40) e **abre** a ficha online. Cada nº ganha uma contra-senha. Um nº que já é de outro
   núcleo não é tomado; um nº ainda não preenchido pode ser excluído.
2. **Núcleo › Imprimir cartões**: nº, contra-senha e endereço da ficha, para recortar e entregar. Ou os botões
   **Copiar** e **WhatsApp**: a mensagem leva o **link pessoal** (`/ficha/<missão>#<nº>-<contra-senha>`), que já abre a
   ficha da pessoa sem digitar nada. O código vai depois do `#`, que o navegador não manda ao servidor; trocar a
   contra-senha invalida o link, como o cartão.
3. **Neocampista**: abre o link (ou o endereço, digitando nº e contra-senha), preenche, tira a selfie e assina. Pode voltar e
   corrigir enquanto o núcleo não aprovou. O CPF não pode repetir na mesma missão.
4. **Núcleo › Ficha**: confere a ficha completa, a selfie e o PDF, e **aprova** ou **devolve** com o motivo (a pessoa
   vê o motivo ao entrar de novo; há link para avisar pelo WhatsApp). Antes da aprovação, o núcleo também troca a
   contra-senha (perdeu o cartão) e marca **desistência**: os dados e a selfie são apagados e o nº volta livre, com a
   mesma contra-senha.

## Telas

| Tela | O quê |
|---|---|
| **Início** | Missões liberadas × núcleos da conta, com quantas fichas cada um tem. |
| **Núcleo** | Resumo (recebidas, preenchidas, aguardando o núcleo, devolvidas, aprovadas, faltam, fichas de papel, desistências) e a lista com nº, **contra-senha**, nome, celular, situação e envio ao Quadrante, com busca e filtro. Em cada linha ainda não aprovada, **Copiar** põe a mensagem pronta (nº, contra-senha e endereço) para colar no WhatsApp da pessoa, e **WhatsApp** abre o WhatsApp com ela. **Ficha de papel**: no nº que ninguém preencheu, o núcleo marca que entregou a ficha de papel (controle): o nº sai de "faltam preencher", o cartão deixa de abrir a ficha online e o Quadrante mostra "Papel: falta cadastrar" até a secretaria cadastrar a ficha de papel lá. **Desfazer papel** corrige um engano enquanto ela não foi cadastrada. No celular, os botões ficam embaixo da situação. Embaixo, as desistências com motivo. |
| **Ficha** | Ficha completa, selfie, PDF, aprovar, devolver, trocar contra-senha, desistência; depois de aprovada, se já está no Quadrante (ou o motivo da recusa). |
| **Imprimir cartões** | Os nºs não preenchidos (dá para incluir os preenchidos e ainda não aprovados). |
| **Minha conta** | Trocar (ou criar) a própria senha. |
| **Missões** (administrador) | Liberar missão, abrir/fechar a ficha online, criar faixas, excluir nº não preenchido, sincronizar com o Quadrante. |
| **Contas** (administrador) | Criar contas, escolher os núcleos de cada uma, desativar, gerar nova senha provisória. |
| **Registro** (administrador) | Os últimos 500 registros (entrar, ver ficha/selfie/PDF, aprovar, devolver, desistência, faixas, contas). |

Uma conta só abre os núcleos que o administrador marcou: outro núcleo (pela URL, pela selfie ou pelo PDF) responde como
página inexistente. O administrador também só vê as fichas dos núcleos marcados na própria conta. O administrador pode
ainda **apagar o preenchimento** de uma ficha não aprovada (teste ou envio por engano), sem registrar desistência.

## Instalação (no servidor do Quadrante)

Um comando, no servidor onde o Quadrante já está instalado (usa o mesmo usuário `quadrante`, o Node 22 e o pm2 dele):

```bash
curl -fsSL https://raw.githubusercontent.com/ecruz-acamps/fichas-online/main/install.sh | sudo bash
```

O `install.sh`:

- baixa o código em `/opt/quadrante-nucleos` e cria o `.env` (segredo da sessão gerado, Quadrante em
  `http://127.0.0.1:4008`, endereço `https://nucleos.movimentocampista.com.br`);
- copia a chave do Quadrante (`NUCLEOS_API_CHAVE` em `/opt/quadrante/.env`) se ela já foi gerada lá e confere se o
  Quadrante a aceita;
- instala as dependências, cria o banco (`prisma/nucleos.db`), compila e sobe `quadrante-nucleos` no mesmo pm2 do
  Quadrante (porta 4009, volta sozinho com o servidor);
- pergunta o e-mail e o nome do primeiro administrador e mostra a senha provisória.

**Rodar de novo atualiza**: copia o banco antes (`prisma/nucleos.db.bak-antes-deploy-*`, ficam as 5 últimas),
compila a versão nova ao lado (`.next-novo`) com o app no ar, aplica as migrações (o app para só alguns segundos,
e só se houver migração) e troca. Se a versão nova não subir, volta à anterior sozinho. No servidor **reserva** da
alta disponibilidade, o app fica instalado e parado.

**Atualizar pela tela** (o jeito do dia a dia): menu **Sistema** (só administrador) › **Atualizar o app**, o mesmo
botão do Quadrante. O app confere o GitHub a cada 30 minutos e mostra um selo em Sistema quando há versão nova.
O `scripts/atualizar.sh` copia o banco, baixa o código, aplica as migrações com o app no ar
(`scripts/migrar-banco.mjs`, o mesmo do Quadrante) e compila em `.next-novo`. No fim, o app troca as pastas e
reinicia sozinho pelo pm2: fica fora do ar só alguns segundos. Se algo falhar, nada muda. O registro fica em
`logs/atualizacao.log` e na própria tela.

Variáveis opcionais: `NUCLEOS_DOMINIO` (outro endereço público), `NUCLEOS_ADMIN_EMAIL` e `NUCLEOS_ADMIN_NOME` (sem
perguntar), `NUCLEOS_DIR`, `NUCLEOS_BRANCH`, `QUADRANTE_DIR`. Ex.:
`curl -fsSL …/install.sh | sudo NUCLEOS_ADMIN_EMAIL=voce@exemplo.org NUCLEOS_ADMIN_NOME="Seu Nome" bash`.

Depois, uma vez só:

1. Se o instalador avisou que falta a chave: no Quadrante, **Configurações › App dos núcleos › Gerar chave** e rode
   o instalador de novo (ele copia a chave e reinicia o app).
2. **Endereço público, no mesmo túnel do Quadrante** (não precisa de outro `cloudflared`): no painel da Cloudflare,
   **Zero Trust › Networks › Tunnels ›** túnel do Quadrante **› Public Hostname › Add**, subdomínio `nucleos`,
   domínio `movimentocampista.com.br`, serviço **HTTP** `localhost:4009`. O túnel que já está ligado passa a levar
   esse endereço também.
3. No Quadrante, **Configurações › App dos núcleos › Endereço do app**: `https://nucleos.movimentocampista.com.br`
   (os cartões antigos, `/ficha/...`, passam a levar para o app).
4. Entre com o administrador, troque a senha em **Minha conta**, crie as contas em **Contas** e, em cada missão que
   já tinha ficha online no Quadrante, use **Missões › Trazer as fichas do Quadrante**.

Outro administrador, a qualquer hora: `cd /opt/quadrante-nucleos && sudo -u quadrante ./node_modules/.bin/tsx
scripts/criar-admin.ts email@exemplo.com "Nome Sobrenome"`. Registro da instalação:
`/var/log/quadrante/nucleos-instalacao.log`; do app: `sudo -u quadrante pm2 logs quadrante-nucleos`.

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
| `COOKIE_SECURE` | Normalmente fica de fora: o cookie da sessão é "só HTTPS" quando o acesso vem pelo túnel (HTTPS) e comum pelo IP do servidor na rede local (`http://IP:4009`). `true` ou `false` força um dos dois. |

Com Microsoft, só entra quem já tem conta ativa com o mesmo e-mail: ninguém ganha conta sozinho.

## WhatsApp (Orkesio)

Com os avisos ligados, o app manda sozinho, pelo WhatsApp, a confirmação quando o núcleo **aprova** a ficha e a
mensagem com o que corrigir (e o link) quando ele a **devolve**. Usa a **Orkesio** ([orkesio.com/docs](https://orkesio.com/docs/)):
quem envia é o número conectado à inbox (pelo WhatsApp Web, no painel da Orkesio).

Quando o Quadrante recebe a ficha aprovada, cada coordenador do núcleo (conta ativa ligada ao núcleo e com
**celular** em Contas ou em Minha conta) recebe: "A ficha nº XXX (nome) do núcleo ... está OK. De agora em diante é
com a secretaria". Vai uma vez por ficha (um reenvio ao Quadrante não repete); conta sem celular não recebe.

Quando a pessoa envia a ficha online, os coordenadores **daquele núcleo** recebem "A ficha nº XXX (nome) ... está
preenchida. Veja se está tudo OK e encaminhe para a secretaria", com o link da conferência (se a ficha tinha sido
devolvida, o texto diz que foi corrigida). Ajuste na ficha que já espera a conferência não repete o aviso.

**Textos das mensagens:** em **Sistema › Mensagens** o administrador muda o texto de cada mensagem (cartão, ficha
aprovada, devolvida, preenchida, corrigida e na secretaria), com prévia e campos como `{numero}`, `{nome}`,
`{nucleo}` e `{link}`. **Voltar ao padrão** desfaz. Os textos ficam na tabela `Configuracao` (`msg_<tipo>`).

Para ligar, o administrador vai em **Sistema › WhatsApp**:
1. **Endereço da conta** (o subdomínio basta: `equipe`, de `equipe.orkesio.dev`), **token da inbox** e **ID da inbox**
   (os dois no painel da Orkesio);
2. marca **Mandar os avisos automáticos** e salva;
3. **Testar conexão** (deve dizer "Conectado") e **Enviar teste** para um celular.

O envio é `POST /messages` com os cabeçalhos `token` e `inboxid`, para `55` + DDD + celular, sem a fila da Orkesio
(`async: false`), para a tela já saber se o WhatsApp aceitou. O endereço, o token e a inbox ficam no banco (tabela
`Configuracao`, no backup criptografado), não no `.env`; a tela mostra só o fim do token. Se o envio falhar (inbox
desconectada, token errado, celular sem WhatsApp, limite do WhatsApp), a aprovação vale do mesmo jeito: o coordenador
vê o motivo e o botão de mandar pelo WhatsApp dele. O **Registro** mostra cada aviso enviado, cada falha e quem mudou a
configuração.

## Pagamento (Pix)

A ficha online mostra o Pix do pagamento da inscrição: QR Code, botão **Copiar código Pix**, favorecido, chave e o
valor da missão (vindo do Quadrante). Aparece nos termos e na tela de ficha enviada. O código copia e cola fica na
tabela `Configuracao` (`pix_codigo`): a migração `20261222120000_pix_da_inscricao` põe o da Associação dos
Campistas (Cresol), e o administrador troca ou tira em **Sistema › Geral › Pagamento (Pix)**. O app confere o código
(CRC do Banco Central) e remonta o código colado com quebras de linha (copiado de PDF).

## Comprovante de pagamento pelo WhatsApp

Ligado em **Sistema › Geral › Comprovantes pelo WhatsApp** (cria um webhook na Orkesio, `message.received`, com o
segredo das assinaturas guardado em `Configuracao`). A ficha ganha o botão **Enviar comprovante pelo WhatsApp**, que
abre a conversa com o número do acampamento já escrevendo o nº da ficha. O webhook (`/api/whatsapp/webhook`, assinatura
HMAC conferida) recebe a foto ou o PDF; o app baixa o arquivo e coloca na ficha pelo nº escrito (legenda ou conversa
das últimas 48 h) ou pelo celular da ficha. Sem ficha certa, pergunta o nº e guarda em **Comprovantes** para o
administrador colocar. O núcleo e o administrador veem o comprovante e marcam **Pagamento conferido**.

Na fila do Quadrante (`src/lib/envio.ts`), a ficha que já está lá recebe o comprovante mais recente e o conferido
(`POST .../fichas/<nº>/pagamento`): o comprovante vai para o OneDrive e o conferido deixa a ficha OK - PAGO. A
sincronização dos números traz as fichas que a secretaria conferiu no Quadrante (aparecem como pagas aqui).

## Backup

O backup diário do Quadrante (03:00, `scripts/backup-to-drive.ts` dele) também copia este app, quando ele está em
`/opt/quadrante-nucleos` (outra pasta: `NUCLEOS_DIR` no `.env` do Quadrante). Ele tira uma cópia consistente do
banco com o app no ar, junta o `.env` e criptografa com a mesma `BACKUP_PASSPHRASE` do Quadrante. O arquivo vai para
o OneDrive como `nucleos-backup-AAAA-MM-DD-HHMM.tar.gz.gpg`, na pasta **Backups/App dos nucleos**, e ficam as 45
cópias mais recentes. Falha avisa no Discord. O `testar-restauracao.ts` do Quadrante confere o backup mais recente
do app também.

Para restaurar (servidor novo: instale o app com o `install.sh` antes):

```bash
gpg -d nucleos-backup-AAAA-MM-DD-HHMM.tar.gz.gpg > nucleos.tar.gz   # pede a BACKUP_PASSPHRASE
mkdir restaurado && tar -xzf nucleos.tar.gz -C restaurado               # prisma/nucleos.db e .env
sudo -u quadrante pm2 stop quadrante-nucleos
sudo cp restaurado/prisma/nucleos.db /opt/quadrante-nucleos/prisma/nucleos.db
sudo rm -f /opt/quadrante-nucleos/prisma/nucleos.db-wal /opt/quadrante-nucleos/prisma/nucleos.db-shm
sudo cp restaurado/.env /opt/quadrante-nucleos/.env
sudo chown quadrante: /opt/quadrante-nucleos/prisma/nucleos.db /opt/quadrante-nucleos/.env
cd /opt/quadrante-nucleos && sudo -u quadrante node scripts/migrar-banco.mjs && sudo -u quadrante pm2 start quadrante-nucleos
```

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
