// 어디가 · 장소 '바꾸기': AI가 짠(또는 직접 넣은) 일정에서 마음에 안 드는 곳을 하나씩 근처 다른 곳으로
// - 같은 시간 자리는 그대로, 장소만 바뀜(되돌리기 가능)
// - 기본은 같은 종류, 다른 종류(예: 관광 → 카페)로도 바꿀 수 있고 이름 검색도 됨
// - 근처 = 바꿀 장소 위치(없으면 앞 장소 → 여행지 중심). Google Places 1회, 같은 조건은 다시 찾지 않음
(function () {
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CATS = [["sightseeing", "관광", "📍"], ["restaurant", "맛집", "🍜"], ["cafe", "카페", "☕"], ["shopping", "쇼핑", "🛍️"], ["hotel", "숙소", "🏨"]];
  const QUERY = {
    sightseeing: ["가볼 만한 곳 명소", "tourist_attraction", 4000],
    restaurant: ["맛집", "restaurant", 1500],
    cafe: ["카페", "cafe", 1500],
    shopping: ["쇼핑 시장 거리", null, 3000],
    hotel: ["호텔 숙소", "lodging", 3000]
  };
  const cache = new Map();
  let S = null; // { placeId, cat, q, items, loading, err, center }

  const hasPt = p => p && typeof p.lat === "number" && typeof p.lng === "number";
  const km = (a, b) => (typeof distanceMeters === "function" ? distanceMeters(a, b) : 0) / 1000;
  const city = () => String((state.activeTrip && state.activeTrip.destination) || "").split(/[\/,·]/)[0].trim();

  function centerFor(place) {
    if (hasPt(place)) return { lat: place.lat, lng: place.lng };
    const t = state.activeTrip;
    const same = t.places.filter(p => p.day === place.day && hasPt(p))
      .map(p => ({ p, r: parseTimeRange(p.time) })).filter(x => x.r);
    const r0 = parseTimeRange(place.time);
    const prev = same.filter(x => r0 && x.r[0] < r0[0]).pop() || same[0];
    if (prev) return { lat: prev.p.lat, lng: prev.p.lng };
    const tables = [typeof DEFAULT_COORDINATES !== "undefined" ? DEFAULT_COORDINATES : {}, typeof CITY_COORDS !== "undefined" ? CITY_COORDS : {}];
    for (const tb of tables) for (const k in tb) if (city() && (city().includes(k) || k.includes(city()))) { const v = tb[k]; return Array.isArray(v) ? { lat: v[0], lng: v[1] } : v; }
    return null;
  }

  function sheet() {
    let el = $("swap-sheet");
    if (!el) {
      el = document.createElement("div");
      el.id = "swap-sheet";
      el.className = "modal-overlay collab-overlay";
      el.innerHTML = `<div class="collab-panel" role="dialog" aria-modal="true" aria-label="다른 곳으로 바꾸기"><div class="collab-head"><h3 id="swap-title">다른 곳으로 바꾸기</h3><button type="button" class="btn-close-modal" id="swap-close" aria-label="닫기">✕</button></div><div class="collab-body" id="swap-body"></div></div>`;
      document.body.appendChild(el);
      el.addEventListener("click", e => { if (e.target === el) close(); });
      el.querySelector("#swap-close").addEventListener("click", close);
    }
    return el;
  }
  function close() { const el = $("swap-sheet"); if (el) el.classList.remove("active"); S = null; }

  window.openSwapSheet = function (placeId) {
    const place = state.activeTrip && state.activeTrip.places.find(p => p.id === placeId);
    if (!place) return;
    const cat = QUERY[place.category] ? place.category : "sightseeing";
    S = { placeId, cat, q: "", items: null, loading: false, err: "", center: centerFor(place) };
    sheet().classList.add("active");
    render();
    load();
  };

  async function load() {
    if (!S) return;
    const place = state.activeTrip.places.find(p => p.id === S.placeId);
    if (!place) return close();
    if (!S.center) { S.items = []; S.err = "위치를 몰라서 근처를 못 찾아요. 이름으로 찾아보세요."; return render(); }
    if (!window.RoutyAI.hasPlacesKey()) { S.items = []; S.err = "로그인하면 근처 다른 곳을 추천해 드려요."; return render(); }
    const [q0, type, radius] = QUERY[S.cat];
    const key = `${S.cat}|${S.center.lat.toFixed(3)},${S.center.lng.toFixed(3)}|${S.q}`;
    if (cache.has(key)) { S.items = cache.get(key); S.err = ""; return render(); }
    S.loading = true; S.err = ""; render();
    const mine = S;
    try {
      const res = await window.RoutyAI.placesText(S.q || `${city()} ${q0}`, S.center.lat, S.center.lng, { includedType: S.q ? null : type, radius: S.q ? 8000 : radius });
      const t = state.activeTrip;
      const used = new Set(t.places.map(p => p.googlePlaceId).filter(Boolean));
      const names = new Set(t.places.map(p => p.name));
      let items = (res || []).filter(it => it.name && hasPt(it) && !used.has(it.id) && !names.has(it.name));
      if (!S.q) items = items.filter(it => (it.count || 0) >= 10)
        .map(it => Object.assign({}, it, { _s: (it.rating || 0) * Math.log10(10 + (it.count || 0)) - km(S.center, it) * 0.35 }))
        .sort((a, b) => b._s - a._s);
      items = items.slice(0, 8);
      cache.set(key, items);
      if (S === mine) S.items = items;
    } catch (e) {
      if (S === mine) { S.items = []; S.err = e && e.message ? e.message : "근처 장소를 불러오지 못했어요."; }
    } finally { if (S === mine) { S.loading = false; render(); } }
  }

  function render() {
    const body = $("swap-body");
    if (!body || !S) return;
    const place = state.activeTrip.places.find(p => p.id === S.placeId);
    if (!place) return close();
    const r = parseTimeRange(place.time);
    $("swap-title").textContent = `'${place.name}' 바꾸기`;
    body.innerHTML = `
      <p class="settings-desc">${r ? `Day ${place.day} · ${minutesToHHMM(r[0])}~${minutesToHHMM(r[1])} 자리는 그대로 두고 장소만 바꿔요.` : "시간은 그대로 두고 장소만 바꿔요."}</p>
      <div class="bp-cats" role="tablist">${CATS.map(([k, l, e]) => `<button type="button" class="bp-cat ${S.cat === k ? "on" : ""}" data-cat="${k}">${e} ${l}</button>`).join("")}</div>
      <form class="bp-search" id="swap-search"><input type="search" id="swap-q" placeholder="이름으로 찾기 (예: 해동용궁사)" value="${esc(S.q)}" autocomplete="off"><button type="submit" class="btn btn-sm btn-secondary">찾기</button></form>
      <div class="bp-list">${S.loading ? `<p class="settings-hint">근처를 찾는 중…</p>`
        : S.err ? `<p class="settings-hint">${esc(S.err)}</p>`
        : S.items === null ? "" : !S.items.length ? `<p class="settings-hint">근처에서 찾지 못했어요. 다른 종류를 고르거나 이름으로 찾아보세요.</p>`
        : S.items.map((it, i) => {
          const d = S.center ? km(S.center, it) : null;
          const dist = d === null ? "" : d < 1 ? `${Math.round(d * 1000)}m` : `${d.toFixed(1)}km`;
          return `<div class="bp-item">
            <div class="bp-info"><b>${esc(it.name)}</b><small>${it.rating ? `★ ${it.rating}${it.count ? ` (${Number(it.count).toLocaleString("ko-KR")})` : ""} · ` : ""}${dist ? `지금 자리에서 ${dist} · ` : ""}${esc(it.typeLabel || it.address || "")}</small></div>
            <button type="button" class="btn btn-sm btn-primary" data-pick="${i}">이걸로</button>
          </div>`; }).join("")}</div>`;
    body.querySelectorAll("[data-cat]").forEach(b => b.addEventListener("click", () => { S.cat = b.dataset.cat; S.q = ""; S.items = null; load(); }));
    body.querySelectorAll("[data-pick]").forEach(b => b.addEventListener("click", () => pick(S.items[Number(b.dataset.pick)])));
    $("swap-search").addEventListener("submit", e => { e.preventDefault(); S.q = $("swap-q").value.trim(); S.items = null; load(); });
  }

  function pick(it) {
    if (!S || !it) return;
    const t = state.activeTrip;
    const place = t.places.find(p => p.id === S.placeId);
    if (!place) return close();
    const cat = S.cat;
    const oldName = place.name;
    withUndo(`'${oldName}' → '${it.name}'(으)로 바꿨어요.`, () => {
      const prev = { name: place.name, searchName: place.searchName || "", lat: place.lat, lng: place.lng, description: place.description || "", price: place.price, category: place.category };
      place.alternatives = [prev].concat((place.alternatives || []).filter(a => a.name !== it.name)).slice(0, 5);
      place.name = it.name;
      place.searchName = "";
      place.lat = it.lat;
      place.lng = it.lng;
      place.category = cat === "shopping" ? "shopping" : cat;
      place.description = it.summary || "";
      place.googlePlaceId = it.id || undefined;
      place.cuisine = cat === "restaurant" ? (it.typeLabel || undefined) : undefined;
      place.coordMissing = false; place.coordFixed = false;
      delete place.autoTop; delete place.mealSlot;
      place.autoTopTried = true;
      place.swapped = true;
      delete place.price; delete place.priceNote; delete place.priceEstimated; // 새 장소 기준으로 다시 어림
      if (it.id && typeof rememberPlaceInfo === "function") rememberPlaceInfo(it.id, it);
      if (typeof ensurePlacePrices === "function") ensurePlacePrices(t);
    });
    close();
  }

  // 카드 버튼: 교통·공항 이동을 뺀 모든 장소
  window.swapChipHtml = function (place, small) {
    if (!place || place.category === "transit" || place.intercity) return "";
    return `<button class="chip-btn chip-swap" data-action="swap" data-id="${esc(place.id)}">${window.icon("undo", 16)}${small ? "다른 곳으로" : "바꾸기"}</button>`;
  };
})();
