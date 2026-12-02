// 어디가 · '직접 일정짜기'
// 첫날 도착(예매)이나 시작점에서부터 한 곳씩 차례로 이어 붙인다.
// - 다음 갈 곳은 '마지막으로 넣은 곳' 근처를 종류별(관광·맛집·카페·쇼핑·숙소)로 그때그때 찾음 (Google Places 1회)
// - 넣으면 이동 시간을 더해 시간 자동 계산, 다음 추천은 새 장소 주변에서
// - 이 날 마치기 → 다음 날 숙소에서 다시 시작, '완성'하면 일반 일정으로
(function () {
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CATS = [
    ["sightseeing", "관광", "📍"],
    ["restaurant", "맛집", "🍜"],
    ["cafe", "카페", "☕"],
    ["shopping", "쇼핑", "🛍️"],
    ["hotel", "숙소", "🏨"]
  ];
  const DUR = { sightseeing: 90, restaurant: 60, cafe: 45, shopping: 60, hotel: 30 };
  // 종류별 검색: [검색어, 장소 종류(includedType), 반경 m]
  const QUERY = {
    sightseeing: ["가볼 만한 곳 명소", "tourist_attraction", 4000],
    restaurant: ["맛집", "restaurant", 1500],
    cafe: ["카페", "cafe", 1500],
    shopping: ["쇼핑 시장 거리", null, 3000],
    hotel: ["호텔 숙소", "lodging", 3000]
  };
  const cache = new Map(); // `${cat}|${lat},${lng}|${q}` -> items
  let ui = { cat: null, q: "", items: null, loading: false, err: "" };

  const trip = () => state.activeTrip;
  const building = () => !!(trip() && trip().build && trip().build.active);
  const day = () => state.activeTripDay || 1;
  const dayPlaces = d => (trip().places || []).filter(p => p.day === d)
    .map(p => ({ p, r: parseTimeRange(p.time) })).filter(x => x.r).sort((a, b) => a.r[0] - b.r[0]);

  function destCenter() {
    const name = String(trip().destination || "").split(/[\/,·]/)[0].trim();
    const tables = [typeof DEFAULT_COORDINATES !== "undefined" ? DEFAULT_COORDINATES : {}, typeof CITY_COORDS !== "undefined" ? CITY_COORDS : {}];
    for (const t of tables) for (const k in t) {
      if (name && (name.includes(k) || k.includes(name))) { const v = t[k]; return Array.isArray(v) ? { lat: v[0], lng: v[1] } : v; }
    }
    return null;
  }
  const hasPt = p => p && typeof p.lat === "number" && typeof p.lng === "number";

  // 지금 이어 붙일 기준: 그날 마지막 장소(돌아가는 차편 제외). 없으면 전날 숙소 → 여행지 중심
  function anchor() {
    const d = day();
    const back = x => x.p.category === "transit" && (x.p.intercity === "back" || x.p.leg === "ret");
    const list = dayPlaces(d).filter(x => !back(x));
    const last = list[list.length - 1];
    const startOverride = trip().build.start && trip().build.start[d];
    if (last) {
      const end = startOverride && startOverride > last.r[1] ? startOverride : last.r[1];
      return { name: last.p.name, lat: hasPt(last.p) ? last.p.lat : null, lng: hasPt(last.p) ? last.p.lng : null, end, first: false };
    }
    let base = null;
    for (let k = d - 1; k >= 1 && !base; k--) {
      const prev = dayPlaces(k);
      const stay = prev.filter(x => x.p.category === "hotel" && hasPt(x.p)).pop() || prev.filter(x => hasPt(x.p)).pop();
      if (stay) base = stay.p;
    }
    const c = base || destCenter();
    const wake = trip().wake && trip().wake[d] ? hhmmToMin(trip().wake[d]) : null;
    const start = startOverride || (d === 1 ? 10 * 60 : Math.max(9 * 60, wake !== null ? wake + 60 : 0));
    return { name: base ? base.name : `${String(trip().destination || "").split(/[\/,·]/)[0]} 시내`, lat: c ? c.lat : null, lng: c ? c.lng : null, end: start, first: true };
  }
  // 그날 넘으면 안 되는 시각(마지막 날 돌아가는 차편 출발 전)
  function dayLimit() {
    const d = day();
    const back = dayPlaces(d).find(x => x.p.category === "transit" && (x.p.intercity === "back" || x.p.leg === "ret"));
    return back ? back.r[0] - 30 : null;
  }

  const km = (a, b) => (typeof distanceMeters === "function" ? distanceMeters(a, b) : 0) / 1000;
  function travel(a, b) {
    if (!hasPt(a) || !hasPt(b)) return { min: 20, label: "이동 약 20분" };
    const d = km(a, b);
    if (d < 1.1) { const m = Math.max(5, Math.round(d * 1.25 / 4.5 * 60 / 5) * 5); return { min: m, label: `도보 ${m}분` }; }
    const m = Math.max(10, Math.round((8 + d * 1.3 / 22 * 60) / 5) * 5);
    return { min: m, label: `이동 약 ${m}분` };
  }

  // 시간대에 맞는 기본 종류
  function defaultCat(t) {
    const d = day(), last = d === (trip().days || 1);
    const placed = new Set(dayPlaces(d).map(x => x.p.category));
    if (t >= 11 * 60 + 30 && t <= 13 * 60 + 30) return "restaurant";
    if (t >= 17 * 60 + 30 && t <= 19 * 60 + 30) return "restaurant";
    if (d > 1 && t <= 9 * 60 && !placed.has("restaurant")) return "restaurant";
    if (t >= 20 * 60 + 30 && !last) return "hotel";
    return "sightseeing";
  }
  function mealHint(t) {
    if (t >= 7 * 60 && t <= 9 * 60) return "아침 시간이에요";
    if (t >= 11 * 60 + 30 && t <= 13 * 60 + 30) return "점심 시간이에요";
    if (t >= 17 * 60 + 30 && t <= 19 * 60 + 30) return "저녁 시간이에요";
    if (t >= 20 * 60 + 30) return "이제 숙소로 갈 시간이에요";
    return "";
  }

  async function loadItems(force) {
    const a = anchor();
    if (!hasPt(a)) { ui.items = []; ui.err = "기준 위치를 몰라서 근처를 못 찾아요. 아래 검색으로 첫 장소를 넣어 주세요."; renderPanel(); return; }
    const [q0, type, radius] = QUERY[ui.cat];
    const q = ui.q || q0;
    const key = `${ui.cat}|${a.lat.toFixed(3)},${a.lng.toFixed(3)}|${q}`;
    if (!force && cache.has(key)) { ui.items = cache.get(key); ui.err = ""; renderPanel(); return; }
    if (!window.RoutyAI.hasPlacesKey()) { ui.items = []; ui.err = "로그인하면 근처 장소를 추천해 드려요."; renderPanel(); return; }
    ui.loading = true; ui.err = ""; renderPanel();
    try {
      const res = await window.RoutyAI.placesText(ui.q ? `${ui.q}` : `${String(trip().destination || "").split(/[\/,·]/)[0]} ${q0}`, a.lat, a.lng,
        { includedType: ui.q ? null : type, radius: ui.q ? 8000 : radius });
      const used = new Set((trip().places || []).map(p => p.googlePlaceId).filter(Boolean));
      const names = new Set((trip().places || []).map(p => p.name));
      let items = (res || []).filter(it => it.name && hasPt(it) && !used.has(it.id) && !names.has(it.name));
      if (!ui.q) {
        // 별점·리뷰 수·거리를 함께 보고 고름
        items = items.filter(it => (it.count || 0) >= 10)
          .map(it => Object.assign({}, it, { _s: (it.rating || 0) * Math.log10(10 + (it.count || 0)) - km(a, it) * 0.35 }))
          .sort((x, y) => y._s - x._s);
      }
      items = items.slice(0, 8);
      cache.set(key, items);
      ui.items = items;
    } catch (e) {
      ui.items = []; ui.err = e && e.message ? e.message : "근처 장소를 불러오지 못했어요.";
    } finally { ui.loading = false; renderPanel(); }
  }

  function addItem(it) {
    const t = trip(), d = day(), a = anchor(), cat = ui.cat;
    const mv = travel(a, it);
    const start = a.first ? a.end : a.end + mv.min;
    const dur = DUR[ui.cat] || 60;
    const limit = dayLimit();
    if (limit !== null && start + dur > limit && !window.confirm(`돌아가는 차편 시간(${minutesToHHMM(limit + 30)})에 빠듯해요. 그래도 넣을까요?`)) return;
    const place = {
      id: `custom-build-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      day: d, name: it.name, category: ui.cat === "shopping" ? "shopping" : ui.cat,
      time: `${minutesToHHMM(start)} - ${minutesToHHMM(start + dur)}`,
      lat: it.lat, lng: it.lng, description: it.summary || it.typeLabel || "",
      googlePlaceId: it.id || undefined, autoTopTried: true, fromBuild: true,
      cuisine: ui.cat === "restaurant" ? (it.typeLabel || undefined) : undefined
    };
    if (!a.first && hasPt(a)) place.move = { mode: mv.label.startsWith("도보") ? "walk" : (t.transport === "car" || t.transport === "rental" ? "car" : "bus"), minutes: mv.min };
    t.places.push(place);
    if (it.id && typeof rememberPlaceInfo === "function") rememberPlaceInfo(it.id, it);
    if (t.build.start) delete t.build.start[d];
    if (typeof sortTripPlaces === "function") sortTripPlaces(t, d);
    if (typeof ensurePlacePrices === "function") ensurePlacePrices(t);
    after(`'${it.name}'을(를) ${minutesToHHMM(start)}에 넣었어요.`);
    if (cat === "hotel" && d < (t.days || 1)) setTimeout(() => nextDay(true), 300);
  }

  function removeLast() {
    const t = trip(), d = day();
    const mine = dayPlaces(d).filter(x => x.p.fromBuild).pop();
    if (!mine) return;
    t.places = t.places.filter(p => p !== mine.p);
    after(`'${mine.p.name}'을(를) 뺐어요.`);
  }

  function nextDay(auto) {
    const t = trip();
    if (day() >= (t.days || 1)) return;
    state.activeTripDay = day() + 1;
    ui.cat = null; ui.q = ""; ui.items = null;
    if (typeof renderItineraryAll === "function") renderItineraryAll();
    if (typeof showToast === "function") showToast(auto ? `숙소를 넣었어요. Day ${day()}를 시작해요.` : `Day ${day()}를 시작해요.`, 2500);
    scrollToPanel();
  }

  function finish() {
    const t = trip();
    t.build.active = false;
    t.mealsChecked = true; // 직접 짠 일정은 끼니를 자동으로 채우지 않음
    after("");
    if (typeof showToast === "function") showToast("직접 짠 일정을 완성했어요. 위의 '저장'을 누르면 내 여행에 담겨요.", 4500);
  }

  function after(msg) {
    ui.items = null; ui.q = ""; ui.cat = null;
    if (typeof persistActiveTrip === "function") persistActiveTrip();
    if (typeof renderItineraryAll === "function") renderItineraryAll();
    if (msg && typeof showToast === "function") showToast(msg, 2200);
    scrollToPanel();
  }
  function scrollToPanel() {
    setTimeout(() => { const el = $("build-panel"); if (el && !el.hidden) el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 80);
  }

  // ---------- 패널 ----------
  function renderPanel() {
    const box = $("build-panel");
    const scr = $("screen-itinerary");
    if (!box) return;
    const on = building();
    if (scr) scr.classList.toggle("building", on);
    if (!on) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    const t = trip(), d = day(), days = t.days || 1;
    const a = anchor();
    // 기준 장소·시각이 바뀌면(예매 반영, 다른 날로 이동 등) 시간에 맞는 종류로 다시 추천
    const akey = `${d}|${a.name}|${a.end}`;
    if (ui.akey !== akey) { ui.akey = akey; ui.cat = null; ui.items = null; ui.q = ""; ui.err = ""; }
    if (!ui.cat) ui.cat = defaultCat(a.end);
    const hint = mealHint(a.end);
    const limit = dayLimit();
    const placedToday = dayPlaces(d).filter(x => x.p.fromBuild).length;
    const total = (t.places || []).filter(p => p.fromBuild).length;
    box.innerHTML = `
      <div class="bp-head">
        <div><b>직접 일정짜기</b><small>Day ${d}/${days} · 지금까지 ${total}곳</small></div>
        <button type="button" class="btn btn-sm btn-primary" id="bp-finish" ${total ? "" : "disabled"}>완성</button>
      </div>
      <div class="bp-next">
        <span class="bp-from"><b>${esc(a.name)}</b>${a.first ? "에서 시작" : "에서 이어서"}</span>
        <label class="bp-time">
          <input type="time" id="bp-time" value="${minutesToHHMM(a.end)}" step="300" aria-label="다음 일정 시작 시각">
        </label>
      </div>
      ${hint ? `<p class="bp-hint">${hint}${limit !== null ? ` · 돌아가는 차편까지 ${Math.max(0, Math.round((limit + 30 - a.end) / 60 * 10) / 10)}시간` : ""}</p>` : limit !== null ? `<p class="bp-hint">돌아가는 차편까지 ${Math.max(0, Math.round((limit + 30 - a.end) / 60 * 10) / 10)}시간 남았어요</p>` : ""}
      <div class="bp-cats" role="tablist">${CATS.filter(([k]) => k !== "hotel" || d < days).map(([k, l, e]) =>
        `<button type="button" class="bp-cat ${ui.cat === k ? "on" : ""}" data-cat="${k}">${e} ${l}</button>`).join("")}</div>
      <form class="bp-search" id="bp-search"><input type="search" id="bp-q" placeholder="장소 이름으로 찾기 (예: 해운대, 돼지국밥)" value="${esc(ui.q)}" autocomplete="off"><button type="submit" class="btn btn-sm btn-secondary">찾기</button></form>
      <div class="bp-list">${ui.loading ? `<p class="settings-hint">${esc(a.name)} 근처를 찾는 중…</p>`
        : ui.err ? `<p class="settings-hint">${esc(ui.err)}</p>`
        : ui.items === null ? "" : !ui.items.length ? `<p class="settings-hint">근처에서 찾지 못했어요. 다른 종류를 고르거나 이름으로 찾아보세요.</p>`
        : ui.items.map((it, i) => { const mv = travel(a, it); return `
          <div class="bp-item">
            <div class="bp-info"><b>${esc(it.name)}</b><small>${it.rating ? `★ ${it.rating}${it.count ? ` (${Number(it.count).toLocaleString("ko-KR")})` : ""} · ` : ""}${a.first ? "" : `${mv.label} · `}${esc(it.typeLabel || it.address || "")}</small></div>
            <button type="button" class="btn btn-sm btn-primary" data-add="${i}">넣기</button>
          </div>`; }).join("")}</div>
      <div class="bp-foot">
        ${placedToday ? `<button type="button" class="acct-link" id="bp-undo">방금 넣은 곳 빼기</button>` : "<span></span>"}
        ${d < days ? `<button type="button" class="btn btn-sm btn-secondary" id="bp-next">이 날 마치기 → Day ${d + 1}</button>` : ""}
      </div>`;
    box.querySelectorAll("[data-cat]").forEach(b => b.addEventListener("click", () => { ui.cat = b.dataset.cat; ui.q = ""; loadItems(); }));
    box.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => addItem(ui.items[Number(b.dataset.add)])));
    $("bp-search").addEventListener("submit", e => { e.preventDefault(); ui.q = $("bp-q").value.trim(); loadItems(); });
    $("bp-time").addEventListener("change", e => {
      const v = hhmmToMin(e.target.value);
      if (v === null || isNaN(v)) return;
      t.build.start = t.build.start || {};
      t.build.start[d] = v;
      ui.cat = defaultCat(v); ui.items = null;
      if (typeof persistActiveTrip === "function") persistActiveTrip();
      renderPanel();
    });
    const u = $("bp-undo"); if (u) u.addEventListener("click", removeLast);
    const n = $("bp-next"); if (n) n.addEventListener("click", () => nextDay(false));
    $("bp-finish").addEventListener("click", finish);
    if (ui.items === null && !ui.loading && !ui.err) loadItems();
  }
  window.renderBuildPanel = renderPanel;

  // ---------- 시작 ----------
  window.startBuildPlanner = function (input) {
    const t = {
      id: `trip-${Date.now()}`,
      destination: input.destination,
      origin: input.origin || DEFAULT_ORIGIN,
      days: input.days,
      budget: input.budget,
      budgetPlan: input.budgetPlan,
      style: input.styles && input.styles[0],
      styles: input.styles,
      party: input.party,
      people: input.people,
      transport: input.transport || "auto",
      startDate: input.startDate,
      wake: input.wake ? Object.fromEntries(Array.from({ length: input.days }, (_, i) => [i + 1, input.wake])) : undefined,
      request: input.request,
      meals: input.meals,
      title: `${input.destination} ${input.days > 1 ? `${input.days - 1}박 ${input.days}일` : "당일"} (직접 짠 일정)`,
      summary: "한 곳씩 직접 골라 차례로 이어 붙인 일정이에요.",
      places: [],
      source: "build",
      build: { active: true, start: {} },
      mealsChecked: true, mealWin1: true,
      createdAt: Date.now()
    };
    ensureTripShape(t);
    state.activeTrip = t;
    state.activeTripDay = 1;
    ui = { cat: null, q: "", items: null, loading: false, err: "" };
    saveDraft();
    document.getElementById("input-destination").value = "";
    document.getElementById("input-request").value = "";
    if (typeof clearBookedBox === "function") clearBookedBox();
    if (window.plannerGoStep) window.plannerGoStep(1);
    showItineraryView();
    if (input.booked) applyBookedToTrip(state.activeTrip, input.booked);
    showToast("첫날 시작점부터 한 곳씩 골라 넣어 보세요.", 3500);
    scrollToPanel();
  };
})();
