/* 💬 남기고 싶은 말 — 익명 게시판 (Supabase PostgREST / RPC)
   · anon(공개) 키만 사용하며, 비밀번호 해시는 서버 밖으로 나오지 않습니다.
   · 모든 사용자 입력은 textContent 로만 출력합니다. */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://jqtqqrhywaymzwlldmsq.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_M-3d1o_UPEZmM4om6qqBLQ_Nznc6lhh';
  var API = SUPABASE_URL + '/rest/v1';
  var SITES = ['전체', '정치인', '공직자', '경영인'];
  var PAGE_SIZE = 100;
  var POLL_MS = 20000;

  var state = {
    site: '전체',
    posts: [],
    open: {},          // id -> true
    comments: {},      // id -> array
    editing: null,     // 수정 중인 글 id
    busy: false,
    lastLoaded: null,
    signature: ''
  };

  /* ── 작은 도우미 ─────────────────────────────────────── */
  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }
  function enc(v) { return encodeURIComponent(v); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return '방금 전';
    if (diff < 3600) return Math.floor(diff / 60) + '분 전';
    if (diff < 86400) return Math.floor(diff / 3600) + '시간 전';
    if (diff < 86400 * 7) return Math.floor(diff / 86400) + '일 전';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  }
  function fmtFull(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* ── REST 호출 ───────────────────────────────────────── */
  function rest(path, opts) {
    opts = opts || {};
    var headers = { apikey: SUPABASE_KEY };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.headers) { for (var k in opts.headers) headers[k] = opts.headers[k]; }
    return fetch(API + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      cache: 'no-store'
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
        if (!res.ok) {
          var msg = (data && data.message) ? String(data.message) : '';
          if (!msg) {
            if (res.status === 401 || res.status === 403) msg = '권한이 없어 처리하지 못했습니다.';
            else msg = '요청을 처리하지 못했습니다. (' + res.status + ')';
          }
          var err = new Error(msg);
          err.status = res.status;
          throw err;
        }
        return data;
      });
    }, function () {
      throw new Error('인터넷 연결을 확인해 주세요. 서버에 닿지 못했습니다.');
    });
  }

  /* ── 상태줄 ──────────────────────────────────────────── */
  var statusLine = $('#status-line');
  function setStatus(text, ok) {
    if (!statusLine) return;
    statusLine.textContent = text || '';
    statusLine.style.color = ok ? '' : 'var(--accent)';
  }

  /* ── 목록 불러오기 ───────────────────────────────────── */
  function fetchPosts() {
    var q = '/board_posts_public?select=id,site,title,content,created_at,updated_at,comment_count' +
      '&order=created_at.desc&limit=' + PAGE_SIZE;
    if (state.site !== '전체') q += '&site=eq.' + enc(state.site);
    return rest(q).then(function (rows) { return Array.isArray(rows) ? rows : []; });
  }

  function fetchComments(postId) {
    return rest('/board_comments_public?select=id,post_id,content,created_at&post_id=eq.' +
      enc(postId) + '&order=created_at.asc&limit=200').then(function (rows) {
        return Array.isArray(rows) ? rows : [];
      });
  }

  function isTypingInList() {
    var a = document.activeElement;
    if (!a || !a.closest) return false;
    return !!a.closest('.posts');
  }

  function refresh(opts) {
    opts = opts || {};
    var silent = !!opts.silent;
    if (!silent) setStatus('불러오는 중…');
    return fetchPosts().then(function (rows) {
      var sig = JSON.stringify(rows);
      var changed = sig !== state.signature;
      state.posts = rows;
      state.signature = sig;
      state.lastLoaded = new Date();
      if (changed || !silent) render();
      if (!silent) {
        setStatus('');
        if (!state.posts.length && !state.editing) setFormOpen(true);
      } else if (changed) {
        setStatus('새 글이 올라왔습니다.', true);
      }
      // 열려 있는 글의 댓글도 조용히 갱신
      if (silent) {
        Object.keys(state.open).forEach(function (id) {
          if (!state.open[id]) return;
          fetchComments(id).then(function (list) {
            state.comments[id] = list;
            renderCommentsInto(id);
          }).catch(function () { /* 조용히 무시 */ });
        });
      }
    }).catch(function (err) {
      setStatus(err.message || '글을 불러오지 못했습니다.');
    });
  }

  /* ── 목록 그리기 ─────────────────────────────────────── */
  var listEl = $('#post-list');
  var emptyEl = $('#empty');

  function render() {
    if (!listEl) return;
    listEl.textContent = '';
    if (!state.posts.length) {
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;
    state.posts.forEach(function (post) {
      listEl.appendChild(buildPost(post));
    });
  }

  function buildPost(post) {
    var art = el('article', 'post');
    art.dataset.id = String(post.id);
    art.dataset.site = post.site;

    var head = el('button', 'post-head');
    head.type = 'button';
    head.setAttribute('aria-expanded', state.open[post.id] ? 'true' : 'false');

    var top = el('div', 'post-top');
    top.appendChild(el('span', 'badge', post.site));
    top.appendChild(el('span', 'post-date', fmtDate(post.created_at)));
    var cc = Number(post.comment_count || 0);
    top.appendChild(el('span', 'post-comments-count', '💬 ' + cc));
    head.appendChild(top);

    head.appendChild(el('h2', 'post-title', post.title));
    var excerpt = String(post.content || '').replace(/\s+/g, ' ').slice(0, 140);
    head.appendChild(el('p', 'post-excerpt', excerpt + (String(post.content || '').length > 140 ? '…' : '')));

    head.addEventListener('click', function () { togglePost(post.id); });
    art.appendChild(head);

    if (state.open[post.id]) {
      art.appendChild(buildBody(post));
    }
    return art;
  }

  function togglePost(id) {
    if (state.open[id]) {
      delete state.open[id];
      render();
      return;
    }
    state.open[id] = true;
    render();
    var post = findPost(id);
    if (post) loadComments(id);
  }

  function findPost(id) {
    id = String(id);
    for (var i = 0; i < state.posts.length; i++) {
      if (String(state.posts[i].id) === id) return state.posts[i];
    }
    return null;
  }

  function loadComments(id) {
    var body = document.querySelector('.post[data-id="' + id + '"] .post-body');
    if (body) {
      var holder = body.querySelector('.comments-list');
      if (holder) holder.textContent = '댓글을 불러오는 중…';
    }
    return fetchComments(id).then(function (list) {
      state.comments[id] = list;
      renderCommentsInto(id);
    }).catch(function (err) {
      var holder2 = document.querySelector('.post[data-id="' + id + '"] .comments-list');
      if (holder2) holder2.textContent = err.message || '댓글을 불러오지 못했습니다.';
    });
  }

  function buildBody(post) {
    var body = el('div', 'post-body');

    if (state.editing === post.id) {
      body.appendChild(buildEditForm(post));
    } else {
      body.appendChild(el('p', 'post-content', post.content));

      var meta = el('div', 'post-meta');
      meta.appendChild(el('span', '', '남긴 때 ' + fmtFull(post.created_at)));
      if (post.updated_at && post.updated_at !== post.created_at) {
        meta.appendChild(el('span', 'dot', '◆'));
        meta.appendChild(el('span', '', '고친 때 ' + fmtFull(post.updated_at)));
      }
      body.appendChild(meta);

      var actions = el('div', 'post-actions');
      var editBtn = el('button', 'btn small', '수정');
      editBtn.type = 'button';
      editBtn.addEventListener('click', function () {
        state.editing = post.id;
        render();
      });
      var delBtn = el('button', 'btn small', '삭제');
      delBtn.type = 'button';
      delBtn.addEventListener('click', function () { deletePost(post); });
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      body.appendChild(actions);
    }

    body.appendChild(buildComments(post));
    return body;
  }

  /* ── 수정 폼 ─────────────────────────────────────────── */
  function buildEditForm(post) {
    var wrap = el('form', 'edit-form');
    wrap.appendChild(el('h3', 'card-title', '글 수정'));

    var fSite = el('div', 'field');
    var lSite = el('label', '', '남기고 싶은 사이트명');
    var siteId = 'e-site-' + post.id;
    lSite.setAttribute('for', siteId);
    var selWrap = el('div', 'select-wrap');
    var sel = el('select');
    sel.id = siteId;
    SITES.forEach(function (s) {
      var o = el('option', '', s);
      o.value = s;
      if (s === post.site) o.selected = true;
      sel.appendChild(o);
    });
    selWrap.appendChild(sel);
    fSite.appendChild(lSite);
    fSite.appendChild(selWrap);
    wrap.appendChild(fSite);

    var titleId = 'e-title-' + post.id;
    var fTitle = el('div', 'field');
    var lTitle = el('label', '', '제목');
    lTitle.setAttribute('for', titleId);
    var inpTitle = el('input');
    inpTitle.type = 'text';
    inpTitle.id = titleId;
    inpTitle.maxLength = 120;
    inpTitle.value = post.title;
    fTitle.appendChild(lTitle);
    fTitle.appendChild(inpTitle);
    wrap.appendChild(fTitle);

    var contentId = 'e-content-' + post.id;
    var fBody = el('div', 'field');
    var lBody = el('label', '', '내용');
    lBody.setAttribute('for', contentId);
    var ta = el('textarea');
    ta.id = contentId;
    ta.rows = 6;
    ta.maxLength = 5000;
    ta.value = post.content;
    fBody.appendChild(lBody);
    fBody.appendChild(ta);
    wrap.appendChild(fBody);

    var pinId = 'e-pin-' + post.id;
    var fPin = el('div', 'field pin-field');
    var lPin = el('label', '', '비밀번호 4자리');
    lPin.setAttribute('for', pinId);
    var inpPin = el('input', 'pin-input');
    inpPin.type = 'password';
    inpPin.id = pinId;
    inpPin.inputMode = 'numeric';
    inpPin.maxLength = 4;
    inpPin.autocomplete = 'off';
    inpPin.placeholder = '0000';
    fPin.appendChild(lPin);
    fPin.appendChild(inpPin);
    wrap.appendChild(fPin);

    var msg = el('p', 'form-msg');
    wrap.appendChild(msg);

    var acts = el('div', 'form-actions');
    var cancel = el('button', 'btn ghost', '취소');
    cancel.type = 'button';
    cancel.addEventListener('click', function () {
      state.editing = null;
      render();
    });
    var save = el('button', 'btn primary', '저장');
    save.type = 'submit';
    acts.appendChild(cancel);
    acts.appendChild(save);
    wrap.appendChild(acts);

    wrap.addEventListener('submit', function (e) {
      e.preventDefault();
      var pin = inpPin.value.trim();
      if (!/^[0-9]{4}$/.test(pin)) { msg.textContent = '비밀번호는 숫자 4자리입니다.'; inpPin.focus(); return; }
      if (!inpTitle.value.trim()) { msg.textContent = '제목을 입력해 주세요.'; inpTitle.focus(); return; }
      if (!ta.value.trim()) { msg.textContent = '내용을 입력해 주세요.'; ta.focus(); return; }
      msg.textContent = '';
      save.disabled = true;
      save.textContent = '저장 중…';
      rest('/rpc/update_board_post', {
        method: 'POST',
        body: {
          p_id: post.id,
          p_pin: pin,
          p_site: sel.value,
          p_title: inpTitle.value,
          p_content: ta.value
        }
      }).then(function () {
        state.editing = null;
        return refresh().then(function () { setStatus('글을 고쳤습니다.', true); });
      }).catch(function (err) {
        save.disabled = false;
        save.textContent = '저장';
        msg.textContent = err.message || '고치지 못했습니다.';
      });
    });

    return wrap;
  }

  /* ── 댓글 그리기 ─────────────────────────────────────── */
  function buildComments(post) {
    var wrap = el('section', 'comments');
    wrap.appendChild(el('h3', '', '댓글 ' + Number(post.comment_count || 0) + '개'));

    var list = el('div', 'comments-list');
    var cached = state.comments[post.id];
    if (cached) fillComments(list, post, cached);
    else list.textContent = '댓글을 불러오는 중…';
    wrap.appendChild(list);

    var form = el('form', 'comment-form');
    var row = el('div', 'comment-form-row');
    var ta = el('textarea');
    ta.placeholder = '댓글을 남겨 주세요. (비밀번호 4자리로 지울 수 있습니다)';
    ta.maxLength = 2000;
    ta.setAttribute('aria-label', '댓글 내용');
    var pin = el('input', 'pin-input');
    pin.type = 'password';
    pin.inputMode = 'numeric';
    pin.maxLength = 4;
    pin.autocomplete = 'off';
    pin.placeholder = '0000';
    pin.setAttribute('aria-label', '댓글 비밀번호 4자리');
    var btn = el('button', 'btn primary', '댓글 등록');
    btn.type = 'submit';
    row.appendChild(ta);
    row.appendChild(pin);
    row.appendChild(btn);
    form.appendChild(row);
    var msg = el('p', 'comment-msg');
    form.appendChild(msg);
    wrap.appendChild(form);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var body = ta.value.trim();
      var p = pin.value.trim();
      if (!body) { msg.textContent = '댓글 내용을 입력해 주세요.'; ta.focus(); return; }
      if (!/^[0-9]{4}$/.test(p)) { msg.textContent = '비밀번호는 숫자 4자리입니다.'; pin.focus(); return; }
      msg.textContent = '';
      btn.disabled = true;
      btn.textContent = '등록 중…';
      rest('/rpc/create_board_comment', {
        method: 'POST',
        body: { p_post_id: post.id, p_content: body, p_pin: p }
      }).then(function () {
        ta.value = '';
        pin.value = '';
        btn.disabled = false;
        btn.textContent = '댓글 등록';
        return refresh().then(function () { return loadComments(post.id); })
          .then(function () { setStatus('댓글을 남겼습니다.', true); })
          .catch(function (err) {
            btn.disabled = false;
            btn.textContent = '댓글 등록';
            msg.textContent = err.message || '댓글을 남기지 못했습니다.';
          });
      });
    });

    return wrap;
  }

  function fillComments(container, post, list) {
    container.textContent = '';
    if (!list.length) {
      container.appendChild(el('p', 'comment-empty', '아직 댓글이 없습니다.'));
      return;
    }
    list.forEach(function (c) {
      var box = el('div', 'comment');
      box.dataset.id = String(c.id);
      var top = el('div', 'comment-top');
      top.appendChild(el('span', '', fmtDate(c.created_at)));
      var del = el('button', 'btn small ghost', '삭제');
      del.type = 'button';
      del.addEventListener('click', function () { deleteComment(post, c); });
      top.appendChild(del);
      box.appendChild(top);
      box.appendChild(el('p', 'comment-body', c.content));
      container.appendChild(box);
    });
  }

  function renderCommentsInto(postId) {
    var post = findPost(postId);
    if (!post) return;
    var holder = document.querySelector('.post[data-id="' + postId + '"] .comments-list');
    if (!holder) return;
    fillComments(holder, post, state.comments[postId] || []);
  }

  /* ── 비밀번호 확인 창 ────────────────────────────────── */
  var dlg = $('#pin-dialog');
  var dlgForm = $('#pin-dialog-form');
  var dlgTitle = $('#pin-dialog-title');
  var dlgDesc = $('#pin-dialog-desc');
  var dlgInput = $('#pin-dialog-input');
  var dlgMsg = $('#pin-dialog-msg');
  var pinResolver = null;

  function askPin(title, desc, errText) {
    return new Promise(function (resolve) {
      if (!dlg || typeof dlg.showModal !== 'function') {
        // 아주 오래된 브라우저: 창 없이 물어본다
        var v = window.prompt(desc || '비밀번호 4자리를 입력해 주세요.');
        resolve(v && /^[0-9]{4}$/.test(v.trim()) ? v.trim() : null);
        return;
      }
      pinResolver = resolve;
      dlgTitle.textContent = title || '비밀번호 확인';
      dlgDesc.textContent = desc || '4자리 비밀번호를 입력해 주세요.';
      dlgMsg.textContent = errText || '';
      dlgInput.value = '';
      dlg.showModal();
      setTimeout(function () { dlgInput.focus(); }, 30);
    });
  }

  function closePin(value) {
    var r = pinResolver;
    pinResolver = null;
    if (dlg && dlg.open) dlg.close();
    if (r) r(value);
  }

  if (dlgForm) {
    dlgForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = dlgInput.value.trim();
      if (!/^[0-9]{4}$/.test(v)) {
        dlgMsg.textContent = '비밀번호는 숫자 4자리입니다.';
        dlgInput.focus();
        return;
      }
      closePin(v);
    });
  }
  var dlgCancel = $('#pin-dialog-cancel');
  if (dlgCancel) {
    dlgCancel.addEventListener('click', function (e) {
      e.preventDefault();
      closePin(null);
    });
  }
  if (dlg) {
    dlg.addEventListener('close', function () {
      if (pinResolver) { var r = pinResolver; pinResolver = null; r(null); }
    });
  }

  function promptPinLoop(title, desc, action) {
    var err = '';
    function attempt() {
      return askPin(title, desc, err).then(function (pin) {
        if (pin === null) return false;
        return action(pin).then(function () { return true; }).catch(function (e) {
          var m = String((e && e.message) || '');
          if (/비밀번호/.test(m)) {
            err = m + ' 다시 입력해 주세요.';
            return attempt();
          }
          setStatus(m || '처리하지 못했습니다.');
          return false;
        });
      });
    }
    return attempt();
  }

  /* ── 삭제 ────────────────────────────────────────────── */
  function deletePost(post) {
    return promptPinLoop('글 삭제',
      '글을 지우려면 4자리 비밀번호를 입력해 주세요. 지운 글과 댓글은 되돌릴 수 없습니다.',
      function (pin) {
        return rest('/rpc/delete_board_post', { method: 'POST', body: { p_id: post.id, p_pin: pin } });
      }).then(function (done) {
        if (!done) return;
        delete state.open[post.id];
        delete state.comments[post.id];
        if (state.editing === post.id) state.editing = null;
        return refresh().then(function () { setStatus('글을 삭제했습니다.', true); });
      });
  }

  function deleteComment(post, comment) {
    return promptPinLoop('댓글 삭제',
      '댓글을 지우려면 그 댓글의 4자리 비밀번호를 입력해 주세요.',
      function (pin) {
        return rest('/rpc/delete_board_comment', { method: 'POST', body: { p_id: comment.id, p_pin: pin } });
      }).then(function (done) {
        if (!done) return;
        return refresh()
          .then(function () { return loadComments(post.id); })
          .then(function () { setStatus('댓글을 삭제했습니다.', true); });
      });
  }

  /* ── 글쓰기 폼 ───────────────────────────────────────── */
  var writeForm = $('#write-form');
  var writeToggle = $('#write-toggle');
  var writeMsg = $('#write-msg');
  var writeSubmit = $('#write-submit');
  var wSite = $('#w-site');
  var wTitle = $('#w-title');
  var wContent = $('#w-content');
  var wPin = $('#w-pin');

  function setFormOpen(open) {
    if (!writeForm) return;
    writeForm.hidden = !open;
    if (writeToggle) writeToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open) return;
    // 빈 폼을 열 때는 지금 보고 있는 사이트를 미리 골라 준다
    if (wSite && !wTitle.value && !wContent.value && !wPin.value && state.site !== '전체') {
      wSite.value = state.site;
    }
    if (wTitle) setTimeout(function () { wTitle.focus(); }, 30);
  }

  if (writeToggle) {
    writeToggle.addEventListener('click', function () {
      setFormOpen(writeForm.hidden);
    });
  }
  var writeCancel = $('#write-cancel');
  if (writeCancel) {
    writeCancel.addEventListener('click', function () {
      writeMsg.textContent = '';
      setFormOpen(false);
    });
  }

  if (writeForm) {
    writeForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var site = wSite.value;
      var title = wTitle.value.trim();
      var content = wContent.value.trim();
      var pin = wPin.value.trim();
      if (SITES.indexOf(site) < 0) { writeMsg.textContent = '사이트명을 선택해 주세요.'; return; }
      if (!title) { writeMsg.textContent = '제목을 입력해 주세요.'; wTitle.focus(); return; }
      if (!content) { writeMsg.textContent = '내용을 입력해 주세요.'; wContent.focus(); return; }
      if (!/^[0-9]{4}$/.test(pin)) { writeMsg.textContent = '비밀번호는 숫자 4자리로 정해 주세요.'; wPin.focus(); return; }
      writeMsg.textContent = '';
      writeSubmit.disabled = true;
      writeSubmit.textContent = '등록 중…';
      rest('/rpc/create_board_post', {
        method: 'POST',
        body: { p_site: site, p_title: title, p_content: content, p_pin: pin }
      }).then(function (rows) {
        var created = Array.isArray(rows) ? rows[0] : rows;
        wTitle.value = '';
        wContent.value = '';
        wPin.value = '';
        writeSubmit.disabled = false;
        writeSubmit.textContent = '등록';
        setFormOpen(false);
        if (created && created.id) state.open[created.id] = true;
        var next = (created && created.site && created.site !== state.site)
          ? setSite(created.site)
          : refresh();
        return next.then(function () { setStatus('글을 남겼습니다.', true); });
      }).catch(function (err) {
        writeSubmit.disabled = false;
        writeSubmit.textContent = '등록';
        writeMsg.textContent = err.message || '글을 남기지 못했습니다.';
      });
    });
  }

  /* ── 필터 ────────────────────────────────────────────── */
  var filterBtns = Array.prototype.slice.call(document.querySelectorAll('.filter'));
  function setSite(site) {
    if (SITES.indexOf(site) < 0) site = '전체';
    state.site = site;
    filterBtns.forEach(function (b) {
      var on = b.getAttribute('data-site') === site;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    state.signature = '';
    return refresh();
  }
  filterBtns.forEach(function (b) {
    b.addEventListener('click', function () { setSite(b.getAttribute('data-site')); });
  });

  /* ── 첫 화면 ─────────────────────────────────────────── */
  function initialSite() {
    var params = new URLSearchParams(window.location.search);
    var s = params.get('site') || '';
    if (SITES.indexOf(s) >= 0) return s;
    var map = { politician: '정치인', officials: '공직자', business: '경영인', all: '전체' };
    if (map[s]) return map[s];
    return '전체';
  }

  document.addEventListener('DOMContentLoaded', function () {
    state.site = initialSite();
    filterBtns.forEach(function (b) {
      var on = b.getAttribute('data-site') === state.site;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    refresh().then(function () {
      // 글이 하나도 없으면 글쓰기 폼을 펼쳐 둔다
      if (!state.posts.length) setFormOpen(true);
    });
    setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      if (state.editing) return;
      if (isTypingInList()) return;
      if (writeForm && !writeForm.hidden) return;
      refresh({ silent: true });
    }, POLL_MS);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && !state.editing) refresh({ silent: true });
    });
  });
})();
