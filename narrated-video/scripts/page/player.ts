// The browser side of the page that `nv page` makes. Types are stripped when the page is written, so what readers
// get is plain JavaScript. It never changes the transcript's text: selections and comments keep their places.
{
  const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  /** All that has a voice: one at a time. */
  const voices = [...document.querySelectorAll<HTMLMediaElement>(".nv video, .nv-voice")];
  const recall = (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const remember = (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
  };
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  /** Only pages opened from disk share one storage. */
  const here = location.protocol === "file:" ? location.pathname : "";
  let speed = Number(recall("nv-speed")) || 1;
  const setSpeed = (value: number) => {
    speed = value;
    for (const each of voices) each.playbackRate = each.defaultPlaybackRate = value;
    for (const button of document.querySelectorAll<HTMLElement>(".nv-speed button")) button.setAttribute("aria-pressed", String(Number(button.dataset.speed) === value));
    remember("nv-speed", String(value));
  };
  /** A slower or a faster one. */
  const other = (by: number) => {
    const all = [1, 1.25, 1.5, 1.75, 2, 2.5];
    setSpeed(all[Math.max(0, Math.min(all.length - 1, all.indexOf(speed) + by))]);
  };
  const quiet = (but: HTMLMediaElement) => {
    for (const each of voices) if (each !== but) each.pause();
  };
  /** What this viewer would rather not hear, in every film: "music", "laughs". */
  const unwanted = new Set(["music", "laughs"].filter((what) => recall(`nv-${what}`) === "off"));
  const chosen: (() => void)[] = [];
  for (const button of document.querySelectorAll<HTMLElement>(".nv-mixes button")) button.addEventListener("click", () => {
    const what = button.dataset.what!;
    if (!unwanted.delete(what)) unwanted.add(what);
    remember(`nv-${what}`, unwanted.has(what) ? "off" : "on");
    for (const choose of chosen) choose();
  });
  /** One range per word, over text that is on the page anyway. A word may begin in bold and end behind it. */
  const wordsIn = (texts: HTMLElement[]): Range[] => texts.flatMap((text) => {
    const walk = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
    const nodes: { node: Node; from: number }[] = [];
    let all = "";
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      // the name of a speaker is not spoken, nor are the numbers of the sources
      if (node.parentElement!.closest("b:not([data-read]), sup")) continue;
      nodes.push({ node, from: all.length });
      all += node.nodeValue;
    }
    const at = (place: number, end: boolean): [Node, number] => {
      const { node, from } = nodes.findLast(({ from }) => (end ? from < place : from <= place))!;
      return [node, place - from];
    };
    return [...all.matchAll(/[^ \n\t]+/g)].map(({ index, 0: word }) => {
      const range = document.createRange();
      range.setStart(...at(index, false));
      range.setEnd(...at(index + word.length, true));
      return range;
    });
  });
  const light = (word?: Range) => {
    if (typeof Highlight !== "function") return;
    if (word) CSS.highlights.set("nv-word", new Highlight(word));
    else CSS.highlights.delete("nv-word");
  };
  /** Code and commands, without the prompt and without what they print. */
  const copy = (button: HTMLElement, source: Element) => {
    const text = [...source.querySelectorAll("code")].map((code) => code.textContent).join("\n");
    const copied = () => {
      button.classList.add("nv-copied");
      setTimeout(() => button.classList.remove("nv-copied"), 1800);
    };
    // where a page may not write to the clipboard by itself, it can do what Ctrl+C does
    const byHand = () => {
      const field = document.createElement("textarea");
      field.value = text;
      field.style.cssText = "position:fixed;opacity:0";
      button.after(field);
      field.select();
      if (document.execCommand("copy")) copied();
      field.remove();
      button.focus();
    };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(copied, byHand);
    else byHand();
  };
  /** Whether the text stays beside or below the picture when a film fills the window. */
  let texts = recall("nv-text") !== "off";
  /** How each film of the page begins for those who come from the one before it. */
  const films: Record<string, (full: boolean) => void> = {};
  /** Plays a film from a moment that something else on the page tells about. */
  const from: Record<string, (t: number) => void> = {};

  for (const root of document.querySelectorAll<HTMLElement>(".nv")) {
    const one = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
    const video = one<HTMLVideoElement>("video");
    const big = one(".nv-big");
    const [box, bar, seek, time, grow, text, said, more] = [one(".nv-box"), one(".nv-bar"), one<HTMLInputElement>(".nv-seek"), one(".nv-time"), one(".nv-grow"), one(".nv-text"), one(".nv-said"), one<HTMLButtonElement>(".nv-all")];
    const [speeds, scenes] = [all(".nv-speed button"), all(".nv-said li")];
    const links = all("[data-from]").map((link) => ({ link, from: link.dataset.from!.split(",").map(Number), to: link.dataset.to!.split(",").map(Number) }));
    const steps = all(".nv-step").map((panel) => ({ panel, stop: Number(panel.dataset.stop), go: Number(panel.dataset.go), end: Number(panel.dataset.end) }));
    const length = Number(seek.max);
    const ratio = Number(root.style.getPropertyValue("--w")) / Number(root.style.getPropertyValue("--h"));

    const starts = JSON.parse(one("script[type='application/json']").textContent!) as number[];
    const words = wordsIn(all(".nv-said p"));

    // the text goes along with the voice, but never away from under somebody who is reading or selecting in it
    let busy = 0;
    const hold = (ms: number) => (busy = Math.max(busy, performance.now() + ms));
    let seen = -1;
    /** `anew`: the text has another width or height now, so no line stands where it did. */
    const along = (word: number, anew = false) => {
      if ((word === seen && !anew) || word < 0 || !words[word] || performance.now() < busy) return;
      seen = word;
      const [line, room] = [words[word].getBoundingClientRect(), said.getBoundingClientRect()];
      if (!anew && line.top >= room.top && line.bottom <= room.bottom - 18) return;
      // the scene from its beginning, or in a long one the line before this one; never half a line
      const item = words[word].startContainer.parentElement!.closest("li")!;
      const [pitch, scene] = [parseFloat(getComputedStyle(said).lineHeight), item.getBoundingClientRect()];
      // in the filled window, together with the last line of the scene before, if that is one of the same height
      const before = box.classList.contains("nv-full") && item.previousElementSibling?.lastElementChild?.lastElementChild?.localName === "p" ? pitch + 3 : 0;
      const top = line.bottom - scene.top + before < room.height - 18 ? scene.top - before : line.top - (pitch - line.height) / 2 - pitch;
      said.scrollBy({ top: Math.round(top - room.top), behavior: anew || calm.matches || video.paused ? "auto" : "smooth" });
    };

    /** The film without its music or its laughs: its own sound is off then, and that of a file goes along with the picture. Two decks take turns:
     *  what was heard goes on until another file is just where the film is, so that nobody misses a word. */
    const decks = [...root.querySelectorAll<HTMLAudioElement>(".nv-apart")].flatMap((deck) => [deck, deck.cloneNode() as HTMLAudioElement]);
    const files = JSON.parse(root.querySelector<HTMLElement>(".nv-mixes")?.dataset.files ?? "{}") as Record<string, string>;
    /** Which file is wanted, who plays what is heard if that is not the film itself, and who is on the way. */
    let tune = "";
    let [heard, next]: (HTMLAudioElement | undefined)[] = [];
    /** How a file is brought back into step, and since when it has not been heard. */
    let [nudge, astray] = [0, 0];
    /** Where the one on the way has begun, how often it has jumped, and how long a jump takes here. */
    let [began, leaps, lead] = [0, 0, 0.06];
    /** Lets a player play on unheard, or be heard. One that is muted has no sound device, and its clock jumps when it gets one: so it is turned down
     *  until nobody can hear it. On some phones only their owner can do that; there it is muted. */
    const hush = (one: HTMLMediaElement, on: boolean) => {
      one.volume = on ? 0.0001 : 1;
      one.muted = on && one.volume > 0.5;
    };
    const lateOf = (deck: HTMLAudioElement) => video.currentTime - deck.currentTime;
    const plays = (deck: HTMLAudioElement) => !deck.paused && !deck.seeking && deck.readyState > 2;
    const begin = () => [heard, next].forEach((deck) => deck?.play().catch(() => {}));
    const inStep = () => {
      const rate = video.playbackRate;
      if (next) next.playbackRate = rate;
      // it is always late at first, and before it has played for a moment it does not know by how much
      if (next && plays(next) && next.currentTime - began > 0.12 * rate) {
        const late = lateOf(next) / rate;
        if (Math.abs(late) > 0.02 && leaps < 3) {
          if (leaps++) lead = Math.max(0, Math.min(0.4, lead + late));
          began = next.currentTime = video.currentTime + lead * rate;
        } else {
          hush(video, true);
          hush(next, false);
          heard?.pause();
          [heard, next, nudge, astray] = [next, undefined, 0, 0];
        }
      }
      if (!heard) return;
      const late = lateOf(heard);
      if (plays(heard) && Math.abs(late) < 0.3) {
        hush(video, true);
        astray = 0;
        // a little faster or slower for a moment: a jump could be heard, and this cannot
        if (Math.abs(late) > 0.05) nudge = Math.sign(late);
        else if (Math.abs(late) < 0.012 || Math.sign(late) !== nudge) nudge = 0;
        const pace = rate * (1 + 0.04 * nudge);
        if (heard.playbackRate !== pace) heard.playbackRate = pace;
        return;
      }
      if (plays(heard)) heard.currentTime = video.currentTime + lead * rate;
      // rather with all of its sound than without any
      astray ||= performance.now();
      if (performance.now() - astray > 900) hush(video, false);
    };
    const choose = () => {
      const buttons = all(".nv-mixes button");
      for (const button of buttons) button.setAttribute("aria-pressed", String(!unwanted.has(button.dataset.what!)));
      const file = files[buttons.map((button) => button.dataset.what!).filter((what) => unwanted.has(what)).join(" ")] ?? "";
      if (!decks.length || file === tune) return;
      tune = file;
      next?.pause();
      next = undefined;
      if (!tune) {
        hush(video, false);
        heard?.pause();
        heard = undefined;
        return;
      }
      const deck = decks.find((one) => one !== heard)!;
      // it is fetched when it is needed, and its beginning before that, so that the film can begin with it
      deck.preload = "metadata";
      deck.src = tune;
      began = deck.currentTime = video.currentTime;
      hush(deck, !video.paused);
      if (video.paused) return void (heard = deck);
      [next, leaps] = [deck, 0];
      begin();
    };
    if (decks.length) {
      decks[0].after(decks[1]);
      chosen.push(choose);
      choose();
      for (const event of ["pause", "waiting", "ended"]) video.addEventListener(event, () => decks.forEach((deck) => deck.pause()));
      video.addEventListener("playing", begin);
      // one whose file has not come yet begins there, too
      video.addEventListener("seeking", () => [heard, next].forEach((deck) => deck && (began = deck.currentTime = video.currentTime)));
    }

    /** The step at which the film waits, for those who do it at the same time. */
    let doing: (typeof steps)[number] | undefined;
    let last = 0;
    /** Whether the film stands where this viewer left it on an earlier visit, and has not been touched since. */
    let resumed = false;
    const go = (t: number) => {
      resumed = false;
      video.currentTime = last = t;
    };
    const was = document.createElement("canvas");
    was.className = "nv-was";
    was.hidden = true;
    video.after(was);
    /** To another place of the film: the picture stays until the one there has come, and dissolves into it. */
    const cross = (t: number) => {
      const g = was.getContext("2d")!;
      if (video.readyState > 1 && !calm.matches) {
        [was.width, was.height] = [video.videoWidth, video.videoHeight];
        for (const picture of [video, ...root.querySelectorAll<HTMLCanvasElement>(".nv-near:not([hidden])")]) g.drawImage(picture, 0, 0);
        was.hidden = false;
        const away = () => (was.hidden = true);
        video.addEventListener("seeked", () => was.animate({ opacity: [1, 0] }, 350).finished.then(away, away), { once: true });
      }
      go(t);
    };
    /** Whether the film stops after each step until the viewer has done it, too. */
    let waits = false;
    const wait = (step: (typeof steps)[number]) => {
      doing = step;
      step.panel.hidden = false;
      video.pause();
      lay();
    };
    const done = () => {
      if (doing) doing.panel.hidden = true;
      doing = undefined;
      lay();
    };

    /** A sheet over the film, on which one part of it is as large as all that is above the captions. */
    const lens = (floor: number) => {
      const sheet = document.createElement("canvas");
      sheet.className = "nv-near";
      sheet.hidden = true;
      video.after(sheet);
      const g = sheet.getContext("2d")!;
      return ([x, y, wide, high]: number[] = [], ground = "#000") => {
        sheet.hidden = !wide || video.readyState < 2;
        if (sheet.hidden) return;
        const [w, h] = [video.videoWidth, video.videoHeight];
        if (sheet.width !== w) [sheet.width, sheet.height] = [w, Math.round(h * floor)];
        const k = Math.min(1 / wide, floor / high);
        g.fillStyle = ground;
        g.fillRect(0, 0, w, h);
        g.drawImage(video, x * w, y * h, wide * w, high * h, ((1 - wide * k) / 2) * w, ((floor - high * k) / 2) * h, wide * k * w, high * k * h);
      };
    };
    const ease = (x: number) => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, x)))) / 2;
    /** Between two boxes. */
    const mix = (a: number[], b: number[], k: number) => a.map((x, i) => x + (b[i] - x) * k);

    /** The same moment, seen another way. Neither the time nor the sound notices when somebody changes their mind. */
    const switches = all(".nv-views").map((panel) => {
      const [from, to, floor] = [Number(panel.dataset.from), Number(panel.dataset.to), Number(panel.dataset.floor)];
      const boxes = JSON.parse(panel.dataset.views!) as [ground: string, track: number[][]][];
      const buttons = [...panel.querySelectorAll("[aria-pressed]")];
      const draw = lens(floor);
      const whole = [0, 0, 1, floor];
      let pick = -1;
      let ground = "#000";
      /** What was seen when somebody chose, and when that was. */
      let [before, since] = [whole, -Infinity];
      let shown = whole;
      const inside = (t: number) => t >= from - 0.05 && t < to;
      const where = (t: number) => {
        if (pick < 0) return whole;
        const track = boxes[pick][1];
        const at = Math.max(0, track.findLastIndex(([start]) => start <= t));
        const [a, b] = [track[at], track[at + 1] ?? track[at]];
        return mix(a, b, a === b ? 0 : Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])))).slice(1);
      };
      const turn = (i: number) => {
        if (i === pick) return;
        [before, since, pick] = [shown, calm.matches ? -Infinity : performance.now(), i];
        if (i >= 0) [ground] = boxes[i];
        buttons.forEach((button, n) => button.setAttribute("aria-pressed", String(n === i + 1)));
      };
      const show = (t: number) => {
        if (!inside(t)) {
          if (pick >= 0) turn(-1);
          since = -Infinity;
        } else if (!video.paused && pick >= 0 && t > to - 0.4 * video.playbackRate) turn(-1);
        const near = ease((performance.now() - since) / 380);
        shown = near < 1 ? mix(before, where(t), near) : where(t);
        draw(pick < 0 && near >= 1 ? undefined : shown, ground);
        return near < 1;
      };
      /** Also while the film stands still. */
      const settle = () => {
        if (show(video.currentTime) && video.paused) requestAnimationFrame(settle);
      };
      const begin = () => {
        jump(from + (from > 0.1 ? 0.7 : 0));
        play(true);
      };
      panel.querySelector(".nv-soon")!.addEventListener("click", begin);
      buttons.forEach((button, n) => button.addEventListener("click", () => {
        const t = video.currentTime;
        if (!inside(t) || t > to - 0.5) {
          if (!n) return;
          begin();
        }
        turn(n - 1);
        settle();
      }));
      return { panel, from, to, show, inside, next: () => turn(pick + 1 < boxes.length ? pick + 1 : -1), settle };
    });
    let reached = 0;
    /** One switch at a time: that of the moment, or else the last one. It leads to its scene from everywhere, but what there is to be seen is
     *  not told before the film has come to it. */
    const offer = (t: number) => {
      reached = Math.max(reached, t);
      const come = switches.filter(({ from }) => from <= reached + 0.05);
      const now = come.find(({ to }) => t < to) ?? come.at(-1) ?? switches[0];
      for (const one of switches) {
        one.panel.hidden = one !== now;
        one.panel.classList.toggle("nv-not-yet", !come.length);
        one.panel.classList.toggle("nv-open-now", one.inside(t));
        one.show(t);
      }
    };

    /** What can be turned: every stop is a moment of the film. The place where the viewer left it is kept until they go back. */
    let left: { t: number; on: boolean } | undefined;
    const dials = all(".nv-dial").map((panel) => {
      const [turn, output, back] = [panel.querySelector<HTMLInputElement>("input")!, panel.querySelector("output")!, panel.querySelector<HTMLButtonElement>(".nv-back")!];
      const stops = JSON.parse(panel.dataset.stops!) as [t: number, says: string][];
      const goal = panel.dataset.goal ? Number(panel.dataset.goal) : NaN;
      const at = (i: number) => {
        turn.value = String(i);
        output.dataset.says = stops[i][1];
        turn.setAttribute("aria-valuetext", stops[i][1]);
        turn.style.setProperty("--p", `${(i / (stops.length - 1)) * 100}%`);
      };
      at(0);
      turn.addEventListener("input", () => {
        const i = Number(turn.value);
        left ??= { t: video.currentTime, on: !video.paused };
        for (const other of dials) other.back.disabled = false;
        for (const other of dials) other.back.title = `${clock(left.t)}`;
        if (doing) done();
        video.pause();
        hold(60_000);
        go(stops[i][0]);
        at(i);
        if (Math.abs(i - goal) <= Number(panel.dataset.near)) panel.classList.add("nv-found");
      });
      back.addEventListener("click", () => {
        const { t, on } = left!;
        left = undefined;
        for (const other of dials) other.back.disabled = true;
        jump(t);
        play(on);
      });
      return { panel, turn, back, stops, at };
    });

    /** Where this viewer was when they followed a slip to an answer that comes later, and when that answer is over. The way back stays until they take
     *  it, or have clearly gone on from there. */
    let came: { t: number; to: number; over: number } | undefined;
    const way = root.querySelector<HTMLElement>(".nv-return");
    const settled = () => {
      came = undefined;
      if (way) way.hidden = true;
    };
    const back = () => {
      const { t } = came!;
      settled();
      // the last words before they left, once more
      cross(Math.max(0, t - 2));
      play(true);
    };
    for (const button of all(".nv-slip, .nv-later button")) button.addEventListener("click", () => {
      const [t, to] = [left?.t ?? video.currentTime, Number(button.dataset.go)];
      if (doing) done();
      if (way && !came && t > 1 && !video.ended) {
        came = { t, to, over: scenes.map((scene) => Number(scene.querySelector("button")!.dataset.t)).find((start) => start > to + 0.5) ?? length };
        way.querySelector(".nv-home")!.textContent = `Back to ${clock(t)}`;
        way.hidden = false;
      }
      // the slip is gone in a moment, and keys still belong to the film
      if (document.activeElement === button) one(".nv-play").focus({ preventScroll: true });
      cross(to);
      play(true);
    });
    way?.querySelector(".nv-home")!.addEventListener("click", back);
    way?.querySelector(".nv-stay")!.addEventListener("click", settled);

    /** Where this viewer is in the film, and whether they have seen it to its end. By name alone, so that both outlast an update of
     *  the page: only a film that is another one now has not been seen. */
    const visit = `nv-at-${here}${root.id}`;
    const changed = Number(root.dataset.changed) || 1;
    const [at, flag = ""] = (recall(visit) ?? "").split(" ");
    const before = Number(flag.split("@")[1]) || 1;
    let [place, watched] = [Number(at) || 0, flag.startsWith("watched") && before >= changed];
    const mark = one(".nv-watched");
    mark.classList.toggle("nv-another", flag.startsWith("watched") && !watched);
    const entry = document.querySelector<HTMLElement>(`.index li:has(a[href="#${root.id}"]) span`);
    /** Marks the film, here and in the list of the page. The style sheet writes the words there. */
    const tell = () => {
      mark.setAttribute("aria-pressed", String(watched));
      if (!entry) return;
      entry.dataset.mark = watched ? "watched" : place ? `${clock(length - place)} left` : "";
      const seen = document.querySelectorAll('.index [data-mark="watched"]').length;
      document.querySelector<HTMLElement>(".index summary")!.dataset.mark = seen ? `${seen} watched` : "";
    };
    const save = () => {
      remember(visit, `${place} ${watched ? `watched@${changed}` : mark.classList.contains("nv-another") ? flag : ""}`);
      tell();
    };
    const finish = (on = true) => {
      watched = on;
      mark.classList.remove("nv-another");
      save();
    };
    /** The end is no place to come back to, nor are the first seconds. */
    const worth = (t: number) => (t < 3 || t > length * 0.95 ? 0 : t);
    const keep = () => {
      if (resumed) return;
      // before a step that is still to be done; and not where a dial or a slip has led
      const now = worth(left?.t ?? came?.t ?? (doing ? doing.stop - 0.5 : video.currentTime));
      if (Math.abs(now - place) < (video.paused || !now ? 0.1 : 2)) return;
      place = Math.round(now * 10) / 10;
      save();
    };

    const show = () => {
      const t = video.currentTime;
      if (came && !video.seeking && (t > came.over + 30 || (came.to > came.t ? t < came.t + 0.5 : t < came.to - 3 || t > came.t))) settled();
      way?.classList.toggle("nv-told", Boolean(came && t > came.over - 0.3));
      keep();
      // a dial goes along with the film
      if (!video.paused) for (const { turn, stops, at } of dials) {
        const i = t < stops[0][0] - 1 || t > stops.at(-1)![0] + 1 ? -1 : Math.max(0, stops.findLastIndex(([stop]) => stop <= t + 0.02));
        if (i >= 0 && String(i) !== turn.value) at(i);
      }
      if (switches.length) offer(t);
      if (doing && (t < doing.stop - 0.4 || t >= doing.end - 0.3)) done();
      seek.value = String(t);
      seek.style.setProperty("--p", `${(t / length) * 100}%`);
      time.textContent = `${clock(t)} / ${clock(length)}`;
      root.classList.toggle("nv-playing", !video.paused);
      root.classList.toggle("nv-idle", video.paused && (t < 0.05 || video.ended || resumed));
      root.classList.toggle("nv-resumed", resumed);
      root.classList.toggle("nv-ended", video.ended);
      big.setAttribute("aria-label", video.ended ? "Play again" : resumed ? `Go on from ${clock(t)}` : "Play");
      for (const { link, from, to } of links) link.classList.toggle("nv-on", t > 0.05 && from.some((start, i) => t >= start && t < to[i]));
      const scene = scenes.findLastIndex((x) => Number(x.querySelector("button")!.dataset.t) <= t + 0.01);
      scenes.forEach((x, i) => x.classList.toggle("nv-now", i === scene && t > 0.05));
      if (words.length !== starts.length) return;
      const word = t > 0.05 && !video.ended ? starts.findLastIndex((start) => start <= t + 0.04) : -1;
      along(word);
      // while something else on the page is heard, its words are lit up
      if (!video.paused || !voices.some((each) => !each.paused)) light(words[word]);
    };
    /** Whether the film has just come past this moment by itself. */
    const passed = (t: number) => last < t && video.currentTime >= t && video.currentTime < t + 3;
    const step = () => {
      if (video.paused || video.seeking) return;
      const due = waits ? steps.find(({ stop }) => passed(stop)) : undefined;
      if (!watched && !came && passed(length * 0.95)) finish();
      last = video.currentTime;
      if (due) {
        // in a tab that nobody looks at, this comes late
        if (last > due.stop + 0.3) go(due.stop);
        wait(due);
      }
    };
    const follow = () => {
      step();
      show();
      inStep();
      if (!video.paused) requestAnimationFrame(follow);
    };
    const play = (on = video.paused) => {
      if (on && doing) {
        // whoever has done it need not wait for the rest of the silence
        const { go } = doing;
        done();
        if (go) cross(go);
      }
      if (!on) return video.pause();
      // both here, where somebody has just clicked: a browser plays nothing else
      if (heard) {
        hush(video, true);
        astray = performance.now();
      }
      begin();
      video.play().catch(() => {});
    };
    const jump = (t: number) => {
      busy = 0;
      go(Math.max(0, Math.min(length - 0.05, t)));
      show();
    };

    /** Puts the text beside the picture where that leaves the picture larger than text below it. */
    const lay = () => {
      const full = box.classList.contains("nv-full");
      const [w, h] = [box.clientWidth, box.clientHeight];
      // a step that needs more than one row covers nothing: the picture keeps its size, and the text below it gives way
      bar.style.minHeight = "";
      const low = bar.offsetHeight;
      if (doing) bar.style.minHeight = `${doing.panel.offsetHeight}px`;
      const bare = box.classList.contains("nv-bare");
      const beside = full ? !bare && w - 320 > (h - low - 104) * ratio : ratio < 1 && w >= 700;
      box.classList.toggle("nv-side", beside);
      box.style.setProperty("--bar", `${full && (beside || bare) ? bar.offsetHeight : low}px`);
      box.classList.toggle("nv-slim", bar.clientWidth <= 560);
      more.hidden = !box.classList.contains("nv-open") && said.scrollHeight <= said.clientHeight + 2;
      // scrolled to its end, the text begins with a whole line, too
      said.style.paddingBottom = "";
      const [rest, pitch, zero] = [said.scrollHeight - said.clientHeight, parseFloat(getComputedStyle(said).lineHeight), said.getBoundingClientRect().top - said.scrollTop];
      let next = 0;
      for (let i = words.length - 1; rest > 2 && i >= 0; i--) {
        const { top, height } = words[i].getBoundingClientRect();
        const line = top - (pitch - height) / 2 - zero;
        if (line < rest) break;
        next = line;
      }
      if (next) said.style.paddingBottom = `${parseFloat(getComputedStyle(said).paddingBottom) + next - rest}px`;
      seen = -1;
    };
    const observer = new ResizeObserver(() => requestAnimationFrame(lay));
    observer.observe(box);
    observer.observe(bar);
    // the same text has other lines in the font that comes later
    document.fonts.addEventListener("loadingdone", lay);
    /** Fills the window (the page's own area), not the screen, so nothing asks for permission and tabs stay in reach. */
    const fill = (on = !box.classList.contains("nv-full")) => {
      box.classList.toggle("nv-full", on);
      if (on && texts === box.classList.contains("nv-bare")) withText(texts);
      document.documentElement.classList.toggle("nv-filled", on);
      grow.setAttribute("aria-label", on ? "Back to the page" : "Fill the window");
      grow.title = grow.getAttribute("aria-label")!;
      lay();
      requestAnimationFrame(() => {
        show();
        if (video.currentTime > 0.05) along(starts.findLastIndex((start) => start <= video.currentTime + 0.04), true);
      });
    };
    const withText = (on: boolean) => {
      texts = on;
      box.classList.toggle("nv-bare", !on);
      text.setAttribute("aria-pressed", String(on));
      remember("nv-text", on ? "on" : "off");
      lay();
    };

    /** Brings the text into view with the picture, without moving the top of the picture out of it. */
    const together = () => {
      const below = said.getBoundingClientRect().bottom + 8 - innerHeight;
      if (below <= 0) return;
      // a line above the picture stays whole, or goes
      const cut = [...root.children].slice(0, [...root.children].indexOf(box)).map((line) => line.getBoundingClientRect()).find(({ top, bottom }) => below > top + 4 && below < bottom);
      const move = Math.min(cut?.bottom ?? below, one(".nv-view").getBoundingClientRect().top);
      if (move > 0) scrollBy({ top: move, behavior: calm.matches ? "auto" : "smooth" });
    };

    video.addEventListener("play", () => {
      resumed = false;
      quiet(video);
      busy = 0;
      together();
      follow();
    });
    for (const event of ["pause", "seeked", "ended", "loadedmetadata"]) video.addEventListener(event, show);
    video.addEventListener("ended", () => finish());
    mark.addEventListener("click", () => finish(!watched));
    one(".nv-over").addEventListener("click", () => {
      jump(0);
      play(true);
    });
    video.addEventListener("seeking", () => (last = video.currentTime));
    video.addEventListener("timeupdate", step);
    for (const { panel } of steps) panel.querySelector(".nv-on-with-it")!.addEventListener("click", () => play(true));
    const byStep = (on: boolean) => {
      waits = on;
      one(".nv-steps").setAttribute("aria-pressed", String(on));
    };
    for (const button of all(".nv-steps")) button.addEventListener("click", () => byStep(!waits));
    for (const button of all(".nv-waits")) button.addEventListener("click", () => {
      byStep(true);
      play(true);
    });
    for (const button of all(".nv-again")) button.addEventListener("click", () => {
      done();
      jump(Number(button.dataset.t));
      play(true);
    });
    const listings = all(".nv-code");
    for (const button of all(".nv-copy")) button.addEventListener("click", () => copy(button, button.dataset.listing ? listings[Number(button.dataset.listing)] : button.closest(".nv-code")!));
    video.addEventListener("click", () => play());
    one(".nv-play").addEventListener("click", () => play());
    big.addEventListener("click", () => {
      // whoever has scrolled as far as this button may have pushed the top of the picture out of view
      const { top } = one(".nv-view").getBoundingClientRect();
      if (top < 0) scrollBy({ top: top - 12, behavior: calm.matches ? "auto" : "smooth" });
      play(true);
    });
    films[root.id] = (full) => {
      if (full) fill(true);
      // also behind the filled window: whoever leaves it is where this film is
      root.scrollIntoView({ block: "start", behavior: full || calm.matches ? "auto" : "smooth" });
      if (!resumed) jump(0);
      // what has to be at hand comes first
      if (root.querySelector(".nv-before")) big.focus({ preventScroll: true });
      else play(true);
    };
    from[root.id] = (t) => {
      jump(t);
      play(true);
      one(".nv-view").scrollIntoView({ block: "nearest", behavior: calm.matches ? "auto" : "smooth" });
    };
    for (const next of root.querySelectorAll<HTMLAnchorElement>(".nv-next")) next.addEventListener("click", (event) => {
      event.preventDefault();
      const full = box.classList.contains("nv-full");
      if (full) fill(false);
      films[next.hash.slice(1)](full);
    });
    grow.addEventListener("click", () => fill());
    text.addEventListener("click", () => withText(box.classList.contains("nv-bare")));
    more.addEventListener("click", () => {
      const open = box.classList.toggle("nv-open");
      more.setAttribute("aria-expanded", String(open));
      more.textContent = open ? "Show less" : "Show all of the text";
      lay();
    });
    seek.addEventListener("input", () => jump(Number(seek.value)));
    for (const button of speeds) button.addEventListener("click", () => setSpeed(Number(button.dataset.speed)));
    for (const button of all(".nv-said button[data-t]")) button.addEventListener("click", () => from[root.id](Number(button.dataset.t)));
    // whoever selects words wants to copy or comment on them, and not to be talked to meanwhile
    document.addEventListener("selectionchange", () => {
      const chosen = getSelection();
      if (!chosen || chosen.isCollapsed || !said.contains(chosen.anchorNode)) return;
      hold(3000);
      video.pause();
    });
    said.addEventListener("pointerdown", () => hold(60_000));
    addEventListener("pointerup", () => (busy = Math.min(busy, performance.now() + 2500)));
    said.addEventListener("pointermove", () => hold(1500));
    for (const event of ["wheel", "touchmove"]) said.addEventListener(event, () => hold(5000), { passive: true });
    for (const link of root.querySelectorAll<HTMLAnchorElement>("a:not(.nv-next)")) {
      // somebody who follows a link comes back to the same moment
      link.addEventListener("click", () => {
        video.pause();
        // what it leads to on this page would be behind the filled window
        if (link.hash && box.classList.contains("nv-full") && link.getAttribute("href")!.startsWith("#")) fill(false);
      });
      if (location.protocol === "file:" && !link.getAttribute("href")!.startsWith("#")) link.target = "_blank";
    }
    root.addEventListener("keydown", (event) => {
      const target = event.target as HTMLElement;
      if (event.ctrlKey || event.metaKey || event.altKey || (target.closest(".nv-dial") && target.matches("input") && event.key.startsWith("Arrow"))) return;
      if (event.key === " " && target.matches("button, a")) return;
      const actions: Record<string, () => void> = {
        " ": () => play(), k: () => play(), f: () => fill(),
        ArrowLeft: () => jump(video.currentTime - 5), ArrowRight: () => jump(video.currentTime + 5),
        v: () => {
          const now = switches.find(({ inside }) => inside(video.currentTime));
          now?.next();
          now?.settle();
        },
        "<": () => other(-1), ">": () => other(1),
        b: () => came && back(),
      };
      if (!Object.hasOwn(actions, event.key)) return;
      event.preventDefault();
      actions[event.key]();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && box.classList.contains("nv-full")) fill(false);
    });
    withText(texts);
    tell();
    if (worth(place)) {
      go(place);
      resumed = true;
    }
    show();
  }
  for (const button of document.querySelectorAll<HTMLElement>(".nv-at[data-t]")) button.addEventListener("click", () => from[button.dataset.film!](Number(button.dataset.t)));

  // sections that can be heard: each plays its own stretch of one recording, with the controls of a film
  const voice = document.querySelector<HTMLAudioElement>(".nv-voice");
  /** The section that the recording stands in, and how to leave it. */
  let reading: { root: HTMLElement; leave(): void } | undefined;
  for (const root of voice ? document.querySelectorAll<HTMLElement>(".nv-part[data-from]") : []) {
    const one = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    const [listen, bar, button, seek, time] = [one(".nv-listen"), one(".nv-bar"), one(".nv-play"), one<HTMLInputElement>(".nv-seek"), one(".nv-time")];
    const [begin, end] = [Number(root.dataset.from), Number(root.dataset.to)];
    const length = end - begin;
    const starts = JSON.parse(one("script[type='application/json']").textContent!) as number[];
    const words = wordsIn([...root.querySelectorAll<HTMLElement>("[data-read]")]);
    /** Where this section is while another one is heard. */
    let place = 0;
    const mine = () => reading?.root === root;
    const now = () => (mine() ? Math.max(0, Math.min(length, voice!.currentTime - begin)) : place);
    const playing = () => mine() && !voice!.paused;
    const go = (t: number) => {
      place = Math.max(0, Math.min(length, t));
      if (!mine()) return;
      voice!.currentTime = begin + place;
      // before anything of it is there, some players forget where to begin
      if (voice!.readyState < 1) voice!.addEventListener("loadedmetadata", () => mine() && (voice!.currentTime = begin + place), { once: true });
    };
    // nobody who scrolls or selects has the page pulled away from under them
    let busy = 0;
    const hold = (ms: number) => (busy = Math.max(busy, performance.now() + ms));
    let seen = -1;
    const along = (word: number) => {
      if (word === seen || !words[word] || performance.now() < busy) return;
      seen = word;
      const { top, bottom } = words[word].getBoundingClientRect();
      if (top >= bar.offsetHeight + 8 && bottom <= innerHeight - 40) return;
      scrollBy({ top: top - innerHeight * 0.3, behavior: calm.matches ? "auto" : "smooth" });
    };
    const show = () => {
      const t = now();
      seek.value = String(t);
      seek.style.setProperty("--p", `${(t / length) * 100}%`);
      time.textContent = `${clock(t)} / ${clock(length)}`;
      root.classList.toggle("nv-playing", playing());
      button.setAttribute("aria-label", playing() ? "Pause" : "Play");
      if (!playing()) return;
      const word = words.length === starts.length ? starts.findLastIndex((start) => start <= begin + t + 0.04) : -1;
      light(words[word]);
      along(word);
    };
    const follow = () => {
      if (!mine()) return;
      if (voice!.currentTime >= end - 0.02 && !voice!.seeking) {
        // to its end, and no word of the next section
        voice!.pause();
        go(0);
        light();
      }
      show();
      if (!voice!.paused) requestAnimationFrame(follow);
    };
    const play = (on: boolean) => {
      if (!on) return voice!.pause();
      if (!mine()) {
        voice!.pause();
        reading?.leave();
        const t = place;
        reading = { root, leave: () => {
          place = now();
          reading = undefined;
          show();
        } };
        go(t);
      }
      [bar.hidden, listen.hidden, busy, seen] = [false, true, 0, -1];
      quiet(voice!);
      voice!.play().catch(() => {});
    };
    listen.addEventListener("click", () => {
      play(true);
      button.focus({ preventScroll: true });
    });
    button.addEventListener("click", () => play(!playing()));
    seek.addEventListener("input", () => {
      go(Number(seek.value));
      show();
    });
    for (const each of root.querySelectorAll<HTMLElement>(".nv-speed button")) each.addEventListener("click", () => setSpeed(Number(each.dataset.speed)));
    voice!.addEventListener("play", follow);
    // in a tab that nobody looks at there are no frames
    voice!.addEventListener("timeupdate", () => mine() && voice!.currentTime >= end && follow());
    for (const event of ["pause", "seeked"]) voice!.addEventListener(event, () => {
      if (!mine()) return;
      show();
      if (voice!.paused && !voices.some((each) => !each.paused)) light();
    });
    document.addEventListener("selectionchange", () => {
      const chosen = getSelection();
      if (playing() && chosen && !chosen.isCollapsed && root.contains(chosen.anchorNode)) voice!.pause();
    });
    for (const event of ["wheel", "touchmove"]) addEventListener(event, () => hold(6000), { passive: true });
    bar.addEventListener("keydown", (event) => {
      const actions: Record<string, () => void> = { k: () => play(!playing()), ArrowLeft: () => go(now() - 5), ArrowRight: () => go(now() + 5), "<": () => other(-1), ">": () => other(1) };
      if (event.ctrlKey || event.metaKey || event.altKey || !Object.hasOwn(actions, event.key)) return;
      event.preventDefault();
      actions[event.key]();
      show();
    });
    show();
  }
  for (const button of document.querySelectorAll<HTMLElement>(".nv-part .nv-copy")) button.addEventListener("click", () => copy(button, button.closest(".nv-code")!));

  // which version somebody saw last: what has come since is marked, until they have had a look
  const banner = document.querySelector<HTMLElement>(".nv-version");
  if (banner) {
    const [now, last] = [Number(banner.dataset.version), Number(recall(`nv-seen-${here}`)) || 0];
    if (last && last < now) {
      banner.classList.add("nv-fresh");
      banner.dataset.last = String(last);
      for (const label of document.querySelectorAll<HTMLElement>(".nv-new")) label.hidden = Number(label.dataset.since) <= last;
      for (const line of banner.querySelectorAll<HTMLElement>("li")) line.classList.toggle("nv-unseen", Number(line.dataset.n) > last);
      if (now - last > 1) banner.querySelector("details")!.open = true;
    }
    const look = () => remember(`nv-seen-${here}`, String(now));
    if (!last) look();
    else for (const event of ["pointerdown", "keydown", "wheel"]) addEventListener(event, look, { once: true, passive: true });
  }
  setSpeed(speed);
}
