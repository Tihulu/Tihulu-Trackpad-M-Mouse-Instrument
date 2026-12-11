// SPDX-License-Identifier: AGPL-3.0-or-later
const EPS = 1e-6;
const validBars = (n,steps) => Number.isSafeInteger(n) && n > 0 && Number.isSafeInteger(n * steps);
const nextBar = (tick,steps) => Math.ceil((tick - EPS) / steps) * steps;

/** Capture player gestures, so a muted dry chord can still drive its original
 * bass, arpeggio and drum lanes on every repeat. Generated notes never enter the take. */
export class PerformanceLoop {
  constructor({transport, noteOn, noteOff, drum, release = () => {}}) {
    this.transport = transport;
    transport.performanceLoop = this;
    this.startNote = noteOn;
    this.endNote = noteOff;
    this.playDrum = drum;
    this.release = release;
    this.state = 'idle';
    this.bars = 4;
    this.take = null;
    this.live = new Map();
    this.writing = new Map();
    this.sounding = new Map();
    this.listeners = new Set();
    this.timer = null;
    this.bar = 0;
  }
  get barSteps() { return this.transport.barSteps ?? 16; }
  get signature() {
    const {numerator,denominator} = this.transport.meter ?? {numerator:4,denominator:4};
    return numerator + '/' + denominator;
  }
  // Regrouping a bar is safe. A different signature may otherwise truncate
  // or misalign recorded notes. Keep the original take available on return.
  get canPlay() { return Boolean(this.take && this.take.meter === this.signature); }
  meterChanged() { this._notify(); }
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _notify() { for (const listener of this.listeners) listener(); }
  _cancelTimer() {
    if (this.timer !== null) this.transport.clearTimer(this.timer);
    this.timer = null;
  }
  _silence() {
    for (const [owner, data] of this.sounding) this.endNote(owner, data);
    this.sounding.clear();
  }
  _schedule(tick) {
    this._cancelTimer();
    const delay = (tick - this.transport.positionTicks) * 15000 / this.transport.bpm;
    this.timer = this.transport.setTimer(() => {
      this.timer = null;
      this.refresh();
    }, Math.max(1, Math.ceil(delay - EPS)));
  }
  _open(key, data, position) {
    const span = {at:position, end:this.bars * this.barSteps, data};
    this.take.notes.push(span);
    this.writing.set(key, span);
  }
  _close(key, position) {
    const span = this.writing.get(key);
    if (!span) return;
    span.end = Math.max(span.at, Math.min(this.bars * this.barSteps, position));
    this.writing.delete(key);
  }
  noteOn(key, data) {
    if (this.state === 'armed' || this.state === 'recording') this._captureBoundary();
    this.live.set(key, data);
    if (this.state !== 'recording') return;
    const position = Math.max(0, this.transport.positionTicks - this.origin);
    this._close(key, position);
    this._open(key, data, position);
  }
  noteOff(key) {
    if (!this.live.has(key)) return;
    if (this.state === 'armed' || this.state === 'recording') this._captureBoundary();
    this.live.delete(key);
    if (this.state === 'recording') this._close(key, this.transport.positionTicks - this.origin);
  }
  drum(data) {
    if (this.state === 'armed' || this.state === 'recording') this._captureBoundary();
    if (this.state === 'recording') this.take.drums.push({at:Math.max(0,this.transport.positionTicks - this.origin),data});
  }
  _captureBoundary() {
    const now = this.transport.positionTicks;
    if ((this.state === 'armed' && now >= this.origin) ||
        (this.state === 'recording' && now >= this.origin + this.bars * this.barSteps)) this.refresh();
  }
  record(bars = this.bars) {
    if (!validBars(bars,this.barSteps) || !this.transport.running || this.state !== 'idle') return false;
    this.bars = bars;
    const aligned=this.transport.origin!==null;
    this.transport.keepLoopClock(true);
    this.origin = aligned ? nextBar(this.transport.positionTicks,this.barSteps) : 0;
    this.state = 'armed';
    this.bar = 0;
    this._notify();
    this.refresh();
    return true;
  }
  play() {
    if (!this.canPlay || !this.transport.running || this.state !== 'idle') return false;
    this.bars = this.take.bars;
    const aligned=this.transport.origin!==null;
    this.transport.keepLoopClock(true);
    this.origin = aligned ? nextBar(this.transport.positionTicks,this.barSteps) : 0;
    this.state = 'queued';
    this.bar = 0;
    this._notify();
    this.refresh();
    return true;
  }
  stop() {
    if (this.state === 'idle') return;
    if (this.state === 'recording') this._finish(this.transport.positionTicks - this.origin);
    this.state = 'idle';
    this._cancelTimer();
    this._silence();
    this.release();
    this.transport.keepLoopClock(false);
    this.bar = 0;
    this._notify();
  }
  clear() { this.stop(); this.take = null; this._notify(); }
  resetInputs() { this.live.clear(); }
  _finish(position) {
    for (const key of this.writing.keys()) this._close(key, position);
    const edges = this.take.edges = [];
    for (const [index, span] of this.take.notes.entries()) {
      if (span.end <= span.at || span.at >= this.bars * this.barSteps) continue;
      edges.push({at:span.at, type:'on', index, data:span.data});
      if (span.end < this.bars * this.barSteps) edges.push({at:span.end, type:'off', index});
    }
    for (const drum of this.take.drums) edges.push({...drum,type:'drum'});
    // A release at a retrigger's position must arrive first.
    edges.sort((a,b) => a.at-b.at || Number(b.type==='off')-Number(a.type==='off'));
    this.writing.clear();
  }
  _beginPlayback() {
    this.state = 'playing';
    this.cycle = -1;
    this.cursor = 0;
    this.bar = 0;
    this._notify();
  }
  refresh() {
    if (this.state === 'idle') return;
    const now = this.transport.positionTicks, length = this.bars * this.barSteps;
    if (now + EPS < this.origin) { this._schedule(this.origin); return; }
    if (this.state === 'armed') {
      this.take = {bars:this.bars, meter:this.signature, notes:[], drums:[], edges:[]};
      this.state = 'recording';
      for (const [key,data] of this.live) this._open(key,data,0);
    }
    if (this.state === 'recording' && now + EPS >= this.origin + length) {
      this._finish(length);
      this.origin += length;
      this._beginPlayback();
    } else if (this.state === 'queued') this._beginPlayback();
    const elapsed = Math.max(0,now - this.origin);
    const cycle = Math.floor((elapsed + EPS) / length);
    const within = Math.max(0,elapsed - cycle * length);
    const bar = 1 + Math.floor(within / this.barSteps);
    if (this.bar !== bar) { this.bar = bar; this._notify(); }
    if (this.state === 'recording') { this._schedule(this.origin + bar * this.barSteps); return; }
    if (cycle !== this.cycle) {
      this._silence();
      this.cycle = cycle; this.cursor = 0;
    }
    const edges = this.take.edges;
    // Reconcile only the new edits to the active gate set. A sleeping tab skips
    // expired notes and drum attacks rather than outputting a burst on wake.
    const changed = new Map();
    while (this.cursor < edges.length && edges[this.cursor].at <= within + EPS) {
      const edge = edges[this.cursor++];
      if (edge.type === 'drum') {
        if ((within - edge.at) * 15000 / this.transport.bpm <= 80) this.playDrum(edge.data);
      } else changed.set('loop:'+edge.index, edge);
    }
    for (const [owner,edge] of changed) {
      if (edge.type !== 'off' || !this.sounding.has(owner)) continue;
      const data = this.sounding.get(owner);
      this.sounding.delete(owner); this.endNote(owner,data);
    }
    for (const [owner,edge] of changed) if (edge.type === 'on') {
      this.sounding.set(owner,edge.data);
      this.transport.playAtTick(this.origin + cycle * length + edge.at, () => this.startNote(owner,edge.data));
    }
    const next = Math.min(bar * this.barSteps, edges[this.cursor]?.at ?? length);
    this._schedule(this.origin + cycle * length + next);
  }
}

const labels = {
  en:{bars:'Loop length (bars)', record:'Record loop', replace:'Record new loop', play:'Play loop', stop:'Stop loop', clear:'Clear loop',
    idle:'Ready to record', restore:'Return to the recorded meter to play', saved:'Loop ready', armed:'Recording starts on the next bar', queued:'Playback starts on the next bar', recording:'Recording', playing:'Playing', measure:'bar'},
  tr:{bars:'Loop uzunluğu (ölçü)', record:'Loop kaydet', replace:'Yeni loop kaydet', play:'Loop çal', stop:'Loop durdur', clear:'Loop sil',
    idle:'Kayda hazır', restore:'Çalmak için kayıt ölçüsüne dön', saved:'Loop hazır', armed:'Kayıt sonraki ölçüde başlayacak', queued:'Çalma sonraki ölçüde başlayacak', recording:'Kaydediliyor', playing:'Çalıyor', measure:'ölçü'},
};
export function mountPerformanceLoop(host, {loop,lang,start}) {
  const label = document.createElement('label'), title=document.createElement('span'), bars=document.createElement('input');
  bars.type='number'; bars.min='1'; bars.step='1'; bars.value=String(loop.bars); bars.dataset.loopBars='';
  label.append(title,bars);
  const actions=document.createElement('div'), status=document.createElement('output'), buttons={};
  actions.className='loop-actions'; status.dataset.loopState=''; status.setAttribute('aria-live','polite');
  let request=0, opening=false;
  for (const action of ['record','play','stop','clear']) {
    const button=document.createElement('button');
    button.type='button'; button.dataset.loopAction=action; actions.append(button); buttons[action]=button;
    button.addEventListener('click', async () => {
      if (action==='stop' || action==='clear') {
        request++;opening=false;loop[action]();render();return;
      }
      if (action==='record' && (!bars.reportValidity() || !validBars(bars.valueAsNumber,loop.barSteps))) return;
      const length=bars.valueAsNumber, token=++request;
      opening=true;render();
      try {
        if (await start() && request===token) {
          if (action==='record') loop.record(length); else loop.play();
        }
      } finally { if (token===request) {opening=false;render();} }
    });
  }
  host.replaceChildren(label,actions,status);
  function render() {
    const l=labels[lang()] ?? labels.en, state=loop.state, active=state!=='idle'||opening;
    title.textContent=l.bars; bars.disabled=active;
    buttons.record.textContent=loop.take?l.replace:l.record;
    buttons.play.textContent=l.play; buttons.stop.textContent=l.stop; buttons.clear.textContent=l.clear;
    buttons.record.disabled=active;buttons.play.disabled=active||!loop.canPlay;buttons.stop.disabled=!active;buttons.clear.disabled=active||!loop.take;
    status.textContent=state==='idle' ? loop.take
      ? (loop.canPlay ? l.saved : l.restore)+' · '+loop.take.bars+' × '+loop.take.meter
      : l.idle+' · '+loop.signature :
      ['recording','playing'].includes(state) ? l[state]+' · '+l.measure+' '+loop.bar+' / '+loop.bars : l[state];
    status.dataset.loopState=state;
  }
  const unsubscribe=loop.subscribe(render);
  render();
  return {render,destroy:unsubscribe};
}
