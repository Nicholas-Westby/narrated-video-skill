// A tiny piano: a page that moves and makes a sound, to practise recording on. `node app.ts`, then in another shell:
//   nv record http://localhost:4174 --size 960x540 --scale 2 click=Major wait=4300 click=Minor wait=4300 keys.mp4
import { createServer } from "node:http";

/** Runs in the page. */
function piano(): void {
  // one octave from middle C: the name, half steps above C, and for black keys after which white one they sit
  const notes: [name: string, step: number, after?: number][] = [["C", 0], ["D", 2], ["E", 4], ["F", 5], ["G", 7], ["A", 9], ["B", 11], ["C'", 12], ["C♯", 1, 1], ["E♭", 3, 2], ["F♯", 6, 4], ["A♭", 8, 5], ["B♭", 10, 6]];
  const keys = new Map<number, HTMLElement>();
  for (const [name, step, after] of notes) {
    const key = document.createElement("div");
    key.className = after ? "key black" : "key";
    key.textContent = name;
    key.id = `key-${name.toLowerCase().replace("♯", "s").replace("♭", "b").replace("'", "2")}`;
    if (after) key.style.left = `${(after / 8) * 100}%`;
    document.getElementById("keys")!.append(key);
    keys.set(step, key);
  }
  let sound: AudioContext | undefined;
  /** A string that is struck: a few overtones, the high ones gone first. */
  const strike = (sound: AudioContext, step: number, at: number, seconds: number) => {
    const out = sound.createGain();
    out.gain.setValueAtTime(0, at);
    out.gain.linearRampToValueAtTime(0.16, at + 0.006);
    out.gain.exponentialRampToValueAtTime(0.0008, at + seconds);
    out.connect(sound.destination);
    [1, 0.5, 0.28, 0.16, 0.08].forEach((loud, i) => {
      const [tone, gain] = [sound.createOscillator(), sound.createGain()];
      tone.frequency.value = 261.63 * 2 ** (step / 12) * (i + 1) * (1 + 0.0004 * i * i);
      gain.gain.setValueAtTime(loud, at);
      gain.gain.exponentialRampToValueAtTime(loud * 0.02 + 0.0001, at + seconds / (1 + i * 0.7));
      tone.connect(gain).connect(out);
      tone.start(at);
      tone.stop(at + seconds);
    });
    const light = (on: boolean, after: number) => setTimeout(() => keys.get(step)!.classList.toggle("on", on), (at - sound.currentTime + after) * 1000);
    light(true, 0);
    light(false, Math.min(seconds, 2) * 0.8);
  };
  /** The notes one by one, then all together. */
  const play = (button: HTMLElement, steps: number[]) => {
    sound ??= new AudioContext();
    for (const other of document.querySelectorAll("button")) other.setAttribute("aria-pressed", String(other === button));
    const now = sound.currentTime + 0.1;
    for (const [i, step] of steps.entries()) strike(sound, step, now + i * 0.6, 0.62);
    for (const step of steps) strike(sound, step, now + 2.1, 2.2);
  };
  for (const [id, steps] of Object.entries({ major: [0, 4, 7], minor: [0, 3, 7] })) {
    const button = document.getElementById(id)!;
    button.onclick = () => play(button, steps);
  }
}

const STYLE = `
body { margin: 0; height: 100vh; display: grid; grid-template-rows: auto 1fr; gap: 4vh; padding: 5vh 5vw; box-sizing: border-box; background: #1d2230; color: #f4f5f8; font: 600 28px/1.2 system-ui, sans-serif }
header { display: flex; gap: 20px; align-items: center }
h1 { font-size: 34px; margin: 0 auto 0 0 }
button { font: inherit; padding: 12px 30px; border: 0; border-radius: 12px; background: #3a4258; color: inherit; cursor: pointer }
button[aria-pressed=true] { background: #ffc83d; color: #1d2230 }
#keys { position: relative; display: flex; gap: 6px }
.key { flex: 1; border-radius: 0 0 14px 14px; background: #f7f7f5; color: #1d2230; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 18px; box-sizing: border-box }
.black { position: absolute; top: 0; width: 8%; height: 60%; margin-left: -4%; background: #0b0d13; color: #cfd4e2; border-radius: 0 0 10px 10px; font-size: 22px; padding-bottom: 12px }
.on { background: #ffc83d; color: #1d2230; transform: translateY(6px) }`;

const PAGE = `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Tiny piano</title><style>${STYLE}</style>
<header><h1>Tiny piano</h1><button id="major" aria-pressed="false">Major</button><button id="minor" aria-pressed="false">Minor</button></header>
<div id="keys"></div><script>(${piano})()</script></html>`;

const port = Number(process.env.PORT ?? 4174);
createServer((_, response) => void response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(PAGE)).listen(port, "127.0.0.1", () => console.log(`The piano is at http://localhost:${port}`));
