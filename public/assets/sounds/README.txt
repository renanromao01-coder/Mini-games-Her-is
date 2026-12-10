====================================================================
MARVEL vs DC: MULTIVERSE ARCADE — PASTA DE ÁUDIOS PERSONALIZADOS
====================================================================

Coloque seus efeitos sonoros em formato MP3 nesta pasta
(public/assets/sounds/) seguindo o padrão:

  {id}_{evento}.mp3

Eventos suportados para cada um dos 26 personagens:
  - {id}_tap.mp3    -> Som disparado no ataque principal (Tap / tiro)
  - {id}_ult.mp3    -> Som disparado na Ultimate / golpe especial
  - {id}_spawn.mp3  -> Som disparado ao invocar ou revelar na Cápsula

Enquanto um arquivo MP3 não estiver presente nesta pasta, o jogo usa
automaticamente o Sintetizador Retro Web Audio API com timbres únicos
para cada tipo de poder (laser, impacto sísmico, garras metálicas,
trovão, teia/simbionte, explosões e gadgets).

--- LISTA DE IDs DOS 26 PERSONAGENS ---
MARVEL:
  ironman, capamerica, thor, hulk, spiderman, wolverine, cyclops,
  thanos, venom, magneto, drdoom, loki, greengoblin

DC COMICS:
  superman, batman, wonderwoman, flash, greenlantern, aquaman, robin,
  joker, darkseid, lexluthor, harleyquinn, blackadam, deathstroke

Exemplos válidos:
  ironman_tap.mp3
  ironman_ult.mp3
  ironman_spawn.mp3
  wolverine_tap.mp3
  hulk_ult.mp3
  darkseid_tap.mp3
