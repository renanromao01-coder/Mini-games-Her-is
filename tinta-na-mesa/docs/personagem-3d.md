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
