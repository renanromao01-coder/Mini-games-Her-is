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
- `src/modes/DuelMode.tsx` + `src/data/duel.ts`: modo Duelo de Cartas (pedra, papel e tesoura). 90 cartas
  (26 personagens × 3 tipos + 12 capangas, um por vilão), 3 golpes por personagem sorteados a cada vitória,
  encontros temáticos com álbum, Joias do Infinito, Campanha (derrotar X) e Infinito (recorde), opção de esconder tipos.
- `src/engine/strikeFx.ts`: desenho dos golpes no canvas (soco, feixe, raio, sopro, projétil, corte, céu, rachadura, estalo).
- `src/engine/cinematic.ts` + `src/components/UltCutIn.tsx`: cut-scene do especial. Os modos chamam
  `playUltCinematic(char, () => ...)` e o loop do jogo fica pausado enquanto `isCinematicPaused()`.
- Sem botões de download: foram removidos de propósito (o jogo é para criança). Não recolocar.
- Sem emojis na interface do jogo. Ícones são desenhados (SVG/canvas) ou do lucide-react.
- Impacto dos golpes = onomatopeia em balão + som + tremor de tela + vibração do celular (opção no hub).
- Não usa a API do Gemini (`@google/genai` está no package.json mas não é usado), então não precisa de chave.

## Regras importantes do código
- `onFinishRun` (em `App.tsx`) precisa ser estável (`useCallback`): os modos reiniciam o loop do jogo quando
  ele muda. Sem isso, a tela de vitória/derrota sumia e a partida recomeçava em loop.
- Tela final de cada modo: `src/modes/ModeOverlay.tsx` (VITÓRIA!/DERROTA, ouro ganho em destaque, pontos).

## App (PWA)
- `public/manifest.webmanifest`: nome, tela cheia, retrato, cores, ícones.
- `public/icons/`: ícones gerados (“VS” vermelho/azul). Trocar aqui para mudar o ícone.
- `public/sw.js`: service worker (rede primeiro para páginas, cache primeiro para o resto; funciona offline).
  Ao mudar arquivos importantes, aumentar a versão em `CACHE` (hoje `mvdc-v4`).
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
- Artes dos personagens: o usuário tem autorização para usar as imagens oficiais Marvel/DC e quer um estilo
  animado único. Existe o ambiente "Marvel vs DC Arcade" com acesso às wikis Fandom e ao jsDelivr para buscá-las.
- Passivas, classes e carga do especial diferente por personagem nos 5 modos; dificuldade Insano com
  comportamentos novos (inimigos de elite, chefes com fases, mutadores, nota S/A/B/C).
- Modo simplificado: dificuldade Fácil fixa, sem textos longos.
- Remover dependências não usadas (`@google/genai`, `express`, `dotenv`).
- Branch de trabalho: `claude/focused-brown-13oppv` (a `main` ainda está vazia).
