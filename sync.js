// 어디가 클라우드 동기화 (Supabase)
// - 로그인: 이메일로 받은 6자리 코드, 또는 메일 속 링크
// - 내 여행(state.savedTrips)을 사용자별 trips 테이블과 주고받음. 기기에는 지금처럼 먼저 저장(오프라인 우선)
// - 외부 라이브러리 없이 fetch로 Supabase Auth·REST API를 직접 부름
// 공개해도 되는 값만 둠: 프로젝트 주소 + publishable 키 (데이터는 RLS로 본인 것만 접근)
(function () {
  const SB_URL = "https://uasqxglbitrmjsgqoqbx.supabase.co";
  const SB_KEY = "sb_publishable_0JweVRl_2PmxG5v9WSYFxQ_bFPKBkgV";
  const K_SESSION = "routy_sb_session";
  const K_PUSHED = "routy_sync_pushed"; // 서버와 마지막으로 맞춘 일정별 내용 지문 {id: hash}
  const K_LAST = "routy_sync_last";     // 마지막 동기화 시각(ms)
  const K_PENDING_EMAIL = "routy_sb_email";

  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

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
    } else if (p.get("error_description")) {
      status.error = p.get("error_code") === "otp_expired" ? "로그인 링크가 만료됐어요. 다시 받아 주세요." : "로그인하지 못했어요. 다시 시도해 주세요.";
    }
    history.replaceState(null, "", location.pathname + location.search + "#/settings");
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

  function saveSession(s) {
    session = {
      access_token: s.access_token,
      refresh_token: s.refresh_token,
      expires_at: Date.now() + (Number(s.expires_in) || 3600) * 1000,
      user: s.user ? { id: s.user.id, email: s.user.email } : (session && session.user) || null
    };
    ls.set(K_SESSION, session);
  }

  let refreshing = null;
  async function accessToken() {
    if (!session) return null;
    if (session.expires_at - 60000 > Date.now()) return session.access_token;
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
    await refreshing;
    return session && session.access_token;
  }

  function clearSession() {
    session = null;
    ls.del(K_SESSION);
    ls.del(K_PUSHED);
    ls.del(K_LAST);
    status.last = 0;
    emit();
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
    const up = trips.filter(t => t && t.id && pushed[t.id] !== tripHash(t))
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

  let running = null;
  async function syncNow() {
    if (!session) return;
    if (running) { again = true; return running; }
    status.busy = true; status.error = ""; emit();
    running = (async () => {
      try {
        if (!session.user) {
          const u = await req("/auth/v1/user");
          session.user = { id: u.id, email: u.email };
          ls.set(K_SESSION, session);
        }
        await pull();
        await push();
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
  let again = false;

  let timer = null;
  let suppress = false;
  function schedule(ms) {
    if (!session || suppress) return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, ms === undefined ? 1500 : ms);
  }

  const api = {
    url: SB_URL,
    info() {
      return {
        signedIn: !!session,
        email: (session && session.user && session.user.email) || ls.get(K_PENDING_EMAIL, ""),
        busy: status.busy, error: status.error, last: status.last
      };
    },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    // 로그인 메일 보내기 (코드 + 링크)
    async sendCode(email) {
      email = String(email || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("이메일 주소를 확인해 주세요.");
      const back = location.origin + location.pathname;
      try {
        await req(`/auth/v1/otp?redirect_to=${encodeURIComponent(back)}`, { method: "POST", auth: false, body: { email, create_user: true } });
      } catch (e) {
        if (e.status === 429) throw new Error("메일을 너무 자주 요청했어요. 1분쯤 뒤에 다시 시도해 주세요.");
        throw new Error("메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      }
      ls.set(K_PENDING_EMAIL, email);
    },
    async verifyCode(email, code) {
      email = String(email || ls.get(K_PENDING_EMAIL, "")).trim();
      code = String(code || "").replace(/\s/g, "");
      if (!/^\d{6,10}$/.test(code)) throw new Error("메일로 받은 숫자 코드를 넣어 주세요.");
      try {
        const s = await req("/auth/v1/verify", { method: "POST", auth: false, body: { type: "email", email, token: code } });
        saveSession(s);
      } catch (e) {
        throw new Error("코드가 맞지 않거나 만료됐어요. 다시 받아 주세요.");
      }
      ls.del(K_PENDING_EMAIL);
      status.error = "";
      emit();
      await syncNow();
    },
    async signOut() {
      try { if (session) await req("/auth/v1/logout", { method: "POST" }); } catch (e) {}
      clearSession();
    },
    syncNow,
    schedule,
    _setSuppress(v) { suppress = v; }
  };
  window.RoutySync = api;

  // 앱이 준비되면 한 번 맞추고, 다시 앱으로 돌아올 때·온라인이 될 때도 맞춤
  window.addEventListener("load", () => {
    if (!session) { if (status.error) emit(); return; }
    setTimeout(async () => {
      await syncNow();
      if (status.justSignedIn) {
        status.justSignedIn = false;
        if (typeof showToast === "function") showToast("로그인했어요. 내 여행을 이 계정에 맞춰 둘게요.", 3000);
      }
    }, 300);
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") schedule(500); });
  window.addEventListener("online", () => schedule(500));
})();

// --- 설정 화면의 '로그인 · 동기화' 카드 ---
(function () {
  const S = window.RoutySync;
  const $ = id => document.getElementById(id);
  const escHtml = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let stage = "email"; // email → code
  let msg = "";

  function ago(ms) {
    if (!ms) return "아직 안 맞췄어요";
    const m = Math.round((Date.now() - ms) / 60000);
    if (m < 1) return "방금 맞췄어요";
    if (m < 60) return `${m}분 전에 맞췄어요`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h}시간 전에 맞췄어요` : `${Math.round(h / 24)}일 전에 맞췄어요`;
  }

  function render() {
    const box = $("account-card");
    if (!box) return;
    const st = S.info();
    if (st.signedIn) {
      box.innerHTML = `
        <h3>로그인 · 동기화 <span class="ai-state ok">켜짐</span></h3>
        <p class="settings-desc"><b>${escHtml(st.email || "로그인됨")}</b> 계정으로 내 여행을 맞추고 있어요. 휴대폰·아이패드 어디서든 같은 일정이 보여요.</p>
        <div class="acct-status ${st.error ? "err" : ""}">${st.busy ? "맞추는 중…" : escHtml(st.error || ago(st.last))}</div>
        <div class="acct-row">
          <button type="button" class="btn btn-sm btn-secondary" id="acct-sync" ${st.busy ? "disabled" : ""}>지금 맞추기</button>
          <button type="button" class="btn btn-sm btn-secondary" id="acct-out">로그아웃</button>
        </div>`;
      $("acct-sync").addEventListener("click", () => S.syncNow());
      $("acct-out").addEventListener("click", async () => {
        const ok = typeof uiConfirm === "function" ? await uiConfirm("로그아웃할까요? 이 기기의 일정은 그대로 남아요.", { okText: "로그아웃" }) : true;
        if (!ok) return;
        await S.signOut();
        stage = "email"; msg = "";
        render();
      });
      return;
    }
    box.innerHTML = `
      <h3>로그인 · 동기화</h3>
      <p class="settings-desc">로그인하면 내 여행이 계정에 저장돼서, 다른 기기에서도 같은 일정을 볼 수 있어요. 비밀번호 없이 이메일로 받은 코드로 들어와요.</p>
      ${stage === "email" ? `
        <div class="form-group">
          <label for="acct-email">이메일</label>
          <input type="email" id="acct-email" placeholder="you@example.com" autocomplete="email" inputmode="email" value="${escHtml(st.email)}">
        </div>
        <button type="button" class="btn btn-primary acct-main" id="acct-send">로그인 코드 받기</button>
      ` : `
        <p class="settings-hint"><b>${escHtml(st.email)}</b>로 메일을 보냈어요. 메일 속 숫자 코드를 넣거나, 메일의 링크를 눌러도 돼요.</p>
        <div class="form-group">
          <label for="acct-code">메일로 받은 코드</label>
          <input type="text" id="acct-code" placeholder="숫자 코드" autocomplete="one-time-code" inputmode="numeric" maxlength="10">
        </div>
        <button type="button" class="btn btn-primary acct-main" id="acct-verify">로그인</button>
        <button type="button" class="btn btn-sm btn-secondary acct-back" id="acct-back">이메일 다시 입력</button>
      `}
      ${msg || st.error ? `<div class="acct-status err">${escHtml(msg || st.error)}</div>` : ""}`;
    const send = $("acct-send");
    if (send) send.addEventListener("click", async () => {
      send.disabled = true; send.textContent = "보내는 중…"; msg = "";
      try { await S.sendCode($("acct-email").value); stage = "code"; }
      catch (e) { msg = e.message; }
      render();
      const c = $("acct-code"); if (c) c.focus();
    });
    const ver = $("acct-verify");
    if (ver) ver.addEventListener("click", async () => {
      ver.disabled = true; ver.textContent = "확인 중…"; msg = "";
      try { await S.verifyCode(null, $("acct-code").value); if (typeof showToast === "function") showToast("로그인했어요. 내 여행을 이 계정에 맞췄어요.", 3000); }
      catch (e) { msg = e.message; }
      render();
    });
    const code = $("acct-code");
    if (code) code.addEventListener("keydown", e => { if (e.key === "Enter") $("acct-verify").click(); });
    const back = $("acct-back");
    if (back) back.addEventListener("click", () => { stage = "email"; msg = ""; render(); });
  }

  S.onChange(render);
  window.renderAccountCard = render;
  document.addEventListener("DOMContentLoaded", () => {
    if (!S.info().signedIn && S.info().email && localStorage.getItem("routy_sb_email")) stage = "code";
    render();
  });
})();
