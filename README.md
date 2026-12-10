# MARVEL vs DC: MULTIVERSE ARCADE

Projeto fanmade sem fins lucrativos em estética **Pixel Art Arcade 16-bit / Chibi**, otimizado para Mobile Portrait (9:16) com controles por toque/arrastar (`PointerEvents`).

## Como rodar localmente

1. Instale o Node.js (v18 ou superior).
2. Extraia o arquivo ZIP e abra a pasta no terminal.
3. Execute:

```bash
npm install
npm run dev
```

4. Abra `http://localhost:3000` no navegador (ou pelo celular na mesma rede).

## Como adicionar seus próprios Sprites e Áudios

- **Sprites PNG**: coloque em `public/assets/sprites/{id}.png` (ex: `ironman.png`, `wolverine.png`, `darkseid.png`). Veja a lista completa em `public/assets/sprites/README.txt`.
- **Áudios MP3**: coloque em `public/assets/sounds/{id}_tap.mp3`, `{id}_ult.mp3` e `{id}_spawn.mp3`. Veja a lista completa em `public/assets/sounds/README.txt`.
