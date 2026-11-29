(() => {
  'use strict';
  class CameraAudio {
    constructor() {
      this.volume = .40;
      this.muted = false;
    }
    start() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!this.context) {
        const ctx = this.context = new Audio();
        this.output = ctx.createGain();
        this.output.gain.value = 0;
        this.output.connect(ctx.destination);
        this.noise = ctx.createBuffer(1, ctx.sampleRate*3, ctx.sampleRate);
        const samples = this.noise.getChannelData(0);
        let previous = 0;
        for (let i = 0; i < samples.length; i++) {
          previous += .48 * (Math.random() * 2 - 1 - previous);
          samples[i] = previous;
        }
        const air=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),level=ctx.createGain();
        air.buffer=this.noise;air.loop=true;
        filter.type='lowpass';filter.frequency.value=680;filter.Q.value=.25;
        level.gain.value=.017;
        air.connect(filter).connect(level).connect(this.output);air.start();
        this.motor = ctx.createBuffer(1, Math.ceil(ctx.sampleRate*.89), ctx.sampleRate);
        const motor=this.motor.getChannelData(0);
        let rotor=0;
        for(let i=0;i<motor.length;i++){
          const t=i/ctx.sampleRate,spin=Math.min(t/.055,1);
          rotor+=(83+20*spin+1.2*Math.sin(31*t))/ctx.sampleRate;
          const angle=rotor*2*Math.PI,tooth=(rotor*.29)%1;
          const mesh=Math.exp(-9*tooth)*Math.sin(15*tooth);
          const toothRing=Math.exp(-15*tooth)*Math.sin(89*tooth);
          motor[i]=.34*Math.sin(angle)+.19*Math.sin(2*angle)+.13*Math.sin(5*angle)+.30*mesh+.24*toothRing;
        }
      }
      this.muted = false;
      this.context.resume().catch(() => {});
      this.setVolume(this.volume);
    }
    setVolume(value) {
      this.volume = Math.max(0, Math.min(1, value));
      if (this.output) this.output.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.context.currentTime, .09);
    }
    mute() {
      this.muted = true;
      this.setVolume(this.volume);
    }
    envelope(source, filter, delay, duration, level, attack, offset) {
      const ctx = this.context, start = ctx.currentTime + delay, end = start + duration;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(.00001, start);
      gain.gain.linearRampToValueAtTime(level, start + attack);
      gain.gain.exponentialRampToValueAtTime(.00001, end);
      if (filter) source.connect(filter).connect(gain);
      else source.connect(gain);
      gain.connect(this.output);
      source.onended = () => { source.disconnect(); filter?.disconnect(); gain.disconnect(); };
      if (offset === undefined) source.start(start);
      else source.start(start, offset);
      source.stop(end);
    }
    resonance(from, to, duration, level, delay, attack) {
      const voice = this.context.createOscillator(), start = this.context.currentTime + delay;
      voice.type = 'sine';
      voice.frequency.setValueAtTime(from, start);
      voice.frequency.exponentialRampToValueAtTime(to, start + duration);
      this.envelope(voice, null, delay, duration, level, attack);
    }
    contact(frequency, duration, level, delay=0) {
      const ctx = this.context;
      const source = ctx.createBufferSource(), band = ctx.createBiquadFilter();
      source.buffer = this.noise;
      band.type = 'bandpass'; band.Q.value = 1.1;band.frequency.value=frequency;
      this.envelope(source, band, delay, duration, level, .0015, Math.random()*.10);
    }
    friction(from, to, duration, level, delay, attack) {
      const ctx=this.context,start=ctx.currentTime+delay;
      const source=ctx.createBufferSource(),band=ctx.createBiquadFilter();
      source.buffer=this.noise;band.type='bandpass';band.Q.value=.55;
      band.frequency.setValueAtTime(from,start);
      band.frequency.exponentialRampToValueAtTime(to,start+duration);
      this.envelope(source,band,delay,duration,level,attack,Math.random());
    }
    play(event) {
      if (!this.context || this.muted || this.context.state !== 'running') return;
      switch (event) {
        case 'raise': case 'equip':
          this.contact(1760,.019,.16);
          this.resonance(477,449,.025,.035,.005,.0015);
          break;
        case 'lower': case 'stow':
          this.contact(1190,.025,.14);
          this.resonance(306,288,.035,.032,.003,.002);
          break;
        case 'shutter':
          this.contact(2630,.025,.56);
          this.resonance(712,679,.033,.125,0,.001);
          this.resonance(184,169,.038,.065,.001,.002);
          this.contact(1460,.030,.41,.046);
          this.resonance(289,260,.063,.114,.047,.002);
          break;
        case 'print': {
          const motor=this.context.createBufferSource(),gain=this.context.createGain(),now=this.context.currentTime;
          motor.buffer=this.motor;motor.connect(gain).connect(this.output);
          this.contact(1090,.022,.16);
          gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.109,now+.035);
          gain.gain.setValueAtTime(.109,now+.79);gain.gain.linearRampToValueAtTime(0,now+.885);
          motor.onended=()=>{motor.disconnect();gain.disconnect();};motor.start();
          break;
        }
        case 'filmRelease':
          this.contact(1220,.027,.22);
          this.resonance(237,219,.045,.055,.004,.002);
          this.contact(680,.023,.09,.029);
          break;
        case 'place': case 'undo':
          this.contact(1510,.024,.17);
          this.resonance(389,365,.051,.04,.008,.002);
          break;
        case 'impact':
          this.resonance(99,53,.25,.089,0,.012);
          this.friction(510,250,.17,.14,0,.014);
          break;
        case 'lightwell':
          this.friction(420,735,1.35,.13,0,.24);
          this.resonance(139,135,1.7,.023,.08,.27);
          break;
      }
    }
  }
  window.CameraAudio = CameraAudio;
})();
