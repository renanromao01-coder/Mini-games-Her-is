# Tinta na Mesa — shooter de tinta multitelas (documento de produção)

> Documento compilado em 28/12/2026 a partir da ideia do Renan e da análise do reel de referência.
> Contém: análise da referência, conceito fechado, regras, controles, arquitetura técnica,
> plano de MVP e, no final, o **prompt pronto para colar no Claude Code**.

Imagem concept: `concept-shooter-tinta.webp` (nesta mesma pasta).

---

## 1. Análise do vídeo de referência

Reel do @bigboard.games (BIGBOARD.GAMES): três tablets encostados lado a lado sobre uma mesa
formam **uma única mesa de air hockey**. Cada jogador controla a raquete com o dedo na sua tela
e o disco desliza de uma tela para a outra sem interrupção, como se as molduras não existissem.
O vídeo mostra a contagem de travessias do disco entre telas e o "Goal" piscando nos três
aparelhos ao mesmo tempo.

O que importa para o nosso projeto:

1. **A mesa é o tabuleiro.** Os aparelhos físicos, encostados, viram uma superfície de jogo
   contínua. O charme é físico: olhar para a mesa e ver o objeto atravessar a moldura.
2. **Cada tela é um pedaço de um mundo só.** Não são partidas separadas sincronizadas por
   placar: é um único espaço de coordenadas, e cada aparelho desenha apenas o recorte dele.
3. **O objeto que cruza é a estrela.** No air hockey é o disco. No nosso jogo, serão os
   **tiros de tinta** — e, diferente do disco, vários ao mesmo tempo, em várias direções.
4. **Roda no navegador, sem instalar.** Entrar na partida tem que ser abrir um link/código,
   porque ninguém instala app para uma brincadeira de mesa.

A diferença central da nossa versão: no air hockey o jogador defende um gol; aqui cada jogador
tem um **personagem preso à própria tela**, com obstáculos para se esconder, e atira para fora
dela. A tela vira o "território" de cada um — e a tinta dos outros invade esse território.

---

## 2. Conceito fechado

**Nome de trabalho:** Tinta na Mesa

- **2 a 4 jogadores**, cada um no seu celular, aparelhos encostados sobre a mesa.
- Os celulares podem ser posicionados **na posição que o grupo quiser** (fileira, L, T, 2×2,
  cruz), desde que encostados pelas bordas. O jogo monta uma **arena única** somando os
  retângulos de todas as telas.
- Cada tela tem um **mini personagem** (vista de cima, capacete redondo, pistola de tinta),
  um de cada cor: magenta, ciano, amarelo e verde-limão.
- **O personagem não sai da própria tela.** O limite de movimentação dele é a borda do
  aparelho dele. Quem atravessa as molduras são os tiros.
- Cada tela tem **obstáculos** (caixotes, barreiras, barris) atrás dos quais o personagem se
  esgueira para se proteger e de onde sai para atirar.
- **Tiros de tinta** voam em linha reta, cruzam para a tela vizinha mantendo direção e
  velocidade, e onde batem (obstáculo, parede ou chão ao fim do alcance) **sujam o cenário**
  com uma mancha da cor de quem atirou. As manchas ficam até o fim da rodada.
- É um **shooter frenético de todos contra todos** (não só 1v1): com 3 ou 4 telas, tiro pode
  vir de qualquer lado, inclusive atravessando uma tela para acertar quem está na seguinte.
- Roda no **navegador** (PWA instalável) e depois pode virar aplicativo via Capacitor, sem
  reescrever o jogo.

### Controle: uma bolinha só (decisão do Renan)

Cada tela tem **uma única bolinha de controle** translúcida, da cor do jogador, no canto
inferior da tela. Ela faz tudo:

- **Arrastar a bolinha** → o personagem anda na direção do arrasto (a bolinha funciona como
  um joystick: quanto mais longe do centro, mais rápido, até o limite). Ao andar, o
  personagem **olha para a direção do movimento**.
- **Tocar na bolinha** (toque rápido, sem arrastar) → **atira** na direção para onde o
  personagem está olhando.
- **Segurar a bolinha parada** → tiro contínuo na direção olhando, enquanto segurar.
  Começou a arrastar, para de atirar e volta a andar.

Isso cria o ciclo de jogabilidade: **esgueirar atrás do obstáculo → sair arrastando já
olhando para o alvo → tocar/segurar para atirar → arrastar de volta para a cobertura.**
Um polegar só, sem precisar segurar o celular (ele fica deitado na mesa).

Detalhes de implementação do gesto (para não confundir toque com arrasto):

- Toque = soltar em até ~200 ms com deslocamento menor que ~12 px → tiro único.
- Deslocamento acima de ~12 px → vira arrasto (movimento), mesmo que tenha começado como toque.
- Segurar parado por mais de ~250 ms → começa o tiro contínuo.
- **Mira assistida leve:** ao atirar, se houver um adversário dentro de um cone de ~25° da
  direção olhada e com linha de visão livre, o tiro sai levemente corrigido na direção dele.
  Sem isso, mirar só com a direção do movimento fica frustrante. A assistência é pequena o
  bastante para o obstáculo continuar protegendo quem está atrás dele.

### Munição: quantidade de bolinhas (decisão do Renan)

- Cada jogador começa a rodada com uma **quantidade fechada de bolinhas de tinta: 20, 50 ou
  100**, escolhida pelo anfitrião antes da partida (**20 = tática**, cada tiro pensado;
  50 = partida rápida; 100 = partida longa). Cada tiro gasta 1 bolinha — inclusive no tiro
  contínuo ao segurar a bolinha de controle. Com 20, segurar o dedo e metralhar é suicídio:
  o jogo vira esgueirar, esperar o outro se expor e gastar a bolinha só com alvo certo —
  combina especialmente com o modo Primeiro Acerto.
- O contador de bolinhas restantes fica no HUD, bem visível, e a bolinha de controle vai
  "esvaziando" visualmente conforme a munição acaba. **Acabou a tinta, acabou o tiro**: o
  jogador continua andando, se escondendo e desviando, mas não atira mais. Sem recarga no
  MVP (recarga como item no cenário fica para depois).
- Isso muda a cabeça do jogo: não dá para segurar o dedo e metralhar a tela vizinha, porque
  cada bolinha desperdiçada é uma a menos no fim. Mirar e escolher a hora de sair de trás
  do obstáculo passa a valer tanto quanto reflexo.
- A rodada termina quando **acaba o tempo** ou quando **todos ficam sem bolinhas** (o que
  vier primeiro). Tempos sugeridos: 90 segundos para 20 (tempo de sobra para pensar, a
  pressão é a munição, não o relógio) e para 50, 2 minutos para 100.

### Modos de jogo (decisão do Renan)

O anfitrião escolhe o modo e a quantidade de bolinhas (20, 50 ou 100) na tela da sala:

1. **Guerra de Tinta (principal) — dano acumulado.** Ninguém morre durante a rodada. Cada
   tiro que acerta um personagem soma **1 de dano de tinta** nele, e o personagem vai ficando
   visivelmente manchado com as cores dos outros conforme apanha. No fim da rodada,
   **quem tomou mais dano de tinta perde**; o ranking é pelo saldo (acertos dados − dano
   tomado, ver anti-camping abaixo), com desempate por menor dano e por território pintado
   (porcentagem da arena com a sua cor, medida numa grade invisível; pintar por cima da cor
   do outro rouba a célula).
2. **Primeiro Acerto — morte súbita.** Um tiro que acerta **elimina** o personagem na hora,
   numa explosão da cor de quem acertou. Último sobrevivente vence. Com 4 jogadores a
   rodada pode acabar em segundos, então o modo funciona em **melhor de 5 rodadas curtas**
   (ponto por rodada vencida), com reposicionamento entre elas. Se o tempo acabar com mais
   de um vivo, vence quem tiver mais bolinhas sobrando — premiando quem não desperdiçou.
3. **Eliminação (clássico).** Cada personagem tem **3 de vida**; ao zerar, estoura e
   **renasce em 2 segundos** num canto livre da própria tela, com 1 segundo de
   invencibilidade piscando. Eliminação vale 100 pontos e o território pintado soma no fim
   (1% da arena = 10 pontos). A munição de 20/50/100 também vale aqui: quem gastar tudo cedo
   fica só fugindo até o fim.

### Anti-camping: o que impede ficar parado atrás do obstáculo (pergunta do Renan)

Nada impedia — e nos modos Guerra de Tinta (vence quem tomou menos dano) e Primeiro Acerto,
ficar escondido seria a estratégia ótima. Esconder-se para respirar e mirar é parte do jogo;
morar atrás do caixote, não. Três mecanismos juntos resolvem, sem punir a espera tática
curta:

1. **"Tinta secando" (pressão principal).** Se em ~8 segundos o jogador não se deslocar de
   verdade (pelo menos ~1/4 da largura da tela, medido por distância líquida — balançar de
   um lado para o outro atrás do mesmo obstáculo não conta) nem acertar ninguém, ele começa
   a **pingar tinta**: o personagem pulsa, faz barulho e a posição dele é revelada aos outros
   (seta na borda das telas vizinhas). Continuando parado, a tinta seca e ele passa a tomar
   **1 de dano a cada 3 segundos** até se mexer de verdade ou acertar um tiro. Atirar e errar
   não zera o contador. No modo Primeiro Acerto não há dano automático (morrer sem ser
   atingido seria injusto): em vez disso, o obstáculo que o protege começa a **derreter**
   até sumir, deixando ele exposto. Com 20 bolinhas o prazo é mais generoso (~12 s), porque
   esperar faz parte do tático; com 100, mais curto (~6 s).
2. **Obstáculo satura e quebra.** Cobertura não é eterna: cada obstáculo aguenta uma
   quantidade de tiros (barril ~5, caixote ~8, barreira ~12), vai rachando e ficando da cor
   de quem atira, e ao saturar **desmancha numa mancha**. Depois de ~10 segundos surge um
   obstáculo novo em outro ponto da tela. Quem está acampado pode ser "desalojado" pelos
   outros gastando munição — decisão tática, principalmente com 20 bolinhas.
3. **Gota de tinta (incentivo para sair).** A cada ~20 segundos aparece uma gota brilhante
   num ponto **exposto** de cada tela, longe de obstáculo, por ~8 segundos. Quem sair e
   pegar ganha **+3 bolinhas** (até o limite inicial); se já estiver cheio, limpa 1 de dano
   tomado. Quem fica escondido vê os outros se rearmando.
4. **Placar premia quem joga (modo Guerra de Tinta).** O ranking é pelo **saldo: acertos
   dados − dano tomado**, com desempate por menor dano e território. Quem acampa termina com
   saldo zero, atrás de quem se expôs e acertou — e quem tomou mais dano continua sendo o
   último colocado, como o Renan desenhou.

Regras comuns aos modos:

- Tiro tem **alcance máximo** (some depois de voar certa distância, deixando mancha onde
  caiu) para não atravessar 4 telas em linha reta sem perder força — ajustável em config.
- Borda da arena: onde não há celular vizinho encostado, a borda é **parede** — o tiro bate,
  mancha e para. Onde há vizinho, o tiro **atravessa** (inclusive o trecho parcial: se o
  vizinho cobre só metade da borda, metade atravessa e metade é parede).
- Obstáculos bloqueiam movimento e tiro, saturam com os tiros que absorvem e desmancham
  (ver anti-camping acima); barril explosivo de tinta fica para depois.
- O HUD mostra, além das bolinhas restantes: dano de tinta tomado (modo 1), vivos restantes
  (modo 2) ou vida e pontos (modo 3), sempre com um mini-ranking das cores.

### Montagem da mesa (fluxo de entrada)

1. Um jogador **cria a sala** e recebe um código de 4 letras + QR code.
2. Os outros entram pelo código/QR no navegador, escolhem nome e cor.
3. O anfitrião abre o **editor de layout**: retângulos coloridos representando cada celular,
   que ele arrasta para montar o desenho da mesa (com presets: fileira de 2/3/4, 2×2, L, T).
   Os retângulos **grudam pelas bordas** (snap em grade) e cada um pode ser girado
   (retrato/paisagem).
4. Cada celular mostra na tela uma seta grande "você é o magenta, fique aqui" com o desenho
   do layout, para o grupo encostar os aparelhos físicos igual ao desenho.
5. **Calibração de moldura:** um controle deslizante de "distância entre telas" (0 a ~3 cm
   equivalentes). O tiro viaja invisível por essa distância ao cruzar a moldura, para o
   tempo de travessia bater com o espaço físico real entre as áreas úteis das telas.
6. Todos tocam em "pronto" → contagem 3, 2, 1 → rodada.

### Justeza entre aparelhos diferentes

Cada celular desenha um **pedaço de arena de tamanho virtual fixo** (ex.: 160×90 unidades em
paisagem, 90×160 em retrato), escalado para caber na tela. Assim, quem tem celular maior não
ganha território maior nem personagem mais rápido: o mundo é o mesmo, só a "janela" muda de
tamanho físico. A bolinha de controle e o HUD ficam por cima, sem roubar área de jogo.

---

## 3. Como construir (arquitetura)

### Ideia central: um mundo só, várias janelas

Existe **um único espaço de coordenadas global** (a arena somada). Cada celular conhece o
retângulo que ocupa nesse espaço (posição, tamanho virtual, rotação) e desenha só o que
cai dentro do retângulo dele. Personagem, tiro e mancha são entidades do mundo global;
"atravessar para outra tela" não é um evento especial de teleporte — é só o tiro continuar
voando e passar a cair dentro do retângulo do vizinho. Quem decide colisão (obstáculo,
personagem, parede onde não há vizinho) é a simulação do mundo inteiro, não cada tela.

### Stack recomendada

- **Cliente:** TypeScript + Vite + **Canvas 2D** puro (sem engine pesada). O jogo é top-down,
  com poucas entidades e muita mancha de tinta — Canvas 2D dá conta e mantém o controle do
  desenho das manchas. PWA com manifest para "adicionar à tela inicial" e tela cheia.
- **Servidor:** Node + TypeScript + **WebSocket** (`ws`), **autoritativo**: ele roda a
  simulação do mundo (60 Hz de física, envia estado a 30 Hz), recebe os inputs de cada
  jogador (vetor de movimento + atirando ou não) e decide acertos, eliminações e território.
  Cliente nunca decide acerto — evita divergência entre telas.
- **Salas:** código de 4 letras, estado em memória no servidor (sem banco no MVP). Um
  processo só hospeda cliente e WebSocket, para deploy simples (Render, Fly.io ou Railway).
- **Depois:** empacotar o mesmo cliente com **Capacitor** para virar app Android/iOS, se
  fizer sentido. Nada no código do jogo deve depender de API exclusiva de navegador que o
  Capacitor não tenha.

### Suavidade entre telas

- Cliente interpola posições entre os estados recebidos (renderiza ~100 ms "atrás" do
  servidor) para o tiro não dar solavanco ao cruzar a moldura.
- O próprio personagem responde na hora ao arrasto (predição local simples) e corrige
  suavemente com o estado do servidor — o dedo não pode sentir atraso.
- **Aviso de tiro chegando:** quando um tiro está prestes a entrar na sua tela (voando no
  vão da moldura ou já dentro do seu retângulo vindo de fora), a borda por onde ele vai
  entrar pisca na cor do tiro. Sem isso, com 4 telas, você morre sem ver de onde veio.

### Tinta e manchas

- Cada impacto gera um evento de mancha (posição global, cor, tamanho, semente aleatória).
  Cada cliente desenha as manchas que caem no retângulo dele numa **camada offscreen**
  persistente (não redesenha tudo a cada frame) usando a semente para gerar os respingos —
  a mesma mancha sai igual em todas as telas que a enxergam.
- Manchas ficam **embaixo** dos obstáculos e personagens, mas tingem também o topo do
  obstáculo atingido (um véu da cor por cima dele).
- Território: grade global de células (ex.: 4×4 unidades); cada mancha marca as células que
  cobre como sendo da cor do atirador. O servidor mantém a grade e manda o placar de
  território junto do estado.

### Obstáculos

- Gerados por **semente da rodada**, um conjunto por tela (caixotes retangulares, barreiras
  compridas, barris circulares), com regras: nunca sobre o ponto de renascimento, nunca
  fechando todas as saídas de tiro da tela, e deixando pelo menos duas rotas de esgueirada.
- Como a geração é por semente, todos os clientes e o servidor montam o mesmo mapa sem
  precisar transmitir a lista inteira.

### Modos de teste (essenciais para desenvolver)

- **Simulador no desktop:** uma página que mostra 2 a 4 "celulares virtuais" lado a lado no
  mesmo navegador, cada um controlável por mouse/teclado. É assim que se testa a travessia
  de tela sem precisar de 4 aparelhos na mesa a cada ajuste.
- **Bots simples:** preenchem vagas (andam, se escondem e atiram de forma básica) para
  testar sozinho e para partida com 2 pessoas não ficar vazia, se o grupo quiser.

### Fora do MVP (depois, se o jogo pegar)

Times 2×2, barris explosivos, recarga de bolinhas como item no cenário, armas diferentes
(spray, tiro carregado que mancha mais), mapas temáticos, ranking, sons mais elaborados.

---

## 4. Plano de construção em etapas

1. **Protótipo de travessia:** simulador desktop com 2 telas virtuais, um personagem em cada,
   bolinha de controle com mouse, tiro cruzando a borda e manchando. Sem rede ainda —
   provar a sensação.
2. **Mundo completo local:** até 4 telas virtuais em layouts variados (fileira, L, 2×2),
   obstáculos com colisão, munição de 20/50/100 bolinhas, os três modos de jogo (dano
   acumulado, primeiro acerto, eliminação), território e placar.
3. **Rede:** servidor autoritativo, salas por código, entrada pelo celular, editor de
   layout do anfitrião, calibração de moldura, aviso de tiro chegando.
4. **Acabamento:** PWA instalável, tela cheia, sons (tiro, mancha, eliminação), vibração
   curta ao levar tiro, tela de resultado com o mapa final pintado, bots.
5. **Teste na mesa de verdade** com 3–4 celulares e ajuste fino de velocidade do tiro,
   alcance, tamanho da mancha e assistência de mira.

Riscos conhecidos: latência se o servidor ficar longe (preferir região próxima, ex.:
São Paulo); navegadores móveis pausando a aba ao bloquear a tela (manter a tela acesa com
Wake Lock durante a rodada); aparelhos com tamanhos muito diferentes (resolvido pelo pedaço
virtual fixo); grupo montar o layout físico diferente do desenho (a tela de "você é o
magenta, fique aqui" é a defesa).

---

## 5. Prompt pronto para o Claude Code

Copie tudo dentro do bloco abaixo e cole no Claude Code, numa pasta vazia do projeto.

```text
Você vai construir do zero um jogo web multiplayer chamado "Tinta na Mesa". Leia a
especificação inteira antes de começar, monte a estrutura do projeto, implemente em etapas
testáveis e, ao final de cada etapa, me diga como rodar e o que testar. Não use engine de
jogo pesada: Canvas 2D puro no cliente.

## O jogo

Shooter de tinta top-down para 2 a 4 jogadores, cada um no seu celular, com os aparelhos
encostados lado a lado sobre uma mesa formando UMA arena contínua. Cada tela é um pedaço da
arena. Cada jogador tem um mini personagem (vista de cima, capacete redondo, pistola de
tinta) da sua cor (magenta, ciano, amarelo, verde-limão) que anda SOMENTE dentro da própria
tela — o limite de movimentação dele é a borda do aparelho. Os tiros de tinta é que
atravessam as molduras para as telas vizinhas, mantendo direção e velocidade. Cada tela tem
obstáculos (caixotes, barreiras, barris) para o personagem se esconder atrás. Onde o tiro
bate (obstáculo, parede ou fim do alcance), ele deixa uma mancha de tinta persistente da cor
de quem atirou, sujando o cenário até o fim da rodada. Todos contra todos, frenético.

## Controle (uma bolinha só)

Cada tela tem UMA bolinha de controle translúcida da cor do jogador no canto inferior:
- Arrastar a bolinha: o personagem anda na direção do arrasto (joystick: distância do centro
  controla a velocidade) e olha para a direção do movimento.
- Toque rápido na bolinha (soltar em até 200 ms, deslocamento < 12 px): atira uma vez na
  direção para onde o personagem está olhando.
- Segurar a bolinha parada por mais de 250 ms: tiro contínuo enquanto segurar.
- Deslocamento acima de 12 px vira arrasto (movimento) e interrompe o tiro.
- Mira assistida leve: ao atirar, se houver adversário num cone de 25° da direção olhada e
  com linha de visão livre (sem obstáculo no caminho), corrija levemente o tiro na direção
  dele. Obstáculo no caminho cancela a assistência.
No desktop, a bolinha responde ao mouse do mesmo jeito, e WASD + espaço funcionam como
alternativa para teste.

## Regras

- Todos contra todos, 2 a 4 jogadores (bots preenchem vagas se o anfitrião quiser).
- MUNIÇÃO LIMITADA: cada jogador começa com 20, 50 ou 100 bolinhas de tinta (anfitrião
  escolhe na sala; 20 = tática, cada tiro pensado, 50 = partida rápida, 100 = longa). Cada
  tiro gasta 1, inclusive no tiro contínuo. Contador bem visível no HUD e a bolinha de
  controle esvaziando visualmente. Sem bolinhas, o jogador anda e se esconde, mas não atira.
  Sem recarga no MVP. A rodada termina no fim do tempo (90 s para 20 e 50 bolinhas, 2 min
  para 100) ou quando todos ficarem sem bolinhas.
- O anfitrião escolhe um de três MODOS DE JOGO:
  1. Guerra de Tinta (principal, dano acumulado): ninguém morre; cada acerto soma 1 de dano
     de tinta no alvo, que vai ficando manchado com as cores dos outros. No fim, quem tomou
     MAIS dano perde; o ranking é pelo saldo (acertos dados - dano tomado), desempate por
     menor dano e por território pintado (porcentagem da arena da sua cor; grade global de
     células de 4x4 unidades, cada mancha marca as células cobertas para o atirador, pintar
     por cima rouba a célula).
  2. Primeiro Acerto (morte súbita): um acerto elimina na hora, último sobrevivente vence,
     em melhor de 5 rodadas curtas com ponto por rodada. Se o tempo acabar com mais de um
     vivo, vence quem tiver mais bolinhas sobrando.
  3. Eliminação (clássico): 3 de vida; ao zerar, explode na cor de quem acertou por último e
     renasce em 2 s num canto livre da própria tela, com 1 s de invencibilidade piscando.
     Eliminação = 100 pontos; território pintado soma no fim (1% da arena = 10 pontos).
- Tiro voa em linha reta com velocidade e alcance máximos configuráveis; ao fim do alcance
  cai e mancha o chão.
- Borda da arena: onde não há tela vizinha encostada, é parede (tiro bate e mancha). Onde há
  vizinho, o tiro atravessa — inclusive cobertura parcial da borda (metade atravessa, metade
  é parede). Canto com toque apenas diagonal não atravessa.
- Obstáculos bloqueiam movimento e tiro e ficam tingidos pela tinta que bate neles.
- ANTI-CAMPING (ninguém pode morar atrás do obstáculo):
  1. "Tinta secando": se em ~8 s o jogador não se deslocar de verdade (distância líquida de
     pelo menos 1/4 da largura da tela; balançar atrás do mesmo obstáculo não conta) nem
     acertar ninguém, ele começa a pingar tinta: pulsa, faz barulho e a posição é revelada
     (seta na borda das telas vizinhas). Continuando parado, toma 1 de dano a cada 3 s até se
     mexer ou acertar. Atirar e errar não zera o contador. No Primeiro Acerto, em vez de
     dano, o obstáculo que o protege derrete até sumir. Prazo de ~12 s com 20 bolinhas, ~6 s
     com 100.
  2. Obstáculo satura e quebra: aguenta quantidade limitada de tiros (barril ~5, caixote ~8,
     barreira ~12), racha e muda de cor conforme absorve, desmancha numa mancha ao saturar;
     ~10 s depois surge outro em ponto diferente da tela.
  3. Gota de tinta: a cada ~20 s surge uma gota brilhante em ponto exposto de cada tela, por
     ~8 s; quem pegar ganha +3 bolinhas (até o limite inicial) ou, se estiver cheio, limpa 1
     de dano tomado.

## Layout das telas

- Os celulares podem ficar na posição que o grupo quiser, encostados pelas bordas: fileira
  de 2/3/4, 2x2, L, T, cruz. Cada tela pode estar em retrato ou paisagem.
- Cada aparelho ocupa um retângulo de tamanho virtual FIXO no mundo (160x90 unidades em
  paisagem, 90x160 em retrato), escalado para caber na tela física — aparelho maior não
  ganha território maior.
- Editor de layout para o anfitrião: retângulos coloridos arrastáveis com snap em grade,
  botão de girar cada um, presets prontos (fileira 2/3/4, 2x2, L, T).
- Tela de posicionamento em cada celular: desenho do layout com destaque "você é o magenta,
  fique aqui" para o grupo encostar os aparelhos físicos igual ao desenho.
- Calibração de moldura: controle deslizante "distância entre telas" (0 a 12 unidades de
  mundo). O tiro viaja invisível por essa distância ao cruzar entre telas, para o tempo de
  travessia bater com o vão físico entre as áreas úteis.

## Arquitetura

- Monorepo simples: client/ (TypeScript + Vite + Canvas 2D, PWA com manifest, tela cheia,
  Wake Lock durante a rodada) e server/ (Node + TypeScript + ws). Um processo só serve o
  cliente buildado e o WebSocket, pronto para deploy em Render/Fly.io/Railway.
- Servidor AUTORITATIVO: simula o mundo global a 60 Hz (personagens, tiros, colisões com
  obstáculos/personagens/paredes da união dos retângulos, vida, território) e envia estado a
  30 Hz. Cliente envia apenas input (vetor de movimento, atirando sim/não, toque de tiro) e
  nunca decide acerto.
- Mundo em coordenadas globais: cada cliente conhece seu retângulo (posição, tamanho,
  rotação) e desenha só o que cai dentro dele. Atravessar de tela não é teleporte: é o tiro
  continuando no mundo e entrando no retângulo vizinho.
- Cliente interpola entidades remotas e tiros (render ~100 ms atrás) e faz predição local do
  próprio personagem para o arrasto responder sem atraso, corrigindo suavemente.
- Aviso de tiro chegando: a borda da tela pisca na cor do tiro que está prestes a entrar por
  ela.
- Manchas: servidor emite evento (posição global, cor, raio, semente); cada cliente desenha
  as manchas do seu retângulo numa camada offscreen persistente, gerando respingos a partir
  da semente (mesma mancha igual em todas as telas). Manchas ficam sob obstáculos e
  personagens; obstáculo atingido ganha um véu da cor.
- Obstáculos gerados por semente da rodada, um conjunto por tela, com regras: fora do ponto
  de renascimento, sem fechar todas as linhas de tiro da tela, pelo menos duas rotas de
  esgueirada. Servidor e clientes geram o mesmo mapa a partir da semente.
- Salas em memória com código de 4 letras + QR code para entrar. Fluxo: criar sala -> entrar
  (nome e cor) -> anfitrião monta layout -> posicionamento -> todos prontos -> contagem
  3,2,1 -> rodada -> tela de resultado com placar e o mapa final pintado -> revanche.
- Sons simples gerados via WebAudio (tiro, mancha, eliminação, contagem) e vibração curta ao
  levar tiro, sem arquivos de áudio externos.
- Visual: piso claro de concreto, tinta neon saturada, obstáculos com sombra suave,
  personagens redondinhos top-down desenhados em Canvas (capacete + corpo + pistola girando
  com a mira, ficando manchados com as cores dos outros conforme tomam dano), HUD mínimo
  (tempo, bolinhas restantes, dano/vida conforme o modo, mini-ranking). Interface em
  português brasileiro.

## Modos de teste (obrigatórios desde o início)

- Simulador desktop em /simulador: mostra 2 a 4 telas virtuais lado a lado no mesmo
  navegador (layouts trocáveis), cada uma controlável, para testar travessia, layout e
  calibração sem 4 celulares.
- Bots simples que andam, se escondem atrás de obstáculos e atiram, para testar sozinho.
- Parâmetros de gameplay (velocidade do personagem e do tiro, alcance, cadência, raio da
  mancha, vida, duração, quantidades de bolinhas 20/50/100, prazos do anti-camping, vida
  dos obstáculos, intervalo da gota de tinta) num único arquivo de config compartilhado
  entre cliente e servidor.

## Etapas de implementação (nesta ordem, testando cada uma)

1. Simulador local sem rede: 2 telas virtuais, bolinha de controle, personagem preso à tela,
   tiro cruzando a borda e manchando, obstáculos com colisão.
2. Mundo completo local: até 4 telas em layouts variados, munição 20/50/100, os três modos de
   jogo, território e placar, bots, tela de resultado.
3. Rede: servidor autoritativo, salas por código/QR, editor de layout, posicionamento,
   calibração de moldura, aviso de tiro chegando, interpolação e predição.
4. Acabamento: PWA instalável, sons, vibração, Wake Lock, ajustes de performance para
   celular modesto (60 fps com a tela cheia de manchas).

Comece pela etapa 1. Antes de codar, me apresente a estrutura de pastas e arquivos que você
pretende criar e os comandos para rodar. Depois implemente, rode o build para conferir que
compila e me diga exatamente o que abrir no navegador para testar.
```

---

## 6. Decisões tomadas nesta compilação (para o Renan confirmar ou mudar)

- **Nome de trabalho "Tinta na Mesa"** — trocável a qualquer momento.
- **Segurar a bolinha parada = tiro contínuo** (além do toque para tiro único e do arrasto
  para andar). Se preferir só toque, é uma linha na especificação.
- **Mira assistida leve** ao atirar, porque a direção do tiro é a direção do movimento.
- **Modos de jogo** (munição de 20/50/100 bolinhas e dano acumulado foram pedidos pelo Renan;
  os detalhes são da compilação): Guerra de Tinta como modo principal, Primeiro Acerto em
  melhor de 5 rodadas curtas, e o modo Eliminação com 3 de vida e renascimento mantido como
  terceiro modo. Território pintado entra como desempate no modo principal e como pontos no
  modo Eliminação.
- **Tempos**: 90 s para 20 (tática) e 50 bolinhas, 2 min para 100; rodada também acaba se todos ficarem
  sem bolinhas. Números iniciais para testar, todos em arquivo de config.
- **Servidor na nuvem** (sala por código) em vez de rede local, porque navegador não
  descobre aparelhos na mesma rede Wi-Fi de forma confiável. O custo é precisar de internet
  e de um deploy simples; a latência com servidor em São Paulo é aceitável para o gênero.
