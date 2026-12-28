# Personagem 3D: prompts e entrega

Caminho: Gemini gera a imagem de referência -> uma ferramenta de imagem para 3D (Meshy, Tripo ou similar) gera o
modelo -> esqueleto e animação na própria ferramenta ou no Mixamo -> `.glb` aqui -> o jogo converte em quadros.

## Prompt 1 (Gemini): personagem de frente

> Full-body character concept of an adult paintball player, realistic stylized AAA game style, NOT cartoon, NOT chibi,
> NOT childish. Athletic adult proportions, about 7.5 heads tall. Matte black tactical paintball helmet with full face
> mask and dark smoked goggles, hot magenta (#F5188A) vest and shoulder plates with worn scratches and dried paint
> marks, dark grey cargo pants with knee pads, black gloves and combat boots, compact air tank backpack.
> Strict A-pose: arms 45 degrees away from the body, legs slightly apart, hands open and empty. NO weapon.
> Front view, orthographic, entire body visible from head to boots, centered. Even soft studio lighting, no cast
> shadows, plain light grey background. No text, no logos, no extra objects. Portrait 3:4, high resolution.

## Prompt 2 (Gemini, na mesma conversa): costas e lado

> Same exact character, same outfit, same colors, same A-pose, same scale and lighting. Now show the back view.

Depois repetir trocando "back view" por "left side view".

## Modelo e animação

- Enviar as três vistas (ou só a frente) e pedir modelo com textura.
- Adicionar esqueleto e baixar em `.glb`: parado segurando arma, andando ou correndo com arma. No Mixamo, buscar
  "Rifle Idle" e "Rifle Run", com "In Place" marcado (baixa `.fbx`, que também serve).
- A arma é feita e encaixada no jogo, para sair exatamente na linha do tiro.
- Só um personagem magenta: as outras cores são trocadas no jogo.

# Vôlei: 4 personagens

Usar o prompt base trocando `[CHARACTER]` por uma das descrições. Fazer os quatro na mesma conversa do Gemini, para
o estilo ficar igual; depois pedir costas e lado de cada um, como no paintball.

> Full-body character concept of an adult beach volleyball athlete, realistic stylized AAA sports game style, NOT
> cartoon, NOT chibi, NOT childish. [CHARACTER] Athletic adult proportions, about 7.5 heads tall, simple bold shapes
> readable from far away and from above. Strict A-pose: arms 45 degrees away from the body, legs slightly apart,
> hands open and empty. NO ball. Front view, orthographic, entire body visible from head to feet, centered. Even soft
> studio lighting, no cast shadows, plain light grey background. No text, no numbers, no logos. Portrait 3:4, high
> resolution.

1. **Magenta, atacante:** `Tall powerful man, short black hair, light beard, brown skin, hot magenta (#F5188A) sleeveless jersey, dark grey shorts, black knee pads, white sneakers.`
2. **Ciano, defensora:** `Agile woman, dark curly hair in a high bun, dark skin, cyan blue (#00A9D6) short-sleeve jersey, black knee-length athletic shorts, white knee pads and arm sleeves, white sneakers.`
3. **Amarelo, levantador:** `Slim man, blond hair with a white headband, light skin, yellow (#F7CF22) short-sleeve jersey, navy blue shorts, sports sunglasses, white sneakers.`
4. **Verde, bloqueadora:** `Tall strong woman, long straight black ponytail, East Asian, green (#4CA200) sleeveless jersey over a black compression shirt, black knee-length athletic shorts, black knee pads, white sneakers.`

Animações no Mixamo (com "In Place" quando houver): parado, correndo, manchete, levantamento, salto com ataque,
bloqueio e saque. Buscar por "volleyball"; se faltar alguma, Claude monta o movimento no jogo a partir do esqueleto.
