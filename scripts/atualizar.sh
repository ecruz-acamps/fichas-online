#!/usr/bin/env bash
# Atualiza o app a partir do git (botão "Atualizar o sistema" na tela Sistema; ver src/lib/atualizacaoSistema.ts).
# Mesmo modelo do Quadrante (scripts/atualizar.sh de lá):
#   - sem derrubar o app: o build novo é feito em .next-novo enquanto o app segue no ar com a .next atual;
#   - este script NÃO troca as pastas nem reinicia: quem faz isso é o app, quando o script termina com sucesso.
# A última linha do registro é sempre "== CONCLUIDO ==" ou "== FALHOU ==" (a tela usa isso para saber o estado).
set -uo pipefail

DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$DIR" || exit 1
mkdir -p logs

NOVO="$DIR/.next-novo"
falhou() { rm -rf "$NOVO"; echo "ERRO: $1"; echo "O app continua no ar com a versão anterior."; echo "== FALHOU =="; exit 1; }
passo() { echo; echo "-- $1"; }

# o app roda com NODE_ENV=production; sem limpar, o npm ci pularia as dependências de build
unset NODE_ENV
export NUCLEOS_BUILD_SERVIDOR=1 # sem o lembrete de atualização do Next, que travaria o build (next.config.ts)

echo "== INICIADO $(date '+%Y-%m-%d %H:%M:%S') =="

# versão que está no ar (gravada no build); sem ela, vale o commit atual
RODANDO="$(cat "$DIR/.next/NUCLEOS_VERSAO" 2>/dev/null || git rev-parse HEAD)"
if [ -d "$DIR/.next" ] && [ ! -s "$DIR/.next/NUCLEOS_VERSAO" ]; then echo "$RODANDO" > "$DIR/.next/NUCLEOS_VERSAO"; fi

passo "Cópia de segurança do banco"
BANCO="$DIR/prisma/nucleos.db"
if [ -s "$BANCO" ]; then
  COPIA="$BANCO.bak-antes-deploy-$(date +%Y%m%d-%H%M)"
  rm -f "$COPIA"
  # VACUUM INTO: com o banco em modo WAL, um `cp` do arquivo perderia o que ainda está no -wal
  sqlite3 "$BANCO" "VACUUM INTO '$COPIA'" || falhou "não foi possível copiar o banco"
  # guarda só as 5 cópias mais recentes
  ls -1t "$BANCO".bak-antes-deploy-* 2>/dev/null | tail -n +6 | xargs -r rm -f
  echo "ok"
else
  echo "banco não encontrado em $BANCO (seguindo sem cópia)"
fi

passo "Baixando o código novo"
# o Next pode ter reescrito o tsconfig num build anterior; volta ao do git para o pull não travar
git checkout -q -- tsconfig.json tsconfig.atualizacao.json 2>/dev/null || true
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
git fetch -q origin "$BRANCH" || falhou "não foi possível falar com o repositório (rede ou permissão)"
git pull -q --ff-only origin "$BRANCH" || falhou "o código local tem alterações que impedem a atualização automática"
DEPOIS="$(git rev-parse HEAD)"
echo "${RODANDO:0:7} -> ${DEPOIS:0:7}"
if [ "$RODANDO" = "$DEPOIS" ]; then
  echo "Já estava na versão mais recente."
  echo "== CONCLUIDO =="
  exit 0
fi
git log --no-merges --format='  • %s' "$RODANDO..$DEPOIS" 2>/dev/null | head -n 30

# só mexe em node_modules e no cliente do Prisma quando mudou algo deles: o app no ar usa esses arquivos
mudou() { ! git diff --quiet "$RODANDO" "$DEPOIS" -- "$@" 2>/dev/null; }

if mudou package-lock.json; then
  passo "Instalando dependências (mudaram nesta versão)"
  npm ci --no-audit --no-fund || falhou "npm ci falhou"
  GERAR=1
else
  passo "Dependências: sem mudança"
  GERAR=0
fi

passo "Preparando o banco"
if [ "$GERAR" = 1 ] || mudou prisma/schema.prisma; then
  npx prisma generate || falhou "prisma generate falhou"
fi
# com o app no ar (banco em WAL) o prisma migrate deploy não consegue o banco só para ele: veja o script
node --no-warnings scripts/migrar-banco.mjs || falhou "as migrações do banco falharam"

passo "Compilando a versão nova (alguns minutos; o app continua no ar)"
rm -rf "$NOVO"
# duas tentativas: o Next às vezes para na primeira e segue na segunda
{ NUCLEOS_DIST_DIR=.next-novo npm run build || NUCLEOS_DIST_DIR=.next-novo npm run build; } || falhou "o build falhou"
git checkout -q -- tsconfig.json tsconfig.atualizacao.json 2>/dev/null || true
[ -s "$NOVO/BUILD_ID" ] || falhou "o build não gerou a pasta esperada"
echo "$DEPOIS" > "$NOVO/NUCLEOS_VERSAO"

echo
echo "Versão nova pronta. Trocando e reiniciando (alguns segundos)."
echo "== CONCLUIDO =="
