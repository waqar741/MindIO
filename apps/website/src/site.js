// The page reads without this file. With it, the panel does each job on the
// page beside it, in this browser only. Nothing is sent anywhere.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wide = matchMedia("(min-width: 1000px)");
$$("[data-year]").forEach((e) => (e.textContent = new Date().getFullYear()));

// Menus close with Escape, a click outside, or after choosing a link.
const menus = $$("[data-menu]");
menus.forEach((m) => {
  m.addEventListener("toggle", () =>
    document.documentElement.classList.toggle("locked", menus.some((x) => x.open && "lock" in x.dataset)),
  );
  m.addEventListener("click", (e) => {
    if (e.target.closest("a")) m.open = false;
  });
});
document.addEventListener("click", (e) =>
  menus.forEach((m) => {
    if (m.open && !m.contains(e.target)) m.open = false;
  }),
);
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  menus.forEach((m) => {
    if (!m.open) return;
    m.open = false;
    $("summary", m).focus();
  });
});

$$("[data-copy]").forEach((b) =>
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(b.dataset.copy);
      b.classList.add("done");
      b.setAttribute("aria-label", "Copied");
      setTimeout(() => {
        b.classList.remove("done");
        b.setAttribute("aria-label", "Copy the command");
      }, 1800);
    } catch {
      getSelection().selectAllChildren(b.previousElementSibling);
    }
  }),
);
const box = $("[data-tickbox]");
box?.addEventListener("click", () =>
  box.setAttribute("aria-pressed", box.getAttribute("aria-pressed") !== "true"),
);

const parts = $$("[data-part]");
if (parts.length) start();

function start() {
  const dock = $("[data-scenes]");
  const scenes = Object.fromEntries($$("[data-scene]").map((s) => [s.dataset.scene, s]));
  const told = (id, text) => ($(`[data-told=${id}]`).textContent = text);

  // The pointer of the panel. It leaves the panel, touches a thing on the page
  // and goes back.
  const hand = document.createElement("div");
  hand.className = "hand";
  hand.setAttribute("aria-hidden", "true");
  hand.innerHTML = '<svg viewBox="0 0 30 34"><path d="M3 3l23 12-10 3-5 11z"/></svg><b>Tykdo</b>';
  document.body.append(hand);
  let run = 0;
  const wait = (mine, ms) =>
    mine === run && !calm.matches ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
  async function touch(mine, el) {
    if (mine !== run || calm.matches) return;
    const r = el.getBoundingClientRect();
    if (r.bottom < 60 || r.top > innerHeight - 20) return;
    if (!hand.classList.contains("on")) {
      const from = (wide.matches ? dock : el).getBoundingClientRect();
      hand.style.transition = "none";
      hand.style.transform = `translate(${wide.matches ? from.left : from.right - 60}px, ${innerHeight * 0.55}px)`;
      hand.offsetWidth;
      hand.style.transition = "";
      hand.classList.add("on");
    }
    const x = r.left + Math.min(r.width * 0.6, 260);
    hand.style.transform = `translate(${x}px, ${r.top + r.height * 0.55}px)`;
    await wait(mine, 430);
    hand.classList.add("press");
    await wait(mine, 110);
    hand.classList.remove("press");
  }
  const away = (mine) => mine === run && hand.classList.remove("on");

  const words = {
    name: /^(full |your )?name$/i,
    email: /^(e-?mail)( address)?$/i,
    phone: /^(phone|mobile|telephone|tel)( number)?$/i,
    city: /^(city|town|place)$/i,
    size: /^((apron|t-?shirt|shirt|clothing) )?size$/i,
  };
  const row = (a, b, mine) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    const strong = document.createElement("b");
    span.textContent = a;
    strong.textContent = b;
    li.append(span, strong);
    if (mine) li.className = "yours";
    return li;
  };

  const jobs = {
    // The rule of the extension: copy a given detail, or leave the field.
    async fill(mine) {
      const details = $("#details")
        .value.split("\n")
        .map((l) => l.match(/^\s*([^:]{1,40}):\s*(.{1,60})/))
        .filter(Boolean)
        .map((m) => [m[1].trim(), m[2].trim()]);
      const rows = $$("[data-field]");
      rows.forEach((r) => {
        r.className = "";
        $("dd", r).textContent = "";
      });
      told("fill", "Filling…");
      let done = 0;
      for (const r of rows) {
        const found = details.find(([k]) => words[r.dataset.field].test(k));
        if (found) await touch(mine, r);
        else await wait(mine, 250);
        $("dd", r).textContent = found ? found[1] : "Not in your details";
        r.className = found ? "ok" : "yours";
        if (found) done++;
      }
      const left = rows.length - done;
      told("fill", left ? `${done} filled, ${left} left for you. Nothing was guessed.` : `All ${done} filled. You press Send.`);
    },
    async sheet(mine) {
      const rows = $$("[data-row]");
      rows.forEach((r) => {
        r.classList.remove("ok", "yours", "skip");
        $("td span", r).textContent = "";
      });
      for (const [i, r] of rows.entries()) {
        told("sheet", `Row ${i + 1} of ${rows.length}`);
        await touch(mine, r);
        r.classList.add(r.dataset.row);
        $("td span", r).textContent = r.dataset.result;
        await wait(mine, 200);
      }
      told("sheet", "2 sent, 1 refused by the page, 1 skipped. No row was sent twice.");
    },
    async seo(mine) {
      const list = $("[data-seo]");
      const field = $("[data-title]");
      await touch(mine, field);
      const title = field.value.trim();
      const text = $("meta[name=description]").content;
      const h1 = $$("h1").length;
      const bare = $$("img:not([alt])").length;
      const empty = $$("a").filter((a) => !a.textContent.trim() && !a.getAttribute("aria-label")).length;
      const closed = !!$('meta[name=robots][content*="noindex"]');
      const lines = [
        ["Title", !title ? "Missing. Write one" : title.length > 60 ? `${title.length} letters. It may be cut after 60` : title.length < 30 ? `${title.length} letters. Say more` : `${title.length} letters, good`, !title || title.length > 60 || title.length < 30],
        ["Description", `${text.length} letters${text.length > 160 ? ". Too long" : ", good"}`, text.length > 160],
        ["Main heading", h1 === 1 ? "One, good" : `${h1}. There should be one`, h1 !== 1],
        ["Pictures without a text", bare ? `${bare} to fix` : "None", !!bare],
        ["Links without a name", empty ? `${empty} to fix` : "None", !!empty],
        ["Search engines", closed ? "Told not to list this page" : "May list this page", closed],
      ];
      list.replaceChildren();
      for (const l of lines) {
        list.append(row(...l));
        await wait(mine, 130);
      }
    },
    async repeat(mine) {
      const name = $("#campaign").value.trim();
      const steps = $$("[data-step]");
      const tape = $$(".tape li");
      steps.forEach((s) => {
        s.classList.remove("did");
        if ($("dd", s)) $("dd", s).textContent = "";
      });
      tape.forEach((t) => t.classList.remove("did"));
      told("repeat", "Running…");
      for (const [i, s] of steps.entries()) {
        if (i === 1 && !name) {
          told("repeat", "Paused. The campaign name is empty.");
          return;
        }
        await touch(mine, s);
        if (i === 1) $("dd", s).textContent = name;
        if (i === 2) $("dd", s).textContent = "Traffic";
        s.classList.add("did");
        tape[i].classList.add("did");
      }
      told("repeat", "Draft saved. Publish waits for you.");
    },
    async read(mine) {
      const finds = $$("[data-find]");
      const list = $("[data-read]");
      finds.forEach((f) => f.classList.remove("found"));
      list.replaceChildren();
      for (const f of finds) {
        await touch(mine, f);
        f.classList.add("found");
        list.append(row(f.dataset.find, f.textContent));
      }
    },
    async ai() {
      const v = $("input[name=ai]:checked").value;
      told("ai", {
        local: "Leaves this computer: nothing. It also works without internet.",
        online: "Leaves this computer: your message and the parts of the page needed for the job. They go straight to the service you chose.",
        none: "Leaves this computer: nothing. The recorded steps are repeated exactly.",
      }[v]);
    },
  };
  async function play(id) {
    const mine = ++run;
    hand.classList.remove("on", "press");
    if (!jobs[id]) return;
    await jobs[id](mine);
    away(mine);
  }
  $$("[data-run]").forEach((b) => b.addEventListener("click", () => play(b.dataset.run)));
  $$("input[name=ai]").forEach((i) => i.addEventListener("change", () => jobs.ai()));
  const title = $("[data-title]");
  title.value = document.title;
  $("[data-description]").textContent = $("meta[name=description]").content;
  title.addEventListener("keydown", (e) => e.key === "Enter" && play("seo"));

  const keys = $$("[data-kind]");
  keys.forEach((b) =>
    b.addEventListener("click", () => {
      keys.forEach((k) => k.setAttribute("aria-pressed", k === b));
      told("gate", `${b.dataset.kind === "ask" ? "I stop and ask you." : "I go on."} ${b.dataset.say}`);
      scenes.gate.dataset.answer = b.dataset.kind;
    }),
  );

  // On a wide window the panel is docked and changes with the section you are
  // in. On a phone each state stands below its own section.
  const played = new Set();
  let now = "fill";
  function place() {
    for (const [id, s] of Object.entries(scenes)) (wide.matches ? dock : $(`[data-slot=${id}]`)).append(s);
  }
  place();
  wide.addEventListener("change", place);
  function enter(id) {
    if (id !== now) {
      scenes[now].classList.remove("on");
      scenes[id].classList.add("on");
      now = id;
      run++;
      hand.classList.remove("on");
    }
    if (played.has(id)) return;
    played.add(id);
    setTimeout(() => now === id && play(id), calm.matches ? 0 : 350);
  }
  let due;
  function look() {
    due = undefined;
    const line = innerHeight * 0.55;
    let best = parts[0];
    for (const p of parts) if (p.getBoundingClientRect().top < line) best = p;
    enter(best.dataset.part);
  }
  addEventListener("scroll", () => {
    if (hand.classList.contains("on") && scrollY !== hand.at) hand.classList.remove("on");
    hand.at = scrollY;
    due ??= requestAnimationFrame(look);
  }, { passive: true });
  look();
}
