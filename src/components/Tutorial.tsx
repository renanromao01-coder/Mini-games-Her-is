// Tutorial curto e visual de cada modo: poucas palavras, desenhos grandes.
// Abre sozinho na primeira vez que o modo é aberto e pelo botão "Como jogar".
import React, { useState } from 'react';
import {
  Pointer,
  MoveRight,
  Zap,
  Swords,
  Heart,
  Trophy,
  Grid3x3,
  Hand,
  Gamepad2,
  Gem,
  Users,
  Crosshair,
  Target,
  Star,
  Sparkles,
} from 'lucide-react';
import { RpsIcon, StarsRow } from '../modes/duel/DuelArt';
import { audioEngine } from '../engine/audio';

export type TutorialId = 'rescue' | 'trunfo' | 'duel' | 'tap_smash' | 'tower_defense' | 'bullet_heaven' | 'battle_push' | 'slingshot';

interface Step {
  title: string;
  text: string;
  art: React.ReactNode;
}

const Big: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color = '#fbbf24' }) => (
  <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-[#090d16] shadow-[0_5px_0_#090d16]" style={{ background: color }}>
    {children}
  </div>
);

const MiniCard: React.FC<{ type: 'pedra' | 'papel' | 'tesoura'; stars?: number; glow?: boolean }> = ({ type, stars = 3, glow }) => (
  <div
    className={`flex w-[74px] flex-col items-center gap-1 rounded-xl border-4 bg-[#1c2747] p-1.5 ${glow ? 'tut-glow' : ''}`}
    style={{ borderColor: type === 'pedra' ? '#f59e0b' : type === 'papel' ? '#38bdf8' : '#f43f5e' }}
  >
    <RpsIcon type={type} size={38} />
    <StarsRow stars={stars} size={11} />
  </div>
);

const STEPS: Record<TutorialId, Step[]> = {
  rescue: [
    {
      title: 'SALVE AS PESSOAS!',
      text: 'Toque em quem está caindo dos prédios. O herói voa e pega!',
      art: (
        <Big color="#14b8a6">
          <Pointer className="h-10 w-10 text-slate-950" />
        </Big>
      ),
    },
    {
      title: 'NÃO DEIXE CAIR!',
      text: 'Se alguém chegar no chão, você perde um coração.',
      art: (
        <Big color="#ef4444">
          <Heart className="h-10 w-10 fill-white text-white" />
        </Big>
      ),
    },
    {
      title: 'GATINHOS E ESTRELAS!',
      text: 'Gatinho vale 2. A estrela enche o especial, que salva todo mundo de uma vez!',
      art: (
        <Big color="#facc15">
          <Star className="h-10 w-10 fill-slate-950 text-slate-950" />
        </Big>
      ),
    },
  ],
  trunfo: [
    {
      title: 'ESCOLHA O NÚMERO MAIOR!',
      text: 'Na sua vez, toque no atributo da sua carta que tem o número mais alto.',
      art: (
        <Big color="#f59e0b">
          <Pointer className="h-10 w-10 text-slate-950" />
        </Big>
      ),
    },
    {
      title: 'QUEM TIVER MAIS, LEVA!',
      text: 'O maior número ganha as duas cartas. Empate: as cartas vão para o monte do meio.',
      art: (
        <Big color="#22c55e">
          <Trophy className="h-10 w-10 text-slate-950" />
        </Big>
      ),
    },
    {
      title: 'SUPER TRUNFO!',
      text: 'O Superman vence todas as cartas, menos as do grupo A (Lex, Darkseid e Adão Negro).',
      art: (
        <Big color="#f472b6">
          <Star className="h-10 w-10 fill-white text-white" />
        </Big>
      ),
    },
    {
      title: 'FIQUE COM TODAS!',
      text: 'Ganha quem pegar todas as cartas, ou tiver mais no fim das rodadas.',
      art: (
        <Big color="#a855f7">
          <Sparkles className="h-10 w-10 text-white" />
        </Big>
      ),
    },
  ],
  duel: [
    {
      title: 'DUAS CARTAS VÃO BRIGAR!',
      text: 'Cada carta é PEDRA, PAPEL ou TESOURA.',
      art: (
        <div className="flex items-center gap-3">
          <MiniCard type="pedra" />
          <span className="duel-title text-3xl text-amber-300">VS</span>
          <MiniCard type="tesoura" />
        </div>
      ),
    },
    {
      title: 'QUEM GANHA DE QUEM?',
      text: 'Pedra quebra tesoura. Tesoura corta papel. Papel embrulha pedra.',
      art: (
        <div className="flex flex-col gap-1.5">
          {(
            [
              ['pedra', 'QUEBRA', 'tesoura'],
              ['tesoura', 'CORTA', 'papel'],
              ['papel', 'EMBRULHA', 'pedra'],
            ] as const
          ).map(([a, verb, b]) => (
            <div key={a} className="flex items-center justify-center gap-2">
              <RpsIcon type={a} size={34} />
              <span className="duel-title w-24 text-center text-lg text-white">{verb}</span>
              <RpsIcon type={b} size={34} />
            </div>
          ))}
        </div>
      ),
    },
    {
      title: 'MESMO TIPO?',
      text: 'Se as duas forem iguais, ganha quem tem mais estrelas.',
      art: (
        <div className="flex items-center gap-3">
          <MiniCard type="papel" stars={4} glow />
          <span className="duel-title text-3xl text-amber-300">VS</span>
          <MiniCard type="papel" stars={2} />
        </div>
      ),
    },
    {
      title: 'TOQUE EM QUEM VAI GANHAR!',
      text: 'Acertou: ganha ouro. Errou: perde um coração.',
      art: (
        <div className="flex items-center gap-4">
          <Big>
            <Pointer className="h-10 w-10 text-slate-950" />
          </Big>
          <div className="flex flex-col items-center gap-1">
            <Heart className="h-9 w-9 fill-rose-500 text-rose-300" />
            <span className="text-xs font-bold text-slate-300">vidas</span>
          </div>
        </div>
      ),
    },
    {
      title: 'ENCONTROS ESPECIAIS!',
      text: 'Alguns personagens têm regras próprias, como Batman contra Coringa. Junte todos no álbum!',
      art: (
        <div className="flex items-center gap-4">
          <Big color="#f59e0b">
            <Sparkles className="h-10 w-10 text-slate-950" />
          </Big>
          <Big color="#a855f7">
            <Gem className="h-10 w-10 text-white" />
          </Big>
        </div>
      ),
    },
  ],
  tap_smash: [
    {
      title: 'TOQUE NOS INIMIGOS!',
      text: 'Toque na tela para atacar quem está chegando.',
      art: (
        <Big>
          <Pointer className="h-10 w-10 text-slate-950" />
        </Big>
      ),
    },
    {
      title: 'ARRASTE O DEDO!',
      text: 'Deslize para um golpe em linha que acerta vários.',
      art: (
        <Big color="#38bdf8">
          <MoveRight className="h-10 w-10 text-slate-950" />
        </Big>
      ),
    },
    {
      title: 'ESPECIAL!',
      text: 'Quando a barra encher, aperte o botão amarelo.',
      art: (
        <Big color="#facc15">
          <Zap className="h-10 w-10 text-slate-950" />
        </Big>
      ),
    },
  ],
  tower_defense: [
    {
      title: 'COLOQUE SEUS HERÓIS!',
      text: 'Arraste um herói de baixo para a grade. Ele ataca sozinho.',
      art: (
        <Big color="#3b82f6">
          <Grid3x3 className="h-10 w-10 text-white" />
        </Big>
      ),
    },
    {
      title: 'ESPECIAL DO HERÓI!',
      text: 'Toque num herói da grade quando ele brilhar.',
      art: (
        <Big>
          <Pointer className="h-10 w-10 text-slate-950" />
        </Big>
      ),
    },
    {
      title: 'PROTEJA A BASE!',
      text: 'Não deixe os inimigos chegarem embaixo.',
      art: (
        <Big color="#22c55e">
          <Heart className="h-10 w-10 fill-white text-white" />
        </Big>
      ),
    },
  ],
  bullet_heaven: [
    {
      title: 'ANDE COM O DEDO!',
      text: 'Arraste na tela para mover. Seu herói ataca sozinho.',
      art: (
        <Big color="#22c55e">
          <Gamepad2 className="h-10 w-10 text-slate-950" />
        </Big>
      ),
    },
    {
      title: 'PEGUE OS CRISTAIS!',
      text: 'Eles enchem a barra. Quando encher, escolha um poder novo.',
      art: (
        <Big color="#a855f7">
          <Gem className="h-10 w-10 text-white" />
        </Big>
      ),
    },
    {
      title: 'ESPECIAL!',
      text: 'Quando a barra encher, aperte o botão amarelo.',
      art: (
        <Big color="#facc15">
          <Zap className="h-10 w-10 text-slate-950" />
        </Big>
      ),
    },
  ],
  battle_push: [
    {
      title: 'CHAME SUA TROPA!',
      text: 'Toque nos heróis de baixo para mandá-los para a pista.',
      art: (
        <Big color="#f59e0b">
          <Users className="h-10 w-10 text-slate-950" />
        </Big>
      ),
    },
    {
      title: 'ATAQUE DO CÉU!',
      text: 'Segure o dedo na pista, mire e solte para o ataque orbital.',
      art: (
        <Big color="#ef4444">
          <Crosshair className="h-10 w-10 text-white" />
        </Big>
      ),
    },
    {
      title: 'EMPURRE ATÉ O FIM!',
      text: 'Derrube a base inimiga lá em cima.',
      art: (
        <Big>
          <Trophy className="h-10 w-10 text-slate-950" />
        </Big>
      ),
    },
  ],
  slingshot: [
    {
      title: 'PUXE O HERÓI!',
      text: 'Segure o herói e puxe para trás, como um estilingue.',
      art: (
        <Big color="#a855f7">
          <Hand className="h-10 w-10 text-white" />
        </Big>
      ),
    },
    {
      title: 'MIRE E SOLTE!',
      text: 'Solte o dedo: ele voa e derruba quem estiver no caminho.',
      art: (
        <Big color="#ef4444">
          <Target className="h-10 w-10 text-white" />
        </Big>
      ),
    },
    {
      title: 'FAÇA COMBOS!',
      text: 'Acerte vários de uma vez para ganhar mais pontos.',
      art: (
        <Big>
          <Star className="h-10 w-10 fill-slate-950 text-slate-950" />
        </Big>
      ),
    },
  ],
};

export const TUTORIAL_TITLE: Record<TutorialId, string> = {
  rescue: 'Resgate na Cidade',
  trunfo: 'Super Trunfo',
  duel: 'Duelo de Cartas',
  tap_smash: 'Arena Tap-Smash',
  tower_defense: 'Tower Defense',
  bullet_heaven: 'Bullet Heaven',
  battle_push: 'Batalha de Empurrão',
  slingshot: 'Brawler Estilingue',
};

export const TutorialOverlay: React.FC<{ id: TutorialId; onClose: () => void }> = ({ id, onClose }) => {
  const steps = STEPS[id];
  const [i, setI] = useState(0);
  const step = steps[i];
  const last = i === steps.length - 1;

  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs">
      <div className="arcade-box duel-bg w-full max-w-[340px] rounded-2xl p-4 text-center">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold tracking-wide text-cyan-300">COMO JOGAR · {TUTORIAL_TITLE[id].toUpperCase()}</span>
          <button type="button" onClick={onClose} className="text-xs font-bold text-slate-400 underline">
            Pular
          </button>
        </div>
        <div key={i} className="tut-step mt-3 flex min-h-[170px] flex-col items-center justify-center gap-3">
          {step.art}
        </div>
        <h2 className="duel-title mt-2 text-[28px] leading-tight text-amber-300">{step.title}</h2>
        <p className="mt-1 min-h-[40px] text-sm font-semibold text-slate-100">{step.text}</p>
        <div className="mt-3 flex justify-center gap-1.5">
          {steps.map((_, k) => (
            <span key={k} className={`h-2.5 w-2.5 rounded-full border-2 border-[#090d16] ${k === i ? 'bg-amber-400' : 'bg-slate-600'}`} />
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          {i > 0 && (
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                setI(i - 1);
              }}
              className="arcade-btn duel-title min-h-[50px] flex-1 rounded-xl bg-slate-700 text-xl text-white"
            >
              VOLTAR
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              if (last) onClose();
              else setI(i + 1);
            }}
            className="arcade-btn duel-title min-h-[50px] flex-[2] rounded-xl bg-emerald-500 text-2xl text-white"
          >
            {last ? (
              <span className="flex items-center justify-center gap-2">
                <Swords className="h-5 w-5" /> JOGAR!
              </span>
            ) : (
              'PRÓXIMO'
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
