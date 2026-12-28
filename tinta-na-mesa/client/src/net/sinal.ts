import { el } from '../ui/kit';

/** Aviso pequeno com o atraso entre os celulares, para saber se o jogo ruim é culpa da conexão. */
export class Signal {
  readonly node = el('small', { class: 'signal', hidden: true });
  private at = 0;

  /** `latency` em segundos, só de ida; null fora de partida entre aparelhos. */
  show(latency: number | null) {
    this.node.hidden = latency === null || !Number.isFinite(latency) || latency <= 0;
    if (this.node.hidden || performance.now() - this.at < 1000) return;
    this.at = performance.now();
    const ms = Math.round(latency! * 1000);
    const [grade, text] = ms <= 100 ? ['boa', 'Conexão boa'] : ms <= 180 ? ['media', 'Conexão média'] : ['ruim', 'Conexão ruim'];
    this.node.dataset.grade = grade;
    this.node.textContent = `${text}, ${ms} ms`;
  }
}
