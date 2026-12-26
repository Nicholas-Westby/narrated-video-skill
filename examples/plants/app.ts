// Leafy, a tiny made-up web app to practise screenshots on: `node app.ts`, then open http://localhost:4173.
// Pages are drawn here on the server, so there is no script in them.
import { createServer } from "node:http";

const plants = [
  { icon: "🌵", name: "Spike", days: 21 },
  { icon: "🌿", name: "Fern", days: 3 },
];
const esc = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const STYLE = `
:root { font: 16px/1.5 system-ui, sans-serif; color: #17211b; background: #f3f7f1 }
body { margin: 0 }
header { display: flex; align-items: center; gap: 24px; padding: 14px 32px; background: #fff; border-bottom: 1px solid #dbe5d8 }
header strong { font-size: 22px; margin-right: auto }
a { color: #2f6b3f; text-decoration: none }
main { max-width: 1040px; margin: 0 auto; padding: 32px }
.bar { display: flex; align-items: center; justify-content: space-between }
.button { font: inherit; font-weight: 600; color: #fff; background: #2f7d46; border: 0; border-radius: 8px; padding: 10px 18px; cursor: pointer }
.quiet { color: #2f6b3f; background: #e3eee0 }
ul { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px }
li { background: #fff; border: 1px solid #dbe5d8; border-radius: 14px; padding: 18px }
li span { display: block; font-size: 42px }
li small { color: #5b6b5f }
.shade { position: fixed; inset: 0; background: #17211b88 }
form { position: fixed; inset: 0; margin: auto; width: 420px; height: max-content; background: #fff; border-radius: 16px; padding: 28px; box-shadow: 0 20px 60px #0004 }
h2 { margin: 0 }
label { display: block; font-weight: 600; margin: 14px 0 4px }
input, select { font: inherit; width: 100%; box-sizing: border-box; padding: 9px 12px; border: 1px solid #b9c7b5; border-radius: 8px }
.row { display: flex; justify-content: flex-end; gap: 12px; margin-top: 22px }`;

const FORM = `<div class="shade"></div><form method="post" action="/">
<h2>Add a plant</h2>
<label for="name">Name</label><input id="name" name="name" placeholder="What do you call it?" required>
<label for="days">Water every</label><select id="days" name="days"><option value="3">3 days</option><option value="7">7 days</option><option value="21">21 days</option></select>
<div class="row"><a class="button quiet" href="/">Cancel</a><button class="button" id="save">Save</button></div>
</form>`;

const page = (adding: boolean) => `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Leafy: your plants</title><style>${STYLE}</style>
<header><strong>🌿 Leafy</strong><a href="/">Plants</a><a href="/">Calendar</a><a href="/">Account</a></header>
<main><div class="bar"><h1>My plants</h1><a class="button" id="add" href="/?add">Add plant</a></div>
<ul id="plants">${plants.map(({ icon, name, days }, i) => `<li${i > 1 && i === plants.length - 1 ? ' id="new"' : ""}><span>${icon}</span><b>${esc(name)}</b><br><small>Water every ${days} days</small></li>`).join("")}</ul></main>
${adding ? FORM : ""}</html>`;

const port = Number(process.env.PORT ?? 4173);
createServer(async (request, response) => {
  if (request.method === "POST") {
    let body = "";
    for await (const chunk of request) body += chunk;
    const form = new URLSearchParams(body);
    plants.push({ icon: "🌻", name: form.get("name") ?? "", days: Number(form.get("days")) });
    response.writeHead(303, { location: "/" }).end();
  } else response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page(request.url === "/?add"));
}).listen(port, "127.0.0.1", () => console.log(`Leafy grows at http://localhost:${port}`));
