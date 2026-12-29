const DATA = window.SITE_DATA;
const P = DATA.profile;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const canHover = matchMedia("(hover: hover)").matches;
const $ = (s) => document.querySelector(s);

/* ---------- Theme (clean light default, dark saved choice) ---------- */
if (localStorage.getItem("theme") === "dark") document.body.dataset.theme = "dark";
$("#themeToggle").addEventListener("click", () => {
  const dark = document.body.dataset.theme !== "dark";
  document.body.dataset.theme = dark ? "dark" : "";
  localStorage.setItem("theme", dark ? "dark" : "light");
  $("#themeToggle").textContent = dark ? "☀️" : "🌙";
});
if (document.body.dataset.theme === "dark") $("#themeToggle").textContent = "☀️";

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add("show"));
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 450); }, 2600);
}

/* ---------- Optional analytics (set gaId in data.js to enable) ---------- */
if (P.gaId) {
  const s = document.createElement("script");
  s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${P.gaId}`;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = (...a) => window.dataLayer.push(a);
  gtag("js", new Date()); gtag("config", P.gaId);
}

/* ---------- Profile ---------- */
$("#navName").innerHTML = `${P.name.split(" ").map((w) => w[0]).join("")}<span>.</span>`;
$("#navResume").href = P.resume;
$("#heroAvatar").innerHTML = P.photo
  ? `<img src="${P.photo}" alt="Photo of ${P.name}" width="80" height="80" decoding="async" onerror="this.remove()">${P.name.split(" ").map((w) => w[0]).join("")}`
  : P.name.split(" ").map((w) => w[0]).join("");
if (P.openToWork) $("#workBadge").textContent = "Open to 2027 Internships · GNDU Amritsar";
else $("#workBadge").style.display = "none";
$("#heroRole").textContent = P.role;
$("#heroName").textContent = P.name;
$("#heroTagline").textContent = P.tagline;
$("#learningChips").textContent = (P.currentlyLearning || []).join(" · ");
$("#heroStats").innerHTML = P.stats.map((s) => `<div><b>${s.value}</b><span>${s.label}</span></div>`).join("");
$("#aboutText").textContent = P.about;
$("#aboutMeta").textContent = `🎓 Integrated BCA + MCA · Completed Semester ${DATA.education.semester} of ${DATA.education.totalSemesters}, Semester ${DATA.education.semester + 1} starting soon   ·   📍 ${P.location}   ·   ✉️ ${P.email}`;
$("#footerText").textContent = `© ${new Date().getFullYear()} ${P.name} — Built with HTML, CSS & JavaScript`;
const isRealUrl = (u) => { try { return new URL(u).pathname.replaceAll("/", "").length > 0; } catch { return false; } };
$("#socials").innerHTML = [
  isRealUrl(P.github) && ["GitHub", P.github],
  isRealUrl(P.linkedin) && ["LinkedIn", P.linkedin],
  isRealUrl(P.twitter) && ["Twitter / X", P.twitter],
  P.phone && [`📱 ${P.phone}`, "tel:" + P.phone.replace(/[^+\d]/g, "")],
  ["✉️ Email", `mailto:${P.email}`],
].filter(Boolean).map(([l, u]) => `<a href="${u}" target="_blank" rel="noopener">${l}</a>`).join("");

/* ---------- Education ---------- */
const EDU = DATA.education;
$("#eduCard").innerHTML = `
  <h3>${EDU.degree}</h3>
  <p class="edu-college">🏫 ${EDU.college}</p>
  <p>${EDU.summary}</p>
  <div class="sem-progress">
    <div class="sem-progress-row"><span>Completed Semester ${EDU.semester} of ${EDU.totalSemesters} · Semester ${EDU.semester + 1} starting soon</span><b>${EDU.progress}% of degree</b></div>
    <div class="progress-track"><div class="progress-fill" id="eduProgress" data-level="${EDU.progress}"></div></div>
  </div>
`;
const progressIO = new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { e.target.style.width = e.target.dataset.level + "%"; progressIO.disconnect(); }
}), { threshold: 0.4 });
progressIO.observe($("#eduProgress"));

/* ---------- Reveal on scroll ---------- */
const revealIO = new IntersectionObserver(
  (es) => es.forEach((e) => e.isIntersecting && e.target.classList.add("visible")),
  { threshold: 0.12 }
);
document.querySelectorAll(".reveal").forEach((el) => revealIO.observe(el));

/* ---------- Nav ---------- */
addEventListener("scroll", () => {
  $("#nav").classList.toggle("scrolled", scrollY > 40);
  const max = document.documentElement.scrollHeight - innerHeight;
  $("#scrollProgress").style.width = (max > 0 ? (scrollY / max) * 100 : 0) + "%";
}, { passive: true });
$("#burger").addEventListener("click", () => {
  const open = $("#navLinks").classList.toggle("open");
  $("#burger").setAttribute("aria-expanded", String(open));
});
$("#navLinks").addEventListener("click", (e) => e.target.closest("a") && $("#navLinks").classList.remove("open"));

/* ---------- Active nav highlight ---------- */
const navObserver = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  document.querySelectorAll("#navLinks a[href^='#']").forEach((a) =>
    a.classList.toggle("active", a.getAttribute("href") === "#" + e.target.id));
}), { rootMargin: "-40% 0px -55% 0px" });
document.querySelectorAll("main section[id]").forEach((s) => navObserver.observe(s));

/* ---------- Strengths + roadmap ---------- */
$("#strengthGrid").innerHTML = (DATA.strengths || []).map((s) => `
  <article class="card strength-card">
    <div class="strength-icon" aria-hidden="true">${s.icon}</div>
    <h3>${s.title}</h3><p>${s.detail}</p>
    <a class="card-link" href="${s.link}" target="_blank" rel="noopener">Proof: ${s.proof} ↗</a>
  </article>`).join("");
$("#roadmapGrid").innerHTML = (DATA.roadmap || []).map((r) => `
  <article class="roadmap-card"><h3>🎯 ${r.goal}</h3><p>${r.detail}</p></article>`).join("");

/* ---------- Modal ---------- */
const modal = $("#modal"), modalBody = $("#modalBody");
function openModal(html) {
  modalBody.innerHTML = html;
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}
function closeModal() {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}
modal.addEventListener("click", (e) => e.target.closest("[data-close]") && closeModal());
addEventListener("keydown", (e) => e.key === "Escape" && closeModal());

/* ---------- Projects ---------- */
const categories = ["All", ...new Set(DATA.projects.map((p) => p.category))];
let activeFilter = "All", query = "", sortMode = "new";
$("#filters").innerHTML = categories
  .map((c) => `<button role="tab" data-filter="${c}" class="${c === "All" ? "active" : ""}">${c}</button>`)
  .join("");
$("#filters").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-filter]");
  if (!btn) return;
  activeFilter = btn.dataset.filter;
  document.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("active", b === btn));
  renderProjects();
});

function projectCard(p, i) {
  return `<article class="card" data-index="${DATA.projects.indexOf(p)}" tabindex="0" role="button" aria-label="Open ${p.title}">
    <div class="card-img"><img src="${p.image}" alt="${p.title} project cover" loading="lazy" onerror="this.remove()"></div>
    <div class="card-body">
      <div class="card-top"><span class="chip">${p.category}</span><span class="year">${p.year}</span></div>
      <h3>${p.title}</h3><p>${p.description}</p>
      <div class="tags">${p.tags.map((t) => `<span>${t}</span>`).join("")}</div>
      <div class="card-actions">
        <a class="mini-btn primary ${p.live === "#" ? "disabled" : ""}" data-action="demo" href="${p.live}" target="_blank" rel="noopener">▶ Live Demo</a>
        <a class="mini-btn ${p.code === "#" ? "disabled" : ""}" data-action="code" href="${p.code}" target="_blank" rel="noopener">🐙 GitHub</a>
      </div>
    </div></article>`;
}

function featuredCard(p) {
  const cs = p.caseStudy || {};
  return `<article class="card featured-card" data-index="${DATA.projects.indexOf(p)}" tabindex="0" role="button" aria-label="Open ${p.title}">
    <div class="card-img"><img src="${p.image}" alt="${p.title} project cover" loading="lazy" onerror="this.remove()"></div>
    <div class="card-body">
      <div class="card-top"><span class="chip">★ Featured · ${p.category}</span><span class="year">${p.year}</span></div>
      <h3>${p.title}</h3><p class="featured-desc">${p.description}</p>
      ${cs.problem ? `<div class="featured-case">
        <div><h4>Problem</h4><p>${cs.problem}</p></div>
        <div><h4>Built</h4><p>${cs.built}</p></div>
        <div><h4>Learned</h4><p>${cs.learned}</p></div>
      </div>` : ""}
      <div class="tags">${p.tags.map((t) => `<span>${t}</span>`).join("")}</div>
      <div class="card-actions">
        ${p.live !== "#" ? `<a class="mini-btn primary" data-action="demo" href="${p.live}" target="_blank" rel="noopener">▶ Live Demo</a>` : ""}
        <a class="mini-btn" data-action="code" href="${p.code}" target="_blank" rel="noopener">🐙 GitHub</a>
      </div>
    </div></article>`;
}

function renderProjects() {
  const isDefaultView = activeFilter === "All" && !query && sortMode === "new";
  let list = DATA.projects.filter((p) => activeFilter === "All" || p.category === activeFilter);
  if (query) {
    const q = query.toLowerCase();
    list = list.filter((p) => `${p.title} ${p.description} ${p.tags.join(" ")}`.toLowerCase().includes(q));
  }
  list = [...list].sort((a, b) =>
    sortMode === "az" ? a.title.localeCompare(b.title)
    : sortMode === "old" ? parseInt(a.year) - parseInt(b.year)
    : (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || parseInt(b.year) - parseInt(a.year));
  const featured = isDefaultView ? list.filter((p) => p.featured) : [];
  const gridList = isDefaultView ? list.filter((p) => !p.featured) : list;
  $("#featuredGrid").innerHTML = featured.map(featuredCard).join("");
  $("#featuredGrid").style.display = featured.length ? "" : "none";
  $("#projectGrid").innerHTML = gridList.length
    ? gridList.map(projectCard).join("")
    : `<p style="color:var(--muted)">No projects match. Try another search or category.</p>`;
  attachTilt();
}
$("#projectSearch").addEventListener("input", (e) => { query = e.target.value.trim(); renderProjects(); });
$("#projectSort").addEventListener("change", (e) => { sortMode = e.target.value; renderProjects(); });
["#projectGrid", "#featuredGrid"].forEach((sel) => $(sel).addEventListener("click", (e) => {
  if (e.target.closest("[data-action]")) return; // Demo/GitHub buttons handle themselves
  const card = e.target.closest(".card");
  if (!card) return;
  const p = DATA.projects[+card.dataset.index];
  openModal(`${p.video
    ? `<video controls preload="metadata" poster="${p.image}" style="width:100%;display:block;background:#000"><source src="${p.video}"></video>`
    : `<img class="hero-img" src="${p.image}" alt="${p.title}" onerror="this.remove()">`}
    <div class="modal-inner">
      <span class="chip">${p.category}</span> <span class="year">${p.year}</span>
      <h3>${p.title}</h3><p>${p.description}</p>
      <div class="tags">${p.tags.map((t) => `<span>${t}</span>`).join("")}</div>
      ${p.caseStudy ? `<div class="case-study">
        <div><h4>The problem</h4><p>${p.caseStudy.problem}</p></div>
        <div><h4>What I built</h4><p>${p.caseStudy.built}</p></div>
        <div><h4>What I learned</h4><p>${p.caseStudy.learned}</p></div>
      </div>` : ""}
      <div class="modal-actions">
        ${p.live !== "#" ? `<a class="btn" href="${p.live}" target="_blank" rel="noopener">Live demo ↗</a>` : ""}
        ${p.code !== "#" ? `<a class="btn btn-ghost" href="${p.code}" target="_blank" rel="noopener">Source code</a>` : ""}
      </div>
    </div>`);
}));
["#projectGrid", "#featuredGrid"].forEach((sel) => $(sel).addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.classList.contains("card")) e.target.click();
}));

/* ---------- Certificates ---------- */
function certPreview(c, big = false) {
  if (c.image) return big
    ? `<div class="cert-full"><img src="${c.image}" alt="${c.title} certificate" onerror="this.outerHTML=window.__certFallback"></div>`
    : `<div class="cert-preview"><b>${c.title}</b><small>${c.issuer} · ${c.date}</small><img src="${c.image}" alt="" loading="lazy" onerror="this.remove()"></div>`;
  return `<div class="${big ? "cert-full" : "cert-preview"}">
    <div class="cert-seal">🏆</div><b>${c.title}</b><small>${c.issuer} · ${c.date}</small>
    ${c.credentialId ? `<small>Credential ID: ${c.credentialId}</small>` : `<small>Listed on LinkedIn</small>`}</div>`;
}
window.__certFallback = `<div class="cert-full"><div class="cert-seal">🏆</div><b>Certificate</b></div>`;

const certGroups = {};
DATA.certificates.forEach((c, i) => { (certGroups[c.issuer] ||= []).push([c, i]); });
$("#certGroups").innerHTML = Object.entries(certGroups).map(([issuer, items]) => `
  <div class="cert-group">
    <h3 class="cert-group-title">${issuer} <span>${items.length} certificate${items.length > 1 ? "s" : ""}</span></h3>
    <div class="grid cert-grid">${items.map(([c, i]) => `
      <article class="card cert-card" data-cert="${i}" tabindex="0" role="button" aria-label="View ${c.title} certificate">
        ${certPreview(c)}
        <div class="card-body">
          <div class="card-top"><span class="year">${c.issuer}</span><span class="year">${c.date}</span></div>
          <h3>${c.title}</h3>
          <div class="tags">${c.skills.map((s) => `<span>${s}</span>`).join("")}</div>
          <div class="card-link">${c.verify ? "View & verify →" : "View details →"}</div>
        </div></article>`).join("")}
    </div>
  </div>`).join("");
$("#certGroups").addEventListener("click", (e) => {
  const card = e.target.closest("[data-cert]");
  if (!card) return;
  const c = DATA.certificates[+card.dataset.cert];
  openModal(`${certPreview(c, true)}
    <div class="modal-inner">
      <h3>${c.title}</h3>
      <p><b style="color:var(--text)">Issuer:</b> ${c.issuer}<br>
         <b style="color:var(--text)">Issued:</b> ${c.date}<br>
         ${c.credentialId ? `<b style="color:var(--text)">Credential ID:</b> ${c.credentialId}` : "Full credential details on LinkedIn."}</p>
      <div class="tags">${c.skills.map((s) => `<span>${s}</span>`).join("")}</div>
      <div class="modal-actions">
        ${c.verify ? `<a class="btn" href="${c.verify}" target="_blank" rel="noopener">Verify credential ↗</a>` : `<a class="btn" href="${P.linkedin}" target="_blank" rel="noopener">See on LinkedIn ↗</a>`}
      </div>
    </div>`);
});
$("#certGroups").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.closest("[data-cert]")) e.target.closest("[data-cert]").click();
});

/* ---------- Skills ---------- */
$("#skillList").innerHTML = (DATA.skillGroups || []).map((g) => `
  <div class="skill-group">
    <h3 class="skill-group-title">${g.group}</h3>
    ${g.items.map((s) => `<div class="skill-item"><div class="skill-row"><span>${s.name}</span>${s.link ? `<a class="skill-proof" href="${s.link}" target="_blank" rel="noopener" aria-label="See ${s.name} in a project">proof ↗</a>` : ""}</div>
    <p class="skill-detail">${s.detail}</p></div>`).join("")}
  </div>`).join("");

/* ---------- Card 3D tilt (desktop only) ---------- */
function attachTilt() {
  if (!canHover || reducedMotion) return;
  document.querySelectorAll(".card").forEach((card) => {
    if (card.dataset.tilt) return;
    card.dataset.tilt = 1;
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-4px)`;
    });
    card.addEventListener("pointerleave", () => (card.style.transform = ""));
  });
}

/* ---------- Coding profiles (live GitHub stats when username set) ---------- */
$("#codingStrip").innerHTML = DATA.codingProfiles
  .map((c) => `<a class="coding-chip" href="${c.url}" target="_blank" rel="noopener">${c.icon} ${c.platform} <b>${c.handle}</b></a>`)
  .join("");
if (P.githubUsername) {
  fetch(`https://api.github.com/users/${P.githubUsername}`)
    .then((r) => r.ok && r.json())
    .then((u) => {
      if (!u) return;
      const chip = $("#codingStrip").firstElementChild;
      if (chip && u.public_repos > 0) chip.insertAdjacentHTML("beforeend", `<b>· ${u.public_repos} repos · ${u.followers} followers</b>`);
    })
    .catch(() => {});
}

/* ---------- Achievements ---------- */
const _ach=$("#achievementGrid"); if(_ach) _ach.innerHTML = DATA.achievements.map((a) => `
  <article class="card ach-card">
    <div class="ach-icon">${a.icon}</div>
    <h3>${a.title}</h3>
    <div class="ach-org">${a.org} · ${a.date}</div>
    <p>${a.detail}</p>
  </article>`).join("");

/* ---------- Recommendations ---------- */
const _testi=$("#testimonialGrid"); if(_testi) _testi.innerHTML = DATA.testimonials.map((t) => `
  <article class="card testi-card">
    <div class="quote">“</div>
    <blockquote>${t.quote}</blockquote>
    <b>${t.name}</b><small>${t.role}</small>
  </article>`).join("");

/* ---------- Blog: "What I'm learning" ---------- */
if (!DATA.posts.length) {
  document.getElementById("blog")?.remove();
  document.querySelector('a[href="#blog"]')?.remove();
}
$("#postGrid").innerHTML = DATA.posts.map((p, i) => `
  <article class="card" data-post="${i}" tabindex="0" role="button" aria-label="Read: ${p.title}">
    <div class="card-body">
      <div class="card-top"><span class="chip">${p.tag}</span><span class="year">${p.date}</span></div>
      <h3>${p.title}</h3><p>${p.excerpt}</p>
      <div class="card-link">Read note →</div>
    </div></article>`).join("");
$("#postGrid").addEventListener("click", (e) => {
  const card = e.target.closest("[data-post]");
  if (!card) return;
  const p = DATA.posts[+card.dataset.post];
  openModal(`<div class="post-body">
    <span class="chip">${p.tag}</span> <span class="year">${p.date}</span>
    <h3>${p.title}</h3>
    ${p.body.map((para) => `<p>${para}</p>`).join("")}
  </div>`);
});
$("#postGrid").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.closest("[data-post]")) e.target.closest("[data-post]").click();
});

/* ---------- Live coding widgets (appear when usernames are set) ---------- */
const widgetCards = [];
if (P.githubUsername) widgetCards.push(
  `<div class="live-widget"><h4>🐙 GitHub contributions — @${P.githubUsername}</h4>
   <img src="https://ghchart.rshah.org/${P.githubUsername}" alt="GitHub contribution graph" loading="lazy" onerror="this.closest('.live-widget').remove()"></div>`);
if (P.leetcodeUsername) widgetCards.push(
  `<div class="live-widget"><h4>🧩 LeetCode — @${P.leetcodeUsername}</h4>
   <img src="https://leetcard.jacoblin.cool/${P.leetcodeUsername}?theme=dark&font=Inter" alt="LeetCode stats" loading="lazy" onerror="this.closest('.live-widget').remove()"></div>`);
$("#liveWidgets").innerHTML = widgetCards.join("");

/* ---------- Learning log ("Now") ---------- */
$("#logList").innerHTML = DATA.learningLog.map((l) => `
  <div class="log-item"><span class="log-date">${l.date}</span><p>${l.text}</p></div>`).join("");

/* ---------- Live GitHub repositories ---------- */
if (P.githubUsername) {
  const langColors = { JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572A5", Java: "#b07219", HTML: "#e34c26", CSS: "#563d7c", Vue: "#41b883" };
  fetch(`https://api.github.com/users/${P.githubUsername}/repos?sort=updated&per_page=6`)
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((repos) => {
      if (!repos.length) { $("#repoGrid").innerHTML = `<p style="color:var(--muted)">No public repositories yet.</p>`; return; }
      $("#repoGrid").innerHTML = repos.map((r) => `
        <a class="card repo-card" href="${r.html_url}" target="_blank" rel="noopener">
          <h3>📦 ${r.name}</h3>
          <p>${r.description || "No description yet."}</p>
          <div class="repo-meta">
            ${r.language ? `<span><i class="lang-dot" style="background:${langColors[r.language] || "#888"}"></i>${r.language}</span>` : ""}
            <span>⭐ ${r.stargazers_count}</span><span>🍴 ${r.forks_count}</span>
            <span>Updated ${new Date(r.updated_at).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</span>
          </div></a>`).join("");
    })
    .catch(() => { /* keep static fallback cards already in the page */ });
}

/* ---------- Quick contact + QR share ---------- */
$("#quickActions").innerHTML = `
  ${P.whatsapp ? `<a class="btn" href="${P.whatsapp}" target="_blank" rel="noopener">💬 WhatsApp me</a>` : ""}
  <button class="btn btn-ghost" id="copyEmail" type="button">📋 Copy my email</button>
  <a class="btn btn-ghost" href="resume.html" target="_blank" rel="noopener">🖨 Resume — print / save as PDF</a>`;
$("#copyEmail").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(P.email); toast("✅ Email copied: " + P.email); }
  catch { toast(P.email); }
});
$("#qrImg").src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=4&data=${encodeURIComponent(P.siteUrl)}`;
$("#vcardBtn").addEventListener("click", () => {
  const vcard = ["BEGIN:VCARD", "VERSION:3.0", `FN:${P.name}`, `TITLE:${P.role}`, `ORG:Guru Nanak Dev University`,
    `EMAIL:${P.email}`, `TEL:${P.phone.replace(/[^+\d]/g, "")}`, `URL:${P.siteUrl}`, `URL:https://github.com/${P.githubUsername}`,
    `ADR:;;Amritsar;Punjab;;;India`, "END:VCARD"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([vcard], { type: "text/vcard" }));
  a.download = "navjot-singh.vcf"; a.click();
  URL.revokeObjectURL(a.href);
  toast("📇 Contact downloaded — tap to save it");
});

/* ---------- Contact form (opens your mail app) ---------- */
$("#contactForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target, f = new FormData(form);
  if (P.formspreeId) { // real delivery via Formspree (free) when configured in data.js
    $("#formNote").textContent = "Sending…";
    try {
      const r = await fetch(`https://formspree.io/f/${P.formspreeId}`, {
        method: "POST", headers: { Accept: "application/json" }, body: f,
      });
      if (!r.ok) throw new Error();
      $("#formNote").textContent = "✅ Message sent! I'll reply soon.";
      toast("✅ Message sent!");
      form.reset();
    } catch { $("#formNote").textContent = "⚠️ Sending failed — please email me directly."; }
    return;
  }
  // No-signup delivery via FormSubmit to the site owner's inbox.
  // First submission emails the owner an activation link to click once.
  try {
    const r = await fetch(`https://formsubmit.co/ajax/${P.email}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ name: f.get("name"), email: f.get("email"), message: f.get("message"), _subject: `Portfolio enquiry from ${f.get("name")}` }),
    });
    const result = await r.json().catch(() => null);
    if (!r.ok || !result || String(result.success) !== "true") throw new Error();
    $("#formNote").textContent = "✅ Message sent to my inbox!";
    toast("✅ Message sent!");
    form.reset();
    return;
  } catch { /* not activated yet / offline — fall through to the visitor's mail app */ }
  const body = encodeURIComponent(`${f.get("message")}\n\n— ${f.get("name")} (${f.get("email")})`);
  $("#formNote").textContent = "Opening your mail app…";
  location.href = `mailto:${P.email}?subject=${encodeURIComponent("Project enquiry from " + f.get("name"))}&body=${body}`;
});

/* ---------- Hero code card ---------- */
renderProjects();
attachTilt();
initCodeCard();

function initCodeCard() {
  const card = $("#codeCard");
  if (!card) return;
  const lines = card.querySelectorAll(".code-line");
  if (reducedMotion) { lines.forEach((l) => l.classList.add("on")); }
  else {
    let i = 0;
    const step = () => {
      if (i < lines.length) { lines[i++].classList.add("on"); setTimeout(step, 380); }
      else setTimeout(() => { lines.forEach((l) => l.classList.remove("on")); i = 0; setTimeout(step, 500); }, 5200);
    };
    step();
  }
  if (canHover && !reducedMotion) { // gentle tilt toward the cursor
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `perspective(900px) rotateY(${x * 5}deg) rotateX(${-y * 5}deg)`;
    });
    card.addEventListener("pointerleave", () => (card.style.transform = ""));
  }
}
