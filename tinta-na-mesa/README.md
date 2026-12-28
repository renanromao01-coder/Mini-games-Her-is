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

## Como funciona

- `shared/` tem as regras, sem DOM e determinísticas (passo fixo de 60 Hz). O servidor da etapa 3 usa o
  mesmo `World`; o cliente só envia `PlayerInput`.
- O mundo é um espaço de coordenadas único. A "distância entre telas" é um vão real entre os retângulos:
  o tiro continua voando nele, sem colisão e sem gastar alcance.
- Cada `ScreenView` desenha em coordenadas globais o recorte de uma tela. Manchas ficam em camadas
  persistentes e são geradas por semente.
- Números de gameplay: só em `shared/config.ts`.

## Interpretações da especificação

- Toque na bolinha: vale até o início do tiro contínuo (250 ms), sem a zona morta entre 200 e 250 ms.
- Mira assistida: cone de 25° no total (12,5° para cada lado), com correção de no máximo 10°.
