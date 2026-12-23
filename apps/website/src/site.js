// The page reads without this file. With it, the panel does each job on the
// page beside it, in this browser only. Nothing is sent anywhere.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wide = matchMedia("(min-width: 1000px)");
document.documentElement.classList.add("js");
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

// A soft tab glides to the link under the pointer or the keyboard.
function glide(box, links, then = () => {}) {
  const bar = $(".glide", box);
  const to = (e) => {
    const a = e.target.closest?.(links);
    if (!a) return;
    const o = box.getBoundingClientRect();
    const r = a.getBoundingClientRect();
    if (!bar.classList.contains("on")) {
      bar.style.transition = "opacity .2s";
      requestAnimationFrame(() => requestAnimationFrame(() => (bar.style.transition = "")));
    }
    Object.assign(bar.style, { width: r.width + "px", height: r.height + "px", transform: `translate(${r.left - o.left}px, ${r.top - o.top}px)` });
    bar.classList.add("on");
    then(a);
  };
  box.addEventListener("pointerover", to);
  box.addEventListener("focusin", to);
  box.addEventListener("pointerleave", () => bar.classList.remove("on"));
  box.addEventListener("focusout", () => bar.classList.remove("on"));
}
glide($(".wide"), ".tab");
const shown = $$(".show .art");
const jobLinks = $$(".jobs a");
const line = $("[data-line]");
glide($(".jobs"), "a", (a) => {
  shown.forEach((p, i) => p.classList.toggle("on", jobLinks[i] === a));
  if (line.textContent === a.dataset.say) return;
  line.textContent = a.dataset.say;
  line.classList.remove("new");
  line.offsetWidth;
  line.classList.add("new");
});

// With a mouse the menu opens by pointing at it. A click works as well.
const drop = $(".drop");
let soon, since = 0;
const later = (open, ms) => {
  clearTimeout(soon);
  soon = setTimeout(() => {
    if (open && !drop.open) since = Date.now();
    drop.open = open;
  }, ms);
};
$("summary", drop).addEventListener("pointerenter", (e) => e.pointerType === "mouse" && later(true, 110));
$(".sheet", drop).addEventListener("pointerenter", () => drop.open && clearTimeout(soon));
document.addEventListener("keydown", (e) => e.key === "Escape" && clearTimeout(soon));
drop.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && later(false, 260));
$("summary", drop).addEventListener("click", (e) => {
  clearTimeout(soon);
  // It has just opened under the pointer, so this click does not close it.
  if (drop.open && Date.now() - since < 500) e.preventDefault();
});

// Back to the top: the drawer shuts first.
$("[data-shut]").addEventListener("click", (e) => {
  if (calm.matches) return;
  e.preventDefault();
  const drawer = $("[data-drawer]");
  drawer.classList.add("shut");
  setTimeout(() => scrollTo({ top: 0, behavior: "smooth" }), 480);
  setTimeout(() => drawer.classList.remove("shut"), 1900);
});

// The belt in the footer runs only while it is on the screen.
const belt = $("[data-belt]");
if (!calm.matches) {
  const rows = $$(".lane ol", belt);
  const forms = rows[0].children.length;
  rows.forEach((r) => [...r.children].forEach((li) => r.append(li.cloneNode(true))));
  const each = 3400;
  const runs = rows.map((r) => r.animate([{ transform: "translateX(-50%)" }, { transform: "none" }], { duration: each * forms, iterations: Infinity }));
  runs.forEach((r) => r.pause());
  const arch = $(".arch", belt);
  const [stop, faster] = [$("[data-stop]"), $("[data-faster]")];
  stop.hidden = faster.hidden = false;
  const leaves = $$(".leaf");
  let near = false, halted = false, rate = 1, through = 0, clock;
  const line = () => belt.getAnimations({ subtree: true }).filter((a) => a.animationName === "belt");
  const turn = () => {
    const on = near && !halted && !document.hidden;
    $(".run", belt).style.setProperty("--state", on ? "running" : "paused");
    runs.forEach((r) => (on ? r.play() : r.pause()));
    [...runs, ...line()].forEach((r) => (r.playbackRate = rate));
    clearInterval(clock);
    if (on) clock = setInterval(look, 120);
  };
  // A form is through when its middle has passed the gate.
  function look() {
    const [a, b] = rows[0].children;
    const one = b.offsetLeft - a.offsetLeft;
    const first = ((belt.clientWidth / 2 - a.offsetWidth / 2) % one) / one;
    const n = Math.max(0, Math.floor(runs[0].currentTime / each - first) + 1);
    if (n === through) return;
    through = n;
    $("[data-through]").textContent = n;
    $("[data-word]").textContent = n === 1 ? "form" : "forms";
    // The form that came out is filed below: one folder hops.
    const leaf = leaves[(n * 5) % leaves.length];
    leaf.animate([{ transform: "none" }, { transform: "translateY(-.6rem)" }, { transform: "none" }], { duration: 520, delay: 260, easing: "ease-in-out", composite: "add" });
    arch?.animate([{ transform: "none" }, { transform: "scale(1.02,.975)" }, { transform: "none" }], { duration: 320, easing: "ease-out" });
  }
  new IntersectionObserver((x) => {
    near = x.at(-1).isIntersecting;
    turn();
  }).observe($(".run", belt));
  document.addEventListener("visibilitychange", turn);
  stop.addEventListener("click", () => {
    halted = !halted;
    stop.textContent = halted ? "Start the belt" : "Stop the belt";
    turn();
  });
  faster.addEventListener("click", () => {
    rate = rate === 1 ? 4 : 1;
    faster.textContent = rate === 1 ? "Faster" : "Slower";
    turn();
  });
}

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
// The list in the panel leads to the parts of the page.
const tour = $(".tour");
tour?.addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (!a) return;
  e.preventDefault();
  const to = $(a.hash).getBoundingClientRect().top + scrollY;
  const room = a.hash.startsWith("#step") ? 140 : 0;
  scrollTo({ top: a.hash === "#fill" ? 0 : to - $(".top").offsetHeight + 2 - room, behavior: calm.matches ? "auto" : "smooth" });
  history.replaceState(null, "", a.hash);
});
// On the page of one job its steps are ticked when they have been read.
const steps = $$('.tour a[href^="#step"]');
if (steps.length) {
  const seen = new IntersectionObserver(
    (list) =>
      list.forEach((x) => {
        if (x.isIntersecting || x.boundingClientRect.top < 0) steps.find((a) => a.hash === "#" + x.target.id).classList.add("done");
      }),
    { rootMargin: "0px 0px -45% 0px" },
  );
  steps.forEach((a) => seen.observe($(a.hash)));
}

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

  // The question of the extension, opened beside the button it is about.
  const card = $("[data-ask]");
  let decided = () => {};
  function ask(button, { title, why, done }) {
    if (card.open) return Promise.resolve(false);
    $("h2", card).textContent = title;
    $("[data-why]", card).textContent = why;
    card.classList.remove("ok");
    card.returnValue = "";
    card.showModal();
    const b = button.getBoundingClientRect();
    const [w, h] = [card.offsetWidth, card.offsetHeight];
    const fits = (v, max) => Math.max(16, Math.min(v, max - 16));
    const x = fits(b.left + b.width / 2 - w / 2, innerWidth - w);
    const below = b.bottom + 12 + h < innerHeight - 16;
    const y = below ? b.bottom + 12 : fits(b.top - 12 - h, innerHeight - h);
    for (const [k, v] of Object.entries({ "--x": x, "--y": y, "--ox": b.left + b.width / 2 - x, "--oy": below ? 0 : h })) card.style.setProperty(k, v + "px");
    return new Promise((r) => {
      decided = (yes) => {
        decided = () => {};
        if (!yes) return r(false);
        $("[data-done]", card).textContent = done;
        card.classList.add("ok");
        setTimeout(() => {
          card.close();
          r(true);
        }, calm.matches ? 900 : 1300);
      };
    });
  }
  $("form", card).addEventListener("submit", (e) => {
    if (e.submitter?.value !== "yes") return;
    e.preventDefault();
    decided(true);
  });
  card.addEventListener("click", (e) => e.target === card && !card.classList.contains("ok") && card.close());
  card.addEventListener("close", () => decided(false));
  $("[data-send]").addEventListener("click", async (e) => {
    const rows = $$("[data-field]");
    const open = rows.filter((r) => !r.classList.contains("ok")).length;
    const sent = await ask(e.currentTarget, {
      title: "Send this form?",
      why: open ? `${rows.length - open} fields are filled and ${open} ${open === 1 ? "is" : "are"} empty. After this, the workshop has it.` : "All fields are filled. After this, the workshop has it.",
      done: "Sent. Only in this example, of course.",
    });
    told("fill", sent ? "Sent, because you approved it." : "Not sent. It waits for you.");
  });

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

  // A row leaves the sheet and lands below as its own form.
  function deal(from, form) {
    form.classList.add("dealt");
    if (calm.matches) return;
    const [a, b] = [from.getBoundingClientRect(), form.getBoundingClientRect()];
    form.animate(
      [
        { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(1.25)`, transformOrigin: "0 0", opacity: 0.2 },
        { transform: "translate(0, -1.2rem) rotate(-3deg)", transformOrigin: "0 0", opacity: 1, offset: 0.7 },
        { transform: "none", transformOrigin: "0 0" },
      ],
      { duration: 620, easing: "cubic-bezier(.2,.75,.2,1)" },
    );
  }
  function measure() {
    const n = title.value.trim().length;
    const bad = n < 30 || n > 60;
    $("[data-count]").textContent = n;
    $("[data-count]").parentElement.classList.toggle("bad", bad);
    $("[data-ruler]").classList.toggle("bad", bad);
    $("[data-ruler]").style.setProperty("--n", n);
  }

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
      const forms = $$(".deal li");
      forms.forEach((f) => f.classList.remove("dealt"));
      rows.forEach((r) => {
        r.classList.remove("ok", "yours", "skip");
        $("td span", r).textContent = "";
      });
      for (const [i, r] of rows.entries()) {
        told("sheet", `Row ${i + 1} of ${rows.length}`);
        await touch(mine, r);
        r.classList.add(r.dataset.row);
        $("td span", r).textContent = r.dataset.result;
        deal(r, forms[i]);
        await wait(mine, 240);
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
      const days = $$(".week li:not(.rest)");
      days.forEach((d) => d.classList.remove("done"));
      // The clock rolls to the time of the job.
      const clock = $(".clock");
      if (!calm.matches && name) {
        told("repeat", "8:43. Waiting for the time.");
        for (const at of [0, 1, 2]) {
          if (mine !== run) break;
          clock.style.setProperty("--at", at);
          await wait(mine, at === 2 ? 800 : 1000);
        }
      }
      clock.style.setProperty("--at", 2);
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
      for (const d of days) {
        d.classList.add("done");
        await wait(mine, 180);
      }
    },
    async read(mine) {
      const finds = $$("[data-find]");
      const list = $("[data-read]");
      const bar = $(".reader");
      finds.forEach((f) => f.classList.remove("found"));
      list.replaceChildren();
      for (const f of finds) {
        const r = f.getBoundingClientRect();
        bar.style.height = r.height + "px";
        bar.style.transform = `translateY(${r.top - $("[data-notice]").getBoundingClientRect().top}px)`;
        bar.classList.add("on");
        await touch(mine, f);
        f.classList.add("found");
        list.append(row(f.dataset.find, f.textContent));
        await wait(mine, 260);
      }
      bar.classList.remove("on");
    },
    async ai() {
      const v = $("input[name=ai]:checked").value;
      $("[data-doors]").dataset.doors = v;
      $$("[data-door]").forEach((d) => {
        d.classList.toggle("on", d.dataset.door === v);
        $("button", d).setAttribute("aria-expanded", d.dataset.door === v);
      });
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
  $$("[data-door] button").forEach((b) =>
    b.addEventListener("click", () => {
      $(`input[name=ai][value=${b.parentElement.dataset.door}]`).checked = true;
      jobs.ai();
    }),
  );
  jobs.ai();
  const title = $("[data-title]");
  title.value = document.title;
  title.addEventListener("input", measure);
  measure();
  $("[data-description]").textContent = $("meta[name=description]").content;
  title.addEventListener("keydown", (e) => e.key === "Enter" && play("seo"));

  const gate = $(".gate");
  const keys = $$("[data-kind]");
  keys.forEach((b) =>
    b.addEventListener("click", async () => {
      const stop = b.dataset.kind === "ask";
      keys.forEach((k) => k.setAttribute("aria-pressed", k === b));
      told("gate", `${stop ? "I stop and ask you." : "I go on."} ${b.dataset.say}`);
      scenes.gate.dataset.answer = b.dataset.kind;
      gate.classList.remove("shut");
      gate.offsetWidth;
      gate.classList.toggle("open", !stop);
      gate.classList.toggle("shut", stop);
      if (!stop) return;
      const yes = await ask(b, { title: `Press “${b.textContent}”?`, why: b.dataset.say, done: "Approved once. The next one asks again." });
      told("gate", yes ? `You approved “${b.textContent}” once. The next one asks again.` : `I did not press “${b.textContent}”.`);
      gate.classList.toggle("open", yes);
      gate.classList.remove("shut");
    }),
  );

  // On a wide window the panel is docked and changes with the section you are
  // in. On a phone each state stands below its own section.
  const played = new Set();
  const cues = { sheet: ".deal", seo: ".ruler", repeat: ".week", read: "[data-notice]" };
  const stops = $$(".tour a").map((a) => [a, $(a.hash).dataset.part]);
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
    for (const [a, part] of stops) {
      a.classList.toggle("now", part === id);
      if (part === id) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
    // Start when the part that moves can be seen.
    const cue = cues[id] && $(cues[id]).getBoundingClientRect();
    if (played.has(id) || (cue && cue.top + Math.min(cue.height, 140) > innerHeight)) return;
    played.add(id);
    stops.find(([, part]) => part === id)?.[0].classList.add("done");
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
