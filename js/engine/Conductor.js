export class Conductor {
  constructor() {
    this.songPosition = 0;
    this.currentStep = 0;
    this.currentBeat = 0;
    this.onStep = null;
    this.onBeat = null;
    this.map([{ t: 0, bpm: 100 }]);
  }

  map(timeChanges) {
    let beatTime = 0;
    let previous = null;
    this.changes = timeChanges.map((change) => {
      const entry = { time: Math.max(0, change.t ?? 0), bpm: change.bpm, numerator: change.n ?? 4, denominator: change.d ?? 4, beat: 0 };
      if (previous) beatTime += (entry.time - previous.time) / (60000 / previous.bpm);
      entry.beat = beatTime;
      previous = entry;
      return entry;
    });
    this.change = this.changes[0];
    this.currentStep = 0;
    this.currentBeat = 0;
  }

  get bpm() {
    return this.change.bpm;
  }

  get beatLength() {
    return 60000 / this.change.bpm;
  }

  get stepLength() {
    return this.beatLength / 4;
  }

  update(position) {
    this.songPosition = position;
    let change = this.changes[0];
    for (const entry of this.changes) {
      if (position >= entry.time) change = entry;
    }
    this.change = change;
    const beat = change.beat + (position - change.time) / this.beatLength;
    const step = Math.floor(beat * 4 + 0.0001);
    if (step === this.currentStep) return;
    const first = step > this.currentStep && step - this.currentStep <= 16 ? this.currentStep + 1 : step;
    for (let index = first; index <= step; index++) {
      this.currentStep = index;
      const currentBeat = Math.floor(index / 4);
      const beatChanged = currentBeat !== this.currentBeat;
      this.currentBeat = currentBeat;
      this.onStep?.(index);
      if (beatChanged) this.onBeat?.(currentBeat);
    }
  }
}
