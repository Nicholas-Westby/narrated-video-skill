// The browser side of the page that `nv page` makes. Types are stripped when the page is written, so what readers
// get is plain JavaScript. It never changes the transcript's text: selections and comments keep their places.
{
  const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  const videos = [...document.querySelectorAll<HTMLVideoElement>(".nv video")];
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
  let speed = Number(recall("nv-speed")) || 1;
  /** Whether the text stays beside or below the picture when a film fills the window. */
  let texts = recall("nv-text") !== "off";
  /** What is covered in the texts of all films. */
  const covers = typeof Highlight === "function" ? new Highlight() : undefined;
  if (covers) CSS.highlights.set("nv-later", covers);
  /** How each film of the page begins for those who come from the one before it. */
  const films: Record<string, (full: boolean) => void> = {};

  for (const root of document.querySelectorAll<HTMLElement>(".nv")) {
    const one = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
    const video = one<HTMLVideoElement>("video");
    const big = one(".nv-big");
    const [box, bar, seek, time, grow, text, said, more] = [one(".nv-box"), one(".nv-bar"), one<HTMLInputElement>(".nv-seek"), one(".nv-time"), one(".nv-grow"), one(".nv-text"), one(".nv-said"), one<HTMLButtonElement>(".nv-all")];
    const [speeds, scenes] = [all(".nv-speed button"), all(".nv-said li")];
    const links = all("[data-from]").map((link) => ({ link, from: link.dataset.from!.split(",").map(Number), to: link.dataset.to!.split(",").map(Number) }));
    const asks = all(".nv-ask").map((panel) => ({ panel, stop: Number(panel.dataset.stop), go: Number(panel.dataset.go), end: Number(panel.dataset.end), ways: JSON.parse(panel.dataset.ways ?? "[]") as [from: number, to: number][][], way: [] as [from: number, to: number][], choices: [...panel.querySelectorAll<HTMLButtonElement>(".nv-choice")] }));
    const length = Number(seek.max);
    const ratio = Number(root.style.getPropertyValue("--w")) / Number(root.style.getPropertyValue("--h"));

    // one range per spoken word, over text that is on the page anyway
    const starts = JSON.parse(one("script[type='application/json']").textContent!) as number[];
    const words: Range[] = [];
    for (const paragraph of all(".nv-said p")) {
      const walk = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
      for (let node = walk.nextNode(); node; node = walk.nextNode()) {
        // the name of a speaker is not spoken
        if (node.parentElement!.localName === "b") continue;
        for (const found of node.nodeValue!.matchAll(/[^ \n]+/g)) {
          const range = document.createRange();
          range.setStart(node, found.index);
          range.setEnd(node, found.index + found[0].length);
          words.push(range);
        }
      }
    }
    const canMark = typeof Highlight === "function" && words.length === starts.length;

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

    /** A question stops the film until somebody has chosen, or wants to go on. */
    let asking: (typeof asks)[number] | undefined;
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
    /** What the page says with the answer: what this viewer has said. */
    const reminder = ({ stop }: (typeof asks)[number]) => links.find(({ link, from }) => link.classList.contains("nv-said-so") && from[0] >= stop)?.link;
    /** Whether a tutorial stops after each step until the viewer has done it, too. */
    let waits = false;
    const isStep = ({ panel }: (typeof asks)[number]) => panel.classList.contains("nv-step");
    const ask = (one: (typeof asks)[number]) => {
      asking = one;
      one.way = [];
      one.panel.classList.remove("nv-done");
      for (const choice of one.choices) choice.classList.remove("nv-chosen");
      one.panel.hidden = false;
      video.pause();
      lay();
      if (isStep(one)) return;
      // of a bet that is made anew
      if (!one.go) delete reminder(one)?.dataset.says;
      said.classList.add("nv-asking");
      cover();
    };
    const answered = () => {
      asking?.panel.classList.add("nv-done");
      asking = undefined;
      said.classList.remove("nv-asking");
      cover();
      lay();
    };

    /** Until the film has told an answer, nothing below gives it away: from the first question on that is still open, all that has not
     *  been said yet is covered, with the titles and pictures of later scenes. How far somebody has come is kept, so that nothing is
     *  covered again when they return to comment on it. */
    const riddles = JSON.parse(said.dataset.riddles ?? "[]") as [from: number, to: number][];
    const ahead = root.querySelector<HTMLElement>(".nv-ahead");
    const known = `nv-seen-${root.id}-${length}`;
    let reach = Number(recall(known)) || 0;
    const later = document.createRange();
    let covered = -1;
    const cover = () => {
      const open = riddles.find(([, to]) => to > reach);
      const t = asking && !isStep(asking) ? asking.stop : open ? Math.max(open[0], reach + 0.05) : Infinity;
      const from = canMark ? starts.findIndex((start) => start >= t) : -1;
      if (from === covered) return;
      covered = from;
      for (const scene of scenes) scene.classList.toggle("nv-later", from >= 0 && Number(scene.querySelector("button")!.dataset.t) > t);
      if (from < 0) covers?.delete(later);
      else {
        const scene = words[from].startContainer.parentElement!.closest("li")!;
        if (scene.classList.contains("nv-later")) later.setStartBefore(scene.lastElementChild!);
        else later.setStart(words[from].startContainer, words[from].startOffset);
        later.setEndAfter(scenes.at(-1)!);
        covers!.add(later);
      }
      offerAhead();
    };
    /** The way to read on stands on the first words that are covered, or at the top if these have been scrolled away. */
    const offerAhead = () => {
      if (!ahead) return;
      ahead.hidden = covered < 0;
      if (ahead.hidden || !ahead.offsetWidth) return;
      const [room, sheet] = [said.getBoundingClientRect(), box.getBoundingClientRect()];
      const first = words[covered].startContainer.parentElement!.closest("li")!;
      const title = first.classList.contains("nv-later") && first.querySelector("h3");
      // not over what can be read: at the end of a line there is no room for it
      const spot = title ? title.getBoundingClientRect() : (words.slice(covered).find((word) => word.getBoundingClientRect().left + ahead.offsetWidth < room.right) ?? words[covered]).getBoundingClientRect();
      const y = Math.max(room.top + 4, spot.top + (Math.min(spot.height, 24) - ahead.offsetHeight) / 2);
      ahead.style.visibility = y > room.bottom - ahead.offsetHeight ? "hidden" : "";
      ahead.style.transform = `translate(${Math.round(spot.left - sheet.left) + 4}px,${Math.round(y - sheet.top)}px)`;
    };
    const readAhead = () => {
      reach = length + 1;
      remember(known, String(reach));
      cover();
    };
    const choose = (one: (typeof asks)[number], choice: HTMLButtonElement) => {
      choice.classList.add("nv-chosen");
      answered();
      const n = one.choices.indexOf(choice);
      views.find(({ ask }) => ask === one)?.choose(n);
      // from here on, those who have said this may see something else than others, until all of them meet again
      one.way = one.ways[n] ?? [];
      if (one.go) go(one.go - 0.25);
      else {
        // a bet: the film goes on, and comes back to it with the answer
        const said = reminder(one);
        if (said) said.dataset.says = `You said ${choice.textContent}${choice.classList.contains("nv-right") ? " \u2713" : ""}`;
        const now = one.way.find(([from]) => from <= one.stop + 0.01);
        if (now) cross(now[1]);
      }
      play(true);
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

    /** A film that is several pictures at once, one for each answer. From the question to the answer viewers see only the one that they
     *  chose, as large as all of them together. There is one film with one voice, and only the view differs. */
    const views = asks.filter(({ panel }) => panel.dataset.parts).map((ask) => {
      const { panel, stop, end, choices } = ask;
      const parts = JSON.parse(panel.dataset.parts!) as [x: number, y: number, w: number, h: number][];
      const back = Number(panel.dataset.back);
      const floor = Math.max(...parts.map(([, y, , h]) => y + h));
      const draw = lens(floor);
      let pick = -1;
      return {
        ask,
        choose: (i: number) => {
          // another one, after the film has told the answer: once more from the question on
          if (video.currentTime > stop + 1) video.currentTime = stop + 0.05;
          pick = i;
          choices.forEach((choice, n) => choice.classList.toggle("nv-chosen", n === i));
        },
        show: (t: number) => {
          if (t < stop - 0.4) pick = -1;
          if (asking !== ask) panel.hidden = pick < 0 || t < back + 1.1 || t >= end - 0.1;
          const near = pick < 0 ? 0 : ease((t - stop - 0.1) / 0.9) * (1 - ease((t - back) / 1.1));
          draw(near ? mix([0, 0, 1, floor], parts[pick], near) : undefined);
        },
      };
    });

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
      panel.querySelector(".nv-later")!.addEventListener("click", begin);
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
        if (asking) answered();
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

    /** Where this viewer is in the film, and whether they have seen it to its end. By name alone, so that both outlast an update of
     *  the page. Only pages opened from disk share one storage. */
    const visit = `nv-at-${location.protocol === "file:" ? location.pathname : ""}${root.id}`;
    const [at, flag] = (recall(visit) ?? "").split(" ");
    let [place, watched] = [Number(at) || 0, flag === "watched"];
    const mark = one(".nv-watched");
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
      remember(visit, `${place} ${watched ? "watched" : ""}`);
      tell();
    };
    const finish = (on = true) => {
      watched = on;
      save();
    };
    /** The end is no place to come back to, nor are the first seconds. */
    const worth = (t: number) => (t < 3 || t > length * 0.95 ? 0 : t);
    const keep = () => {
      if (resumed) return;
      // before a question that is still open, so that it is asked again; and not where a dial has led
      const now = worth(left?.t ?? (asking ? asking.stop - 0.5 : video.currentTime));
      if (Math.abs(now - place) < (video.paused || !now ? 0.1 : 2)) return;
      place = Math.round(now * 10) / 10;
      save();
    };

    const show = () => {
      const t = video.currentTime;
      keep();
      if (t > reach) reach = t;
      if (riddles.length) cover();
      // a dial goes along with the film
      if (!video.paused) for (const { turn, stops, at } of dials) {
        const i = t < stops[0][0] - 1 || t > stops.at(-1)![0] + 1 ? -1 : Math.max(0, stops.findLastIndex(([stop]) => stop <= t + 0.02));
        if (i >= 0 && String(i) !== turn.value) at(i);
      }
      for (const view of views) view.show(t);
      if (switches.length) offer(t);
      for (const { panel, stop, end, choices } of asks) if (!panel.dataset.parts && !panel.hidden && (t < stop - 0.4 || t >= end - 0.3)) {
        panel.hidden = true;
        panel.classList.remove("nv-done");
        for (const choice of choices) choice.classList.remove("nv-chosen");
        if (asking?.panel === panel) answered();
      }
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
      if (!canMark) return;
      if (word >= 0) CSS.highlights.set("nv-word", new Highlight(words[word]));
      else CSS.highlights.delete("nv-word");
    };
    /** Whether the film has just come past this moment by itself. */
    const passed = (t: number) => last < t && video.currentTime >= t && video.currentTime < t + 3;
    const step = () => {
      if (video.paused || video.seeking) return;
      const due = asks.find((one) => (waits || !isStep(one)) && passed(one.stop));
      const turn = asks.flatMap(({ way }) => way).find(([from]) => passed(from));
      if (!watched && passed(length * 0.95)) finish();
      last = video.currentTime;
      if (due) {
        // in a tab that nobody looks at, this comes late
        if (last > due.stop + 0.3) go(due.stop);
        ask(due);
      } else if (turn) cross(turn[1]);
    };
    const follow = () => {
      step();
      show();
      if (!video.paused) requestAnimationFrame(follow);
    };
    const play = (on = video.paused) => {
      if (on && asking) {
        // whoever has done it need not wait for the rest of the silence
        const done = isStep(asking) && asking.go;
        answered();
        if (done) cross(done);
      }
      if (on) video.play().catch(() => {});
      else video.pause();
    };
    const jump = (t: number) => {
      busy = 0;
      go(Math.max(0, Math.min(length - 0.05, t)));
      show();
    };
    const setSpeed = (value: number) => {
      speed = value;
      for (const each of videos) each.playbackRate = each.defaultPlaybackRate = value;
      for (const button of document.querySelectorAll<HTMLElement>(".nv-speed button")) button.setAttribute("aria-pressed", String(Number(button.dataset.speed) === value));
      remember("nv-speed", String(value));
    };

    /** Puts the text beside the picture where that leaves the picture larger than text below it. */
    const lay = () => {
      const full = box.classList.contains("nv-full");
      const [w, h] = [box.clientWidth, box.clientHeight];
      // answers that need more than one row cover nothing: the picture keeps its size, and the text below it gives way
      bar.style.minHeight = "";
      const low = bar.offsetHeight;
      if (asking && bar.contains(asking.panel)) bar.style.minHeight = `${asking.panel.offsetHeight}px`;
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
      offerAhead();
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
      for (const other of videos) if (other !== video) other.pause();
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
    video.addEventListener("pause", () => {
      if (!riddles.length) return;
      remember(known, String(reach));
      offerAhead();
    });
    said.addEventListener("scroll", offerAhead, { passive: true });
    ahead?.addEventListener("click", () => {
      readAhead();
      said.focus({ preventScroll: true });
    });
    video.addEventListener("seeking", () => (last = video.currentTime));
    video.addEventListener("timeupdate", step);
    for (const one of asks) {
      for (const choice of one.choices) choice.addEventListener("click", () => (asking === one || one.panel.dataset.parts) && choose(one, choice));
      one.panel.querySelector(".nv-on-with-it")!.addEventListener("click", () => play(true));
    }
    const wait = (on: boolean) => {
      waits = on;
      one(".nv-steps").setAttribute("aria-pressed", String(on));
    };
    for (const button of all(".nv-steps")) button.addEventListener("click", () => wait(!waits));
    for (const button of all(".nv-waits")) button.addEventListener("click", () => {
      wait(true);
      play(true);
    });
    for (const button of all(".nv-again")) button.addEventListener("click", () => {
      answered();
      jump(Number(button.dataset.t));
      play(true);
    });
    /** Code and commands, without the prompt and without what they print. */
    const listings = all(".nv-code");
    for (const button of all(".nv-copy")) button.addEventListener("click", () => {
      const source = button.dataset.listing ? listings[Number(button.dataset.listing)] : button.closest(".nv-code")!;
      const text = [...source.querySelectorAll("code")].map((code) => code.textContent).join("\n");
      const done = () => {
        button.classList.add("nv-copied");
        setTimeout(() => button.classList.remove("nv-copied"), 1800);
      };
      // where a page may not write to the clipboard by itself, it can do what Ctrl+C does
      const byHand = () => {
        const field = document.createElement("textarea");
        field.value = text;
        field.style.cssText = "position:fixed;opacity:0";
        box.append(field);
        field.select();
        if (document.execCommand("copy")) done();
        field.remove();
        button.focus();
      };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, byHand);
      else byHand();
    });
    video.addEventListener("click", () => play());
    one(".nv-play").addEventListener("click", () => play());
    big.addEventListener("click", () => play(true));
    films[root.id] = (full) => {
      if (full) fill(true);
      // also behind the filled window: whoever leaves it is where this film is
      root.scrollIntoView({ block: "start", behavior: full || calm.matches ? "auto" : "smooth" });
      if (!resumed) jump(0);
      // what has to be at hand comes first
      if (root.querySelector(".nv-before")) big.focus({ preventScroll: true });
      else play(true);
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
      if (open) readAhead();
      lay();
    });
    seek.addEventListener("input", () => jump(Number(seek.value)));
    for (const button of speeds) button.addEventListener("click", () => setSpeed(Number(button.dataset.speed)));
    for (const button of all(".nv-said button")) button.addEventListener("click", () => {
      jump(Number(button.dataset.t));
      play(true);
      one(".nv-view").scrollIntoView({ block: "nearest", behavior: calm.matches ? "auto" : "smooth" });
    });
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
      link.addEventListener("click", () => video.pause());
      if (location.protocol === "file:") link.target = "_blank";
    }
    root.addEventListener("keydown", (event) => {
      const target = event.target as HTMLElement;
      if (event.ctrlKey || event.metaKey || event.altKey || (target.closest(".nv-dial") && target.matches("input") && event.key.startsWith("Arrow"))) return;
      if (event.key === " " && target.matches("button, a")) return;
      const step = [1, 1.25, 1.5, 1.75, 2, 2.5];
      const actions: Record<string, () => void> = {
        " ": () => play(), k: () => play(), f: () => fill(),
        ArrowLeft: () => jump(video.currentTime - 5), ArrowRight: () => jump(video.currentTime + 5),
        v: () => {
          const now = switches.find(({ inside }) => inside(video.currentTime));
          now?.next();
          now?.settle();
        },
        "<": () => setSpeed(step[Math.max(0, step.indexOf(speed) - 1)]), ">": () => setSpeed(step[Math.min(step.length - 1, step.indexOf(speed) + 1)]),
      };
      const choice = asking?.choices["abcdef".indexOf(event.key.toLowerCase())] ?? asking?.choices[Number(event.key) - 1];
      if (asking && choice) choose(asking, choice);
      if (choice || !Object.hasOwn(actions, event.key)) return;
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
    setSpeed(speed);
  }
}
