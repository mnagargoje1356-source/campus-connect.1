(() => {
  const DEFAULT_USER = "22222222-2222-2222-2222-222222222222";
  const app = document.querySelector("#app");
  const state = { events: [], registrations: [], search: "", category: "All", loaded: false, error: "" };
  const categories = ["All", "AI", "Robotics", "Open Source", "Workshops", "Community"];
  const themes = {
    AI: { color: "#e9e5ff", icon: "✺", label: "AI & machine learning" },
    Robotics: { color: "#dff3f0", icon: "⌘", label: "Robotics" },
    "Open Source": { color: "#fff0dc", icon: "⌥", label: "Open source" },
    Workshops: { color: "#e4f0ff", icon: "✳", label: "Workshop" },
    Community: { color: "#fce8f1", icon: "♡", label: "Community" },
    Campus: { color: "#e9e5ff", icon: "✦", label: "Campus event" },
  };
  const userId = () => localStorage.getItem("campusconnect-user-id") || DEFAULT_USER;
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const val = (obj, keys, fallback = "") => {
    for (const key of keys) if (obj?.[key] != null && obj[key] !== "") return obj[key];
    return fallback;
  };
  function eventId(event) { return String(val(event, ["id", "event_id"], "")); }
  function title(event) { return val(event, ["title", "name"], "Campus event"); }
  function category(event) {
    const explicit = val(event, ["category", "type", "tag"]);
    if (explicit) return String(explicit);
    const text = title(event).toLowerCase();
    if (/robot|rover|drone|hardware/.test(text)) return "Robotics";
    if (/open.?source|github|oss/.test(text)) return "Open Source";
    if (/ai|machine learning|ml |llm/.test(text)) return "AI";
    if (/workshop|lab|build|sprint|hack/.test(text)) return "Workshops";
    return "Campus";
  }
  function theme(event) { return themes[category(event)] || themes.Campus; }
  function dateText(event) {
    const date = val(event, ["event_date", "date", "start_time", "starts_at", "start_at", "datetime"]);
    if (!date) return "Date to be announced";
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? String(date) : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(parsed);
  }
  function timeText(event) {
    const time = val(event, ["event_time", "time", "start_time", "starts_at", "start_at"]);
    if (!time) return "";
    const parsed = new Date(time);
    if (!Number.isNaN(parsed.getTime()) && String(time).includes("T")) return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(parsed);
    return String(time);
  }
  function location(event) { return val(event, ["location", "venue", "place"], "Location to be announced"); }
  function capacity(event) {
    const n = Number(val(event, ["capacity", "seats", "max_attendees"], 0));
    const booked = Number(val(event, ["booked_seats", "attendee_count", "registered_count"], 0));
    return { total: n, left: Math.max(0, n - booked), full: n > 0 && booked >= n };
  }
  async function api(path, options = {}) {
    const response = await fetch(path, { ...options, headers: { "Content-Type": "application/json", "X-User-ID": userId(), ...options.headers } });
    const raw = await response.text();
    let body;
    try { body = raw ? JSON.parse(raw) : null; } catch { body = raw; }
    if (!response.ok) {
      const message = body?.detail || body?.message || `Request failed (${response.status})`;
      throw Object.assign(new Error(String(message)), { status: response.status });
    }
    return body;
  }
  function toast(message, error = false) {
    const el = document.querySelector("#toast"); el.textContent = message; el.classList.toggle("error", error); el.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 3200);
  }
  function setProfile() {
    const id = localStorage.getItem("campusconnect-user-id");
    document.querySelector("#profile-name").textContent = id ? `Student · ${id.slice(0, 8)}` : "Student";
    document.querySelector("#avatar")?.replaceChildren();
  }
  function updateNav() {
    const route = location.hash.replace(/^#\/?/, "").split("?")[0];
    document.querySelectorAll("[data-nav]").forEach((el) => el.classList.toggle("active", el.dataset.nav === (route === "registrations" ? "registrations" : "explore")));
    const count = document.querySelector("#nav-count"); count.textContent = String(state.registrations.length); count.hidden = !state.registrations.length;
  }
  function cover(event, extra = "") {
    const t = theme(event);
    const image = val(event, ["image_url", "image", "cover_image", "thumbnail"]);
    return `<div class="card-cover ${extra}" style="--cover:${esc(t.color)}">${image ? `<img src="${esc(image)}" alt="${esc(title(event))}">` : ""}<span class="cover-shape"></span><span class="cover-label">${esc(t.label)}</span>${image ? "" : `<span class="cover-symbol" aria-hidden="true">${esc(t.icon)}</span>`}</div>`;
  }
  function eventCard(event) {
    const seats = capacity(event); const id = eventId(event); const desc = val(event, ["description", "summary"]);
    return `<article class="event-card">${cover(event)}<div class="card-body"><div class="card-title-row"><h3 class="card-title">${esc(title(event))}</h3>${seats.total ? `<span class="capacity ${seats.left <= 3 ? "low" : ""}">${seats.full ? "FULL" : `${seats.left} left`}</span>` : ""}</div><div class="card-meta"><div class="meta-line"><span class="meta-icon" aria-hidden="true">◷</span><span>${esc(dateText(event))}${timeText(event) ? ` · ${esc(timeText(event))}` : ""}</span></div><div class="meta-line"><span class="meta-icon" aria-hidden="true">⌖</span><span>${esc(location(event))}</span></div></div>${desc ? `<p class="card-description">${esc(String(desc).slice(0, 108))}${String(desc).length > 108 ? "…" : ""}</p>` : ""}<div class="card-bottom"><a class="button wide" href="#/event/${encodeURIComponent(id)}">View details <span aria-hidden="true">→</span></a></div></div></article>`;
  }
  function emptyBlock(icon, heading, copy, action = "") {
    return `<div class="empty"><div class="empty-icon" aria-hidden="true">${icon}</div><h3>${heading}</h3><p>${copy}</p>${action}</div>`;
  }
  function renderExplore() {
    const filtered = state.events.filter((e) => {
      const matchesSearch = `${title(e)} ${val(e, ["description", "summary"])} ${location(e)} ${category(e)}`.toLowerCase().includes(state.search.toLowerCase());
      const matchesCategory = state.category === "All" || category(e).toLowerCase() === state.category.toLowerCase() || (state.category === "Workshops" && /workshop|lab|build|sprint|hack/i.test(title(e)));
      return matchesSearch && matchesCategory;
    });
    app.innerHTML = `<section class="hero"><div><div class="eyebrow">Your campus, your community</div><h1>Find your next campus experience.</h1><p>Discover hands-on workshops, robotics demos, and ideas worth building with people across campus.</p></div><div class="hero-art" aria-hidden="true"><span class="art-orbit"></span><span class="art-orbit two"></span><div class="art-card"><div class="art-card-top"><span>UP NEXT · CAMPUS</span><span class="art-dot">✳</span></div><strong>Good ideas happen together.</strong><span class="art-pill">${state.events.length} events to explore</span><div class="art-lines"></div><div class="art-lines short"></div></div></div></section><section><div class="section-heading"><h2>Explore events</h2><span class="result-count">${filtered.length} ${filtered.length === 1 ? "event" : "events"}</span></div><div class="toolbar"><label class="search-wrap"><input class="search" id="event-search" type="search" placeholder="Search events, topics, places…" value="${esc(state.search)}" aria-label="Search events"></label><div class="filters" role="group" aria-label="Filter by category">${categories.map((c) => `<button class="filter ${state.category === c ? "active" : ""}" type="button" data-category="${esc(c)}" aria-pressed="${state.category === c}">${esc(c)}</button>`).join("")}</div></div><div class="event-grid" id="event-grid">${!state.loaded ? `<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>` : state.error ? `<div class="error-state"><h3>We couldn't load campus events</h3><p>${esc(state.error)}. Check your connection and try again.</p><button class="button" id="retry-events" type="button">Try again</button></div>` : filtered.length ? filtered.map(eventCard).join("") : emptyBlock("✧", state.events.length ? "No events match those filters" : "Your next campus story starts here", state.events.length ? "Try a different search or category." : "There are no events to show right now. Check back soon.", state.events.length ? `<button class="button secondary" id="clear-filters" type="button">Clear filters</button>` : "")}</div></section>`;
    const search = document.querySelector("#event-search"); search.addEventListener("input", () => { state.search = search.value; const pos = search.selectionStart; renderExplore(); const next = document.querySelector("#event-search"); next.focus(); next.setSelectionRange(pos, pos); });
    document.querySelectorAll("[data-category]").forEach((button) => button.addEventListener("click", () => { state.category = button.dataset.category; renderExplore(); }));
    document.querySelector("#clear-filters")?.addEventListener("click", () => { state.search = ""; state.category = "All"; renderExplore(); });
    document.querySelector("#retry-events")?.addEventListener("click", loadEvents);
  }
  async function loadEvents() {
    state.loaded = false; renderExplore();
    try { const data = await api("/api/events"); state.events = Array.isArray(data) ? data : []; }
    catch (error) { state.events = []; state.error = error.message; state.loaded = true; renderExplore(); return; }
    state.error = ""; state.loaded = true; renderExplore();
  }
  function registrationFor(id) { return state.registrations.find((r) => String(val(r, ["event_id"])) === String(id) || String(val(r, ["events", "event"] )?.id || "") === String(id)); }
  async function loadRegistrations() {
    try { const data = await api("/api/me/registrations"); state.registrations = Array.isArray(data) ? data : []; }
    catch { state.registrations = []; }
    updateNav();
  }
  async function renderEventDetail(id) {
    app.innerHTML = `<a class="back-link" href="#/">← Back to events</a><div class="detail-layout"><div class="skeleton"></div><div class="skeleton"></div></div>`;
    try {
      const event = await api(`/api/events/${encodeURIComponent(id)}`); const seats = capacity(event); const registered = Boolean(registrationFor(id));
      app.innerHTML = `<a class="back-link" href="#/">← Back to events</a><div class="detail-layout"><article class="detail-card">${cover(event, "detail-cover")}<div class="detail-content"><div class="eyebrow">${esc(category(event))}</div><h1>${esc(title(event))}</h1><div class="detail-meta"><span class="meta-chip">◷ &nbsp;${esc(dateText(event))}${timeText(event) ? ` · ${esc(timeText(event))}` : ""}</span><span class="meta-chip">⌖ &nbsp;${esc(location(event))}</span></div><h2>About this event</h2><p>${esc(val(event, ["description", "summary"], "More details about this event will be shared by the organizer soon."))}</p></div></article><aside class="side-card"><h2>Save your spot</h2><p>Join your campus community at this event.</p>${seats.total ? `<div class="seat-meter"><span style="width:${Math.min(100, Math.max(0, ((seats.total - seats.left) / seats.total) * 100))}%"></span></div><div class="seat-copy"><span>${seats.full ? "No seats remaining" : `${seats.left} ${seats.left === 1 ? "seat" : "seats"} left`}</span><span>${seats.total} total</span></div>` : `<div class="seat-copy"><span>Registration available</span></div>`}<button class="button wide ${registered ? "registered" : ""}" id="register-button" type="button" ${seats.full || registered ? "disabled" : ""}>${registered ? "✓  You're registered" : seats.full ? "Event is full" : "Register for this event  →"}</button><p style="margin:13px 0 0;text-align:center;font-size:11px">Your registration is saved to your student profile.</p></aside></div>`;
      document.querySelector("#register-button").addEventListener("click", async (buttonEvent) => {
        const button = buttonEvent.currentTarget; button.disabled = true; button.textContent = "Saving your spot…";
        try { await api("/api/registrations", { method: "POST", body: JSON.stringify({ event_id: id }) }); await loadRegistrations(); toast("You're registered. See you there!"); location.hash = "#/registrations"; }
        catch (error) { button.disabled = false; button.textContent = "Register for this event  →"; if (error.status === 409 && /DUPLICATE/i.test(error.message)) { await loadRegistrations(); toast("You're already registered for this event."); button.textContent = "✓  You're registered"; button.disabled = true; button.classList.add("registered"); } else if (error.status === 409 && /EVENT_FULL/i.test(error.message)) { toast("This event just filled up.", true); button.textContent = "Event is full"; button.disabled = true; } else toast(error.message || "Registration couldn't be completed.", true); }
      });
    } catch (error) { app.innerHTML = `<a class="back-link" href="#/">← Back to events</a>${emptyBlock("⌕", "Event not found", "This event may have been removed or the link is out of date.", `<a class="button" href="#/">Browse events</a>`)}`; }
  }
  function renderRegistrations() {
    const entries = state.registrations.map((r) => {
      const event = r.events || r.event || r; return { ...event, id: val(event, ["id", "event_id"], val(r, ["event_id"])), registeredAt: val(r, ["created_at"]) };
    });
    app.innerHTML = `<section class="registrations-top"><div><div class="eyebrow">Your plans</div><h1 class="page-title">My registrations</h1><p>All the campus experiences you’ve saved a seat for.</p></div><a class="button secondary" href="#/">＋ &nbsp;Discover events</a></section>${entries.length ? `<section class="registration-list" aria-label="My registrations">${entries.map((e) => `<a class="registration-row" href="#/event/${encodeURIComponent(eventId(e))}"><div><h3>${esc(title(e))}</h3><p>${esc(dateText(e))}${timeText(e) ? ` · ${esc(timeText(e))}` : ""} · ${esc(location(e))}</p></div><span class="status"><span aria-hidden="true">✓</span> Registered</span></a>`).join("")}</section>` : `<div class="registration-list">${emptyBlock("▤", "No registrations yet", "Once you find an event that sounds fun, your saved spot will show up here.", `<a class="button" href="#/">Explore campus events &nbsp; →</a>`)}</div>`}`;
  }
  async function renderRoute() {
    updateNav(); const route = location.hash.replace(/^#\/?/, "");
    if (!state.loaded) await loadEvents();
    if (route.startsWith("event/")) { const id = decodeURIComponent(route.slice(6).split("?")[0]); await Promise.all([loadRegistrations(), renderEventDetail(id)]); }
    else if (route.startsWith("registrations")) { await loadRegistrations(); renderRegistrations(); }
    else renderExplore();
    updateNav();
  }
  document.querySelector("#profile-button").addEventListener("click", () => {
    const current = localStorage.getItem("campusconnect-user-id") || DEFAULT_USER;
    const next = window.prompt("Student ID for your CampusConnect profile:", current);
    if (next == null) return;
    const clean = next.trim(); if (!clean) { toast("Enter a student ID to use your profile.", true); return; }
    localStorage.setItem("campusconnect-user-id", clean); setProfile(); state.registrations = []; renderRoute(); toast("Student profile updated.");
  });
  window.addEventListener("hashchange", renderRoute);
  setProfile(); renderRoute();
})();
