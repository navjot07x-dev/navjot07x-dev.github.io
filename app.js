import * as THREE from "three";

const DATA = window.SITE_DATA;
const P = DATA.profile;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const canHover = matchMedia("(hover: hover)").matches;
const $ = (s) => document.querySelector(s);

/* ---------- Theme (dark default, saved choice) ---------- */
if (localStorage.getItem("theme") === "light") document.body.dataset.theme = "light";
$("#themeToggle").addEventListener("click", () => {
  const light = document.body.dataset.theme !== "light";
  document.body.dataset.theme = light ? "light" : "";
  localStorage.setItem("theme", light ? "light" : "dark");
  $("#themeToggle").textContent = light ? "🌙" : "☀️";
});
if (document.body.dataset.theme === "light") $("#themeToggle").textContent = "🌙";

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add("show"));
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 450); }, 2600);
}

/* ---------- Profile ---------- */
document.title = `${P.name} — Portfolio`;
$("#navName").innerHTML = `${P.name.split(" ").map((w) => w[0]).join("")}<span>.</span>`;
$("#navResume").href = P.resume;
$("#navResume").setAttribute("download", "");
document.querySelector(".hero-actions").insertAdjacentHTML("beforeend",
  `<a class="btn btn-ghost" href="${P.resume}" download>⬇ Download Resume</a>`);
$("#heroAvatar").innerHTML = P.photo
  ? `<img src="${P.photo}" alt="${P.name}" onerror="this.remove()">${P.name.split(" ").map((w) => w[0]).join("")}`
  : P.name.split(" ").map((w) => w[0]).join("");
if (P.openToWork) $("#workBadge").textContent = "Open to Internships · 2026";
else $("#workBadge").style.display = "none";
$("#heroRole").textContent = P.role;
$("#heroName").textContent = P.name;
$("#heroTagline").textContent = P.tagline;
$("#learningChips").textContent = (P.currentlyLearning || []).join(" · ");
$("#heroStats").innerHTML = P.stats.map((s) => `<div><b>${s.value}</b><span>${s.label}</span></div>`).join("");
$("#aboutText").textContent = P.about;
$("#aboutMeta").textContent = `🎓 Integrated BCA + MCA · Semester ${DATA.education.semester} of ${DATA.education.totalSemesters}   ·   📍 ${P.location}   ·   ✉️ ${P.email}`;
$("#footerText").textContent = `© ${new Date().getFullYear()} ${P.name} — Built with Three.js`;
const isRealUrl = (u) => { try { return new URL(u).pathname.replaceAll("/", "").length > 0; } catch { return false; } };
$("#socials").innerHTML = [
  isRealUrl(P.github) && ["GitHub", P.github],
  isRealUrl(P.linkedin) && ["LinkedIn", P.linkedin],
  isRealUrl(P.twitter) && ["Twitter / X", P.twitter],
  ["✉️ Email", `mailto:${P.email}`],
].filter(Boolean).map(([l, u]) => `<a href="${u}" target="_blank" rel="noopener">${l}</a>`).join("");

/* ---------- Education ---------- */
const EDU = DATA.education;
$("#eduCard").innerHTML = `
  <h3>${EDU.degree}</h3>
  <p class="edu-college">🏫 ${EDU.college}</p>
  <p>${EDU.summary}</p>
  <div class="sem-progress">
    <div class="sem-progress-row"><span>Semester ${EDU.semester} of ${EDU.totalSemesters}</span><b>${EDU.progress}% of degree</b></div>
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
$("#burger").addEventListener("click", () => $("#navLinks").classList.toggle("open"));
$("#navLinks").addEventListener("click", (e) => e.target.closest("a") && $("#navLinks").classList.remove("open"));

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
let activeFilter = "All";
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
    <div class="card-img"><img src="${p.image}" alt="${p.title}" loading="lazy" onerror="this.remove()"></div>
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

function renderProjects() {
  const list = DATA.projects.filter((p) => activeFilter === "All" || p.category === activeFilter);
  $("#projectGrid").innerHTML = list.length
    ? list.map(projectCard).join("")
    : `<p style="color:var(--muted)">No projects in this category yet.</p>`;
  attachTilt();
}
$("#projectGrid").addEventListener("click", (e) => {
  if (e.target.closest("[data-action]")) return; // Demo/GitHub buttons handle themselves
  const card = e.target.closest(".card");
  if (!card) return;
  const p = DATA.projects[+card.dataset.index];
  openModal(`<img class="hero-img" src="${p.image}" alt="${p.title}" onerror="this.remove()">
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
});
$("#projectGrid").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.classList.contains("card")) e.target.click();
});

/* ---------- Certificates ---------- */
function certPreview(c, big = false) {
  if (c.image) return big
    ? `<div class="cert-full"><img src="${c.image}" alt="${c.title} certificate" onerror="this.outerHTML=window.__certFallback"></div>`
    : `<div class="cert-preview"><b>${c.title}</b><small>${c.issuer} · ${c.date}</small><img src="${c.image}" alt="" loading="lazy" onerror="this.remove()"></div>`;
  return `<div class="${big ? "cert-full" : "cert-preview"}">
    <div class="cert-seal">🏆</div><b>${c.title}</b><small>${c.issuer} · ${c.date}</small>
    <small>Credential ID: ${c.credentialId}</small></div>`;
}
window.__certFallback = `<div class="cert-full"><div class="cert-seal">🏆</div><b>Certificate</b></div>`;

$("#certGrid").innerHTML = DATA.certificates.map((c, i) => `
  <article class="card cert-card" data-cert="${i}" tabindex="0" role="button" aria-label="View ${c.title} certificate">
    ${certPreview(c)}
    <div class="card-body">
      <div class="card-top"><span class="year">${c.issuer}</span><span class="year">${c.date}</span></div>
      <h3>${c.title}</h3>
      <div class="tags">${c.skills.map((s) => `<span>${s}</span>`).join("")}</div>
      <div class="card-link">View certificate →</div>
    </div></article>`).join("");
$("#certGrid").addEventListener("click", (e) => {
  const card = e.target.closest("[data-cert]");
  if (!card) return;
  const c = DATA.certificates[+card.dataset.cert];
  openModal(`${certPreview(c, true)}
    <div class="modal-inner">
      <h3>${c.title}</h3>
      <p><b style="color:var(--text)">Issuer:</b> ${c.issuer}<br>
         <b style="color:var(--text)">Issued:</b> ${c.date}<br>
         <b style="color:var(--text)">Credential ID:</b> ${c.credentialId}</p>
      <div class="tags">${c.skills.map((s) => `<span>${s}</span>`).join("")}</div>
      <div class="modal-actions">
        ${c.verify !== "#" ? `<a class="btn" href="${c.verify}" target="_blank" rel="noopener">Verify credential ↗</a>` : ""}
      </div>
    </div>`);
});
$("#certGrid").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.closest("[data-cert]")) e.target.closest("[data-cert]").click();
});

/* ---------- Skills ---------- */
$("#skillList").innerHTML = DATA.skills.map((s) => `
  <div><div class="skill-row"><span>${s.name}</span><b>${s.level}%</b></div>
  <div class="skill-bar"><div class="skill-fill" data-level="${s.level}"></div></div></div>`).join("");
const skillIO = new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { e.target.style.width = e.target.dataset.level + "%"; skillIO.unobserve(e.target); }
}), { threshold: 0.4 });
document.querySelectorAll(".skill-fill").forEach((el) => skillIO.observe(el));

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
  .filter((c) => !c.handle.includes("your-username")) // placeholder profiles stay hidden until real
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

/* ---------- Achievements (drafts hidden until published:true in data.js) ---------- */
const realAchievements = DATA.achievements.filter((a) => a.published);
if (realAchievements.length) {
  $("#achievementGrid").innerHTML = realAchievements.map((a) => `
    <article class="card ach-card">
      <div class="ach-icon">${a.icon}</div>
      <h3>${a.title}</h3>
      <div class="ach-org">${a.org} · ${a.date}</div>
      <p>${a.detail}</p>
    </article>`).join("");
} else {
  $("#achievements").style.display = "none";
  document.querySelector('a[href="#achievements"]')?.remove();
}

/* ---------- Recommendations (drafts hidden until published:true in data.js) ---------- */
const realTestimonials = DATA.testimonials.filter((t) => t.published);
if (realTestimonials.length) {
  $("#testimonialGrid").innerHTML = realTestimonials.map((t) => `
    <article class="card testi-card">
      <div class="quote">“</div>
      <blockquote>${t.quote}</blockquote>
      <b>${t.name}</b><small>${t.role}</small>
    </article>`).join("");
} else {
  $("#recommendations").style.display = "none";
}

/* ---------- Blog: "What I'm learning" ---------- */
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

/* ---------- Quick contact + QR share ---------- */
$("#quickActions").innerHTML = `
  ${P.whatsapp ? `<a class="btn" href="${P.whatsapp}" target="_blank" rel="noopener">💬 WhatsApp me</a>` : ""}
  <button class="btn btn-ghost" id="copyEmail" type="button">📋 Copy my email</button>
  <a class="btn btn-ghost" href="${P.resume}" download>⬇ Resume (PDF)</a>`;
$("#copyEmail").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(P.email); toast("✅ Email copied: " + P.email); }
  catch { toast(P.email); }
});
$("#qrImg").src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=4&data=${encodeURIComponent(P.siteUrl)}`;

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
  const body = encodeURIComponent(`${f.get("message")}\n\n— ${f.get("name")} (${f.get("email")})`);
  $("#formNote").textContent = "Opening your mail app…";
  location.href = `mailto:${P.email}?subject=${encodeURIComponent("Project enquiry from " + f.get("name"))}&body=${body}`;
});

/* ---------- 3D Scene (Three.js) ---------- */
renderProjects();
attachTilt();
initScene();

function initScene() {
  const canvas = $("#scene"), wrap = $("#scene-wrap");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch { wrap.style.display = "none"; return; } // graceful fallback: CSS gradient stays

  const isMobile = innerWidth < 768;
  renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.5 : 1.75));
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070812, 0.028);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const l1 = new THREE.PointLight(0x8b5cf6, 60); l1.position.set(6, 4, 6); scene.add(l1);
  const l2 = new THREE.PointLight(0x22d3ee, 50); l2.position.set(-6, -3, 4); scene.add(l2);
  const l3 = new THREE.PointLight(0xf472b6, 25); l3.position.set(0, -6, 2); scene.add(l3);

  const group = new THREE.Group();
  group.position.x = isMobile ? 0 : 2.6; // sit right of the headline on desktop
  scene.add(group);

  const knot = new THREE.Mesh(
    new THREE.TorusKnotGeometry(1.55, 0.48, 180, 24),
    new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.25, metalness: 0.55, flatShading: true })
  );
  group.add(knot);

  const cage = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.75, 1),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.35 })
  );
  group.add(cage);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(3.4, 0.035, 12, 140),
    new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.8 })
  );
  ring.rotation.x = Math.PI / 2.6;
  group.add(ring);

  // Floating shards
  const shardGeo = [new THREE.OctahedronGeometry(0.22), new THREE.TetrahedronGeometry(0.26), new THREE.BoxGeometry(0.3, 0.3, 0.3)];
  const shardMats = [0x8b5cf6, 0x22d3ee, 0xf472b6].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.6, flatShading: true }));
  const shards = [];
  let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (isMobile ? 10 : 18); i++) {
    const m = new THREE.Mesh(shardGeo[i % 3], shardMats[i % 3]);
    const a = rnd() * Math.PI * 2, r = 3.4 + rnd() * 3.2;
    m.position.set(Math.cos(a) * r, (rnd() - 0.5) * 5, (rnd() - 0.5) * 4 - 1);
    m.userData = { s: 0.4 + rnd(), p: rnd() * Math.PI * 2, y0: m.position.y };
    shards.push(m); group.add(m);
  }

  // Starfield particles
  const count = isMobile ? 350 : 800;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rnd() - 0.5) * 30; pos[i * 3 + 1] = (rnd() - 0.5) * 16; pos[i * 3 + 2] = -rnd() * 12 - 2;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0x9db4ff, size: 0.045, transparent: true, opacity: 0.85 }));
  scene.add(stars);

  /* Interaction: mouse parallax + drag to spin (with inertia) */
  const target = { x: 0, y: 0 };
  let dragging = false, px = 0, py = 0, velX = 0, velY = 0, extraX = 0, extraY = 0;
  addEventListener("pointermove", (e) => { target.x = e.clientX / innerWidth - 0.5; target.y = e.clientY / innerHeight - 0.5; }, { passive: true });
  canvas.addEventListener("pointerdown", (e) => { dragging = true; px = e.clientX; py = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    velY = (e.clientX - px) * 0.005; velX = (e.clientY - py) * 0.005;
    extraY += velY; extraX += velX; px = e.clientX; py = e.clientY;
  });
  const endDrag = () => (dragging = false);
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  /* Resize */
  function resize() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    group.position.x = w < 900 ? 0 : 2.6;
    group.position.y = w < 900 ? 1.6 : 0;
  }
  addEventListener("resize", resize); resize();

  /* Pause rendering when hero is off-screen or tab hidden — saves battery */
  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(wrap);

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    if (!visible || document.hidden) return;
    const t = clock.getElapsedTime();
    if (!dragging) { extraY += velY; extraX += velX; velY *= 0.95; velX *= 0.95; }

    const scrollP = Math.min(scrollY / innerHeight, 1); // 0→1 through hero
    knot.rotation.set(t * 0.18 + extraX, t * 0.24 + extraY, 0);
    cage.rotation.set(-t * 0.1 - extraX * 0.5, -t * 0.14 - extraY * 0.5, 0);
    ring.rotation.z = t * 0.3;
    if (!reducedMotion) group.rotation.y += ((target.x * 0.5 + scrollP * 1.2) - group.rotation.y) * 0.04;
    group.position.y = (innerWidth < 900 ? 1.6 : 0) - scrollP * 1.4 + Math.sin(t * 0.8) * 0.12;
    shards.forEach((m) => {
      m.rotation.x += 0.01 * m.userData.s; m.rotation.y += 0.013 * m.userData.s;
      m.position.y = m.userData.y0 + Math.sin(t * m.userData.s + m.userData.p) * 0.35;
    });
    stars.rotation.y = t * 0.012;
    camera.position.x += (target.x * 1.4 - camera.position.x) * 0.05;
    camera.position.y += (-target.y * 1.1 - camera.position.y) * 0.05;
    camera.lookAt(group.position.x * 0.55, 0, 0);
    renderer.render(scene, camera);
  });
}
