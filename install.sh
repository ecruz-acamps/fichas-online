#!/usr/bin/env bash
# ============================================================================
#  Instalador do Quadrante Núcleos (app dos núcleos), no MESMO servidor do Quadrante:
#
#    curl -fsSL https://raw.githubusercontent.com/ecruz-acamps/fichas-online/main/install.sh | sudo bash
#
#  Precisa do Quadrante já instalado aqui (usuário `quadrante`, Node 22, pm2, túnel Cloudflare).
#  Rodar de novo ATUALIZA o app: não troca segredos nem apaga o banco.
#
#  Variáveis opcionais:
#    NUCLEOS_DOMINIO        endereço público (nucleos.movimentocampista.com.br)
#    NUCLEOS_ADMIN_EMAIL    e NUCLEOS_ADMIN_NOME: cria o primeiro administrador sem perguntar
#    NUCLEOS_DIR (/opt/quadrante-nucleos), NUCLEOS_REPO, NUCLEOS_BRANCH (main), QUADRANTE_DIR (/opt/quadrante)
#
#  O acesso pela internet usa o túnel Cloudflare que o Quadrante já tem: este instalador não cria outro túnel.
#  Só falta, uma vez, acrescentar o endereço público no painel da Cloudflare (o fim da instalação mostra como).
# ============================================================================
set -euo pipefail

DIR="${NUCLEOS_DIR:-/opt/quadrante-nucleos}"
REPO="${NUCLEOS_REPO:-https://github.com/ecruz-acamps/fichas-online.git}"
BRANCH="${NUCLEOS_BRANCH:-main}"
DOMINIO="${NUCLEOS_DOMINIO:-nucleos.movimentocampista.com.br}"
QDIR="${QUADRANTE_DIR:-/opt/quadrante}"
USUARIO=quadrante # o mesmo do Quadrante: o app roda no mesmo pm2
APP=quadrante-nucleos
PORTA=4009
PORTA_QUADRANTE=4008
LOG=/var/log/quadrante/nucleos-instalacao.log
BANCO="$DIR/prisma/nucleos.db"
# alta disponibilidade do Quadrante: "ativo", "reserva" ou vazio (servidor único)
PAPEL_HA=$(cat /etc/quadrante-ha/papel 2>/dev/null || true)

verde() { printf '\033[1;32m%s\033[0m\n' "$*"; }
etapa() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }
aviso() { printf '\033[1;33m⚠ %s\033[0m\n' "$*"; }
erro() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || erro "Rode como administrador: curl -fsSL …/install.sh | sudo bash"
cd / # pasta que todos alcançam (npm e pm2 do usuário do app herdam a pasta atual)
command -v apt-get >/dev/null || erro "Este instalador é para Debian/Ubuntu (usa apt-get)."
[[ "$DOMINIO" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] || erro "NUCLEOS_DOMINIO inválido: $DOMINIO"

como_app() { runuser -u "$USUARIO" -- env HOME="/home/$USUARIO" NUCLEOS_BUILD_SERVIDOR=1 "$@"; }
# lê uma variável de um .env (o valor entre aspas, ou sem aspas)
valor_env() { sed -n "s/^$2=\"\{0,1\}\([^\"]*\)\"\{0,1\}\$/\1/p" "$1" 2>/dev/null | tail -n 1; }
# grava (ou troca) uma variável no .env do app
gravar_env() {
  local nome="$1" valor="$2" t
  t=$(mktemp)
  grep -v "^$nome=" "$DIR/.env" > "$t" || true
  printf '%s="%s"\n' "$nome" "$valor" >> "$t"
  cat "$t" > "$DIR/.env" && rm -f "$t"
}
# o app responde? (até ~40 s)
no_ar() {
  local i
  for i in $(seq 1 20); do
    curl -fsS -o /dev/null --max-time 3 "http://127.0.0.1:$PORTA/login" 2>/dev/null && return 0
    sleep 2
  done
  return 1
}

cat <<'BANNER'

  ┌──────────────────────────────────────────────────┐
  │   Quadrante Núcleos · Movimento Campista          │
  │   Instalação do app dos núcleos                   │
  └──────────────────────────────────────────────────┘
BANNER

etapa "1/7 · Conferindo o servidor do Quadrante"
id "$USUARIO" >/dev/null 2>&1 || erro "Não achei o usuário '$USUARIO'. Instale o Quadrante neste servidor antes (install.sh do Quadrante)."
command -v node >/dev/null && [ "$(node -p 'process.versions.node.split(".")[0]')" = 22 ] || erro "Falta o Node 22. Rode o instalador do Quadrante antes."
command -v pm2 >/dev/null || erro "Falta o pm2. Rode o instalador do Quadrante antes."
export DEBIAN_FRONTEND=noninteractive
for pkg in git curl openssl sqlite3; do
  command -v "$pkg" >/dev/null || { apt-get update -qq && apt-get install -y -qq git curl openssl sqlite3 >/dev/null; break; }
done
install -d -o "$USUARIO" -g "$USUARIO" /var/log/quadrante
: >> "$LOG"; chown "$USUARIO:$USUARIO" "$LOG"
if curl -fsS -o /dev/null --max-time 5 "http://127.0.0.1:$PORTA_QUADRANTE/login" 2>/dev/null; then
  verde "✓ Quadrante no ar na porta $PORTA_QUADRANTE, Node $(node -v), pm2"
elif [ "$PAPEL_HA" = reserva ]; then
  verde "✓ servidor RESERVA: o Quadrante fica parado aqui, e o app também ficará"
else
  aviso "O Quadrante não respondeu na porta $PORTA_QUADRANTE. O app instala assim mesmo, mas só conversa com ele quando estiver no ar."
fi

etapa "2/7 · Código em $DIR"
ATUALIZANDO=""
RODANDO=""
if [ -d "$DIR/.git" ]; then
  ATUALIZANDO=1
  RODANDO=$(cat "$DIR/.next/NUCLEOS_VERSAO" 2>/dev/null || true)
  if [ -s "$BANCO" ]; then
    COPIA="$BANCO.bak-antes-deploy-$(date +%Y%m%d-%H%M)"
    rm -f "$COPIA"
    # VACUUM INTO: o banco fica em modo WAL; um `cp` perderia o que ainda está no -wal
    como_app sqlite3 "$BANCO" "VACUUM INTO '$COPIA'" || erro "Não foi possível copiar o banco antes de atualizar."
    echo "Cópia de segurança do banco: $COPIA"
    # guarda só as 5 cópias mais recentes
    ls -1t "$BANCO".bak-antes-deploy-* 2>/dev/null | tail -n +6 | xargs -r rm -f
  fi
  como_app git -C "$DIR" checkout -q -- tsconfig.json 2>/dev/null || true
  como_app git -C "$DIR" fetch -q origin "$BRANCH"
  como_app git -C "$DIR" checkout -q "$BRANCH"
  como_app git -C "$DIR" pull -q --ff-only origin "$BRANCH" || erro "O código em $DIR tem alterações locais que impedem a atualização."
else
  mkdir -p "$DIR"
  chown "$USUARIO:$USUARIO" "$DIR"
  como_app git clone -q --branch "$BRANCH" "$REPO" "$DIR"
fi
VERSAO=$(como_app git -C "$DIR" rev-parse HEAD)
verde "✓ código na versão ${VERSAO:0:7}"

etapa "3/7 · Configuração (.env)"
if [ ! -f "$DIR/.env" ]; then
  (
    umask 077
    {
      echo '# Criado pelo install.sh. Rodar o instalador de novo não troca o que já está aqui.'
      echo 'DATABASE_URL="file:./nucleos.db"'
      echo "AUTH_SECRET=\"$(openssl rand -hex 32)\""
      echo "QUADRANTE_URL=\"http://127.0.0.1:$PORTA_QUADRANTE\""
      echo 'QUADRANTE_CHAVE=""'
      echo "APP_URL=\"https://$DOMINIO\""
      echo '# Entrar com Microsoft (opcional): o mesmo aplicativo do Entra do Quadrante, com mais esta URI de retorno'
      echo 'ENTRA_TENANT_ID=""'
      echo 'ENTRA_CLIENT_ID=""'
      echo 'ENTRA_CLIENT_SECRET=""'
      echo "ENTRA_REDIRECT_URI=\"https://$DOMINIO/api/auth/microsoft/callback\""
    } > "$DIR/.env"
  )
  chown "$USUARIO:$USUARIO" "$DIR/.env"
  chmod 600 "$DIR/.env"
  verde "✓ .env criado (segredo da sessão gerado; endereço https://$DOMINIO)"
else
  verde "✓ .env já existe (mantido como está)"
fi
# a chave do Quadrante: se já foi gerada lá (Configurações › App dos núcleos), traz para cá
CHAVE_AQUI=$(valor_env "$DIR/.env" QUADRANTE_CHAVE)
CHAVE_LA=$(valor_env "$QDIR/.env" NUCLEOS_API_CHAVE)
ENV_MUDOU=""
if [ -n "$CHAVE_LA" ] && [ "$CHAVE_LA" != "$CHAVE_AQUI" ]; then
  gravar_env QUADRANTE_CHAVE "$CHAVE_LA"
  CHAVE_AQUI="$CHAVE_LA"
  ENV_MUDOU=1 # o app só lê o .env ao iniciar
  verde "✓ chave do Quadrante copiada de $QDIR/.env"
fi
[ -n "$CHAVE_AQUI" ] || aviso "Ainda sem a chave do Quadrante (veja os próximos passos no fim)."

etapa "4/7 · Dependências e build (alguns minutos; detalhes em $LOG)"
NAO_REINICIAR=""
TROCAR=""
# temporários de uma promoção da alta disponibilidade (são do root): o build lê a pasta do projeto e pararia neles
rm -f "$DIR"/prisma/*.promover-novo*
if [ -n "$ATUALIZANDO" ] && [ -s "$DIR/.next/BUILD_ID" ] && [ "$RODANDO" = "$VERSAO" ] && [ -d "$DIR/node_modules" ]; then
  NAO_REINICIAR=1
  verde "✓ versão ${VERSAO:0:7} já compilada: nada a refazer"
elif [ -n "$ATUALIZANDO" ] && [ -s "$DIR/.next/BUILD_ID" ]; then
  # app no ar: compila ao lado (.next-novo) e só troca no fim; se algo falhar, a versão anterior segue no ar
  mudou() { [ -z "$RODANDO" ] || ! como_app git -C "$DIR" diff --quiet "$RODANDO" "$VERSAO" -- "$@" 2>/dev/null; }
  PASSOS="true"
  if [ ! -d "$DIR/node_modules" ] || mudou package-lock.json; then PASSOS="npm ci --no-audit --no-fund && npx prisma generate"
  elif mudou prisma/schema.prisma; then PASSOS="npx prisma generate"; fi
  if ! como_app bash -c "cd '$DIR' && unset NODE_ENV && $PASSOS && rm -rf .next-novo && { NUCLEOS_DIST_DIR=.next-novo npm run build || NUCLEOS_DIST_DIR=.next-novo npm run build; }" >> "$LOG" 2>&1 \
      || ! { como_app git -C "$DIR" checkout -q -- tsconfig.json 2>/dev/null; [ -s "$DIR/.next-novo/BUILD_ID" ]; }; then
    rm -rf "$DIR/.next-novo"
    tail -n 40 "$LOG"
    erro "Falha ao preparar a versão nova. O app continua no ar com a versão anterior. Registro completo em $LOG"
  fi
  echo "$VERSAO" > "$DIR/.next-novo/NUCLEOS_VERSAO"; chown "$USUARIO:$USUARIO" "$DIR/.next-novo/NUCLEOS_VERSAO"
  TROCAR=1
  verde "✓ versão ${VERSAO:0:7} compilada ao lado (a troca é no passo 6)"
else
  # instalação nova: o banco é criado antes do build
  if ! como_app bash -c "cd '$DIR' && unset NODE_ENV && npm ci --no-audit --no-fund && npx prisma generate && npx prisma migrate deploy && { npm run build || npm run build; } && git rev-parse HEAD > .next/NUCLEOS_VERSAO" >> "$LOG" 2>&1; then
    tail -n 40 "$LOG"
    erro "Falha ao preparar o app. Registro completo em $LOG"
  fi
  verde "✓ dependências e build prontos"
fi
# (o build é tentado duas vezes: o Next às vezes para na primeira com um aviso e segue na segunda)

etapa "5/7 · Banco ($BANCO)"
# o prisma migrate deploy quer o banco só para ele (modo WAL): o app para alguns segundos, se houver migração nova
PENDENTE=1
if [ -s "$BANCO" ]; then
  if como_app bash -c "cd '$DIR' && npx prisma migrate status" >> "$LOG" 2>&1; then PENDENTE=""; fi
fi
PAROU=""
if [ -n "$PENDENTE" ]; then
  if como_app pm2 describe "$APP" >/dev/null 2>&1; then como_app pm2 stop "$APP" >> "$LOG" 2>&1 || true; PAROU=1; fi
  como_app bash -c "cd '$DIR' && npx prisma migrate deploy" >> "$LOG" 2>&1 || {
    [ -n "$PAROU" ] && como_app pm2 start "$APP" >> "$LOG" 2>&1
    tail -n 30 "$LOG"
    erro "As migrações do banco falharam. Registro em $LOG"
  }
  verde "✓ banco pronto (migrações aplicadas)"
else
  verde "✓ banco em dia (nenhuma migração nova)"
fi

etapa "6/7 · Iniciando o app (pm2, porta $PORTA)"
if [ -n "$TROCAR" ]; then
  rm -rf "$DIR/.next-antigo"
  mv "$DIR/.next" "$DIR/.next-antigo" && mv "$DIR/.next-novo" "$DIR/.next"
fi
if [ "$PAPEL_HA" = reserva ]; then
  como_app pm2 stop "$APP" >> "$LOG" 2>&1 || true
  verde "✓ servidor RESERVA: o app fica parado aqui (sobe no servidor ativo)"
else
  if [ -n "$NAO_REINICIAR" ] && [ -z "$PAROU" ] && [ -z "$ENV_MUDOU" ] && como_app pm2 describe "$APP" >/dev/null 2>&1; then
    : # nada mudou e já está no ar
  else
    como_app pm2 startOrReload "$DIR/ecosystem.config.cjs" --update-env >> "$LOG" 2>&1
  fi
  como_app pm2 save >> "$LOG" 2>&1
  if no_ar; then
    verde "✓ app no ar em http://127.0.0.1:$PORTA (volta sozinho com o servidor, pelo mesmo pm2 do Quadrante)"
  elif [ -n "$TROCAR" ] && [ -s "$DIR/.next-antigo/BUILD_ID" ]; then
    aviso "A versão nova não respondeu. Voltando para a anterior."
    rm -rf "$DIR/.next-falhou"; mv "$DIR/.next" "$DIR/.next-falhou" && mv "$DIR/.next-antigo" "$DIR/.next"
    como_app pm2 restart "$APP" >> "$LOG" 2>&1 || true
    erro "A versão ${VERSAO:0:7} não subiu; o app voltou à anterior. Veja: sudo -u $USUARIO pm2 logs $APP --lines 50"
  else
    erro "O app não respondeu na porta $PORTA. Veja: sudo -u $USUARIO pm2 logs $APP --lines 50"
  fi
fi

etapa "7/7 · Ligação com o Quadrante e primeiro administrador"
LIGADO=""
if [ -n "$CHAVE_AQUI" ]; then
  if printf 'authorization: Bearer %s\n' "$CHAVE_AQUI" \
      | curl -fsS -o /dev/null --max-time 8 -H @- "http://127.0.0.1:$PORTA_QUADRANTE/api/nucleos/v1/status" 2>/dev/null; then
    LIGADO=1
    verde "✓ o Quadrante aceitou a chave"
  else
    aviso "O Quadrante não aceitou a chave (ou está fora do ar). Gere outra em Configurações › App dos núcleos e rode este instalador de novo."
  fi
fi
ADMINS=0
[ -s "$BANCO" ] && ADMINS=$(sqlite3 "$BANCO" "select count(*) from Conta where admin = 1 and ativa = 1" 2>/dev/null || echo 0)
SENHA_ADMIN=""
if [ "$ADMINS" = 0 ] && [ "$PAPEL_HA" != reserva ]; then
  EMAIL="${NUCLEOS_ADMIN_EMAIL:-}" NOME="${NUCLEOS_ADMIN_NOME:-}"
  # com `curl … | sudo bash` a entrada padrão é o próprio script: pergunta pelo terminal
  if [ -z "$EMAIL" ] && { : < /dev/tty; } 2>/dev/null; then
    echo "Nenhum administrador no app ainda. Vamos criar o primeiro (deixe o e-mail em branco para pular)."
    read -r -p "  E-mail do administrador: " EMAIL < /dev/tty || true
    [ -n "$EMAIL" ] && { read -r -p "  Nome e sobrenome: " NOME < /dev/tty || true; }
  fi
  if [ -n "$EMAIL" ]; then
    if SAIDA=$(como_app bash -c 'cd "$1" && ./node_modules/.bin/tsx scripts/criar-admin.ts "$2" "$3"' _ "$DIR" "$EMAIL" "$NOME" 2>&1); then
      SENHA_ADMIN=$(printf '%s\n' "$SAIDA" | sed -n 's/.*Senha provisória: //p')
      verde "✓ administrador $EMAIL criado"
    else
      aviso "Não criei o administrador: $SAIDA"
    fi
  fi
fi

echo
echo "════════════════════════════════════════════════════════════"
if [ -n "$ATUALIZANDO" ]; then
  echo "  ✓ App dos núcleos atualizado (versão ${VERSAO:0:7})."
else
  echo "  ✓ App dos núcleos instalado (versão ${VERSAO:0:7})."
fi
if [ -n "$SENHA_ADMIN" ]; then
  echo
  echo "  Administrador: $EMAIL"
  echo "  Senha provisória: $SENHA_ADMIN   (troque em Minha conta)"
fi
echo
echo "  Próximos passos (só na primeira vez):"
N=1
if [ -z "$LIGADO" ]; then
  echo "   $N. No Quadrante: Configurações › App dos núcleos › Gerar chave."
  echo "      Depois rode este instalador de novo: ele copia a chave sozinho."
  N=$((N + 1))
fi
echo "   $N. Endereço público, no MESMO túnel do Quadrante (não precisa de outro cloudflared):"
echo "      Cloudflare Zero Trust › Networks › Tunnels › (túnel do Quadrante) › Public Hostname › Add"
echo "        Subdomínio: ${DOMINIO%%.*}   Domínio: ${DOMINIO#*.}"
echo "        Service: HTTP   URL: localhost:$PORTA"
echo "      O túnel já ligado passa a levar este endereço também, sem reiniciar nada aqui."
N=$((N + 1))
echo "   $N. No Quadrante: Configurações › App dos núcleos › Endereço do app: https://$DOMINIO"
echo "      (assim os cartões antigos, /ficha/..., levam para o app)."
N=$((N + 1))
if [ "$ADMINS" = 0 ] && [ -z "$SENHA_ADMIN" ]; then
  echo "   $N. Crie o administrador: cd $DIR && sudo -u $USUARIO ./node_modules/.bin/tsx scripts/criar-admin.ts email@exemplo.com \"Nome Sobrenome\""
  N=$((N + 1))
fi
echo "   $N. Em https://$DOMINIO, como administrador: Missões › Trazer as fichas do Quadrante, em cada"
echo "      missão que já tinha ficha online no Quadrante."
echo
echo "  Para atualizar depois: rode o mesmo comando de instalação."
echo "════════════════════════════════════════════════════════════"
