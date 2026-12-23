// Quiet, locally synthesised fifths. Only allocate audio after a user gesture.
export class Ambience {
  private context = new AudioContext()
  private mix = this.context.createGain()
  private tones: OscillatorNode[] = []
  constructor() {
    this.mix.gain.value = 0
    this.mix.connect(this.context.destination)
    for (const hz of [110, 164.81, 220.12, 329.72]) {
      const voice = this.context.createOscillator()
      voice.frequency.value = hz
      voice.connect(this.mix)
      voice.start()
      this.tones.push(voice)
    }
  }
  async start() {
    await this.context.resume()
    this.level(false)
  }
  level(history: boolean) {
    const t = this.context.currentTime
    this.mix.gain.setTargetAtTime(history ? 0.009 : 0.014, t, 0.3)
    this.tones[2].frequency.setTargetAtTime(history ? 246.94 : 220.12, t, 0.42)
  }
  dispose() {
    const t = this.context.currentTime
    this.mix.gain.setTargetAtTime(0, t, 0.03)
    for (const osc of this.tones) osc.stop(t + 0.18)
    this.tones[0].onended = () => void this.context.close()
  }
}
