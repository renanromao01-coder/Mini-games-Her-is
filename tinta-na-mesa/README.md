# Jogos Conectados (Tinta na Mesa)

Jogos para celulares encostados na mesa, formando uma arena só: Vôlei, Discos e Paintball.
Vôlei e Discos já jogam com cada pessoa no seu celular (até 4); o Paintball ainda roda em um aparelho só.
Especificação completa: [`docs/especificacao.md`](docs/especificacao.md).

## Rodar

```bash
npm install
npm run dev      # abrir http://localhost:5173 (menu) ou /?jogo=volei|discos|paintball
npm test
npm run build    # confere os tipos e gera dist/
```

## Etapas

- [x] 1. Simulador local com 2 telas: bolinha de controle, travessia dos tiros, manchas, obstáculos, bots
- [x] Menu, sons e vibração; modo de discos (2 ou 4 celulares); modo de vôlei (1x1 e 2x2); eliminação no paintball
- [ ] 2. Até 4 telas, munição 20/50/100, os outros dois modos, território, anti-camping, resultado
- [x] 3a. Vários celulares no vôlei e nos discos, com montagem livre da mesa nos discos
- [ ] 3b. Vários celulares no paintball, calibração, aviso de tiro
- [ ] 4. PWA, Wake Lock, desempenho

## Ideias anotadas (não começar sem o Renan pedir)

- **Vôlei, trocar de lado no 2 contra 2:** botão que inverte a posição com o aliado. O Renan teme que confunda.
  O mergulho já cobre a bola distante; reavaliar quando houver partida com 4 celulares.
- **Celular que sai do lugar:** detectar pelo sensor de movimento, pausar para todos e reposicionar.
- **Antes de seguir:** testar com 2 celulares reais (conforto, alinhamento, quanto escorregam).

## Passada visual

- [x] 1 piso, 2 relevo, 3 brilho e secagem, 4 oclusão, 5 luz global
- [ ] 6, 7 e 8: ainda não especificadas
- [x] 9 partículas, 10 feixes de luz, 11 velocidade, 12 correção de cor

Cada técnica tem um bloco em `CONFIG.visual` e um liga/desliga no menu "Visual" do simulador. Para comparar
sempre a mesma cena: `/?jogo=paintball&mesa=5&semente=2026&luz=noite&sem=relevo,brilho` (`sem=tudo` mostra o original).

- `render/palette.ts`: luz e correção de cor entram nas cores uma vez, não por quadro. Toda cor da cena passa por ela.
- Camadas de `ScreenView`: `floor` (piso e tinta) + `shade` (sombras, oclusão, feixes) = `base`; depois brilho
  molhado, personagens, `top` (obstáculos), partículas, tiros e HUD.
- `softFill` (sombras borradas) usa a sombra do canvas porque `ctx.filter` não existe no Safari.
- A gota bônus só tem o desenho (`ScreenView.onEffect`): a regra vem na etapa 2 do jogo.
- As cores dos jogadores são conferidas para daltonismo em `tests/palette.test.ts`.

## Não Deixa Cair! (`rebate`)

- Quadra vista de lado, uma por jogador (2 a 4). A gravidade puxa para o lado de quem joga, então no frente a frente a bola
  sai pelo topo de uma tela e entra pelo topo da outra. A montagem é a mesma dos discos (`shared/mesa-discos.ts`).
- Dois modos: `chao` (perde vida quem deixa cair) e `queimada` (a bola quica em tudo; perde vida quem leva bolada).
- `shared/rebate.ts`: regras, poderes e computador. O voo tem sempre o mesmo desenho e só acelera (`game.pace`).
  `arrival` é o tempo até a bola encostar no corpo, a hora certa de bater. `nudge` e `rescue` soltam bola presa.
- `client/src/rebate/`: `draw.ts` (quadras em 2D, bonecos em three.js, efeitos em 2D por cima), `thumbs.ts` (dois polegares), `game.ts`.
- 13 poderes. "Troca de Lugar", do documento original, ficou fora: aqui cada celular é a quadra de uma pessoa.

## Personagem 3D

`render/character3d.ts` monta o jogador de paintball com three.js, renderiza 32 direções x 9 passos numa folha
de quadros, com a luz do ambiente escolhido, e fecha o WebGL. A geração é fatiada entre os quadros do jogo,
poucas poses por vez, começando pelas paradas; até elas saírem, ou se o aparelho não tiver WebGL, vale o desenho 2D (`render/character.ts`).

## Vários celulares

- `client/src/net/link.ts` liga os aparelhos: na página do Claude usa a sala (`room`) que ela oferece, com quem está
  com a página aberta e a conta conectada; no desenvolvimento, abas do mesmo navegador (`?atraso=ms` simula a rede).
- `net/party.ts` é a mesa (dono, vagas, início); `net/lobby.ts`, a tela de entrar. Quem criou decide e começa.
- `shared/rede.ts` (`NetGame`): cada aparelho simula na hora com o próprio comando e adivinha o dos outros; quando o
  comando verdadeiro chega, volta e refaz. O dono manda o estado de tempos em tempos. Gol e ponto só valem confirmados.
- Celular calado por 5 s (15 s antes do primeiro sinal) vira computador. Se o dono sai, a mesa fecha.
- `shared/mesa-discos.ts`: a mesa de discos tem um pedaço por celular, em qualquer posição e giro; o que encosta vira
  passagem, o resto vira parede. `discos/montagem.ts` é o editor.
- `tests/rede.test.ts` e `tests/mesa-discos.test.ts` jogam com 2 e 4 aparelhos, atraso e perda de mensagens.

## Discos

`shared/discos.ts` (regras e bot) e `client/src/discos/` (Canvas 2D).

- 2 celulares (1 contra 1) ou 4 (duplas, ou cada um por si com 4 vidas). Jogadores pares embaixo, ímpares em cima.
- Nove habilidades, duas por jogador, pagas com energia: canhão, fantasma, muralha, disco duplo, ímã, gelo,
  ilusão (três discos falsos), parar (congela e dispara) e turbo.
- Jogada longa ganha discos extras; gol com outro disco em jogo não para a partida. Itens na moldura dão energia,
  velocidade ou mais um disco.
- Velocidade: disco estica, rastro cresce, riscos de vento, zunido e batida de fundo que aceleram (`beat`, `discHum`).

## Vôlei

`shared/volei.ts` (regras e bot) e `client/src/volei/` (three.js ao vivo).

- A rede fica em y = 0: cada celular é um pedaço da quadra. 1 contra 1 com os três toques do mesmo jogador, ou
  2 contra 2 com cada um na sua metade e sem tocar duas vezes seguidas.
- O jogador corre até a bola com ajuda (menor nas dificuldades altas); a habilidade está no tempo do toque, na mira
  e na defesa. Três toques perfeitos seguidos dão o ataque forte, que não pode ser bloqueado.
- Gestos: tocar no anel (receber, levantar), segurar/arrastar/soltar (sacar, atacar; para baixo é largada),
  arrastar (correr), deslize rápido (mergulho; para a rede, devolve direto), tocar perto da rede (bloqueio).
- Cor do golpe (`ball.aura`): branco no toque bom, dourado no perfeito, roxo no ataque forte. Vale para o rastro, a bola e as faíscas.
- `shared/atletas.ts`: tamanho e habilidades de cada atleta. O corpo é um só; mudam a blusa e o boné (pedido do Renan).
  `tests/atletas.test.ts` confere que nenhum vence demais no 1 contra 1.
- Entre aparelhos, `world.relief` deixa a defesa de ataques mais lenta para compensar o atraso da rede, igual para todos.
  `net/sinal.ts` mostra o atraso na partida. Falta medir em celulares de verdade.
- Visual cartoon (padrão) em `volei/cartoon/`: `boneco.ts` (peças presas a ossos que esticam), `toon.ts` (2 tons e contorno),
  `efeitos.ts` (fumaça, anéis, clarão e confete num desenho só), `praia.ts` e `config.ts` (exagero). O realista segue na escolha "Visual".
- Carregar: segurar enche `charge` (arco no chão). Cheio, o ataque sai 20% mais rápido.
- Bloqueio: segurar perto da rede e soltar no anel. Somam força estar na frente da bola, a hora e a carga (`VOLEI.guard`).
  Com as três e a carga cheia vira paredão, que para até o ataque roxo. Ver `tests/bloqueio.test.ts`.
- Atletas provisórios até chegarem os modelos de `docs/personagem-3d.md`. `volei/formas.ts` descreve o corpo,
  `volei/corpo.ts` esculpe e `npm run atletas` grava `volei/corpos.json` (rodar ao mudar as formas).
  `volei/athlete.ts` anima com molas; os pés pisam num ponto da quadra e ficam presos ali, e o joelho sai deles.
- A bola é um disco de frente para a câmera com a esfera calculada no shader: esfera comum estica na borda da tela.
- Duas pessoas no mesmo aparelho usam a vista de cima, com a quadra inteira.

## Controles do paintball

- A tela inteira aceita o dedo: a bolinha nasce onde ele toca e o acompanha.
- Arrastar anda; arrastar pouco só mira, e soltar atira; toque atira; segurar parado atira sem parar.
- Um segundo dedo, em qualquer lugar, atira sem parar de andar; arrastado, vira a mira (`ax`, `ay`).
- Sem arrastar a mira, o tiro vai sozinho para o rival visível mais próximo (`auto`, `World.autoTarget`).
- Eliminação: 3 de vida, volta em 2 s com 1 s protegido (`CONFIG.match`); sem `rules`, o `World` é treino livre.
- A linha pontilhada mostra o tiro já com a mira assistida; fica na cor do jogador quando trava num alvo.
- Um clarão na borda avisa por onde um tiro está para entrar.
- Limites em `CONFIG.control`, gesto em `client/src/input/gesture.ts` (com testes).

No celular o paintball abre na escolha da partida (`?modo=jogar`; `?modo=mesa` mostra a mesa inteira).

## Como funciona

- `shared/` tem as regras, sem DOM e determinísticas (passo fixo de 60 Hz). O servidor da etapa 3 usa o
  mesmo `World`; o cliente só envia `PlayerInput`.
- O mundo é um espaço de coordenadas único. A "distância entre telas" é um vão real entre os retângulos:
  o tiro continua voando nele, sem colisão e sem gastar alcance.
- Cada `ScreenView` desenha em coordenadas globais o recorte de uma tela. Manchas ficam em camadas
  persistentes e são geradas por semente.
- Números de gameplay: só em `shared/config.ts`.

## Interpretações da especificação

- Toque na bolinha: vale até o início do tiro contínuo (200 ms), sem zona morta entre os dois.
- Mira assistida: cone de 25° no total (12,5° para cada lado), com correção de no máximo 10°.
