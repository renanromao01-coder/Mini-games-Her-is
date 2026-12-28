# Jogos Conectados: regras para o Claude

Nome do site escolhido pelo Renan em 28/12/2026 (antes, Tinta na Mesa; a pasta e o repositório ficaram com o nome antigo).
Logo em `client/src/ui/logo.svg`; o ícone da aba está em `client/index.html`.

Estado das etapas e arquitetura: `README.md`. Especificação: `docs/especificacao.md`.

## Passada de melhoria visual (regras do Renan, valem em todas as etapas)

Feita em etapas, uma técnica por vez.

1. **Não mudar gameplay, regras, rede nem controles.** Só desenho/renderização.
   (Valeu para a passada em etapas; em 28/12/2026 ele pediu para melhorar também os controles.)
2. **Não migrar para three.js/WebGL por iniciativa própria.** O jogo é Canvas 2D top-down; simular as técnicas
   2.5D com gradientes, camadas offscreen, sombras e partículas. Se alguma etapa realmente exigir shader,
   propor antes e esperar a aprovação dele.
   Exceção pedida por ele em 28/12/2026: personagens 3D. O three.js só gera a folha de quadros ao abrir
   (`render/character3d.ts`); a partida continua em Canvas 2D.
   O vôlei usa three.js ao vivo: ele pediu efeito 3D e deixou as decisões por conta do Claude em 28/12/2026.
3. **Continuidade entre telas é o critério número um.** Textura do chão, direção da luz, sombras, manchas e
   partículas são calculadas em coordenadas GLOBAIS da arena, para alinharem perfeitamente ao cruzar a moldura
   entre celulares. Nada pode "reiniciar" em cada tela.
4. **Orçamento de desempenho: 60 fps num celular modesto com a tela cheia de manchas.** Limitar o
   devicePixelRatio a 2, reutilizar objetos (pool de partículas), pré-renderizar o que for estático em camada
   offscreen e criar níveis de qualidade (alto/médio/baixo) com troca automática se o fps cair. Toda técnica
   nova entra atrás de um parâmetro no arquivo de config, com intensidade ajustável e opção de desligar.
5. **Legibilidade acima de beleza.** Personagem, tiro e bolinha de controle precisam continuar óbvios no meio
   da tinta. Se um efeito competir com isso, reduzir o efeito.
6. **Referência visual: a imagem concept do projeto** (`concept-shooter-tinta.webp`). Piso de concreto claro com
   textura, caixotes/barreiras/barris com sombra suave, tinta neon molhada e brilhante, personagens
   redondinhos de capacete. **O vôlei é exceção (pedido dele em 28/12/2026): cartoon limpo e com impacto**, boneco
   cabeçudo, cor chapada e contorno, em `client/src/volei/cartoon/`. Para o resto vale: **Correção dele em 28/12/2026: o tom estava infantil demais.** Manter adulto e
   realista: jogador de paintball em 3D, materiais foscos e gastos, sem contorno grosso de desenho animado.
7. **Em cada etapa:** implementar só a técnica pedida, rodar o build, dizer o que abrir no simulador para
   comparar antes/depois na mesma cena (mesma semente de mapa) e aguardar o "próximo" dele antes de seguir.

## Os quatro jogos

- `client/index.html` + `main.ts` são o menu; cada jogo exporta `mount(root, sair)` e devolve como desmontar.
- Regras em `shared/`, sem DOM e com semente: na rede cada aparelho refaz a simulação, então nada de `Math.random` nem relógio ali.
- Mudou o estado de um jogo? Atualizar `save/load` e o `*-rede.ts` dele.
- "Não Deixa Cair!" (`rebate`) usa o boneco cartoon do vôlei e a mesa dos discos: mexer num deles pede conferir o outro.
- Vôlei: ele gostou dos dois visuais (cartoon e realista); manter os dois, com as mesmas regras.
- Prioridade no vôlei é a jogabilidade. Discos: dinâmico, com sensação de velocidade e bons sons.
- Sons são sintetizados em `ui/audio.ts`; sem arquivos.
