// 어디가 계정·동기화 (Supabase)
// - 가입: 약관 동의 → 이메일·비밀번호 → 메일 확인 → 닉네임
// - 로그인: 이메일·비밀번호(+ 2단계 인증을 켰으면 OTP 앱 코드), 비밀번호 찾기, 메일 링크
// - 내 여행(state.savedTrips)을 사용자별 trips 테이블과 주고받음. 기기에 먼저 저장(오프라인 우선)
// - 외부 라이브러리 없이 fetch로 Supabase Auth·REST API를 직접 부름
// 공개해도 되는 값만 둠: 프로젝트 주소 + publishable 키 + (있으면) 캡차 사이트 키
(function () {
  const SB_URL = "https://uasqxglbitrmjsgqoqbx.supabase.co";
  const SB_KEY = "sb_publishable_0JweVRl_2PmxG5v9WSYFxQ_bFPKBkgV";
  // Cloudflare Turnstile 사이트 키(공개용). 비어 있으면 캡차 없이 동작.
  // 넣은 뒤 Supabase 대시보드 Attack Protection에서 캡차를 켜야 실제로 검사됨
  const TURNSTILE_SITEKEY = "";
  const TERMS_VERSION = "2026-12-02";
  const K_SESSION = "routy_sb_session";
  const K_PUSHED = "routy_sync_pushed"; // 서버와 마지막으로 맞춘 일정별 내용 지문 {id: hash}
  const K_LAST = "routy_sync_last";     // 마지막 동기화 시각(ms)
  const K_PENDING_EMAIL = "routy_sb_email";
  const K_SHARED = "routy_sync_shared"; // 같이 짜는 일정: id -> { h: 내용 지문, v: 서버 버전, role }

  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  let session = ls.get(K_SESSION, null);
  let status = { busy: false, error: "", last: ls.get(K_LAST, 0) };
  const listeners = new Set();
  const emit = () => listeners.forEach(fn => { try { fn(api.info()); } catch (e) {} });

  // --- 메일 링크로 돌아온 경우: 주소의 #access_token=... 을 읽어 로그인 (앱 라우터보다 먼저) ---
  (function readRedirect() {
    const h = location.hash || "";
    if (!/access_token=|error_description=/.test(h)) return;
    const p = new URLSearchParams(h.replace(/^#/, ""));
    if (p.get("access_token") && p.get("refresh_token")) {
      session = {
        access_token: p.get("access_token"),
        refresh_token: p.get("refresh_token"),
        expires_at: Date.now() + (Number(p.get("expires_in")) || 3600) * 1000,
        user: null
      };
      ls.set(K_SESSION, session);
      status.justSignedIn = true;
      status.linkType = p.get("type") || "";
    } else if (p.get("error_description")) {
      status.error = p.get("error_code") === "otp_expired" ? "메일 링크가 만료됐어요. 다시 받아 주세요." : "로그인하지 못했어요. 다시 시도해 주세요.";
    }
    history.replaceState(null, "", location.pathname + location.search + (p.get("type") === "recovery" ? "#/settings" : ""));
  })();

  async function req(path, { method = "GET", body, auth = true, headers = {} } = {}) {
    const h = Object.assign({ apikey: SB_KEY, "Content-Type": "application/json" }, headers);
    if (auth) {
      const token = await accessToken();
      if (!token) throw Object.assign(new Error("로그인이 필요해요"), { code: "signed_out" });
      h.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(SB_URL + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!res.ok) {
      const msg = (data && (data.msg || data.message || data.error_description || data.error)) || `HTTP ${res.status}`;
      throw Object.assign(new Error(msg), { status: res.status, data });
    }
    return data;
  }

  // JWT 안의 로그인 단계(aal1: 비밀번호까지, aal2: 2단계 인증까지)
  function jwtClaims(token) {
    try {
      const b = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(decodeURIComponent(escape(atob(b + "===".slice((b.length + 3) % 4)))));
    } catch (e) { return {}; }
  }
  const aal = () => (session && jwtClaims(session.access_token).aal) || "aal1";

  function pickUser(u) {
    if (!u) return null;
    const meta = u.user_metadata || {};
    return {
      id: u.id, email: u.email,
      nickname: meta.nickname || "",
      factors: (u.factors || []).map(f => ({ id: f.id, type: f.factor_type, status: f.status, name: f.friendly_name || "" }))
    };
  }
  function saveSession(s) {
    session = {
      access_token: s.access_token,
      refresh_token: s.refresh_token,
      expires_at: Date.now() + (Number(s.expires_in) || 3600) * 1000,
      user: s.user ? pickUser(s.user) : (session && session.user) || null
    };
    ls.set(K_SESSION, session);
  }
  async function loadUser() {
    if (!session) return null;
    const u = await req("/auth/v1/user");
    session.user = pickUser(u);
    ls.set(K_SESSION, session);
    return session.user;
  }
  const verifiedFactor = () => session && session.user && (session.user.factors || []).find(f => f.status === "verified" && f.type === "totp");
  const needMfa = () => !!(session && verifiedFactor() && aal() !== "aal2");
  const needProfile = () => !!(session && session.user && !needMfa() && !session.user.nickname);

  let refreshing = null;
  async function refreshNow() {
    if (!refreshing) {
      refreshing = (async () => {
        try {
          const s = await req("/auth/v1/token?grant_type=refresh_token", { method: "POST", auth: false, body: { refresh_token: session.refresh_token } });
          saveSession(s);
        } catch (e) {
          if (e.status && e.status < 500) { clearSession(); status.error = "로그인이 만료됐어요. 다시 로그인해 주세요."; }
          throw e;
        } finally { refreshing = null; }
      })();
    }
    return refreshing;
  }
  async function accessToken() {
    if (!session) return null;
    if (session.expires_at - 60000 > Date.now()) return session.access_token;
    await refreshNow();
    return session && session.access_token;
  }

  function clearSession() {
    session = null;
    ls.del(K_SESSION);
    ls.del(K_PUSHED);
    ls.del(K_LAST);
    ls.del(K_SHARED);
    // 같이 짜는 일정은 계정 것이라 로그아웃하면 이 기기에서 뺌
    try {
      if (typeof state !== "undefined" && Array.isArray(state.savedTrips) && state.savedTrips.some(t => t && t.shared)) {
        state.savedTrips = state.savedTrips.filter(t => !(t && t.shared));
        suppress = true;
        try { if (typeof saveToLocalStorage === "function") saveToLocalStorage(); } finally { suppress = false; }
      }
    } catch (e) {}
    status.last = 0;
    emit();
  }

  // --- 캡차 (Cloudflare Turnstile): 사이트 키가 있을 때만 ---
  const captcha = {
    on: !!TURNSTILE_SITEKEY,
    token: "", widget: null, loading: null,
    load() {
      if (!this.on) return Promise.resolve();
      if (window.turnstile) return Promise.resolve();
      if (!this.loading) this.loading = new Promise((ok, no) => {
        const s = document.createElement("script");
        s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        s.async = true; s.onload = ok; s.onerror = no;
        document.head.appendChild(s);
      });
      return this.loading;
    },
    async mount(el) {
      if (!this.on || !el) return;
      try { await this.load(); } catch (e) { return; }
      this.token = "";
      this.widget = window.turnstile.render(el, {
        sitekey: TURNSTILE_SITEKEY, language: "ko", theme: document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
        callback: t => { this.token = t; }, "expired-callback": () => { this.token = ""; }
      });
    },
    meta() {
      if (!this.on) return undefined;
      if (!this.token) throw new Error("'사람입니다' 확인을 먼저 끝내 주세요.");
      return { captcha_token: this.token };
    },
    reset() { if (this.on && window.turnstile && this.widget !== null) { try { window.turnstile.reset(this.widget); } catch (e) {} this.token = ""; } }
  };
  const withCaptcha = body => { const m = captcha.meta(); if (m) body.gotrue_meta_security = m; return body; };

  // --- 비밀번호 규칙: 8자 이상 + 영문 + 숫자 ---
  function pwCheck(pw) {
    pw = String(pw || "");
    const r = { len: pw.length >= 8, letter: /[A-Za-z]/.test(pw), digit: /\d/.test(pw), space: !/\s/.test(pw) };
    r.ok = r.len && r.letter && r.digit && r.space;
    let score = 0;
    if (pw.length >= 8) score++;
    if (pw.length >= 12) score++;
    if (/[A-Za-z]/.test(pw) && /\d/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw) || (/[a-z]/.test(pw) && /[A-Z]/.test(pw))) score++;
    if (/^(.)\1+$/.test(pw) || /^(?:0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf|pass)/i.test(pw)) score = Math.min(score, 1);
    r.score = r.ok ? Math.max(1, score) : Math.min(score, 1);
    r.label = ["", "약함", "보통", "좋음", "아주 좋음"][r.score] || "";
    return r;
  }
  function requirePw(pw) {
    const r = pwCheck(pw);
    if (!r.ok) throw new Error("비밀번호는 8자 이상, 영문과 숫자를 함께 넣어 주세요.");
  }


  // 일정 내용 지문 (바뀌었는지 비교용)
  function hash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36) + ":" + str.length;
  }
  const tripHash = t => hash(JSON.stringify(t));
  const tripTime = t => Number((t && (t.updatedAt || t.createdAt)) || 0);

  function localTrips() {
    return (typeof state !== "undefined" && Array.isArray(state.savedTrips)) ? state.savedTrips : [];
  }

  // 서버 → 기기: 서버에 더 새 것이 있으면 가져오고, 지워진 건 지움
  async function pull() {
    const rows = await req("/rest/v1/trips?select=id,data,deleted,updated_at&order=updated_at.asc");
    const pushed = ls.get(K_PUSHED, {});
    const trips = localTrips();
    let changed = 0;
    (rows || []).forEach(r => {
      const i = trips.findIndex(t => t.id === r.id);
      const local = i > -1 ? trips[i] : null;
      if (r.deleted) {
        // 이 기기에서 그 뒤로 고친 적이 없을 때만 지움
        if (local && (pushed[r.id] === tripHash(local) || tripTime(local) <= Date.parse(r.updated_at))) { trips.splice(i, 1); changed++; }
        delete pushed[r.id];
        return;
      }
      const remote = r.data;
      if (!remote || !remote.id) return;
      if (!local) {
        // 이 기기에서 지운 일정(서버 내용은 그대로)이면 되살리지 않음 → 아래 push에서 서버에도 지움 표시
        if (pushed[r.id] && pushed[r.id] === tripHash(remote)) return;
        if (typeof ensureTripShape === "function") ensureTripShape(remote);
        if (typeof ensurePlacePrices === "function") ensurePlacePrices(remote);
        trips.push(remote); changed++;
        pushed[r.id] = tripHash(remote);
      } else if (tripTime(remote) > tripTime(local)) {
        if (typeof ensureTripShape === "function") ensureTripShape(remote);
        if (typeof ensurePlacePrices === "function") ensurePlacePrices(remote);
        trips[i] = remote; changed++;
        pushed[r.id] = tripHash(remote);
        // 지금 보고 있는 일정이면 화면도 새 내용으로
        if (state.activeTrip && state.activeTrip.id === remote.id && typeof cloneTrip === "function") state.activeTrip = cloneTrip(remote);
      } else if (tripHash(local) === tripHash(remote)) {
        pushed[r.id] = tripHash(local);
      }
    });
    ls.set(K_PUSHED, pushed);
    if (changed) {
      suppress = true;
      try { if (typeof saveToLocalStorage === "function") saveToLocalStorage(); } finally { suppress = false; }
      try {
        if (state.activeTab === "trips" && typeof renderSavedTrips === "function") renderSavedTrips();
        if (state.activeTab === "itinerary" && typeof renderItineraryAll === "function") renderItineraryAll();
      } catch (e) {}
    }
    return changed;
  }

  // 기기 → 서버: 바뀐 일정만 올리고, 이 기기에서 지운 건 서버에도 지움 표시
  async function push() {
    const pushed = ls.get(K_PUSHED, {});
    const trips = localTrips();
    const ids = new Set(trips.map(t => t.id));
    const now = new Date().toISOString();
    const up = trips.filter(t => t && t.id && !t.shared && pushed[t.id] !== tripHash(t))
      .map(t => ({ id: String(t.id), data: t, deleted: false, updated_at: now }));
    const gone = Object.keys(pushed).filter(id => !ids.has(id))
      .map(id => ({ id, data: { id }, deleted: true, updated_at: now }));
    const rows = up.concat(gone);
    if (!rows.length) return 0;
    for (let i = 0; i < rows.length; i += 20) {
      await req("/rest/v1/trips?on_conflict=user_id,id", {
        method: "POST", body: rows.slice(i, i + 20),
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" }
      });
    }
    up.forEach(r => { pushed[r.id] = tripHash(r.data); });
    gone.forEach(r => { delete pushed[r.id]; });
    ls.set(K_PUSHED, pushed);
    return rows.length;
  }

  // ================= 같이 짜는 일정 =================
  const sharedListeners = new Set();
  const sharedEmit = (type, data) => sharedListeners.forEach(fn => { try { fn(type, data); } catch (e) {} });
  const stripShared = t => { const c = Object.assign({}, t); delete c.shared; return c; };
  const sharedHash = t => tripHash(stripShared(t));
  function setActiveIfSame(t) {
    try {
      if (state.activeTrip && state.activeTrip.id === t.id && typeof cloneTrip === "function") {
        state.activeTrip = cloneTrip(t);
        return true;
      }
    } catch (e) {}
    return false;
  }
  function saveLocalQuiet() {
    suppress = true;
    try { if (typeof saveToLocalStorage === "function") saveToLocalStorage(); } finally { suppress = false; }
  }
  function rerender(activeTouched) {
    try {
      if (state.activeTab === "trips" && typeof renderSavedTrips === "function") renderSavedTrips();
      if (activeTouched && state.activeTab === "itinerary" && typeof renderItineraryAll === "function") renderItineraryAll();
    } catch (e) {}
  }

  // 서버 → 기기: 내가 멤버인 공유 일정을 받아 옴(onlyId면 그 일정만)
  async function pullShared(onlyId, force) {
    if (!session || !session.user || needMfa()) return 0;
    const uid = session.user.id;
    let q = `/rest/v1/trip_members?select=role,trip_id,shared_trips(id,data,version,owner_id,updated_at,updated_by)&user_id=eq.${uid}`;
    if (onlyId) q += `&trip_id=eq.${encodeURIComponent(onlyId)}`;
    const rows = await req(q);
    const sp = ls.get(K_SHARED, {});
    const trips = localTrips();
    const seen = new Set();
    let changed = 0, activeTouched = false;
    const removed = [], conflicts = [];
    (rows || []).forEach(r => {
      const st = r.shared_trips;
      if (!st || !st.data) return;
      seen.add(st.id);
      const i = trips.findIndex(t => t.id === st.id);
      const local = i > -1 ? trips[i] : null;
      // 이 기기에서 지웠거나 나간 일정(아직 서버에 안 알림)은 되살리지 않음 → pushShared가 처리
      if (!local && sp[st.id] && !force) return;
      const meta = { id: st.id, role: r.role, ownerId: st.owner_id, version: st.version, updatedBy: st.updated_by, updatedAt: st.updated_at };
      if (local && local.shared && local.shared.version >= st.version && !force) {
        if (local.shared.role !== r.role) {
          local.shared = Object.assign({}, local.shared, { role: r.role });
          if (sp[st.id]) sp[st.id].role = r.role;
          activeTouched = setActiveIfSame(local) || activeTouched; changed++;
        }
        return;
      }
      const dirty = local && sp[st.id] && sp[st.id].h !== sharedHash(local);
      if (dirty && r.role !== "viewer" && !force) conflicts.push(st.data.title || "일정");
      const t = Object.assign({}, st.data, { id: st.id, shared: Object.assign({}, local && local.shared, meta) });
      if (typeof ensureTripShape === "function") ensureTripShape(t);
      if (typeof ensurePlacePrices === "function") ensurePlacePrices(t);
      if (i > -1) trips[i] = t; else trips.push(t);
      sp[st.id] = { h: sharedHash(t), v: st.version, role: r.role };
      activeTouched = setActiveIfSame(t) || activeTouched;
      changed++;
    });
    if (!onlyId) {
      // 멤버에서 빠졌거나 만든 사람이 지운 일정은 이 기기에서도 뺌
      for (let i = trips.length - 1; i >= 0; i--) {
        const t = trips[i];
        if (t && t.shared && !seen.has(t.id) && sp[t.id]) { removed.push(t.title || "일정"); trips.splice(i, 1); delete sp[t.id]; changed++; }
      }
    }
    ls.set(K_SHARED, sp);
    if (changed) { saveLocalQuiet(); rerender(activeTouched); }
    if (activeTouched) sharedEmit("updated", { id: state.activeTrip && state.activeTrip.id });
    if (conflicts.length) sharedEmit("conflict", { titles: conflicts });
    if (removed.length) sharedEmit("removed", { titles: removed });
    return changed;
  }

  // 기기 → 서버: 바뀐 공유 일정을 버전 확인하며 올림. 이 기기에서 지운 건 (만든 사람) 삭제 / (멤버) 나가기
  async function pushShared() {
    if (!session || !session.user || needMfa()) return;
    const sp = ls.get(K_SHARED, {});
    const trips = localTrips();
    const ids = new Set(trips.filter(t => t && t.shared).map(t => t.id));
    for (const t of trips) {
      if (!t || !t.shared) continue;
      const rec = sp[t.id];
      if (!rec) continue;
      const h = sharedHash(t);
      if (rec.h === h) continue;
      if (rec.role === "viewer") continue;
      const rows = await req(`/rest/v1/shared_trips?id=eq.${encodeURIComponent(t.id)}&version=eq.${rec.v}&select=id,version,updated_at,updated_by`, {
        method: "PATCH", body: { data: stripShared(t) }, headers: { Prefer: "return=representation" }
      });
      if (Array.isArray(rows) && rows.length) {
        sp[t.id] = { h, v: rows[0].version, role: rec.role };
        t.shared = Object.assign({}, t.shared, { version: rows[0].version, updatedBy: rows[0].updated_by, updatedAt: rows[0].updated_at });
        try { if (state.activeTrip && state.activeTrip.id === t.id) state.activeTrip.shared = Object.assign({}, t.shared); } catch (e) {}
        ls.set(K_SHARED, sp);
        sharedEmit("pushed", { id: t.id, version: rows[0].version });
      } else {
        // 그 사이 다른 사람이 먼저 고침 → 최신으로 맞춤
        ls.set(K_SHARED, sp);
        await pullShared(t.id, true);
        sharedEmit("conflict", { titles: [t.title || "일정"] });
        return;
      }
    }
    for (const id of Object.keys(sp)) {
      if (ids.has(id)) continue;
      const rec = sp[id];
      try {
        if (rec.role === "owner") await req(`/rest/v1/shared_trips?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
        else await req(`/rest/v1/trip_members?trip_id=eq.${encodeURIComponent(id)}&user_id=eq.${session.user.id}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
      } catch (e) { if (!(e.status === 404)) throw e; }
      delete sp[id];
      ls.set(K_SHARED, sp);
      sharedEmit("left", { id });
    }
    ls.set(K_SHARED, sp);
  }

  // 내 일정을 같이 짜는 일정으로 바꿈(서버에 만들고, 기기의 일정 id를 공유 id로)
  async function startShare(tripId) {
    const trips = localTrips();
    const i = trips.findIndex(t => t.id === tripId);
    if (i < 0) throw new Error("저장된 일정만 같이 짤 수 있어요. 먼저 저장해 주세요.");
    const src = trips[i];
    if (src.shared) return src;
    const rows = await req("/rest/v1/shared_trips?select=id,version,owner_id,updated_at,updated_by", {
      method: "POST", body: { data: stripShared(Object.assign({}, src, { id: undefined })) }, headers: { Prefer: "return=representation" }
    });
    const st = rows[0];
    const t = Object.assign({}, src, { id: st.id, shared: { id: st.id, role: "owner", ownerId: st.owner_id, version: st.version, updatedBy: st.updated_by, updatedAt: st.updated_at } });
    trips[i] = t;
    const sp = ls.get(K_SHARED, {});
    sp[st.id] = { h: sharedHash(t), v: st.version, role: "owner" };
    ls.set(K_SHARED, sp);
    try { if (state.activeTrip && state.activeTrip.id === tripId) state.activeTrip = cloneTrip(t); } catch (e) {}
    if (typeof saveToLocalStorage === "function") saveToLocalStorage(); // 개인 목록에서 옛 id는 지움 표시로 올라감
    return t;
  }

  let running = null;
  let again = false;
  async function syncNow() {
    if (!session) return;
    if (running) { again = true; return running; }
    status.busy = true; status.error = ""; emit();
    running = (async () => {
      await null; // 바로 끝나는 경우에도 running이 먼저 정해지도록
      try {
        if (!session.user) await loadUser();
        if (needMfa() || needProfile()) return; // 로그인 절차가 끝나야 맞춤
        await pull();
        await push();
        await pullShared();
        await pushShared();
        status.last = Date.now();
        ls.set(K_LAST, status.last);
      } catch (e) {
        if (e.code !== "signed_out") status.error = navigator.onLine === false ? "오프라인이에요. 연결되면 다시 맞출게요." : "동기화하지 못했어요. 잠시 뒤 다시 시도할게요.";
        console.warn("sync:", e);
      } finally {
        status.busy = false; running = null; emit();
        if (again) { again = false; schedule(1500); }
      }
    })();
    return running;
  }

  let timer = null;
  let suppress = false;
  function schedule(ms) {
    if (!session || suppress || needMfa()) return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, ms === undefined ? 1500 : ms);
  }

  const back = () => location.origin + location.pathname;
  async function afterLogin() {
    try { await loadUser(); } catch (e) {}
    status.error = ""; emit();
    if (!needMfa()) await syncNow();
  }

  // --- 생체인증(패스키, WebAuthn): Face ID·지문·Windows Hello ---
  const b64uToBuf = s => {
    s = String(s).replace(/-/g, "+").replace(/_/g, "/");
    s += "===".slice((s.length + 3) % 4);
    return Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
  };
  const bufToB64u = buf => {
    const b = new Uint8Array(buf); let str = "";
    for (let i = 0; i < b.length; i++) str += String.fromCharCode(b[i]);
    return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const toBuf = v => typeof v === "string" ? b64uToBuf(v) : v;
  const unwrap = o => (o && o.publicKey) ? o.publicKey : o;
  const passkeySupported = () => !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create);
  function passkeyErr(e) {
    const code = (e && e.data && (e.data.error_code || e.data.code)) || "";
    if (e && e.name === "NotAllowedError") return "생체인증을 취소했거나, 이 기기에 등록된 생체인증이 없어요. 처음이라면 비밀번호로 로그인한 뒤 등록해 주세요.";
    if (e && e.name === "InvalidStateError") return "이 기기는 이미 등록돼 있어요.";
    if (e && e.name === "SecurityError") return "이 주소에서는 생체인증을 쓸 수 없어요.";
    if (code === "passkey_disabled") return "생체인증 로그인이 아직 준비되지 않았어요. 비밀번호로 로그인해 주세요.";
    if (code === "webauthn_credential_not_found") return "이 기기에 등록된 생체인증이 없어요. 비밀번호로 로그인한 뒤 설정에서 등록해 주세요.";
    if (code === "webauthn_credential_exists") return "이 기기는 이미 등록돼 있어요.";
    if (code === "too_many_passkeys") return "등록할 수 있는 기기 수를 넘었어요. 안 쓰는 기기를 지운 뒤 다시 해 주세요.";
    if (code === "webauthn_challenge_expired" || code === "webauthn_challenge_not_found") return "시간이 지났어요. 다시 시도해 주세요.";
    if (code === "email_not_confirmed") return "메일 확인이 아직이에요. 받은 메일의 링크를 먼저 눌러 주세요.";
    if (/captcha/i.test(code)) return "'사람입니다' 확인을 다시 해 주세요.";
    if (e && e.status === 429) return "시도가 너무 많아요. 잠시 뒤 다시 해 주세요.";
    return "생체인증을 처리하지 못했어요. 다시 시도해 주세요.";
  }

  const api = {
    url: SB_URL,
    key: SB_KEY,
    termsVersion: TERMS_VERSION,
    captchaOn: captcha.on,
    info() {
      const u = (session && session.user) || {};
      return {
        signedIn: !!session && !needMfa(),
        ready: !!session && !needMfa() && !needProfile(),
        needMfa: needMfa(),
        needProfile: needProfile(),
        email: u.email || ls.get(K_PENDING_EMAIL, ""),
        nickname: u.nickname || "",
        mfaOn: !!verifiedFactor(),
        busy: status.busy, error: status.error, last: status.last
      };
    },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    pwCheck,
    mountCaptcha: el => captcha.mount(el),

    // 가입: 약관 동의 기록은 사용자 정보(user_metadata)에 함께 저장
    async signUp(email, password, consent) {
      email = String(email || "").trim();
      if (!EMAIL_RE.test(email)) throw new Error("이메일 주소를 확인해 주세요.");
      requirePw(password);
      const now = new Date().toISOString();
      const data = { terms_version: TERMS_VERSION, terms_agreed_at: now, privacy_agreed_at: now, age14_confirmed: true, marketing: !!(consent && consent.marketing) };
      let s;
      try {
        s = await req(`/auth/v1/signup?redirect_to=${encodeURIComponent(back())}`, { method: "POST", auth: false, body: withCaptcha({ email, password, data }) });
      } catch (e) { captcha.reset(); throw new Error(authMsg(e)); }
      captcha.reset();
      if (s && s.access_token) { saveSession(s); await afterLogin(); return { signedIn: true }; }
      const u = (s && (s.user || s)) || {};
      if (Array.isArray(u.identities) && !u.identities.length) throw new Error("이미 가입된 이메일이에요. 로그인해 주세요.");
      ls.set(K_PENDING_EMAIL, email);
      return { signedIn: false, needConfirm: true };
    },
    async resendSignup(email) {
      email = String(email || ls.get(K_PENDING_EMAIL, "")).trim();
      try { await req(`/auth/v1/resend?redirect_to=${encodeURIComponent(back())}`, { method: "POST", auth: false, body: withCaptcha({ type: "signup", email }) }); }
      catch (e) { captcha.reset(); throw new Error(e.status === 429 ? "메일을 너무 자주 요청했어요. 1분쯤 뒤에 다시 시도해 주세요." : "메일을 다시 보내지 못했어요. 잠시 뒤 다시 시도해 주세요."); }
      captcha.reset();
    },
    async signIn(email, password) {
      email = String(email || "").trim();
      if (!EMAIL_RE.test(email)) throw new Error("이메일 주소를 확인해 주세요.");
      if (!password) throw new Error("비밀번호를 넣어 주세요.");
      try {
        const s = await req("/auth/v1/token?grant_type=password", { method: "POST", auth: false, body: withCaptcha({ email, password }) });
        saveSession(s);
      } catch (e) { captcha.reset(); throw new Error(authMsg(e)); }
      captcha.reset();
      ls.del(K_PENDING_EMAIL);
      await afterLogin();
      return api.info();
    },
    // 메일 링크 로그인(비밀번호 없이)
    async sendCode(email) {
      email = String(email || "").trim();
      if (!EMAIL_RE.test(email)) throw new Error("이메일 주소를 확인해 주세요.");
      try {
        await req(`/auth/v1/otp?redirect_to=${encodeURIComponent(back())}`, { method: "POST", auth: false, body: withCaptcha({ email, create_user: false }) });
      } catch (e) {
        captcha.reset();
        if (e.status === 429) throw new Error("메일을 너무 자주 요청했어요. 1분쯤 뒤에 다시 시도해 주세요.");
        if (e.status === 422 || e.status === 400) throw new Error("가입된 이메일이 아니에요. 먼저 회원가입해 주세요.");
        throw new Error("메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      }
      captcha.reset();
      ls.set(K_PENDING_EMAIL, email);
    },
    async verifyCode(email, code) {
      email = String(email || ls.get(K_PENDING_EMAIL, "")).trim();
      code = String(code || "").replace(/\s/g, "");
      if (!/^\d{6,10}$/.test(code)) throw new Error("메일로 받은 숫자 코드를 넣어 주세요.");
      try {
        const s = await req("/auth/v1/verify", { method: "POST", auth: false, body: { type: "email", email, token: code } });
        saveSession(s);
      } catch (e) { throw new Error("코드가 맞지 않거나 만료됐어요. 다시 받아 주세요."); }
      ls.del(K_PENDING_EMAIL);
      await afterLogin();
    },
    async resetPassword(email) {
      email = String(email || "").trim();
      if (!EMAIL_RE.test(email)) throw new Error("이메일 주소를 먼저 넣어 주세요.");
      try { await req(`/auth/v1/recover?redirect_to=${encodeURIComponent(back())}`, { method: "POST", auth: false, body: withCaptcha({ email }) }); }
      catch (e) { captcha.reset(); throw new Error(e.status === 429 ? "메일을 너무 자주 요청했어요. 잠시 뒤 다시 시도해 주세요." : "메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요."); }
      captcha.reset();
    },
    async setPassword(password) {
      requirePw(password);
      try { await req("/auth/v1/user", { method: "PUT", body: { password } }); }
      catch (e) { throw new Error(authMsg(e)); }
    },
    async setNickname(name) {
      name = String(name || "").trim().replace(/\s+/g, " ");
      if (name.length < 2 || name.length > 12) throw new Error("닉네임은 2~12자로 정해 주세요.");
      if (/[<>"'`\\]/.test(name)) throw new Error("닉네임에 < > \" ' ` \\ 는 쓸 수 없어요.");
      try {
        const u = await req("/auth/v1/user", { method: "PUT", body: { data: { nickname: name } } });
        session.user = pickUser(u);
        ls.set(K_SESSION, session);
      } catch (e) { throw new Error(authMsg(e)); }
      emit();
      await syncNow();
    },

    // --- 생체인증 로그인(패스키) ---
    passkeySupported,
    async passkeyPlatformAvailable() {
      try { return passkeySupported() && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return false; }
    },
    async passkeyLogin() {
      if (!passkeySupported()) throw new Error("이 브라우저는 생체인증 로그인을 지원하지 않아요.");
      let opt, cred;
      try { opt = await req("/auth/v1/passkeys/authentication/options", { method: "POST", auth: false, body: withCaptcha({}) }); }
      catch (e) { captcha.reset(); throw new Error(passkeyErr(e)); }
      captcha.reset();
      const o = unwrap(opt.options) || {};
      const publicKey = Object.assign({}, o, {
        challenge: toBuf(o.challenge),
        allowCredentials: (o.allowCredentials || []).map(c => Object.assign({}, c, { id: toBuf(c.id) }))
      });
      try { cred = await navigator.credentials.get({ publicKey }); }
      catch (e) { throw new Error(passkeyErr(e)); }
      if (!cred) throw new Error("생체인증을 취소했어요.");
      const r = cred.response;
      const credential = {
        id: cred.id, rawId: bufToB64u(cred.rawId), type: cred.type,
        response: {
          clientDataJSON: bufToB64u(r.clientDataJSON),
          authenticatorData: bufToB64u(r.authenticatorData),
          signature: bufToB64u(r.signature),
          userHandle: r.userHandle ? bufToB64u(r.userHandle) : undefined
        },
        clientExtensionResults: (cred.getClientExtensionResults && cred.getClientExtensionResults()) || {},
        authenticatorAttachment: cred.authenticatorAttachment || undefined
      };
      try {
        const s = await req("/auth/v1/passkeys/authentication/verify", { method: "POST", auth: false, body: { challenge_id: opt.challenge_id, credential } });
        saveSession(s);
      } catch (e) { throw new Error(passkeyErr(e)); }
      try { localStorage.setItem("routy_pk_here", "1"); } catch (e) {}
      await afterLogin();
      return api.info();
    },
    async passkeyRegister() {
      if (!passkeySupported()) throw new Error("이 브라우저는 생체인증 등록을 지원하지 않아요.");
      let opt, cred;
      try { opt = await req("/auth/v1/passkeys/registration/options", { method: "POST", body: {} }); }
      catch (e) { throw new Error(passkeyErr(e)); }
      const o = unwrap(opt.options) || {};
      const publicKey = Object.assign({}, o, {
        challenge: toBuf(o.challenge),
        user: Object.assign({}, o.user, { id: toBuf(o.user.id) }),
        excludeCredentials: (o.excludeCredentials || []).map(c => Object.assign({}, c, { id: toBuf(c.id) }))
      });
      try { cred = await navigator.credentials.create({ publicKey }); }
      catch (e) { throw new Error(passkeyErr(e)); }
      if (!cred) throw new Error("생체인증 등록을 취소했어요.");
      const r = cred.response;
      const credential = {
        id: cred.id, rawId: bufToB64u(cred.rawId), type: cred.type,
        response: {
          clientDataJSON: bufToB64u(r.clientDataJSON),
          attestationObject: bufToB64u(r.attestationObject),
          transports: (r.getTransports && r.getTransports()) || undefined
        },
        clientExtensionResults: (cred.getClientExtensionResults && cred.getClientExtensionResults()) || {},
        authenticatorAttachment: cred.authenticatorAttachment || undefined
      };
      let meta;
      try { meta = await req("/auth/v1/passkeys/registration/verify", { method: "POST", body: { challenge_id: opt.challenge_id, credential } }); }
      catch (e) { throw new Error(passkeyErr(e)); }
      try { localStorage.setItem("routy_pk_here", "1"); } catch (e) {}
      return meta;
    },
    async passkeyList() {
      try { const r = await req("/auth/v1/passkeys"); return Array.isArray(r) ? r : (r && r.passkeys) || []; }
      catch (e) { return null; }
    },
    async passkeyDelete(id) {
      try { await req(`/auth/v1/passkeys/${encodeURIComponent(id)}`, { method: "DELETE" }); }
      catch (e) { throw new Error(passkeyErr(e)); }
    },

    // --- 2단계 인증 (OTP 앱, TOTP) ---
    async mfaVerifyLogin(code) {
      const f = verifiedFactor();
      if (!f) return;
      await challengeVerify(f.id, code);
      await afterLogin();
    },
    async mfaEnrollStart() {
      // 끝내지 못한 등록은 정리
      try { await loadUser(); } catch (e) {}
      for (const f of ((session.user && session.user.factors) || []).filter(f => f.status !== "verified")) {
        try { await req(`/auth/v1/factors/${f.id}`, { method: "DELETE" }); } catch (e) {}
      }
      const d = new Date();
      const r = await req("/auth/v1/factors", { method: "POST", body: { factor_type: "totp", friendly_name: `어디가 ${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`, issuer: "어디가" } });
      return { id: r.id, qr: r.totp && r.totp.qr_code, secret: r.totp && r.totp.secret };
    },
    async mfaEnrollFinish(factorId, code) {
      await challengeVerify(factorId, code);
      await loadUser();
      emit();
    },
    async mfaDisable() {
      const f = verifiedFactor();
      if (!f) return;
      try { await req(`/auth/v1/factors/${f.id}`, { method: "DELETE" }); }
      catch (e) { throw new Error("2단계 인증을 끄지 못했어요. 다시 로그인한 뒤 시도해 주세요."); }
      try { await refreshNow(); } catch (e) {}
      await loadUser();
      emit();
    },

    // 회원 탈퇴: 계정과 서버의 내 여행을 지움(이 기기의 일정은 남김)
    async deleteAccount() {
      try { await req("/rest/v1/rpc/delete_my_account", { method: "POST", body: {} }); }
      catch (e) { throw new Error(needMfa() ? "2단계 인증을 먼저 통과해 주세요." : "탈퇴하지 못했어요. 잠시 뒤 다시 시도해 주세요."); }
      clearSession();
    },

    takeLinkType() { const t = status.linkType || ""; status.linkType = ""; return t; },
    async signOut() {
      try { if (session) await req("/auth/v1/logout", { method: "POST" }); } catch (e) {}
      clearSession();
    },
    syncNow,
    // 같이 짜기(collab.js)에서 씀
    rest: (path, opts) => req(path, opts),
    token: () => accessToken(),
    uid: () => (session && session.user && session.user.id) || "",
    pullShared, startShare,
    onShared(fn) { sharedListeners.add(fn); return () => sharedListeners.delete(fn); },
    schedule,
    _setSuppress(v) { suppress = v; }
  };
  window.RoutySync = api;

  async function challengeVerify(factorId, code) {
    code = String(code || "").replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) throw new Error("OTP 앱에 보이는 6자리 숫자를 넣어 주세요.");
    let ch;
    try { ch = await req(`/auth/v1/factors/${factorId}/challenge`, { method: "POST", body: {} }); }
    catch (e) { throw new Error(e.status === 429 ? "시도가 너무 많아요. 잠시 뒤 다시 해 주세요." : "인증을 시작하지 못했어요. 다시 시도해 주세요."); }
    try {
      const s = await req(`/auth/v1/factors/${factorId}/verify`, { method: "POST", body: { challenge_id: ch.id, code } });
      saveSession(s);
    } catch (e) { throw new Error(e.status === 429 ? "시도가 너무 많아요. 잠시 뒤 다시 해 주세요." : "코드가 맞지 않아요. 앱에 지금 보이는 숫자를 넣어 주세요."); }
  }

  function authMsg(e) {
    const code = (e.data && (e.data.error_code || e.data.code)) || "";
    const m = String(e.message || "");
    if (code === "invalid_credentials" || /Invalid login credentials/i.test(m)) return "이메일이나 비밀번호가 맞지 않아요.";
    if (code === "email_not_confirmed" || /not confirmed/i.test(m)) return "메일 확인이 아직이에요. 받은 메일의 링크를 누른 뒤 다시 로그인해 주세요.";
    if (code === "user_already_exists" || /already registered/i.test(m)) return "이미 가입된 이메일이에요. 로그인해 주세요.";
    if (code === "weak_password" || (/password/i.test(m) && /weak|short|characters|contain/i.test(m))) return "비밀번호가 너무 쉬워요. 8자 이상, 영문과 숫자를 함께 넣어 주세요.";
    if (code === "same_password") return "지금 쓰는 비밀번호와 달라야 해요.";
    if (code === "captcha_failed" || /captcha/i.test(m)) return "'사람입니다' 확인이 만료됐어요. 다시 체크해 주세요.";
    if (code === "insufficient_aal") return "2단계 인증을 먼저 통과해 주세요.";
    if (e.status === 429 || /rate limit/i.test(code)) return "요청이 너무 많아요. 잠시 뒤 다시 시도해 주세요.";
    if (navigator.onLine === false) return "인터넷에 연결되어 있지 않아요.";
    return "잠시 문제가 생겼어요. 다시 시도해 주세요.";
  }

  // 앱이 준비되면 사용자 정보를 새로 받고 한 번 맞춤. 앱으로 돌아올 때·온라인이 될 때도 맞춤
  window.addEventListener("load", () => {
    if (!session) { if (status.error) emit(); return; }
    setTimeout(async () => {
      try { await loadUser(); } catch (e) {}
      emit();
      await syncNow();
      if (status.justSignedIn) {
        status.justSignedIn = false;
        if (api.info().ready && typeof showToast === "function") showToast("로그인했어요. 내 여행을 이 계정에 맞춰 둘게요.", 3000);
      }
    }, 300);
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") schedule(500); });
  window.addEventListener("online", () => schedule(500));
})();

// --- 로그인 화면(첫 접속)과 설정의 '계정' 카드 ---
(function () {
  const S = window.RoutySync;
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (t, ms) => { if (typeof showToast === "function") showToast(t, ms || 3000); };

  // 화면 상태
  let mode = "login";      // login | su1 | su2 | su3 | forgot | link | linksent | (자동) mfa | profile
  let panel = "";          // 설정 카드 안: "" | pw | mfa | mfaoff | delete
  let msg = "", okMsg = "";
  let draftEmail = "";
  let consent = { terms: false, privacy: false, age: false, marketing: false };
  let fromSignup = false;
  let enroll = null;       // { id, qr, secret }
  let resendAt = 0;
  let pkList = null;       // 등록된 생체인증 목록(설정 패널)
  const pkHere = () => { try { return localStorage.getItem("routy_pk_here") === "1"; } catch (e) { return false; } };

  function ago(ms) {
    if (!ms) return "아직 안 맞췄어요";
    const m = Math.round((Date.now() - ms) / 60000);
    if (m < 1) return "방금 맞췄어요";
    if (m < 60) return `${m}분 전에 맞췄어요`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h}시간 전에 맞췄어요` : `${Math.round(h / 24)}일 전에 맞췄어요`;
  }
  const alerts = st => `${okMsg ? `<div class="acct-status ok" role="status">${esc(okMsg)}</div>` : ""}${msg || st.error ? `<div class="acct-status err" role="alert">${esc(msg || st.error)}</div>` : ""}`;
  const steps = n => `<ol class="su-steps" aria-label="가입 단계">${["약관 동의", "계정 만들기", "메일 확인", "닉네임"].map((t, i) =>
    `<li class="${i + 1 < n ? "done" : i + 1 === n ? "on" : ""}"><b>${i + 1}</b><span>${t}</span></li>`).join("")}</ol>`;
  const emailField = (label = "이메일") => `<div class="form-group"><label for="acct-email">${label}</label>
    <input type="email" id="acct-email" placeholder="you@example.com" autocomplete="email" inputmode="email" value="${esc(draftEmail)}"></div>`;
  const pwField = (id, label, auto) => `<div class="form-group"><label for="${id}">${label}</label>
    <div class="pw-wrap"><input type="password" id="${id}" autocomplete="${auto}" spellcheck="false">
    <button type="button" class="pw-eye" data-eye="${id}" aria-label="비밀번호 보기">보기</button></div></div>`;
  const pwRules = () => `<div class="pw-meter" id="pw-meter" aria-live="polite"><i></i><i></i><i></i><i></i><span></span></div>
    <ul class="pw-rules" id="pw-rules"><li data-r="len">8자 이상</li><li data-r="letter">영문 포함</li><li data-r="digit">숫자 포함</li><li data-r="space">띄어쓰기 없음</li></ul>`;
  const FINGER = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 11v3a8 8 0 0 1-1.2 4.2"/><path d="M8.5 9.5a3.5 3.5 0 0 1 7 0V12a12 12 0 0 1-.7 4"/><path d="M5.6 7.5A7.5 7.5 0 0 1 19.5 9.5V12c0 1.6-.2 3.1-.6 4.5"/><path d="M5 11.5v.5a11 11 0 0 1-.9 4.3"/><path d="M12 3.5a8 8 0 0 0-3.4.8"/></svg>`;
  const captchaBox = () => S.captchaOn ? `<div class="cf-box" id="cf-box"></div>` : "";

  // ---------- 로그인 전(첫 화면) ----------
  function gateHtml(st) {
    if (st.needMfa) return `
      <h3 class="ag-title">2단계 인증</h3>
      <p class="settings-desc">OTP 앱(Google OTP 등)의 <b>어디가</b> 항목에 보이는 6자리 숫자를 넣어 주세요.</p>
      <div class="form-group"><label for="mfa-code">인증 코드</label>
        <input type="text" id="mfa-code" class="otp-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></div>
      <button type="button" class="btn btn-primary acct-main" id="mfa-go">확인</button>
      <div class="acct-links"><button type="button" class="acct-link" id="acct-out2">다른 계정으로 로그인</button></div>
      ${alerts(st)}`;
    if (st.needProfile) return `
      ${fromSignup ? steps(4) : ""}
      <h3 class="ag-title">닉네임 정하기</h3>
      <p class="settings-desc">앱에서 나를 부를 이름이에요. 나중에 친구와 일정을 같이 짤 때 보여요. 설정에서 언제든 바꿀 수 있어요.</p>
      <div class="form-group"><label for="nick">닉네임 (2~12자)</label>
        <input type="text" id="nick" maxlength="12" autocomplete="nickname" placeholder="예: 광주여행자"></div>
      <button type="button" class="btn btn-primary acct-main" id="nick-go">시작하기</button>
      ${alerts(st)}`;
    if (mode === "su1") {
      const all = consent.terms && consent.privacy && consent.age && consent.marketing;
      const req = consent.terms && consent.privacy && consent.age;
      return `${steps(1)}
        <h3 class="ag-title">약관에 동의해 주세요</h3>
        <label class="cs-row cs-all"><input type="checkbox" id="cs-all" ${all ? "checked" : ""}><span>모두 동의해요</span></label>
        <div class="cs-list">
          <label class="cs-row"><input type="checkbox" data-cs="terms" ${consent.terms ? "checked" : ""}><span><em>[필수]</em> 이용약관</span><a href="terms.html" target="_blank" rel="noopener">보기</a></label>
          <label class="cs-row"><input type="checkbox" data-cs="privacy" ${consent.privacy ? "checked" : ""}><span><em>[필수]</em> 개인정보 수집·이용</span><a href="privacy.html" target="_blank" rel="noopener">보기</a></label>
          <label class="cs-row"><input type="checkbox" data-cs="age" ${consent.age ? "checked" : ""}><span><em>[필수]</em> 만 14세 이상이에요</span></label>
          <label class="cs-row"><input type="checkbox" data-cs="marketing" ${consent.marketing ? "checked" : ""}><span><em class="opt">[선택]</em> 새 추천 코스 소식 메일 받기</span></label>
        </div>
        <button type="button" class="btn btn-primary acct-main" id="su1-next" ${req ? "" : "disabled"}>다음</button>
        <div class="acct-links"><button type="button" class="acct-link" data-mode="login">이미 계정이 있어요 · 로그인</button></div>
        ${alerts(st)}`;
    }
    if (mode === "su2") return `${steps(2)}
        <h3 class="ag-title">계정 만들기</h3>
        ${emailField()}
        ${pwField("acct-pass", "비밀번호", "new-password")}
        ${pwRules()}
        ${pwField("acct-pass2", "비밀번호 확인", "new-password")}
        <div class="pw-match" id="pw-match" aria-live="polite"></div>
        ${captchaBox()}
        <button type="button" class="btn btn-primary acct-main" id="su2-go">가입하기</button>
        <div class="acct-links"><button type="button" class="acct-link" data-mode="su1">이전 단계</button></div>
        ${alerts(st)}`;
    if (mode === "su3") {
      const wait = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      return `${steps(3)}
        <h3 class="ag-title">메일을 확인해 주세요</h3>
        <p class="settings-desc"><b>${esc(draftEmail)}</b>로 가입 확인 메일을 보냈어요. 메일의 링크를 한 번 누른 뒤, 이 화면으로 돌아와 로그인하면 돼요.</p>
        <ul class="su-tips"><li>메일이 안 보이면 스팸함도 확인해 주세요.</li><li>링크는 다른 기기·브라우저에서 눌러도 괜찮아요.</li></ul>
        ${captchaBox()}
        <button type="button" class="btn btn-primary acct-main" id="su3-login">메일 확인했어요 · 로그인</button>
        <button type="button" class="btn btn-sm btn-secondary acct-back" id="su3-resend" ${wait ? "disabled" : ""}>${wait ? `메일 다시 보내기 (${wait}초)` : "메일 다시 보내기"}</button>
        ${alerts(st)}`;
    }
    if (mode === "forgot") return `
        <h3 class="ag-title">비밀번호 찾기</h3>
        <p class="settings-desc">가입한 이메일로 재설정 링크를 보내 드려요. 링크를 누르면 새 비밀번호를 정할 수 있어요.</p>
        ${emailField()}
        ${captchaBox()}
        <button type="button" class="btn btn-primary acct-main" id="fg-go">재설정 메일 받기</button>
        <div class="acct-links"><button type="button" class="acct-link" data-mode="login">로그인으로 돌아가기</button></div>
        ${alerts(st)}`;
    if (mode === "link") return `
        <h3 class="ag-title">메일 링크로 로그인</h3>
        <p class="settings-desc">비밀번호 없이, 메일의 링크를 누르면 로그인돼요. 홈 화면에 설치한 앱에서는 링크가 다른 브라우저로 열릴 수 있어요.</p>
        ${emailField()}
        ${captchaBox()}
        <button type="button" class="btn btn-primary acct-main" id="lk-go">로그인 링크 받기</button>
        <div class="acct-links"><button type="button" class="acct-link" data-mode="login">비밀번호로 로그인</button></div>
        ${alerts(st)}`;
    if (mode === "linksent") return `
        <h3 class="ag-title">메일을 보냈어요</h3>
        <p class="settings-desc"><b>${esc(draftEmail)}</b>로 로그인 링크를 보냈어요. 메일의 링크를 눌러 주세요.</p>
        <div class="acct-links"><button type="button" class="acct-link" data-mode="login">로그인으로 돌아가기</button></div>
        ${alerts(st)}`;
    // login
    return `
      <h3 class="ag-title">로그인</h3>
      ${emailField()}
      ${pwField("acct-pass", "비밀번호", "current-password")}
      ${captchaBox()}
      <button type="button" class="btn btn-primary acct-main" id="li-go">로그인</button>
      ${S.passkeySupported() ? `<button type="button" class="btn btn-secondary acct-main pk-btn" id="pk-login"><span aria-hidden="true">${FINGER}</span>생체인증으로 로그인</button>` : ""}
      <div class="acct-links">
        <button type="button" class="acct-link" data-mode="forgot">비밀번호를 잊었어요</button>
        <button type="button" class="acct-link" data-mode="link">메일 링크로 로그인</button>
      </div>
      <div class="ag-divider"><span>처음이세요?</span></div>
      <button type="button" class="btn btn-secondary acct-main" data-mode="su1">회원가입</button>
      ${alerts(st)}`;
  }

  // ---------- 로그인 후(설정 카드) ----------
  function cardHtml(st) {
    if (panel === "pw") return `
      <h3>비밀번호 바꾸기</h3>
      ${pwField("acct-pass", "새 비밀번호", "new-password")}
      ${pwRules()}
      ${pwField("acct-pass2", "새 비밀번호 확인", "new-password")}
      <div class="pw-match" id="pw-match" aria-live="polite"></div>
      <div class="acct-row"><button type="button" class="btn btn-primary" id="pw-save">바꾸기</button><button type="button" class="btn btn-secondary" data-panel="">취소</button></div>
      ${alerts(st)}`;
    if (panel === "pk") return `
      <h3>생체인증 로그인</h3>
      <p class="settings-desc">이 기기의 Face ID·지문·Windows Hello로 비밀번호 없이 로그인해요. 기기마다 한 번씩 등록하면 돼요. 생체 정보는 기기 밖으로 나가지 않아요.</p>
      <button type="button" class="btn btn-primary acct-main pk-btn" id="pk-add"><span aria-hidden="true">${FINGER}</span>${pkHere() ? "이 기기 다시 등록하기" : "이 기기 등록하기"}</button>
      <div class="pk-list">${pkList === null ? `<p class="settings-hint">등록된 기기를 불러오는 중…</p>` : !pkList.length ? `<p class="settings-hint">아직 등록된 기기가 없어요.</p>` :
        pkList.map(k => `<div class="pk-item"><div><b>${esc(k.friendly_name || "생체인증")}</b><small>등록 ${esc(String(k.created_at || "").slice(0, 10))}${k.last_used_at ? ` · 마지막 사용 ${esc(String(k.last_used_at).slice(0, 10))}` : ""}</small></div><button type="button" class="acct-link danger" data-pk-del="${esc(k.id)}">지우기</button></div>`).join("")}</div>
      <div class="acct-row"><button type="button" class="btn btn-secondary" data-panel="">닫기</button></div>
      ${alerts(st)}`;
    if (panel === "mfa") return `
      <h3>2단계 인증 켜기</h3>
      <ol class="mfa-steps">
        <li>휴대폰에 <b>Google OTP</b>나 <b>Microsoft Authenticator</b> 같은 OTP 앱을 설치해요.</li>
        <li>앱에서 '+' → QR 코드 스캔으로 아래 코드를 찍어요.</li>
        <li>앱에 생긴 <b>어디가</b> 항목의 6자리 숫자를 넣어요.</li>
      </ol>
      ${enroll ? `<div class="mfa-qr">${enroll.qr ? `<img src="${esc(enroll.qr)}" alt="2단계 인증 QR 코드" width="180" height="180">` : ""}
        <details class="mfa-secret"><summary>QR을 찍을 수 없나요?</summary><p>앱에서 '설정 키 입력'을 고르고 이 키를 넣어 주세요.</p><code>${esc(enroll.secret || "")}</code></details></div>` : `<p class="settings-desc">QR 코드를 만드는 중…</p>`}
      <div class="form-group"><label for="mfa-code">앱에 보이는 6자리 숫자</label>
        <input type="text" id="mfa-code" class="otp-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></div>
      <div class="acct-row"><button type="button" class="btn btn-primary" id="mfa-finish" ${enroll ? "" : "disabled"}>켜기</button><button type="button" class="btn btn-secondary" data-panel="">취소</button></div>
      ${alerts(st)}`;
    if (panel === "mfaoff") return `
      <h3>2단계 인증 끄기</h3>
      <p class="settings-desc">끄면 비밀번호만으로 로그인돼요. 정말 끌까요?</p>
      <div class="acct-row"><button type="button" class="btn btn-danger" id="mfa-off-go">끄기</button><button type="button" class="btn btn-secondary" data-panel="">취소</button></div>
      ${alerts(st)}`;
    if (panel === "delete") return `
      <h3>회원 탈퇴</h3>
      <p class="settings-desc">계정과 <b>서버에 저장된 내 여행</b>이 모두 지워지고 되돌릴 수 없어요. 이 기기에 저장된 일정은 남아요.</p>
      <div class="form-group"><label for="del-confirm">확인을 위해 <b>탈퇴</b>라고 적어 주세요</label><input type="text" id="del-confirm" autocomplete="off"></div>
      <div class="acct-row"><button type="button" class="btn btn-danger" id="del-go">탈퇴하기</button><button type="button" class="btn btn-secondary" data-panel="">취소</button></div>
      ${alerts(st)}`;
    return `
      <h3>내 계정</h3>
      <div class="acct-who">
        <div class="acct-avatar" aria-hidden="true">${esc((st.nickname || st.email || "?").slice(0, 1))}</div>
        <div><b>${esc(st.nickname || "닉네임 없음")}</b><small>${esc(st.email)}</small></div>
        <button type="button" class="acct-link" id="nick-edit">바꾸기</button>
      </div>
      <div class="acct-sec">
        <div class="acct-line"><span>내 여행 동기화</span><b class="${st.error ? "err" : ""}">${st.busy ? "맞추는 중…" : esc(st.error || ago(st.last))}</b></div>
        ${S.passkeySupported() ? `<div class="acct-line"><span>생체인증 로그인</span><b class="${pkHere() ? "on" : ""}">${pkHere() ? "이 기기 등록됨" : "등록 안 됨"}</b></div>` : ""}
        <div class="acct-line"><span>2단계 인증 <small class="opt-tag">선택</small></span><b class="${st.mfaOn ? "on" : ""}">${st.mfaOn ? "켜짐" : "꺼짐"}</b></div>
      </div>
      <div class="acct-row">
        <button type="button" class="btn btn-sm btn-secondary" id="acct-sync" ${st.busy ? "disabled" : ""}>지금 맞추기</button>
        <button type="button" class="btn btn-sm btn-secondary" data-panel="pw">비밀번호 바꾸기</button>
        ${S.passkeySupported() ? `<button type="button" class="btn btn-sm btn-secondary" id="pk-manage">생체인증 관리</button>` : ""}
        <button type="button" class="btn btn-sm ${st.mfaOn ? "btn-secondary" : "btn-primary"}" id="mfa-toggle">${st.mfaOn ? "2단계 인증 끄기" : "2단계 인증 켜기"}</button>
        <button type="button" class="btn btn-sm btn-secondary" id="acct-out">로그아웃</button>
      </div>
      <div class="acct-links acct-legal"><a href="terms.html" target="_blank" rel="noopener">이용약관</a><a href="privacy.html" target="_blank" rel="noopener">개인정보 처리방침</a><button type="button" class="acct-link danger" data-panel="delete">회원 탈퇴</button></div>
      ${alerts(st)}`;
  }

  // ---------- 첫 화면(게이트) ----------
  function gateEl() {
    let g = $("auth-gate");
    if (!g) {
      g = document.createElement("div");
      g.id = "auth-gate";
      g.className = "auth-gate";
      g.setAttribute("role", "dialog");
      g.setAttribute("aria-modal", "true");
      g.setAttribute("aria-label", "어디가 로그인");
      g.innerHTML = `
        <div class="ag-inner">
          <div class="ag-brand">
            <img src="icon.svg" alt="" width="64" height="64">
            <h1>어디가</h1>
            <p>떠날 곳만 고르면, 일정은 같이 짜요</p>
          </div>
          <div class="ag-card settings-card account-card" id="auth-gate-card"></div>
          <p class="ag-foot">로그인하면 내 여행이 계정에 저장돼서 휴대폰·아이패드 어디서든 이어서 볼 수 있어요.</p>
        </div>`;
      document.body.appendChild(g);
    }
    return g;
  }

  function render() {
    const st = S.info();
    const card = $("account-card");
    const gate = gateEl();
    let box;
    if (st.ready) {
      gate.hidden = true;
      document.documentElement.classList.remove("need-login");
      const gc = $("auth-gate-card"); if (gc) gc.innerHTML = "";
      box = card;
      if (!box) return;
      box.innerHTML = cardHtml(st);
    } else {
      gate.hidden = false;
      document.documentElement.classList.add("need-login");
      if (card) card.innerHTML = "";
      box = $("auth-gate-card");
      box.innerHTML = gateHtml(st);
    }
    bind(st, box);
    const cf = $("cf-box"); if (cf) S.mountCaptcha(cf);
  }

  function setMsg(e) { msg = e && e.message ? e.message : String(e || ""); okMsg = ""; }
  function busy(btn, label) { if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = label; } }

  function bindPwRules() {
    const p1 = $("acct-pass"), p2 = $("acct-pass2"), meter = $("pw-meter"), rules = $("pw-rules"), match = $("pw-match");
    if (!p1 || !rules) return;
    const upd = () => {
      const r = S.pwCheck(p1.value);
      rules.querySelectorAll("li").forEach(li => li.classList.toggle("ok", !!r[li.dataset.r] && p1.value.length > 0));
      if (meter) {
        meter.dataset.s = p1.value ? r.score : 0;
        meter.querySelector("span").textContent = p1.value ? `안전도: ${r.label || "약함"}` : "";
      }
      if (p2 && match) {
        match.textContent = !p2.value ? "" : p2.value === p1.value ? "비밀번호가 같아요" : "비밀번호가 서로 달라요";
        match.className = "pw-match " + (!p2.value ? "" : p2.value === p1.value ? "ok" : "err");
      }
    };
    p1.addEventListener("input", upd);
    if (p2) p2.addEventListener("input", upd);
    upd();
  }
  function checkPwPair() {
    const p1 = $("acct-pass").value, p2 = $("acct-pass2") ? $("acct-pass2").value : p1;
    if (!S.pwCheck(p1).ok) throw new Error("비밀번호는 8자 이상, 영문과 숫자를 함께 넣어 주세요.");
    if (p1 !== p2) throw new Error("비밀번호 확인이 서로 달라요.");
    return p1;
  }

  function bind(st, root) {
    const on = (id, fn) => { const el = $(id); if (el) el.addEventListener("click", fn); };
    const keepEmail = () => { const e = $("acct-email"); if (e) draftEmail = e.value.trim(); };
    const enter = (id, btn) => { const el = $(id); if (el) el.addEventListener("keydown", e => { if (e.key === "Enter") { const b = $(btn); if (b && !b.disabled) b.click(); } }); };
    root.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => { keepEmail(); mode = b.dataset.mode; msg = ""; okMsg = ""; render(); }));
    root.querySelectorAll("[data-panel]").forEach(b => b.addEventListener("click", () => { panel = b.dataset.panel; msg = ""; okMsg = ""; render(); }));
    root.querySelectorAll("[data-eye]").forEach(b => b.addEventListener("click", () => {
      const i = $(b.dataset.eye); if (!i) return;
      const show = i.type === "password"; i.type = show ? "text" : "password";
      b.textContent = show ? "숨기기" : "보기"; b.setAttribute("aria-label", show ? "비밀번호 숨기기" : "비밀번호 보기");
    }));
    bindPwRules();

    // 로그인
    on("li-go", async e => {
      keepEmail(); busy(e.currentTarget, "로그인 중…"); msg = "";
      try { const r = await S.signIn(draftEmail, $("acct-pass").value); if (r.ready) { toast("로그인했어요. 내 여행을 이 계정에 맞췄어요."); offerPasskey(); } }
      catch (err) { setMsg(err); }
      render(); const c = $("mfa-code") || $("nick"); if (c) c.focus();
    });
    enter("acct-pass", "li-go");
    on("pk-login", async e => {
      busy(e.currentTarget, "생체인증 기다리는 중…"); msg = ""; okMsg = "";
      try { const r = await S.passkeyLogin(); if (r.ready) toast("로그인했어요. 내 여행을 이 계정에 맞췄어요."); }
      catch (err) { setMsg(err); }
      render(); const c = $("mfa-code") || $("nick"); if (c) c.focus();
    });
    on("pk-manage", async () => {
      panel = "pk"; pkList = null; msg = ""; render();
      pkList = await S.passkeyList();
      if (pkList === null) { pkList = []; setMsg("목록을 불러오지 못했어요. 생체인증 로그인이 아직 준비되지 않았을 수 있어요."); }
      render();
    });
    on("pk-add", async e => {
      busy(e.currentTarget, "생체인증 기다리는 중…"); msg = ""; okMsg = "";
      try { await S.passkeyRegister(); okMsg = "이 기기를 등록했어요. 다음부터 생체인증으로 로그인할 수 있어요."; pkList = await S.passkeyList() || pkList; }
      catch (err) { setMsg(err); }
      render();
    });
    root.querySelectorAll("[data-pk-del]").forEach(b => b.addEventListener("click", async () => {
      const ok = typeof uiConfirm === "function" ? await uiConfirm("이 생체인증을 지울까요? 그 기기에서는 다시 등록해야 생체인증으로 로그인할 수 있어요.", { okText: "지우기", danger: true }) : true;
      if (!ok) return;
      msg = ""; okMsg = "";
      try { await S.passkeyDelete(b.dataset.pkDel); pkList = await S.passkeyList() || []; if (!pkList.length) { try { localStorage.removeItem("routy_pk_here"); } catch (e) {} } okMsg = "지웠어요."; }
      catch (err) { setMsg(err); }
      render();
    }));

    // 가입 1: 약관
    const all = $("cs-all");
    if (all) all.addEventListener("change", () => { Object.keys(consent).forEach(k => consent[k] = all.checked); render(); });
    root.querySelectorAll("[data-cs]").forEach(c => c.addEventListener("change", () => { consent[c.dataset.cs] = c.checked; render(); }));
    on("su1-next", () => { mode = "su2"; msg = ""; render(); const e = $("acct-email"); if (e) e.focus(); });
    // 가입 2: 계정
    on("su2-go", async e => {
      keepEmail(); msg = "";
      let pw;
      try { pw = checkPwPair(); } catch (err) { setMsg(err); render(); return; }
      busy(e.currentTarget, "가입하는 중…");
      try {
        const r = await S.signUp(draftEmail, pw, consent);
        fromSignup = true;
        if (!r.signedIn) { mode = "su3"; resendAt = Date.now() + 60000; tick(); }
      } catch (err) { setMsg(err); }
      render(); const n = $("nick"); if (n) n.focus();
    });
    enter("acct-pass2", "su2-go");
    // 가입 3: 메일 확인
    on("su3-login", () => { mode = "login"; fromSignup = true; msg = ""; okMsg = "메일 확인을 마쳤다면 로그인해 주세요."; render(); const p = $("acct-pass"); if (p) p.focus(); });
    on("su3-resend", async e => {
      busy(e.currentTarget, "보내는 중…"); msg = "";
      try { await S.resendSignup(draftEmail); okMsg = "확인 메일을 다시 보냈어요."; resendAt = Date.now() + 60000; tick(); }
      catch (err) { setMsg(err); }
      render();
    });
    // 닉네임
    on("nick-go", async e => {
      busy(e.currentTarget, "저장하는 중…"); msg = "";
      try { await S.setNickname($("nick").value); toast(fromSignup ? "가입을 마쳤어요. 반가워요!" : "닉네임을 정했어요."); fromSignup = false; mode = "login"; offerPasskey(); }
      catch (err) { setMsg(err); }
      render();
    });
    enter("nick", "nick-go");
    // 2단계 인증(로그인 중)
    on("mfa-go", async e => {
      busy(e.currentTarget, "확인 중…"); msg = "";
      try { await S.mfaVerifyLogin($("mfa-code").value); if (S.info().ready) toast("로그인했어요. 내 여행을 이 계정에 맞췄어요."); }
      catch (err) { setMsg(err); }
      render();
    });
    enter("mfa-code", $("mfa-go") ? "mfa-go" : "mfa-finish");
    const otp = $("mfa-code"); if (otp) otp.addEventListener("input", () => { otp.value = otp.value.replace(/\D/g, "").slice(0, 6); });
    on("acct-out2", async () => { await S.signOut(); mode = "login"; msg = ""; render(); });
    // 비밀번호 찾기 / 메일 링크
    on("fg-go", async e => {
      keepEmail(); busy(e.currentTarget, "보내는 중…"); msg = "";
      try { await S.resetPassword(draftEmail); okMsg = "재설정 메일을 보냈어요. 메일의 링크를 누르면 새 비밀번호를 정할 수 있어요."; }
      catch (err) { setMsg(err); }
      render();
    });
    on("lk-go", async e => {
      keepEmail(); busy(e.currentTarget, "보내는 중…"); msg = "";
      try { await S.sendCode(draftEmail); mode = "linksent"; }
      catch (err) { setMsg(err); }
      render();
    });

    // ---- 설정 카드 ----
    on("acct-sync", () => S.syncNow());
    on("nick-edit", async () => {
      const v = typeof uiPrompt === "function" ? await uiPrompt("새 닉네임 (2~12자)", st.nickname || "", { okText: "바꾸기" }) : prompt("새 닉네임", st.nickname || "");
      if (v === null || v === undefined || v === false) return;
      try { await S.setNickname(v); toast("닉네임을 바꿨어요."); } catch (err) { setMsg(err); }
      render();
    });
    on("pw-save", async e => {
      msg = "";
      let pw;
      try { pw = checkPwPair(); } catch (err) { setMsg(err); render(); return; }
      busy(e.currentTarget, "바꾸는 중…");
      try { await S.setPassword(pw); panel = ""; toast("비밀번호를 바꿨어요. 다음부터 새 비밀번호로 로그인하세요."); }
      catch (err) { setMsg(err); }
      render();
    });
    on("mfa-toggle", async () => {
      msg = "";
      if (st.mfaOn) { panel = "mfaoff"; render(); return; }
      panel = "mfa"; enroll = null; render();
      try { enroll = await S.mfaEnrollStart(); } catch (err) { setMsg(err && err.message && !/HTTP/.test(err.message) ? err : "2단계 인증을 준비하지 못했어요. 잠시 뒤 다시 시도해 주세요."); }
      render(); const c = $("mfa-code"); if (c) c.focus();
    });
    on("mfa-finish", async e => {
      busy(e.currentTarget, "확인 중…"); msg = "";
      try { await S.mfaEnrollFinish(enroll.id, $("mfa-code").value); panel = ""; enroll = null; toast("2단계 인증을 켰어요. 다음 로그인부터 OTP 앱 코드가 필요해요.", 4000); }
      catch (err) { setMsg(err); }
      render();
    });
    on("mfa-off-go", async e => {
      busy(e.currentTarget, "끄는 중…"); msg = "";
      try { await S.mfaDisable(); panel = ""; toast("2단계 인증을 껐어요."); }
      catch (err) { setMsg(err); }
      render();
    });
    on("del-go", async e => {
      if (($("del-confirm").value || "").trim() !== "탈퇴") { setMsg("확인란에 '탈퇴'라고 적어 주세요."); render(); return; }
      busy(e.currentTarget, "탈퇴하는 중…"); msg = "";
      try { await S.deleteAccount(); panel = ""; mode = "login"; toast("탈퇴했어요. 그동안 고마웠어요.", 3500); }
      catch (err) { setMsg(err); }
      render();
    });
    on("acct-out", async () => {
      const ok = typeof uiConfirm === "function" ? await uiConfirm("로그아웃할까요? 이 기기의 일정은 그대로 남아요.", { okText: "로그아웃" }) : true;
      if (!ok) return;
      await S.signOut();
      mode = "login"; panel = ""; msg = ""; okMsg = "";
      render();
    });
  }

  // 비밀번호로 들어온 기기에서 생체인증을 아직 안 썼으면, 한 번만 등록을 권함
  let offered = false;
  async function offerPasskey() {
    if (offered || pkHere()) return;
    try { if (localStorage.getItem("routy_pk_offer_off") === "1") return; } catch (e) {}
    if (!(await S.passkeyPlatformAvailable())) return;
    offered = true;
    await new Promise(r => setTimeout(r, 900));
    const ok = typeof uiConfirm === "function" ? await uiConfirm("다음부터 Face ID·지문 같은 생체인증으로 바로 로그인할까요? 이 기기에 한 번만 등록하면 돼요.", { okText: "등록하기", cancelText: "나중에" }) : false;
    if (!ok) { try { localStorage.setItem("routy_pk_offer_off", "1"); } catch (e) {} return; }
    try { await S.passkeyRegister(); toast("생체인증을 등록했어요. 다음부터 '생체인증으로 로그인'을 눌러 주세요.", 3500); render(); }
    catch (err) { toast(err.message, 3500); }
  }
  // 닉네임까지 마친 직후(가입 완료)에도 권함

  // '메일 다시 보내기' 남은 시간 표시
  let tickTimer = null;
  function tick() {
    clearInterval(tickTimer);
    tickTimer = setInterval(() => {
      const b = $("su3-resend");
      const wait = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      if (!b || mode !== "su3") { clearInterval(tickTimer); return; }
      b.disabled = !!wait;
      b.textContent = wait ? `메일 다시 보내기 (${wait}초)` : "메일 다시 보내기";
      if (!wait) clearInterval(tickTimer);
    }, 1000);
  }

  S.onChange(() => {
    // 입력 중인 칸이 있으면 다시 그리지 않음(동기화 상태 변경 때문에 입력이 지워지지 않게)
    const a = document.activeElement;
    if (a && a.tagName === "INPUT" && ($("auth-gate-card") || {}).contains && (($("auth-gate-card").contains(a)) || ($("account-card") && $("account-card").contains(a)))) return;
    render();
  });
  window.renderAccountCard = render;
  // 스크립트가 읽히자마자(화면 그리기 전) 로그인 화면부터 덮어 둠
  if (!S.info().ready) { document.documentElement.classList.add("need-login"); gateEl(); }
  document.addEventListener("DOMContentLoaded", () => {
    const t = S.takeLinkType();
    if (t === "recovery" && S.info().signedIn) { panel = "pw"; setTimeout(() => toast("새 비밀번호를 정해 주세요."), 400); }
    if (t === "signup" && S.info().signedIn) fromSignup = true;
    render();
  });
})();
