# Marvel vs DC: Multiverse Arcade — contexto do projeto

Jogo arcade mobile (React 19 + Vite 8 + Tailwind 4 + TypeScript), exportado do Google AI Studio.
Pensado para celular, em retrato. Priorizar simplicidade e estabilidade.

## Onde está no ar
- Site/app: https://marvel-vs-dc-arcade.pages.dev (Cloudflare Pages, projeto `marvel-vs-dc-arcade`)
- Instalável como app (PWA): Chrome → ⋮ → Instalar app.

## Estrutura
- `src/App.tsx`: tela principal (hub, dificuldade, modos).
- `src/modes/`: os 5 modos (TapSmash, TowerDefense, BulletHeaven, BattlePush, Slingshot) + overlay e banner de chefe.
- `src/data/characters.ts`: 26 personagens. `src/store/gameStore.ts`: save/moedas/cápsulas.
- `src/engine/`: sprites, retratos, áudio, habilidades, efeitos.
- `public/downloads/`: versão “pronta” do jogo para baixar pelo botão do hub.
- Não usa a API do Gemini (`@google/genai` está no package.json mas não é usado), então não precisa de chave.

## Regras importantes do código
- `onFinishRun` (em `App.tsx`) precisa ser estável (`useCallback`): os modos reiniciam o loop do jogo quando
  ele muda. Sem isso, a tela de vitória/derrota sumia e a partida recomeçava em loop.
- Tela final de cada modo: `src/modes/ModeOverlay.tsx` (VITÓRIA!/DERROTA, ouro ganho em destaque, pontos).
- `public/downloads/` é uma versão antiga pré-compilada e não recebe essas correções.

## App (PWA)
- `public/manifest.webmanifest`: nome, tela cheia, retrato, cores, ícones.
- `public/icons/`: ícones gerados (“VS” vermelho/azul). Trocar aqui para mudar o ícone.
- `public/sw.js`: service worker (rede primeiro para páginas, cache primeiro para o resto; funciona offline).
  Ao mudar arquivos importantes, aumentar a versão em `CACHE` (`mvdc-v1` → `mvdc-v2`).
- `index.html`: link do manifest, meta tags de app e registro do service worker.

## Build e deploy
- `npm install && npm run build` → `dist/`.
- `esbuild` foi atualizado para `^0.28.0` (com `^0.25` o `npm install` falha contra o vite 8).
- Deploy: `scripts/deploy.sh` (precisa de `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN` com permissão
  Account › Cloudflare Pages › Edit). O ID da conta não fica neste repositório porque ele é público.
- Por que não `wrangler pages deploy`: nas sessões cloud do Claude o proxy troca o cabeçalho Authorization
  pela chave salva, o que quebra o upload de assets do wrangler (ele usa um JWT próprio). Por isso o deploy
  embute todo o `dist/` num único `_worker.js` (`scripts/mkworker.py`) e envia pela API de deployments.
  Limite: ~3 MB gzip no plano grátis.

## Ideias de melhoria (pendentes)
- Modo simplificado: dificuldade Fácil fixa, sem textos longos.
- Remover dependências não usadas (`@google/genai`, `express`, `dotenv`).
- Branch de trabalho: `claude/focused-brown-13oppv` (a `main` ainda está vazia).
