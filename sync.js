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
      status.linkType = p.get("type") || "";
    } else if (p.get("error_description")) {
      status.error = p.get("error_code") === "otp_expired" ? "로그인 링크가 만료됐어요. 다시 받아 주세요." : "로그인하지 못했어요. 다시 시도해 주세요.";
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
    // 이메일 + 비밀번호
    async signUp(email, password) {
      email = String(email || "").trim();
      checkCreds(email, password);
      const back = location.origin + location.pathname;
      let s;
      try {
        s = await req(`/auth/v1/signup?redirect_to=${encodeURIComponent(back)}`, { method: "POST", auth: false, body: { email, password } });
      } catch (e) { throw new Error(authMsg(e)); }
      if (s && s.access_token) { saveSession(s); status.error = ""; emit(); await syncNow(); return { signedIn: true }; }
      // 이미 가입된 메일이면 Supabase가 빈 사용자(identities 없음)를 돌려줌
      const u = (s && (s.user || s)) || {};
      if (Array.isArray(u.identities) && !u.identities.length) throw new Error("이미 가입된 이메일이에요. 로그인해 주세요.");
      ls.set(K_PENDING_EMAIL, email);
      return { signedIn: false, needConfirm: true };
    },
    async signIn(email, password) {
      email = String(email || "").trim();
      checkCreds(email, password);
      try {
        const s = await req("/auth/v1/token?grant_type=password", { method: "POST", auth: false, body: { email, password } });
        saveSession(s);
      } catch (e) { throw new Error(authMsg(e)); }
      ls.del(K_PENDING_EMAIL);
      status.error = ""; emit();
      await syncNow();
    },
    async resetPassword(email) {
      email = String(email || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("이메일 주소를 먼저 넣어 주세요.");
      const back = location.origin + location.pathname;
      try { await req(`/auth/v1/recover?redirect_to=${encodeURIComponent(back)}`, { method: "POST", auth: false, body: { email } }); }
      catch (e) { throw new Error(e.status === 429 ? "메일을 너무 자주 요청했어요. 잠시 뒤 다시 시도해 주세요." : "메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요."); }
    },
    async setPassword(password) {
      if (String(password || "").length < 6) throw new Error("비밀번호는 6자 이상으로 해 주세요.");
      try { await req("/auth/v1/user", { method: "PUT", body: { password } }); }
      catch (e) { throw new Error(authMsg(e)); }
    },
    takeLinkType() { const t = status.linkType || ""; status.linkType = ""; return t; },
    async signOut() {
      try { if (session) await req("/auth/v1/logout", { method: "POST" }); } catch (e) {}
      clearSession();
    },
    syncNow,
    schedule,
    _setSuppress(v) { suppress = v; }
  };
  window.RoutySync = api;

  function checkCreds(email, password) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("이메일 주소를 확인해 주세요.");
    if (String(password || "").length < 6) throw new Error("비밀번호는 6자 이상으로 해 주세요.");
  }
  function authMsg(e) {
    const code = (e.data && (e.data.error_code || e.data.code)) || "";
    const m = String(e.message || "");
    if (code === "invalid_credentials" || /Invalid login credentials/i.test(m)) return "이메일이나 비밀번호가 맞지 않아요.";
    if (code === "email_not_confirmed" || /not confirmed/i.test(m)) return "메일 확인이 아직이에요. 받은 메일의 링크를 누른 뒤 다시 로그인해 주세요.";
    if (code === "user_already_exists" || /already registered/i.test(m)) return "이미 가입된 이메일이에요. 로그인해 주세요.";
    if (code === "weak_password" || /password/i.test(m) && /weak|short|characters/i.test(m)) return "비밀번호가 너무 쉬워요. 더 길게 만들어 주세요.";
    if (code === "same_password") return "지금 쓰는 비밀번호와 달라야 해요.";
    if (e.status === 429 || code === "over_email_send_rate_limit") return "요청이 너무 많아요. 잠시 뒤 다시 시도해 주세요.";
    if (navigator.onLine === false) return "인터넷에 연결되어 있지 않아요.";
    return "잠시 문제가 생겼어요. 다시 시도해 주세요.";
  }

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
  let mode = "login";   // login | signup | link | sent | confirm | newpw
  let msg = "", okMsg = "";
  let draftEmail = "";

  function ago(ms) {
    if (!ms) return "아직 안 맞췄어요";
    const m = Math.round((Date.now() - ms) / 60000);
    if (m < 1) return "방금 맞췄어요";
    if (m < 60) return `${m}분 전에 맞췄어요`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h}시간 전에 맞췄어요` : `${Math.round(h / 24)}일 전에 맞췄어요`;
  }
  const toast = (t, ms) => { if (typeof showToast === "function") showToast(t, ms || 3000); };
  const busyBtn = (b, label) => { if (b) { b.disabled = true; b.textContent = label; } };

  function signedInHtml(st) {
    if (mode === "newpw") return `
      <h3>새 비밀번호 만들기</h3>
      <p class="settings-desc"><b>${escHtml(st.email || "")}</b> 계정의 새 비밀번호를 정해 주세요.</p>
      <div class="form-group"><label for="acct-newpw">새 비밀번호 (6자 이상)</label>
        <input type="password" id="acct-newpw" autocomplete="new-password" minlength="6"></div>
      <button type="button" class="btn btn-primary acct-main" id="acct-setpw">비밀번호 바꾸기</button>
      <button type="button" class="btn btn-sm btn-secondary acct-back" id="acct-skip">나중에</button>
      ${msg ? `<div class="acct-status err">${escHtml(msg)}</div>` : ""}`;
    return `
      <h3>로그인 · 동기화 <span class="ai-state ok">켜짐</span></h3>
      <p class="settings-desc"><b>${escHtml(st.email || "로그인됨")}</b> 계정으로 내 여행을 맞추고 있어요. 휴대폰·아이패드 어디서든 같은 일정이 보여요.</p>
      <div class="acct-status ${st.error ? "err" : ""}">${st.busy ? "맞추는 중…" : escHtml(st.error || ago(st.last))}</div>
      <div class="acct-row">
        <button type="button" class="btn btn-sm btn-secondary" id="acct-sync" ${st.busy ? "disabled" : ""}>지금 맞추기</button>
        <button type="button" class="btn btn-sm btn-secondary" id="acct-pw">비밀번호 바꾸기</button>
        <button type="button" class="btn btn-sm btn-secondary" id="acct-out">로그아웃</button>
      </div>`;
  }

  function signedOutHtml(st) {
    const email = escHtml(draftEmail || st.email || "");
    const tabs = `
      <div class="acct-tabs" role="tablist">
        <button type="button" class="acct-tab ${mode === "login" ? "on" : ""}" data-mode="login">로그인</button>
        <button type="button" class="acct-tab ${mode === "signup" ? "on" : ""}" data-mode="signup">회원가입</button>
      </div>`;
    const emailField = `<div class="form-group"><label for="acct-email">이메일</label>
      <input type="email" id="acct-email" placeholder="you@example.com" autocomplete="email" inputmode="email" value="${email}"></div>`;
    let body = "";
    if (mode === "login" || mode === "signup") {
      body = `${tabs}${emailField}
        <div class="form-group"><label for="acct-pass">비밀번호${mode === "signup" ? " (6자 이상)" : ""}</label>
          <input type="password" id="acct-pass" autocomplete="${mode === "signup" ? "new-password" : "current-password"}" minlength="6"></div>
        <button type="button" class="btn btn-primary acct-main" id="acct-go">${mode === "signup" ? "가입하기" : "로그인"}</button>
        <div class="acct-links">
          ${mode === "login" ? `<button type="button" class="acct-link" id="acct-forgot">비밀번호를 잊었어요</button>` : ""}
          <button type="button" class="acct-link" id="acct-linkmode">비밀번호 없이 메일 링크로</button>
        </div>`;
    } else if (mode === "link") {
      body = `${emailField}
        <button type="button" class="btn btn-primary acct-main" id="acct-send">로그인 링크 받기</button>
        <p class="settings-hint">메일의 링크를 누르면 이 사이트로 돌아오면서 로그인돼요. 홈 화면에 설치한 앱에서는 비밀번호 로그인을 쓰세요.</p>
        <div class="acct-links"><button type="button" class="acct-link" data-mode="login">비밀번호로 로그인</button></div>`;
    } else if (mode === "sent" || mode === "confirm") {
      body = `<p class="settings-desc">${mode === "confirm"
          ? `<b>${email}</b>로 가입 확인 메일을 보냈어요. 메일의 링크를 한 번 눌러 확인한 뒤, 여기서 로그인하면 돼요.`
          : `<b>${email}</b>로 메일을 보냈어요. 메일의 링크를 눌러 주세요.`}</p>
        <div class="acct-links"><button type="button" class="acct-link" data-mode="login">로그인 화면으로</button></div>`;
    }
    return `
      ${body}
      ${okMsg ? `<div class="acct-status ok">${escHtml(okMsg)}</div>` : ""}
      ${msg || st.error ? `<div class="acct-status err">${escHtml(msg || st.error)}</div>` : ""}`;
  }

  // 로그인 전에는 앱 위를 덮는 첫 화면(로그인 필수)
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
    if (!st.signedIn && mode === "newpw") mode = "login";
    const card = $("account-card");
    const gate = gateEl();
    let box;
    if (st.signedIn) {
      gate.hidden = true;
      document.documentElement.classList.remove("need-login");
      const gc = $("auth-gate-card"); if (gc) gc.innerHTML = "";
      box = card;
      if (!box) return;
      box.innerHTML = signedInHtml(st);
    } else {
      gate.hidden = false;
      document.documentElement.classList.add("need-login");
      if (card) card.innerHTML = "";
      box = $("auth-gate-card");
      box.innerHTML = signedOutHtml(st);
    }
    bind(st, box);
    renderTripsBanner();
  }

  function bind(st, root) {
    const on = (id, fn) => { const el = $(id); if (el) el.addEventListener("click", fn); };
    const keepEmail = () => { const e = $("acct-email"); if (e) draftEmail = e.value.trim(); };
    root.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => {
      keepEmail(); mode = b.dataset.mode; msg = ""; okMsg = ""; render();
    }));
    on("acct-linkmode", () => { keepEmail(); mode = "link"; msg = ""; okMsg = ""; render(); });
    on("acct-go", async e => {
      keepEmail();
      const pw = $("acct-pass").value;
      busyBtn(e.currentTarget, mode === "signup" ? "가입하는 중…" : "로그인 중…");
      msg = ""; okMsg = "";
      try {
        if (mode === "signup") {
          const r = await S.signUp(draftEmail, pw);
          if (r.signedIn) toast("가입했어요. 내 여행을 이 계정에 맞췄어요.");
          else mode = "confirm";
        } else {
          await S.signIn(draftEmail, pw);
          toast("로그인했어요. 내 여행을 이 계정에 맞췄어요.");
        }
      } catch (err) { msg = err.message; }
      render();
    });
    const pass = $("acct-pass");
    if (pass) pass.addEventListener("keydown", e => { if (e.key === "Enter") $("acct-go").click(); });
    on("acct-forgot", async e => {
      keepEmail(); msg = ""; okMsg = "";
      busyBtn(e.currentTarget, "보내는 중…");
      try { await S.resetPassword(draftEmail); okMsg = "비밀번호 재설정 메일을 보냈어요. 메일의 링크를 누르면 새 비밀번호를 정할 수 있어요."; }
      catch (err) { msg = err.message; }
      render();
    });
    on("acct-send", async e => {
      keepEmail(); msg = "";
      busyBtn(e.currentTarget, "보내는 중…");
      try { await S.sendCode(draftEmail); mode = "sent"; }
      catch (err) { msg = err.message; }
      render();
    });
    // 로그인 상태
    on("acct-sync", () => S.syncNow());
    on("acct-pw", () => { mode = "newpw"; msg = ""; render(); const i = $("acct-newpw"); if (i) i.focus(); });
    on("acct-skip", () => { mode = "login"; msg = ""; render(); });
    on("acct-setpw", async e => {
      busyBtn(e.currentTarget, "바꾸는 중…"); msg = "";
      try { await S.setPassword($("acct-newpw").value); mode = "login"; toast("비밀번호를 바꿨어요. 다음부터 새 비밀번호로 로그인하세요."); }
      catch (err) { msg = err.message; }
      render();
    });
    on("acct-out", async () => {
      const ok = typeof uiConfirm === "function" ? await uiConfirm("로그아웃할까요? 이 기기의 일정은 그대로 남아요.", { okText: "로그아웃" }) : true;
      if (!ok) return;
      await S.signOut();
      mode = "login"; msg = ""; okMsg = "";
      render();
    });
  }

  // 내 여행 화면 위: 로그인 안 했으면 한 줄 안내
  function renderTripsBanner() {
    const list = $("saved-trips-list");
    if (!list || !list.parentElement) return;
    let el = $("trips-login-banner");
    const st = S.info();
    let dismissed = false;
    try { dismissed = localStorage.getItem("routy_login_banner_off") === "1"; } catch (e) {}
    if (st.signedIn || dismissed || true) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "trips-login-banner";
      el.className = "trips-login-banner";
      el.innerHTML = `<span>로그인하면 다른 기기에서도 내 여행을 볼 수 있어요.</span>
        <button type="button" class="btn btn-sm btn-primary" id="tlb-go">로그인</button>
        <button type="button" class="tlb-x" id="tlb-x" aria-label="안내 닫기">✕</button>`;
      list.parentElement.insertBefore(el, list);
      el.querySelector("#tlb-go").addEventListener("click", () => { if (typeof switchTab === "function") switchTab("profile"); setTimeout(() => { const c = $("account-card"); if (c) c.scrollIntoView({ block: "start", behavior: "smooth" }); const i = $("acct-email"); if (i) i.focus(); }, 80); });
      el.querySelector("#tlb-x").addEventListener("click", () => { try { localStorage.setItem("routy_login_banner_off", "1"); } catch (e) {} el.remove(); });
    }
  }

  S.onChange(render);
  window.renderAccountCard = render;
  // 스크립트가 읽히자마자(화면 그리기 전) 로그인 화면부터 덮어 둠
  if (!S.info().signedIn) { document.documentElement.classList.add("need-login"); gateEl(); }
  document.addEventListener("DOMContentLoaded", () => {
    const t = S.takeLinkType();
    if (t === "recovery" && S.info().signedIn) mode = "newpw";
    if (t === "signup" && S.info().signedIn) setTimeout(() => toast("메일 확인이 끝났어요. 로그인됐어요."), 600);
    render();
  });
})();
