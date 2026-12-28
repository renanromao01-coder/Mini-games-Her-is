# Tinta na Mesa

Shooter de tinta para 2 a 4 celulares encostados na mesa, formando uma arena só.
Especificação completa: [`docs/especificacao.md`](docs/especificacao.md).

## Rodar

```bash
npm install
npm run dev      # abrir http://localhost:5173/simulador
npm test
npm run build    # confere os tipos e gera dist/
```

## Etapas

- [x] 1. Simulador local com 2 telas: bolinha de controle, travessia dos tiros, manchas, obstáculos, bots
- [ ] 2. Até 4 telas, munição 20/50/100, três modos, território, anti-camping, resultado
- [ ] 3. Servidor autoritativo, salas por código/QR, editor de layout, calibração, aviso de tiro
- [ ] 4. PWA, sons, vibração, Wake Lock, desempenho

## Ideias anotadas (não começar sem o Renan pedir)

- **Modo de discos**, como no jogo de inspiração (air hockey entre celulares, descrito no começo de
  `docs/especificacao.md`): o disco desliza de uma tela para a outra como se as molduras não existissem.
  Pedidos do Renan: sem personagens; mais mecânica do que só bater quando o disco chega; habilidades à escolha.
  Proposta do Claude, ainda sem aprovação:
  - *Raquete:* força pelo impulso do dedo, curva ao bater de raspão, segurar o disco por até 1 s para mirar, e
    rebatida perfeita (tempo certo) que devolve mais forte e enche a energia mais rápido.
  - *Habilidades:* cada jogador escolhe 2 antes da partida; a energia enche jogando. Canhão, Curva, Disco duplo,
    Fantasma (some por um instante depois da moldura), Muralha (protege o gol), Ímã (puxa o disco), Gelo (deixa a
    raquete rival lenta).
  - *Mesa:* o disco acelera a cada troca; de vez em quando aparece um alvo no meio que dá energia a quem acertar.
- **Modo de vôlei**, com efeito 3D: a junção entre os aparelhos é a rede. Pode ser 1 contra 1 ou 2 contra 2,
  sempre cada um no seu celular (decisão do Renan): no 2 contra 2 são 4 celulares, dois de cada lado da
  rede. Demais regras ainda por definir com ele. Sugestão do Claude: mostrar a altura da bola
  pelo tamanho dela e pela sombra no chão.
  - Inspiração escolhida por ele: vôlei do Nintendo Switch Sports. Ideia central a aproveitar: acertar o tempo de
    recepção, levantamento e ataque em sequência deixa o ataque mais forte.
  - *A avaliar se vale a pena:* botão de trocar de lado no 2 contra 2, que inverte a posição do seu personagem
    com a do aliado para alcançar uma bola do outro lado. Uso limitado; o Renan teme que cause confusão.
    Opinião do Claude: testar só depois do vôlei básico; recarga por dupla, aviso visual forte nos dois
    celulares, e cada um continua controlando o próprio personagem pelo próprio celular.
- **Celular que sai do lugar:** detectar pelo sensor de movimento, pausar para todos e reposicionar.
- **Antes de seguir:** testar com 2 celulares reais (conforto, alinhamento, quanto escorregam).

## Passada visual

- [x] 1 piso, 2 relevo, 3 brilho e secagem, 4 oclusão, 5 luz global
- [ ] 6, 7 e 8: ainda não especificadas
- [x] 9 partículas, 10 feixes de luz, 11 velocidade, 12 correção de cor

Cada técnica tem um bloco em `CONFIG.visual` e um liga/desliga no menu "Visual" do simulador. Para comparar
sempre a mesma cena: `/simulador?mesa=5&semente=2026&luz=noite&sem=relevo,brilho` (`sem=tudo` mostra o original).

- `render/palette.ts`: luz e correção de cor entram nas cores uma vez, não por quadro. Toda cor da cena passa por ela.
- Camadas de `ScreenView`: `floor` (piso e tinta) + `shade` (sombras, oclusão, feixes) = `base`; depois brilho
  molhado, personagens, `top` (obstáculos), partículas, tiros e HUD.
- `softFill` (sombras borradas) usa a sombra do canvas porque `ctx.filter` não existe no Safari.
- Eliminação, renascimento e gota bônus só têm o desenho (`ScreenView.onEffect`): as regras vêm na etapa 2 do jogo.
- As cores dos jogadores são conferidas para daltonismo em `tests/palette.test.ts`.

## Personagem 3D

`render/character3d.ts` monta o jogador de paintball com three.js, renderiza 32 direções x 9 passos numa folha
de quadros, com a luz do ambiente escolhido, e fecha o WebGL. A geração é fatiada entre os quadros do jogo,
poucas poses por vez, começando pelas paradas; até elas saírem, ou se o aparelho não tiver WebGL, vale o desenho 2D (`render/character.ts`).

## Controles

- A tela inteira aceita o dedo: a bolinha nasce onde ele toca e o acompanha.
- Arrastar anda; arrastar pouco só mira, e soltar atira; toque atira; segurar parado atira sem parar.
- Um segundo dedo, em qualquer lugar, atira sem parar de andar.
- A linha pontilhada mostra o tiro já com a mira assistida; fica na cor do jogador quando trava num alvo.
- Um clarão na borda avisa por onde um tiro está para entrar.
- Limites em `CONFIG.control`, gesto em `client/src/input/gesture.ts` (com testes).

No celular o simulador abre em "Jogar nesta tela" (`?modo=jogar`; `?modo=mesa` mostra a mesa inteira).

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
