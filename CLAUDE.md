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
  Ao mudar arquivos importantes, aumentar a versão em `CACHE` (hoje `mvdc-v8`).
- `index.html`: link do manifest, meta tags de app e registro do service worker.

## Artes dos personagens (desenho animado oficial)
- Usadas SÓ nas cartas do Duelo e na cut-scene do especial. Hub, galeria e os 5 modos arcade continuam
  com os retratos/sprites de sempre (`CharacterPortrait` não mudou).
- `public/art/<id>.webp` (320x400, 4:5) e `public/art/face/<id>.webp` (256x256, só o rosto, para a
  cut-scene); ~1,2 MB no total. Listas em `src/data/cardArt.ts`.
- `src/modes/duel/CardArt.tsx`: arte da carta. Ordem: imagem da própria carta (variações de tipo têm
  imagem própria, `public/art/<id>__<pedra|papel|tesoura>.webp`, 2 por personagem) → imagem do personagem
  base → retrato normal ou `HenchmanArt` (capangas).
- `UltCutIn` mostra o rosto grande na faixa diagonal (classe `face`/`has-face` em `index.css`).
- Fontes (quadros/artes das séries, achados pela API MediaWiki; o dono tem autorização Marvel/DC):
  - DC: DC Animated Universe (dcau.fandom.com, traço Bruce Timm) — Superman, Batman, Mulher-Maravilha,
    Flash, Lanterna Verde (John Stewart), Aquaman, Robin (Dick Grayson, BTAS), Coringa, Darkseid, Lex Luthor,
    Arlequina; capangas Parademônio, hienas (Bud e Lou), palhaço (Mo/Lar/Cur), robô LexCorp (Wayne/Lex T-7).
  - Adão Negro: DC Showcase "Superman/Shazam!: The Return of Black Adam" (dc.fandom.com, traço parecido).
  - Exterminador (Deathstroke): Slade de "Teen Titans" (2003) (dc.fandom.com).
  - Marvel: Terra-8096 (marvel.fandom.com) — "Avengers: Earth's Mightiest Heroes" (Homem de Ferro,
    Capitão América, Thor, Hulk, Homem-Aranha, Dr. Destino, Loki; capangas Doombot e Gigante de Gelo/Ymir)
    e "Wolverine and the X-Men" (Wolverine, Ciclope, Magneto).
  - Thanos: "Avengers Assemble" (Terra-12041). Chitauri (capanga): "Ultimate Spider-Man" (Terra-12041).
  - Venom e Duende Verde: "The Spectacular Spider-Man" (Terra-26496).
  - Rostos de Thor e Loki na cut-scene: filme animado "Hulk vs. Thor" (1920x1080, mais nítido).
  - Rostos de Capitão América (arte oficial de Avengers Assemble), Doutor Destino (Avengers Assemble) e
    Mulher-Maravilha (Justice League Action) na cut-scene: imagens grandes, mais nítidas.
  - Capangas (personagem animado mais próximo do papel): Simbionte = Carnage (Ultimate Spider-Man),
    Acólito = acólito de X-Men Evolution, Capanga Duende = Hobgoblin (filme Across the Spider-Verse),
    Guarda de Kahndaq = Ubu (DCAU), Mercenário = soldados H.I.V.E. (Justice League Action).
  - Variações de tipo: Marvel de X-Men '97 (Wolverine, Ciclope, Magneto), Avengers Assemble (Capitão, Thor,
    Hulk, Loki, Destino), Guardians of the Galaxy (Thanos), Ultimate/Spectacular Spider-Man (Homem-Aranha,
    Venom, Duende), Wolverine and the X-Men e EMH; DC de Justice League Action, Batman: The Brave and the
    Bold, DCAU (JL/JLU/TNBA), Teen Titans (Robin, Slade) e Beware the Batman (Exterminador).
  - Imagens pequenas (ficam um pouco suaves): Adão Negro papel (366 px) e Mercenário (512 px).

## Build e deploy
- `npm install && npm run build` → `dist/`.
- `esbuild` foi atualizado para `^0.28.0` (com `^0.25` o `npm install` falha contra o vite 8).
- Deploy: `scripts/deploy.sh` (precisa de `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN` com permissão
  Account › Cloudflare Pages › Edit). O ID da conta não fica neste repositório porque ele é público.
- Por que não `wrangler pages deploy`: nas sessões cloud do Claude o proxy troca o cabeçalho Authorization
  pela chave salva, o que quebra o upload de assets do wrangler (ele usa um JWT próprio). Por isso o deploy
  embute todo o `dist/` num único `_worker.js` (`scripts/mkworker.py`) e envia pela API de deployments.
  Limite: ~3 MB gzip no plano grátis.

## Ideias de melhoria (pendentes para a próxima atualização)
- Versão publicada em 10/12/2026: Duelo de Cartas, cut-scene do especial, onomatopeias de quadrinho,
  artes de desenho animado e tutoriais. Depois disso (ainda não publicado): as artes passaram a valer SÓ
  nas cartas do Duelo e na cut-scene (agora com recorte do rosto); hub e galeria voltaram aos retratos.
- Tutoriais (`src/components/Tutorial.tsx`): abrem na primeira vez de cada modo e pelo botão "?"/"Como jogar".
- Artes: trocar por imagens maiores/de fundo limpo quando houver (várias são quadros de episódio;
  Adão Negro papel e Mercenário vêm de imagens pequenas).
- Passivas, classes e carga do especial diferente por personagem nos 5 modos; dificuldade Insano com
  comportamentos novos (inimigos de elite, chefes com fases, mutadores, nota S/A/B/C).
- Melhorar arte e animações dos 5 modos arcade (impacto nos golpes, cenários, sprites maiores).
- Novos modos sugeridos: Resgate (salvar civis, sem inimigos) e Desafio dos Chefões.
- Duelo: capangas com variações de tipo, chefe final na Campanha.
- Duelo: mostrar a VELOCIDADE na carta (pedido do dono: "como eu sei quem é mais rápido?"). Hoje ela só
  desempata (mesmo tipo e mesmas estrelas) e não aparece. Ideia: ícone de raio com 1 a 3 marcas na carta,
  e no painel "Por quê?" mostrar as duas velocidades lado a lado; o encontro "A Grande Corrida" também usa isso.
- Modo simplificado: dificuldade Fácil fixa, sem textos longos.
- Remover dependências não usadas (`@google/genai`, `express`, `dotenv`).
- Branch de trabalho: `claude/focused-brown-13oppv` (a `main` ainda está vazia).
