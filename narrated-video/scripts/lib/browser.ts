// A browser that is already there (Edge, Chrome, Chromium or Brave), run without a window and driven over the DevTools
// protocol with Node's own WebSocket: no Puppeteer, no download, no admin rights.
import { type ChildProcess, spawn } from "node:child_process";
import { closeSync, existsSync, openSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { lacking, withLibraries } from "./libraries.ts";
import { HOME, UserError, nvCommand } from "./paths.ts";
import { drop, tempFolder } from "./temp.ts";

const env = process.env;
const PLACES: Partial<Record<NodeJS.Platform, string[]>> = {
  win32: [env["ProgramFiles(x86)"], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean).flatMap((root) => ["Microsoft\\Edge\\Application\\msedge.exe", "Google\\Chrome\\Application\\chrome.exe", "Chromium\\Application\\chrome.exe", "BraveSoftware\\Brave-Browser\\Application\\brave.exe"].map((path) => join(root!, path))),
  darwin: ["/Applications", join(homedir(), "Applications")].flatMap((root) => ["Google Chrome", "Microsoft Edge", "Chromium", "Brave Browser"].map((name) => `${root}/${name}.app/Contents/MacOS/${name}`)),
  linux: ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"].flatMap((name) => (env.PATH ?? "").split(":").map((dir) => join(dir, name))),
};

const isFile = (path?: string) => Boolean(path && statSync(path, { throwIfNoEntry: false })?.isFile());
/** A browser that `nv setup --browser` put under HOME. */
function ownBrowser(): string | undefined {
  const root = join(HOME, "browser");
  if (!existsSync(root)) return undefined;
  return (readdirSync(root, { recursive: true }) as string[]).map((path) => join(root, path)).find((path) => /[\\/](chrome|chrome\.exe|Google Chrome for Testing)$/.test(path) && isFile(path));
}

export const findBrowser = (): string | undefined => [env.NV_BROWSER, ...(PLACES[process.platform] ?? [])].find(isFile) ?? ownBrowser();
function browserPath(): string {
  const browser = findBrowser();
  if (!browser) throw new UserError(`no Edge, Chrome or Chromium found. Set NV_BROWSER to one, or run: ${nvCommand} setup --browser (210 MB, no admin rights)`, 3);
  return browser;
}

/** Where somebody has signed in, with `signIn`. */
const PROFILE = join(HOME, "browser-profile");
/** Opens a window in which the user signs in, and waits until they close it. The session stays in a profile of the
 *  skill's own; no password passes through here. */
export async function signIn(url: string): Promise<void> {
  const child = spawn(browserPath(), [`--user-data-dir=${PROFILE}`, "--no-first-run", "--no-default-browser-check", url], { stdio: "ignore" });
  await new Promise((done, reject) => child.once("error", reject).once("exit", done));
}

export const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
type Params = Record<string, unknown>;
interface Reply { id?: number; sessionId?: string; result?: Params; error?: { message: string }; method?: string; params?: Params }
export interface Size { width: number; height: number; scale: number }

/** No window, no question of the system (a Mac asks about its keychain and the local network), and nothing that the browser
 *  would do for itself, such as fetching news or importing the history of another one. */
const QUIET = ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--disable-extensions", "--disable-gpu", "--force-color-profile=srgb", "--disable-features=MediaRouter", "--disable-background-networking", "--disable-component-update", "--disable-sync"];
/** Frames of other sites live in processes of their own; this is told about each one before it shows anything. */
const FRAMES = { autoAttach: true, waitForDebuggerOnStart: true, flatten: true, filter: [{ type: "iframe" }] };

export class Browser {
  private profile: string;
  private temporary: boolean;
  private child?: ChildProcess;
  private socket?: WebSocket;
  private count = 0;
  private waiting = new Map<number, { resolve(value: Params): void; reject(error: Error): void }>();
  /** Who wants to know what happens in a tab or a frame. */
  listeners = new Map<string, (method: string, params: Heard) => void>();

  private constructor(profile: string, temporary: boolean) {
    this.profile = profile;
    this.temporary = temporary;
  }

  /** `signedIn` uses the profile that `signIn` left. */
  static async start(flags: string[], signedIn = false): Promise<Browser> {
    const path = browserPath();
    if (signedIn && !existsSync(PROFILE)) throw new UserError("nobody has signed in yet. Run once, in the background: nv shot URL --login");
    const browser = new Browser(signedIn ? PROFILE : tempFolder("browser"), !signedIn);
    try {
      await browser.connect(path, flags);
      return browser;
    } catch (error) {
      await browser.close();
      throw error;
    }
  }

  private async connect(path: string, flags: string[]): Promise<void> {
    const port = join(this.profile, "DevToolsActivePort");
    rmSync(port, { force: true });
    const said = join(this.profile, "nv-stderr.txt");
    // in a container one is often root, and there no browser starts with its sandbox
    const own = [...(this.temporary ? ["--use-mock-keychain", "--password-store=basic"] : []), ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), ...(env.NV_BROWSER_FLAGS ?? "").split(" ").filter(Boolean)];
    const errors = openSync(said, "w");
    const child = (this.child = spawn(path, [...QUIET, `--user-data-dir=${this.profile}`, ...own, ...flags, "about:blank"], { stdio: ["ignore", "ignore", errors], env: withLibraries() }));
    closeSync(errors);
    let failed = "";
    child.once("error", (error) => (failed = error.message));
    for (let i = 0; !existsSync(port) || !readFileSync(port, "utf8").includes("\n"); i++) {
      if ((failed || child.exitCode !== null) && lacking(path).length) throw new UserError(`the browser did not start, because this Linux lacks ${lacking(path).join(", ")}. Run: ${nvCommand} setup --browser`, 3);
      // the first start of all takes long on a busy computer
      if (i > 800 || failed || child.exitCode !== null) throw new UserError(`the browser did not start: ${path}\n  ${failed || readFileSync(said, "utf8").trim().split("\n").at(-1) || "it said nothing"}\n  Another one can be named with NV_BROWSER=/path. "No usable sandbox": NV_BROWSER_FLAGS=--no-sandbox, for pages you trust`);
      await sleep(50);
    }
    const [number, address] = readFileSync(port, "utf8").split("\n");
    const socket = (this.socket = new WebSocket(`ws://127.0.0.1:${number.trim()}${address.trim()}`));
    socket.addEventListener("message", ({ data }) => {
      const reply = JSON.parse(String(data)) as Reply;
      if (reply.method) this.listeners.get(reply.sessionId ?? "")?.(reply.method, reply.params ?? {});
      const job = this.waiting.get(reply.id ?? -1);
      if (!job) return;
      this.waiting.delete(reply.id!);
      if (reply.error) job.reject(new UserError(`the browser says: ${reply.error.message}`));
      else job.resolve(reply.result ?? {});
    });
    await new Promise((done, reject) => {
      socket.addEventListener("open", done, { once: true });
      socket.addEventListener("error", () => reject(new UserError("could not talk to the browser")), { once: true });
    });
  }

  send<T = Params>(method: string, params: object = {}, sessionId?: string, seconds = 30): Promise<T> {
    const id = ++this.count;
    this.socket!.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise<T>((done, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new UserError(`the browser did not answer ${method} within ${seconds} s`));
      }, seconds * 1000);
      this.waiting.set(id, { resolve: (value) => (clearTimeout(timer), done(value as T)), reject: (error) => (clearTimeout(timer), reject(error)) });
    });
  }

  async tab(size?: Size): Promise<Tab> {
    const { targetId } = await this.send<{ targetId: string }>("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await this.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true });
    const tab = new Tab(this, sessionId, targetId);
    this.listeners.set(sessionId, (method, params) => tab.heard(method, params));
    await Promise.all(["Page.enable", "Runtime.enable", "Network.enable"].map((method) => tab.send(method)));
    if (size) await tab.screen(size);
    return tab;
  }

  async close(): Promise<void> {
    const { child, socket, profile } = this;
    if (child && child.exitCode === null && child.signalCode === null) {
      const gone = new Promise<boolean>((done) => child.once("exit", () => done(true)));
      // `unref`: the timer must not keep the program alive once the browser is gone
      const within = (ms: number) => Promise.race([gone, new Promise<boolean>((done) => setTimeout(() => done(false), ms).unref())]);
      // when it is asked, it ends all of its processes; when it is killed, some of them hold on to files for a while
      if (socket?.readyState === WebSocket.OPEN) this.send("Browser.close").catch(() => {});
      else child.kill();
      if (!(await within(4000))) {
        child.kill("SIGKILL");
        await within(2000);
      }
    }
    socket?.close();
    if (this.temporary) drop(profile);
  }
}

/** What the browser says when a click has just sent the page away. */
const GONE = /navigated or closed|context was destroyed|cannot find (default execution )?context|execution context/i;

interface Heard { requestId?: string; type?: string; frameId?: string; payload?: string; sessionId?: string; waitingForDebugger?: boolean }

export class Tab {
  private browser: Browser;
  private session: string;
  /** The main frame, and whether it is on its way to another page. */
  private frame: string;
  private leaving = false;
  /** Requests that have no answer yet. */
  private open = new Set<string>();
  notes = new Set<string>();
  /** What a page sends to a function that `Runtime.addBinding` gave it. */
  received: (payload: string) => void = () => {};
  /** What every document runs before anything of it is seen. */
  private always: string[] = [];
  private binding = "";

  constructor(browser: Browser, session: string, frame: string) {
    this.browser = browser;
    this.session = session;
    this.frame = frame;
  }

  heard(method: string, { requestId = "", type = "", frameId, payload, sessionId, waitingForDebugger }: Heard): void {
    if (method === "Runtime.bindingCalled") this.received(payload!);
    else if (method === "Target.attachedToTarget") this.adopt(sessionId!, waitingForDebugger!);
    else if (method === "Runtime.exceptionThrown") this.notes.add("the page reported a script error");
    // the page of a frame may end in another process, and then nobody tells here; "complete" waits for it all the same
    else if (method === "Network.requestWillBeSent" && !/WebSocket|EventSource|Ping|Media/.test(type) && (type !== "Document" || frameId === this.frame)) this.open.add(requestId);
    else if (method === "Network.loadingFinished" || method === "Network.loadingFailed") this.open.delete(requestId);
    else if (frameId !== this.frame) return;
    else if (method === "Page.frameRequestedNavigation" || method === "Page.frameStartedLoading") {
      this.leaving = true;
      this.open.clear();
    } else if (method === "Page.frameStoppedLoading") this.leaving = false;
  }

  send<T = Params>(method: string, params: object = {}, seconds?: number): Promise<T> {
    return this.browser.send<T>(method, params, this.session, seconds);
  }

  /** Tells the page how large it is, and that its screen has the same size: some pages ask for that to choose what they show. Without a size it
   *  gets what the window has room for. */
  async screen(size?: Size): Promise<void> {
    if (size) await this.send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, screenWidth: size.width, screenHeight: size.height, deviceScaleFactor: size.scale, mobile: size.width < 600 });
    else await this.send("Emulation.clearDeviceMetricsOverride");
  }

  /** Runs a script in this page and in every one that follows, before anything of it is seen, also in frames. What it sends
   *  with the function `name` arrives at `received`. */
  async everywhere(source: string, name: string): Promise<void> {
    if (!this.always.length) await Promise.all([this.send("Runtime.addBinding", { name }), this.send("Target.setAutoAttach", FRAMES)]);
    this.always.push(source);
    this.binding = name;
    await this.send("Page.addScriptToEvaluateOnNewDocument", { source });
    await this.run(source);
  }

  /** Does the same for a frame of another site, which waits for it. */
  private adopt(frame: string, waits: boolean): void {
    // nobody waits for the answers: the frame can be gone at any time
    const tell = (method: string, params: object = {}) => void this.browser.send(method, params, frame).catch(() => {});
    this.browser.listeners.set(frame, (method, params) => /^(Runtime\.bindingCalled|Target\.attachedToTarget)$/.test(method) && this.heard(method, params));
    tell("Page.enable");
    tell("Runtime.enable");
    tell("Runtime.addBinding", { name: this.binding });
    tell("Target.setAutoAttach", FRAMES);
    for (const source of this.always) {
      tell("Page.addScriptToEvaluateOnNewDocument", { source });
      if (!waits) tell("Runtime.evaluate", { expression: source });
    }
    tell("Runtime.runIfWaitingForDebugger");
  }

  /** Runs a script in the page. When the page goes away meanwhile, the next one gets it. */
  async run<T>(expression: string, userGesture = false): Promise<T> {
    for (let tries = 0; ; tries++) {
      try {
        const { result, exceptionDetails } = await this.send<{ result: { value: T }; exceptionDetails?: { text: string; exception?: { description?: string } } }>("Runtime.evaluate", { expression, userGesture, awaitPromise: true, returnByValue: true });
        if (exceptionDetails) throw new UserError(`in the page: ${(exceptionDetails.exception?.description ?? exceptionDetails.text).split("\n")[0]}`);
        return result.value;
      } catch (error) {
        if (tries > 50 || !GONE.test(String(error))) throw error;
        await sleep(100);
      }
    }
  }

  /** An app on this computer that was started a moment ago gets eight seconds to come up. */
  async goto(url: string): Promise<void> {
    const local = /^https?:\/\/(localhost|127\.|\[::1\])/.test(url);
    const until = performance.now() + 8000;
    for (;;) {
      const { errorText = "" } = await this.send<{ errorText?: string }>("Page.navigate", { url });
      if (!errorText) return;
      const down = /REFUSED|RESET|EMPTY_RESPONSE/.test(errorText);
      if (!local || !down || performance.now() > until) throw new UserError(`could not open ${url}: ${errorText}${down ? ". Is the app running? Start it in the background" : ""}`);
      await sleep(250);
    }
  }

  /** Until a page that a click asked for has come (15 s at most). */
  async arrive(): Promise<void> {
    await sleep(80);
    for (let i = 0; this.leaving && i < 300; i++) await sleep(50);
  }

  /** Until the page has loaded, nothing has been asked of the network for 150 ms (5 s at most: some pages never stop
   *  asking), its fonts are in, and two looks 120 ms apart find the same size of document. */
  async settle(): Promise<void> {
    await this.arrive();
    for (let i = 0, calm = 0; calm < 3 && i < 100; i++) {
      calm = this.open.size ? 0 : calm + 1;
      await sleep(50);
    }
    await this.run(`(async () => {
      const wait = (ms) => new Promise((done) => setTimeout(done, ms));
      for (let i = 0; i < 100 && document.readyState !== "complete"; i++) await wait(100);
      await Promise.race([document.fonts.ready, wait(3000)]);
      for (let i = 0, before = ""; i < 12; i++) {
        const now = document.body ? document.body.scrollHeight + ":" + document.querySelectorAll("*").length : "";
        if (now === before) break;
        before = now;
        await wait(120);
      }
    })()`);
  }
}
