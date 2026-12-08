// Audio-Eingang: Mikrofon oder Demo-Aufnahme -> Chroma-Frames (alles bleibt auf dem Gerät)
import { ChromaExtractor } from './chroma.js';

export class AudioInput {
  constructor() { this.ctx = null; this.timer = null; this.onFrame = null; this.stream = null; this.src = null; }

  async _ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.chroma = new ChromaExtractor(this.ctx.sampleRate);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = this.chroma.n;
      this.analyser.smoothingTimeConstant = 0;
      this.buf = new Float32Array(this.analyser.fftSize);
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  // muss direkt aus einem Tipp/Klick heraus aufgerufen werden (iPad)
  async startMic() {
    await this._ensureCtx();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Dieser Browser erlaubt keinen Mikrofon-Zugriff (nur über https möglich).');
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    this.src = this.ctx.createMediaStreamSource(this.stream);
    this.src.connect(this.analyser);
    this._loop();
  }

  async prepare() { await this._ensureCtx(); }

  // Demo: synthetische Aufführung abspielen und gleichzeitig "mithören"
  startBuffer(audio, sr, onEnded) {
    const b = this.ctx.createBuffer(1, audio.length, sr);
    b.getChannelData(0).set(audio);
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    s.connect(this.analyser);
    s.connect(this.ctx.destination);
    s.onended = () => onEnded && onEnded();
    s.start();
    this.src = s;
    this.bufferStartTime = this.ctx.currentTime;
    this._loop();
  }

  bufferTime() { return this.ctx ? this.ctx.currentTime - this.bufferStartTime : 0; }

  _loop() {
    clearInterval(this.timer);
    let last = performance.now();
    this.timer = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.25, (now - last) / 1000); last = now;
      this.analyser.getFloatTimeDomainData(this.buf);
      const { chroma, rms } = this.chroma.compute(this.buf);
      this.level = rms;
      this.onFrame && this.onFrame(chroma, rms, dt);
    }, 50);
  }

  stop() {
    clearInterval(this.timer); this.timer = null;
    if (this.src) { try { this.src.onended = null; if (this.src.stop) this.src.stop(); } catch (e) { } try { this.src.disconnect(); } catch (e) { } this.src = null; }
    if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
  }

  // Probe: nur abspielen
  play(audio, sr) {
    return this._ensureCtx().then(() => {
      const b = this.ctx.createBuffer(1, audio.length, sr);
      b.getChannelData(0).set(audio);
      const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start();
      return s;
    });
  }
}
