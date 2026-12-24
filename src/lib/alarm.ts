let context: AudioContext | undefined;

/** Trình duyệt chỉ cho phát tiếng sau một lần chạm, nên gọi hàm này ngay khi bấm giờ nghỉ. */
export function prepareAlarm() {
  if (typeof AudioContext === 'undefined') return;
  context ??= new AudioContext();
  if (context.state !== 'running') void context.resume().catch(() => {});
}

/** Rung (nếu máy hỗ trợ) và kêu ba tiếng ngắn. */
export function ring() {
  navigator.vibrate?.([200, 100, 200, 100, 200]);
  if (context?.state !== 'running') return;
  for (let i = 0; i < 3; i++) {
    const start = context.currentTime + i * 0.3;
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.frequency.value = 880;
    gain.gain.setValueAtTime(0.4, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
    tone.connect(gain).connect(context.destination);
    tone.start(start);
    tone.stop(start + 0.2);
  }
}
