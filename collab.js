// 어디가: 친구·가족 맺기 + 같이 일정 짜기 (실시간)
// - 친구: 초대 링크(#invite=코드)·코드로 맺음. 서로 닉네임만 보임
// - 같이 짜기: 내 일정을 공유 일정으로 바꾸고 친구를 '같이 편집' 또는 '보기만'으로 추가
// - 실시간: Supabase Realtime 비공개 채널 'trip:<id>' (지금 보는 사람 + 고침 알림). 끊기면 15초마다 확인
(function () {
  const S = window.RoutySync;
  if (!S) return;
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (t, ms) => { if (typeof showToast === "function") showToast(t, ms || 3000); };
  const confirmDlg = (m, o) => typeof uiConfirm === "function" ? uiConfirm(m, o) : Promise.resolve(window.confirm(m));
  const REL = { friend: "친구", family: "가족" };
  const REL_RO = { friend: "친구로", family: "가족으로" };   // ~로/으로
  const REL_GA = { friend: "친구가", family: "가족이" };     // ~가/이
  const ROLE = { owner: "만든 사람", editor: "같이 편집", viewer: "보기만" };
  const APP_URL = location.origin + location.pathname;

  // ---------- 초대 링크로 들어온 경우: 주소에서 코드만 챙겨 두고 지움(로그인 뒤 처리) ----------
  function readInvite() {
    const m = (location.hash || "").match(/^#invite=([A-Za-z0-9]{6,20})$/);
    if (!m) return "";
    try { sessionStorage.setItem("routy_invite", m[1].toUpperCase()); } catch (e) {}
    history.replaceState(null, "", location.pathname + location.search);
    return m[1].toUpperCase();
  }
  readInvite();
  // 앱이 열려 있는 탭에서 초대 링크를 연 경우(주소의 # 부분만 바뀜)
  const onNav = () => { if (readInvite() && S.info().ready) takeInvite(); };
  window.addEventListener("popstate", onNav); // 앱 라우터(popstate)보다 먼저 등록돼 먼저 읽음
  window.addEventListener("hashchange", onNav);

  // ---------- 서버 호출 ----------
  const rest = (p, o) => S.rest(p, o);
  const profiles = {};
  async function loadProfiles(ids) {
    const need = [...new Set(ids)].filter(id => id && !(id in profiles));
    if (!need.length) return;
    try {
      const rows = await rest(`/rest/v1/profiles?select=id,nickname&id=in.(${need.join(",")})`);
      (rows || []).forEach(r => { profiles[r.id] = r.nickname || ""; });
    } catch (e) {}
    need.forEach(id => { if (!(id in profiles)) profiles[id] = ""; });
  }
  const nick = id => (id === S.uid() ? (S.info().nickname || "나") : (profiles[id] || "이름 없음"));

  let friends = null; // [{friend_id, relation}]
  async function loadFriends() {
    try {
      friends = await rest("/rest/v1/friendships?select=friend_id,relation,created_at&order=created_at.asc") || [];
      await loadProfiles(friends.map(f => f.friend_id));
    } catch (e) { friends = friends || []; }
    return friends;
  }

  // ================= 친구·가족 카드(설정) =================
  let fMsg = "", fOk = "", lastInvite = null;
  function friendsCardHtml() {
    const list = friends || [];
    return `
      <h3>친구 · 가족 <span class="opt-tag">${list.length}명</span></h3>
      <p class="settings-desc">초대 링크를 보내서 맺어요. 맺은 사람과 일정을 같이 짤 수 있어요. 서로 닉네임만 보여요.</p>
      ${friends === null ? `<p class="settings-hint">불러오는 중…</p>` : !list.length ? `<p class="settings-hint">아직 맺은 사람이 없어요.</p>` : `
        <ul class="fr-list">${list.map(f => `
          <li class="fr-item">
            <span class="fr-ava" aria-hidden="true">${esc((nick(f.friend_id) || "?").slice(0, 1))}</span>
            <span class="fr-name"><b>${esc(nick(f.friend_id))}</b><small class="rel-chip ${f.relation}">${REL[f.relation] || ""}</small></span>
            <button type="button" class="acct-link" data-fr-rel="${esc(f.friend_id)}" data-rel="${f.relation}">${f.relation === "family" ? "친구로" : "가족으로"}</button>
            <button type="button" class="acct-link danger" data-fr-del="${esc(f.friend_id)}">끊기</button>
          </li>`).join("")}</ul>`}
      <div class="fr-invite">
        <span>초대 링크 만들기</span>
        <div class="acct-row">
          <button type="button" class="btn btn-sm btn-primary" data-inv="friend">친구 초대</button>
          <button type="button" class="btn btn-sm btn-primary" data-inv="family">가족 초대</button>
        </div>
        ${lastInvite ? `<div class="inv-box"><div><small>${REL[lastInvite.relation]} 초대 코드 · 7일 동안 1번 쓸 수 있어요</small><b class="inv-code">${esc(lastInvite.code)}</b></div>
          <button type="button" class="btn btn-sm btn-secondary" id="inv-share">링크 보내기</button></div>` : ""}
      </div>
      <div class="fr-code">
        <label for="inv-input">받은 초대 코드 넣기</label>
        <div class="acct-row"><input type="text" id="inv-input" placeholder="예: KGB3N7Y8NJ" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false">
        <button type="button" class="btn btn-sm btn-secondary" id="inv-go">확인</button></div>
      </div>
      ${fOk ? `<div class="acct-status ok">${esc(fOk)}</div>` : ""}${fMsg ? `<div class="acct-status err">${esc(fMsg)}</div>` : ""}`;
  }
  function renderFriendsCard() {
    const box = $("friends-card");
    if (!box) return;
    if (!S.info().ready) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = friendsCardHtml();
    updateSegBadge();
    box.querySelectorAll("[data-inv]").forEach(b => b.addEventListener("click", () => makeInvite(b.dataset.inv)));
    const sh = $("inv-share"); if (sh) sh.addEventListener("click", () => shareInvite(lastInvite));
    const go = $("inv-go"); if (go) go.addEventListener("click", () => acceptFlow($("inv-input").value));
    const inp = $("inv-input"); if (inp) inp.addEventListener("keydown", e => { if (e.key === "Enter") go.click(); });
    box.querySelectorAll("[data-fr-del]").forEach(b => b.addEventListener("click", async () => {
      const id = b.dataset.frDel;
      if (!(await confirmDlg(`${nick(id)}님과 맺은 관계를 끊을까요? 같이 짜던 일정은 그대로 남아요.`, { okText: "끊기", danger: true }))) return;
      fMsg = ""; fOk = "";
      try { await rest("/rest/v1/rpc/remove_friend", { method: "POST", body: { p_friend: id } }); fOk = "끊었어요."; await loadFriends(); }
      catch (e) { fMsg = "끊지 못했어요. 잠시 뒤 다시 해 주세요."; }
      renderFriendsCard();
    }));
    box.querySelectorAll("[data-fr-rel]").forEach(b => b.addEventListener("click", async () => {
      const to = b.dataset.rel === "family" ? "friend" : "family";
      fMsg = ""; fOk = "";
      try { await rest(`/rest/v1/friendships?friend_id=eq.${b.dataset.frRel}`, { method: "PATCH", body: { relation: to }, headers: { Prefer: "return=minimal" } }); await loadFriends(); fOk = `${REL_RO[to]} 바꿨어요. (내 목록에서만)`; }
      catch (e) { fMsg = "바꾸지 못했어요."; }
      renderFriendsCard();
    }));
  }
  async function makeInvite(relation) {
    fMsg = ""; fOk = "";
    try {
      const rows = await rest("/rest/v1/invites?select=code,relation,expires_at", { method: "POST", body: { relation }, headers: { Prefer: "return=representation" } });
      lastInvite = rows && rows[0];
      renderFriendsCard();
      shareInvite(lastInvite);
    } catch (e) { fMsg = "초대 링크를 만들지 못했어요. 잠시 뒤 다시 해 주세요."; renderFriendsCard(); }
  }
  async function shareInvite(inv) {
    if (!inv) return;
    const url = `${APP_URL}#invite=${inv.code}`;
    const me = S.info().nickname || "제가";
    const text = `${me}님이 '어디가'에서 ${REL_RO[inv.relation]} 초대했어요. 같이 여행 일정 짜요! (코드: ${inv.code})`;
    if (navigator.share && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
      try { await navigator.share({ title: "어디가 초대", text, url }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); toast("초대 링크를 복사했어요. 카톡 등에 붙여 넣어 보내세요.", 3500); }
    catch (e) { if (typeof uiPrompt === "function") uiPrompt("아래 링크를 복사해 보내세요.", url, { okText: "닫기", cancelText: "" }); }
  }
  const INV_MSG = { invalid: "없는 초대 코드예요. 다시 확인해 주세요.", used: "이미 쓴 초대 코드예요. 새로 받아 주세요.", expired: "기간(7일)이 지난 초대 코드예요. 새로 받아 주세요.", self: "내가 만든 초대 코드예요. 상대에게 보내 주세요.", already: "이미 맺은 사이예요.", auth: "로그인한 뒤 다시 시도해 주세요." };
  async function acceptFlow(code) {
    code = String(code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!code) { fMsg = "초대 코드를 넣어 주세요."; renderFriendsCard(); return; }
    fMsg = ""; fOk = "";
    let peek;
    try { peek = (await rest("/rest/v1/rpc/peek_invite", { method: "POST", body: { p_code: code } }) || [])[0]; }
    catch (e) { toast("초대를 확인하지 못했어요. 잠시 뒤 다시 해 주세요.", 3500); return; }
    if (!peek || peek.status !== "ok") { const m = INV_MSG[(peek && peek.status) || "invalid"]; fMsg = m; renderFriendsCard(); toast(m, 3500); return; }
    const who = peek.nickname || "상대";
    if (!(await confirmDlg(`${who}님이 ${REL_RO[peek.relation]} 초대했어요. 수락할까요?`, { okText: "수락", cancelText: "거절" }))) return;
    try {
      const r = await rest("/rest/v1/rpc/accept_invite", { method: "POST", body: { p_code: code } });
      if (r === "ok") { fOk = `${who}님과 ${REL_GA[peek.relation]} 됐어요!`; toast(fOk, 3000); await loadFriends(); }
      else fMsg = INV_MSG[r] || "수락하지 못했어요.";
    } catch (e) { fMsg = "수락하지 못했어요. 잠시 뒤 다시 해 주세요."; }
    const i = $("inv-input"); if (i) i.value = "";
    renderFriendsCard();
  }

  // ================= 같이 짜기 시트 =================
  let members = [];
  async function loadMembers(tripId) {
    try {
      members = await rest(`/rest/v1/trip_members?select=user_id,role,added_at&trip_id=eq.${tripId}&order=added_at.asc`) || [];
      await loadProfiles(members.map(m => m.user_id));
    } catch (e) { members = []; }
    return members;
  }
  const activeShared = () => state.activeTrip && state.activeTrip.shared ? state.activeTrip : null;
  const isSaved = () => state.activeTrip && state.savedTrips.some(t => t.id === state.activeTrip.id);

  function sheetEl() {
    let el = $("collab-sheet");
    if (!el) {
      el = document.createElement("div");
      el.id = "collab-sheet";
      el.className = "modal-overlay collab-overlay";
      el.innerHTML = `<div class="collab-panel" role="dialog" aria-modal="true" aria-label="같이 짜기"><div class="collab-head"><h3>같이 짜기</h3><button type="button" class="btn-close-modal" id="collab-close" aria-label="닫기">✕</button></div><div class="collab-body" id="collab-body"></div></div>`;
      document.body.appendChild(el);
      el.addEventListener("click", e => { if (e.target === el) closeSheet(); });
      el.querySelector("#collab-close").addEventListener("click", closeSheet);
    }
    return el;
  }
  function closeSheet() { const el = $("collab-sheet"); if (el) el.classList.remove("active"); }
  let sheetMsg = "";
  async function openSheet() {
    if (!state.activeTrip) return;
    sheetEl().classList.add("active");
    sheetMsg = "";
    renderSheet(true);
    await loadFriends();
    if (activeShared()) await loadMembers(state.activeTrip.id);
    renderSheet();
  }
  function renderSheet(loading) {
    const body = $("collab-body");
    if (!body || !state.activeTrip) return;
    const t = state.activeTrip;
    if (!t.shared) {
      body.innerHTML = `
        <p class="settings-desc">친구·가족을 초대해 이 일정을 함께 고쳐요. 누가 고치면 같이 보는 사람 화면에도 바로 바뀌어요.</p>
        <ul class="collab-points"><li>사람마다 <b>같이 편집</b> 또는 <b>보기만</b>을 고를 수 있어요.</li><li>만든 사람(나)만 사람을 추가하거나 뺄 수 있어요.</li></ul>
        ${isSaved() ? `<button type="button" class="btn btn-primary acct-main" id="collab-start">이 일정 같이 짜기 시작</button>` : `<p class="settings-hint">먼저 위의 '저장'을 눌러 내 여행에 저장해 주세요.</p>`}
        ${sheetMsg ? `<div class="acct-status err">${esc(sheetMsg)}</div>` : ""}`;
      const b = $("collab-start");
      if (b) b.addEventListener("click", async () => {
        b.disabled = true; b.textContent = "준비하는 중…"; sheetMsg = "";
        try {
          await S.startShare(state.activeTrip.id);
          await loadMembers(state.activeTrip.id);
          toast("같이 짜는 일정이 됐어요. 이제 친구를 추가해 보세요.");
          onTripOpen();
          if (typeof renderItineraryAll === "function") renderItineraryAll();
        } catch (e) { sheetMsg = e && e.message && !/HTTP|fetch/i.test(e.message) ? e.message : "시작하지 못했어요. 잠시 뒤 다시 해 주세요."; }
        renderSheet();
      });
      return;
    }
    const me = S.uid();
    const myRole = t.shared.role;
    const isOwner = myRole === "owner";
    const online = new Set(Object.keys(RT.presence || {}));
    const memberIds = new Set(members.map(m => m.user_id));
    const candidates = (friends || []).filter(f => !memberIds.has(f.friend_id));
    body.innerHTML = `
      <p class="settings-desc">${isOwner ? "추가한 사람마다 권한을 정할 수 있어요." : `내 권한: <b>${ROLE[myRole]}</b>`}</p>
      <h4 class="collab-sub">함께하는 사람 ${loading ? "" : `<small>${members.length}명</small>`}</h4>
      <ul class="mb-list">${members.map(m => `
        <li class="mb-item">
          <span class="fr-ava ${online.has(m.user_id) ? "on" : ""}" aria-hidden="true">${esc(nick(m.user_id).slice(0, 1))}</span>
          <span class="fr-name"><b>${esc(nick(m.user_id))}${m.user_id === me ? " (나)" : ""}</b><small>${online.has(m.user_id) ? "지금 보는 중 · " : ""}${ROLE[m.role]}</small></span>
          ${isOwner && m.role !== "owner" ? `
            <select data-mb-role="${esc(m.user_id)}" aria-label="${esc(nick(m.user_id))} 권한"><option value="editor" ${m.role === "editor" ? "selected" : ""}>같이 편집</option><option value="viewer" ${m.role === "viewer" ? "selected" : ""}>보기만</option></select>
            <button type="button" class="acct-link danger" data-mb-del="${esc(m.user_id)}">빼기</button>` : ""}
        </li>`).join("")}</ul>
      ${isOwner ? `
        <h4 class="collab-sub">친구·가족 추가</h4>
        ${friends === null ? `<p class="settings-hint">불러오는 중…</p>` : !candidates.length ? `<p class="settings-hint">${(friends || []).length ? "맺은 사람을 모두 추가했어요." : "아직 맺은 친구·가족이 없어요. 플래너 > 친구·가족에서 초대 링크를 보내 주세요."}</p>
          ${(friends || []).length ? "" : `<button type="button" class="btn btn-sm btn-secondary" id="collab-to-friends">친구 초대하러 가기</button>`}` : `
          <ul class="mb-list">${candidates.map(f => `
            <li class="mb-item">
              <span class="fr-ava" aria-hidden="true">${esc(nick(f.friend_id).slice(0, 1))}</span>
              <span class="fr-name"><b>${esc(nick(f.friend_id))}</b><small class="rel-chip ${f.relation}">${REL[f.relation]}</small></span>
              <button type="button" class="btn btn-sm btn-primary" data-add="${esc(f.friend_id)}" data-role="editor">같이 편집</button>
              <button type="button" class="btn btn-sm btn-secondary" data-add="${esc(f.friend_id)}" data-role="viewer">보기만</button>
            </li>`).join("")}</ul>`}` : `
        <button type="button" class="btn btn-secondary acct-main" id="collab-leave">이 일정에서 나가기</button>`}
      ${sheetMsg ? `<div class="acct-status err">${esc(sheetMsg)}</div>` : ""}`;
    body.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => setMember(b.dataset.add, b.dataset.role)));
    body.querySelectorAll("[data-mb-role]").forEach(s => s.addEventListener("change", () => setMember(s.dataset.mbRole, s.value)));
    body.querySelectorAll("[data-mb-del]").forEach(b => b.addEventListener("click", async () => {
      const id = b.dataset.mbDel;
      if (!(await confirmDlg(`${nick(id)}님을 이 일정에서 뺄까요?`, { okText: "빼기", danger: true }))) return;
      try { await rest(`/rest/v1/trip_members?trip_id=eq.${t.id}&user_id=eq.${id}`, { method: "DELETE", headers: { Prefer: "return=minimal" } }); await loadMembers(t.id); RT.ping("members"); }
      catch (e) { sheetMsg = "빼지 못했어요."; }
      renderSheet();
    }));
    const tf = $("collab-to-friends");
    if (tf) tf.addEventListener("click", () => { closeSheet(); if (typeof switchTab === "function") switchTab("planner"); if (window.showPlannerPane) window.showPlannerPane("friends"); });
    const lv = $("collab-leave");
    if (lv) lv.addEventListener("click", async () => {
      if (!(await confirmDlg("이 일정에서 나갈까요? 내 여행 목록에서 빠지고, 다시 들어오려면 만든 사람이 추가해 줘야 해요.", { okText: "나가기", danger: true }))) return;
      const id = t.id;
      state.savedTrips = state.savedTrips.filter(x => x.id !== id);
      if (typeof saveToLocalStorage === "function") saveToLocalStorage();
      closeSheet();
      onTripClose();
      if (typeof switchTab === "function") switchTab("trips");
      toast("일정에서 나갔어요.");
    });
  }
  async function setMember(userId, role) {
    const t = state.activeTrip;
    sheetMsg = "";
    try { await rest("/rest/v1/rpc/set_trip_member", { method: "POST", body: { p_trip: t.id, p_user: userId, p_role: role } }); await loadMembers(t.id); RT.ping("members"); toast(`${nick(userId)}님을 '${ROLE[role]}' 권한으로 정했어요.`); }
    catch (e) { sheetMsg = "추가하지 못했어요. 잠시 뒤 다시 해 주세요."; }
    renderSheet();
  }

  // ================= 일정 화면 위 '같이 보는 사람' 줄 =================
  function renderBar() {
    const t = state.activeTrip;
    let bar = $("collab-bar");
    const scr = $("screen-itinerary");
    if (scr) scr.classList.toggle("trip-readonly", !!(t && t.shared && t.shared.role === "viewer"));
    if (!t || !t.shared) { if (bar) bar.remove(); return; }
    if (!bar) {
      const header = scr && scr.querySelector(".app-header");
      if (!header) return;
      bar = document.createElement("button");
      bar.type = "button";
      bar.id = "collab-bar";
      bar.className = "collab-bar";
      header.insertAdjacentElement("afterend", bar);
      bar.addEventListener("click", openSheet);
    }
    const online = Object.keys(RT.presence || {}).filter(id => id !== S.uid());
    const ids = members.length ? members.map(m => m.user_id) : [S.uid()];
    const avatars = ids.slice(0, 5).map(id => `<span class="fr-ava sm ${online.includes(id) || id === S.uid() ? "on" : ""}" title="${esc(nick(id))}">${esc(nick(id).slice(0, 1))}</span>`).join("");
    const live = RT.joined ? (online.length ? `${online.map(nick).slice(0, 2).join(", ")}${online.length > 2 ? ` 외 ${online.length - 2}명` : ""}님이 같이 보는 중` : "실시간 연결됨") : "연결 중…";
    bar.innerHTML = `<span class="cb-avas">${avatars}</span><span class="cb-text"><b>같이 짜는 일정</b> · ${t.shared.role === "viewer" ? "보기만 · " : ""}${esc(live)}</span><span class="cb-more">사람 관리 ›</span>`;
  }

  // ================= 실시간 (Supabase Realtime, 비공개 채널) =================
  const RT = {
    ws: null, ref: 0, topic: null, tripId: null, joinRef: null, joined: false, hb: null, poll: null, retry: 0, presence: {}, closing: false, tokenTimer: null,
    url() { return S.url.replace(/^http/, "ws") + "/realtime/v1/websocket?apikey=" + encodeURIComponent(S.key) + "&vsn=1.0.0"; },
    send(msg) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(msg)); },
    nextRef() { return String(++this.ref); },
    connect() {
      if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
      let ws;
      try { ws = new WebSocket(this.url()); } catch (e) { this.scheduleReconnect(); return; }
      this.ws = ws;
      ws.onopen = () => {
        this.retry = 0;
        clearInterval(this.hb);
        this.hb = setInterval(() => this.send({ topic: "phoenix", event: "heartbeat", payload: {}, ref: this.nextRef() }), 25000);
        if (this.tripId) this.join();
      };
      ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } this.onMessage(m); };
      ws.onclose = () => { clearInterval(this.hb); this.joined = false; renderBar(); if (!this.closing && this.tripId) this.scheduleReconnect(); };
      ws.onerror = () => {};
    },
    scheduleReconnect() {
      const wait = [1000, 2000, 5000, 10000][Math.min(this.retry++, 3)];
      clearTimeout(this.rt);
      this.rt = setTimeout(() => { if (this.tripId) this.connect(); }, wait);
    },
    async join() {
      if (!this.tripId || !this.ws || this.ws.readyState !== 1) return;
      const token = await S.token().catch(() => null);
      if (!token) return;
      this.topic = "realtime:trip:" + this.tripId;
      this.joinRef = this.nextRef();
      this.send({ topic: this.topic, event: "phx_join", ref: this.joinRef, join_ref: this.joinRef, payload: {
        config: { broadcast: { ack: false, self: false }, presence: { enabled: true, key: S.uid() }, postgres_changes: [], private: true },
        access_token: token
      } });
    },
    onMessage(m) {
      if (!m || m.topic !== this.topic) return;
      if (m.event === "phx_reply" && m.ref === this.joinRef) {
        if (m.payload && m.payload.status === "ok") {
          this.joined = true;
          this.send({ topic: this.topic, event: "presence", ref: this.nextRef(), join_ref: this.joinRef, payload: { type: "presence", event: "track", payload: { nick: S.info().nickname || "", at: Date.now() } } });
          clearInterval(this.tokenTimer);
          this.tokenTimer = setInterval(async () => { const tk = await S.token().catch(() => null); if (tk) this.send({ topic: this.topic, event: "access_token", ref: this.nextRef(), join_ref: this.joinRef, payload: { access_token: tk } }); }, 30 * 60 * 1000);
          S.pullShared(this.tripId).catch(() => {});
        } else {
          this.joined = false;
          const reason = String((m.payload && m.payload.response && m.payload.response.reason) || "");
          if (/expired/i.test(reason)) setTimeout(() => this.join(), 1500);
        }
        renderBar();
        return;
      }
      if (m.event === "presence_state") { this.presence = Object.assign({}, m.payload || {}); renderBar(); refreshSheetIfOpen(); return; }
      if (m.event === "presence_diff") {
        const p = m.payload || {};
        Object.keys(p.joins || {}).forEach(k => { this.presence[k] = p.joins[k]; });
        Object.keys(p.leaves || {}).forEach(k => {
          const left = ((p.leaves[k] || {}).metas || []).map(x => x.phx_ref);
          const cur = this.presence[k];
          if (!cur) return;
          const metas = (cur.metas || []).filter(x => !left.includes(x.phx_ref));
          if (metas.length) this.presence[k] = { metas }; else delete this.presence[k];
        });
        renderBar(); refreshSheetIfOpen(); return;
      }
      if (m.event === "broadcast" && m.payload) {
        const ev = m.payload.event, data = m.payload.payload || {};
        if (ev === "updated") {
          const cur = state.activeTrip && state.activeTrip.shared;
          if (!cur || !data.v || data.v > (cur.version || 0)) S.pullShared(this.tripId).then(n => { if (n && data.by) toast(`${nick(data.by)}님이 일정을 고쳤어요.`, 2200); }).catch(() => {});
        } else if (ev === "members") {
          loadMembers(this.tripId).then(() => { renderBar(); refreshSheetIfOpen(); S.pullShared(this.tripId).catch(() => {}); });
        }
        return;
      }
      if (m.event === "phx_close" || m.event === "phx_error") { this.joined = false; renderBar(); if (this.tripId && !this.closing) setTimeout(() => this.join(), 2000); }
    },
    ping(event, payload) {
      if (!this.joined) return;
      this.send({ topic: this.topic, event: "broadcast", ref: this.nextRef(), join_ref: this.joinRef, payload: { type: "broadcast", event, payload: Object.assign({ by: S.uid() }, payload || {}) } });
    },
    open(tripId) {
      if (this.tripId === tripId && (this.joined || (this.ws && this.ws.readyState <= 1))) return;
      if (this.tripId && this.tripId !== tripId) this.leave();
      this.tripId = tripId; this.closing = false; this.presence = {};
      this.connect();
      if (this.ws && this.ws.readyState === 1) this.join();
      // 실시간이 안 붙어 있을 때를 대비해 15초마다 확인
      clearInterval(this.poll);
      this.poll = setInterval(() => { if (!this.joined && this.tripId && document.visibilityState === "visible") S.pullShared(this.tripId).catch(() => {}); }, 15000);
    },
    leave() {
      if (this.topic) this.send({ topic: this.topic, event: "phx_leave", ref: this.nextRef(), join_ref: this.joinRef, payload: {} });
      this.topic = null; this.tripId = null; this.joined = false; this.presence = {};
      clearInterval(this.poll); clearInterval(this.tokenTimer);
    },
    close() { this.leave(); this.closing = true; clearInterval(this.hb); try { if (this.ws) this.ws.close(); } catch (e) {} this.ws = null; }
  };
  function refreshSheetIfOpen() { const el = $("collab-sheet"); if (el && el.classList.contains("active")) renderSheet(); }

  // ---------- 앱에서 부르는 곳 ----------
  let openTripId = null;
  function onTripOpen() {
    const t = state.activeTrip;
    renderBar();
    if (t && t.shared) {
      if (openTripId !== t.id) { openTripId = t.id; members = []; loadMembers(t.id).then(renderBar); }
      RT.open(t.id);
    } else if (openTripId) onTripClose();
  }
  function onTripClose() { openTripId = null; RT.leave(); renderBar(); }

  // 보기만 권한이면 고친 내용을 저장하지 않고 되돌림
  function guardEdit() {
    const t = state.activeTrip;
    if (!t || !t.shared || t.shared.role !== "viewer") return false;
    const saved = state.savedTrips.find(x => x.id === t.id);
    if (saved && typeof cloneTrip === "function") state.activeTrip = cloneTrip(saved);
    if (typeof renderItineraryAll === "function") renderItineraryAll();
    toast("보기만 할 수 있는 일정이에요. 고치려면 만든 사람에게 '같이 편집' 권한을 받아 주세요.", 3500);
    return true;
  }

  S.onShared((type, data) => {
    if (type === "pushed" && RT.tripId === data.id) RT.ping("updated", { v: data.version });
    else if (type === "conflict") toast("다른 사람이 먼저 고친 내용이 있어 최신으로 맞췄어요. 방금 고친 건 다시 해 주세요.", 4500);
    else if (type === "removed") toast(`'${data.titles[0]}'${data.titles.length > 1 ? ` 외 ${data.titles.length - 1}개` : ""} 같이 짜던 일정에서 빠졌어요.`, 4000);
    else if (type === "updated") renderBar();
    renderSharedList();
  });

  // 로그인 마치면: 친구 목록·초대 처리
  let handledInvite = false;
  function takeInvite() {
    let code = "";
    try { code = sessionStorage.getItem("routy_invite") || ""; sessionStorage.removeItem("routy_invite"); } catch (e) {}
    if (code) setTimeout(() => acceptFlow(code), 600);
  }
  S.onChange(st => {
    if (!st.ready) { friends = null; lastInvite = null; RT.close(); const c = $("friends-card"); if (c) c.hidden = true; return; }
    if (!handledInvite) { handledInvite = true; takeInvite(); }
    if (friends === null) loadFriends().then(renderFriendsCard); else renderFriendsCard();
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && RT.tripId && !RT.joined) RT.connect(); });

  // 플래너 > 친구·가족: 같이 짜는 일정 목록
  async function renderSharedList() {
    const box = $("shared-trips-list");
    if (!box) return;
    const list = (state.savedTrips || []).filter(t => t && t.shared);
    if (!list.length) {
      box.innerHTML = `<p class="settings-hint">아직 같이 짜는 일정이 없어요. 내 여행에서 일정을 열고 ⋯ → '같이 짜기'로 시작해 보세요.</p>`;
      return;
    }
    await loadProfiles(list.map(t => t.shared.ownerId));
    box.innerHTML = `<ul class="mb-list">${list.map(t => `
      <li class="mb-item sh-item" data-open="${esc(t.id)}" role="button" tabindex="0">
        <span class="fr-ava" aria-hidden="true">👥</span>
        <span class="fr-name"><b>${esc(t.title || "일정")}</b><small>${t.shared.role === "owner" ? "내가 만듦" : `${esc(nick(t.shared.ownerId))}님이 만듦`} · ${ROLE[t.shared.role]}</small></span>
        <span class="cb-more">열기 ›</span>
      </li>`).join("")}</ul>`;
    box.querySelectorAll("[data-open]").forEach(el => {
      const go = () => { if (typeof loadSavedTrip === "function") loadSavedTrip(el.dataset.open); };
      el.addEventListener("click", go);
      el.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
    });
  }
  function updateSegBadge() {
    const b = $("seg-friends-n");
    if (!b) return;
    const n = (friends || []).length;
    b.hidden = !n; b.textContent = n || "";
  }

  async function refreshFriends() { if (!S.info().ready) return; await loadFriends(); renderFriendsCard(); }
  window.RoutyCollab = { openSheet, onTripOpen, onTripClose, guardEdit, renderFriendsCard, refreshFriends, renderSharedList, _rt: RT };
})();
