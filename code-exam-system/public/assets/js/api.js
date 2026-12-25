(function () {
    'use strict';

    // ---------- ค่าพื้นฐาน ----------
    function meta(name) {
        var el = document.querySelector('meta[name="' + name + '"]');
        return el ? el.getAttribute('content') || '' : '';
    }

    var baseUrl = meta('app-url').replace(/\/+$/, '');
    var permissions = meta('permissions').split(/\s+/).filter(Boolean);
    var roles = meta('roles').split(/\s+/).filter(Boolean);

    // ---------- ข้อความ error ----------
    var statusMessages = {
        401: 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง',
        403: 'บัญชีของคุณไม่มีสิทธิ์ทำรายการนี้',
        404: 'ไม่พบข้อมูลที่ต้องการ',
        409: 'ข้อมูลซ้ำกับที่มีอยู่ในระบบ',
        419: 'หน้านี้หมดอายุ กรุณารีเฟรชแล้วลองใหม่',
        422: 'กรุณากรอกข้อมูลให้ครบถ้วนและถูกต้อง'
    };

    function makeError(status, code, message, details) {
        return {
            code: code || 'HTTP_' + status,
            message: message || statusMessages[status] || 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง',
            details: details || null
        };
    }

    var unauthorized = null;

    // ---------- แจ้งเตือนอัตโนมัติ ----------
    var quietAll = [
        /^\/login$/, /^\/logout$/, /^\/forgot-password$/, /^\/reset-password$/,
        /^\/attempts\/\d+\/(answers|locations)$/
    ];
    var quietSuccess = [
        /^\/exams\/\d+\/attempts\/start$/, /^\/attempts\/\d+\/(resume|submit)$/,
        /^\/exams\/\d+\/location-consents$/, /^\/exams\/\d+\/blueprint\/preview$/
    ];
    var doneLabels = [
        [/\/delete$/, 'ลบเรียบร้อยแล้ว'],
        [/\/(revoke)$/, 'ยกเลิกสิทธิ์เรียบร้อยแล้ว'],
        [/\/deactivate$/, 'ปิดใช้งานเรียบร้อยแล้ว'],
        [/\/drop$/, 'นำออกเรียบร้อยแล้ว'],
        [/\/toggle-active$/, 'เปลี่ยนสถานะบัญชีเรียบร้อยแล้ว'],
        [/\/publish$/, 'เผยแพร่ชุดสอบเรียบร้อยแล้ว'],
        [/\/close$/, 'ปิดการสอบเรียบร้อยแล้ว'],
        [/\/cancel$/, 'ยกเลิกคำร้องเรียบร้อยแล้ว'],
        [/\/review$/, 'บันทึกผลการพิจารณาแล้ว'],
        [/\/access-codes$/, 'ออกรหัสเข้าสอบเรียบร้อยแล้ว'],
        [/\/control-events$/, 'ส่งคำสั่งเรียบร้อยแล้ว'],
        [/\/(rubric-grade|grade-objective)$/, 'บันทึกคะแนนเรียบร้อยแล้ว'],
        [/\/statistics\/calculate$/, 'คำนวณสถิติเรียบร้อยแล้ว'],
        [/\/blueprint\/generate$/, 'สุ่มข้อสอบเรียบร้อยแล้ว'],
        [/\/promote$/, 'เลื่อนชั้นปีเรียบร้อยแล้ว'],
        [/\/graduate$/, 'บันทึกจบการศึกษาเรียบร้อยแล้ว'],
        [/^\/api\/import\/|\/import$/, 'นำเข้าข้อมูลเรียบร้อยแล้ว'],
        [/\/make-up-requests$/, 'ส่งคำร้องเรียบร้อยแล้ว']
    ];

    function matchAny(list, path) {
        return list.some(function (re) { return re.test(path); });
    }

    function doneText(path) {
        for (var i = 0; i < doneLabels.length; i++) {
            if (doneLabels[i][0].test(path)) {
                return doneLabels[i][1];
            }
        }
        return 'บันทึกเรียบร้อยแล้ว';
    }

    function autoNotify(path, body, opts, result) {
        var clean = path.split('?')[0];
        if (opts.quiet === true || matchAny(quietAll, clean) || result.status === 401) {
            return;
        }
        var preview = body instanceof FormData && /^(1|true|preview)$/.test(String(body.get('dry_run') || ''));
        var note = null;
        if (result.ok) {
            if (opts.quiet !== 'success' && !preview && !matchAny(quietSuccess, clean)) {
                note = { text: doneText(clean), kind: 'success' };
            }
        } else if (opts.quiet !== 'error') {
            note = { text: result.error.message, kind: 'danger' };
        }
        if (!note) {
            return;
        }
        var started = Date.now();
        flashSave(note);
        setTimeout(function () {
            flashSave(null);
            if (!window.UI || lastToastAt >= started) {
                return;
            }
            UI.toast(note.text, note.kind, { auto: true });
        }, 30);
    }

    // ---------- แจ้งเตือนข้ามหน้า ----------
    function flashSave(note) {
        try {
            if (note) {
                sessionStorage.setItem('ui-flash', JSON.stringify({ text: note.text, kind: note.kind, at: Date.now() }));
            } else {
                sessionStorage.removeItem('ui-flash');
            }
        } catch (e) {
            return;
        }
    }

    function flashReplace(text, kind) {
        try {
            if (!sessionStorage.getItem('ui-flash')) {
                return;
            }
        } catch (e) {
            return;
        }
        flashSave({ text: text, kind: kind });
    }

    function flashShow() {
        var raw = null;
        try {
            raw = sessionStorage.getItem('ui-flash');
            sessionStorage.removeItem('ui-flash');
        } catch (e) {
            return;
        }
        var note = raw ? JSON.parse(raw) : null;
        if (note && Date.now() - note.at < 15000 && window.UI) {
            UI.toast(note.text, note.kind);
        }
    }

    var lastToastAt = 0;

    // ---------- ส่งคำขอ ----------
    function request(method, path, body, opts) {
        opts = opts || {};
        if (method !== 'GET') {
            return send(method, path, body, opts.headers).then(function (result) {
                autoNotify(path, body, opts, result);
                return result;
            });
        }
        return send(method, path, body);
    }

    function sendFresh(method, path, body, extra) {
        var used = meta('csrf-token');
        return sendOnce(method, path, body, extra).then(function (result) {
            if (!result.error || result.error.code !== 'CSRF_TOKEN_MISMATCH') {
                return result;
            }
            return (meta('csrf-token') === used ? refreshCsrf() : Promise.resolve()).then(function () {
                return meta('csrf-token') === used ? result : sendOnce(method, path, body, extra);
            });
        });
    }

    function send(method, path, body, extra) {
        return sendFresh(method, path, body, extra).then(function (result) {
            if (result.status !== 401 || path === '/login' || unauthorized) {
                return result;
            }
            if (!meta('user-id') || !window.UI) {
                window.location.href = baseUrl + '/login';
                return result;
            }
            return waitForLogin().then(function (ok) {
                return ok ? send(method, path, body, extra) : result;
            });
        });
    }

    // ---------- หมดเวลาเข้าสู่ระบบ: เข้าใหม่โดยไม่ทิ้งงาน ----------
    var relogin = null;

    var refreshing = null;

    function refreshCsrf() {
        if (refreshing) {
            return refreshing;
        }
        refreshing = loadCsrf().then(function () { refreshing = null; });
        return refreshing;
    }

    function loadCsrf() {
        return fetch(baseUrl + '/?view=profile', { credentials: 'same-origin' }).then(function (res) {
            return res.text();
        }).then(function (html) {
            var m = /<meta name="csrf-token" content="([^"]+)"/.exec(html);
            if (!m) {
                return;
            }
            document.querySelector('meta[name="csrf-token"]').setAttribute('content', m[1]);
            document.querySelectorAll('input[name="_csrf"], input[name="csrf_token"]').forEach(function (i) { i.value = m[1]; });
        }).catch(function () { /* ใช้ค่าเดิม */ });
    }

    function waitForLogin() {
        if (relogin) {
            return relogin;
        }
        relogin = new Promise(function (resolve) {
            var box = document.createElement('div');
            box.className = 'modal';
            box.setAttribute('role', 'dialog');
            box.setAttribute('aria-modal', 'true');
            box.setAttribute('aria-labelledby', 'reloginTitle');
            box.innerHTML =
                '<div class="modal__box">' +
                    '<div class="modal__head"><div class="grow"><h2 id="reloginTitle">หมดเวลาเข้าสู่ระบบ</h2>' +
                    '<p class="muted">งานที่ทำค้างไว้ยังอยู่ครบ เข้าสู่ระบบอีกครั้งแล้วระบบจะบันทึกต่อให้</p></div>' +
                    '<button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button></div>' +
                    '<form class="relogin" novalidate>' +
                        '<div class="alert alert--danger" role="alert" hidden><b></b></div>' +
                        '<div class="field"><label class="field__label" for="reloginId">อีเมลหรือรหัสผู้ใช้</label>' +
                        '<input class="input" id="reloginId" type="text" autocomplete="username" readonly></div>' +
                        '<div class="field"><label class="field__label" for="reloginPw">รหัสผ่าน</label>' +
                        '<input class="input" id="reloginPw" type="password" autocomplete="current-password" required></div>' +
                        '<div class="modal__foot">' +
                            '<a class="btn btn--ghost" href="' + baseUrl + '/login">ไปหน้าเข้าสู่ระบบ</a>' +
                            '<button class="btn btn--primary" type="submit">เข้าสู่ระบบ</button>' +
                        '</div>' +
                    '</form>' +
                '</div>';
            document.body.appendChild(box);
            var form = box.querySelector('form');
            var pw = box.querySelector('#reloginPw');
            var alertBox = box.querySelector('.alert');
            var ok = false;
            box.querySelector('#reloginId').value = meta('user-login');
            var dialog = window.UI.modal(box);
            dialog.onclose = function () {
                box.remove();
                relogin = null;
                resolve(ok);
            };
            function fail(text) {
                alertBox.querySelector('b').textContent = text;
                alertBox.hidden = false;
                pw.setAttribute('aria-invalid', 'true');
                pw.select();
            }
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                if (!pw.value) {
                    fail('กรุณากรอกรหัสผ่าน');
                    return;
                }
                var btn = form.querySelector('[type="submit"]');
                btn.disabled = true;
                sendOnce('POST', '/login', { identifier: meta('user-login'), password: pw.value }).then(function (res) {
                    btn.disabled = false;
                    if (!res.ok) {
                        fail(res.error.code === 'INVALID_CREDENTIALS' ? 'รหัสผ่านไม่ถูกต้อง ลองอีกครั้ง' : res.error.message);
                        return;
                    }
                    if (String(res.data.user.id_users) !== meta('user-id')) {
                        window.location.href = baseUrl + '/';
                        return;
                    }
                    ok = true;
                    refreshCsrf().then(function () {
                        dialog.close();
                        window.UI.toast('เข้าสู่ระบบแล้ว ทำงานต่อได้เลย');
                    });
                });
            });
            dialog.open(null, pw);
        });
        return relogin;
    }

    function sendOnce(method, path, body, extra) {
        var headers = {
            'Accept': 'application/json',
            'X-Requested-With': 'XMLHttpRequest'
        };
        Object.keys(extra || {}).forEach(function (k) {
            if (extra[k]) {
                headers[k] = extra[k];
            }
        });
        var options = { method: method, headers: headers, credentials: 'same-origin' };

        if (body instanceof FormData) {
            body.set('_csrf', meta('csrf-token'));
            options.body = body;
        } else if (body !== undefined && method !== 'GET') {
            var payload = Object.assign({}, body, { _csrf: meta('csrf-token') });
            headers['Content-Type'] = 'application/json; charset=utf-8';
            options.body = JSON.stringify(payload);
        }

        return fetch(baseUrl + path, options)
            .then(function (res) {
                return res.text().then(function (text) {
                    var json = null;
                    try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }

                    if (res.status === 401 && path !== '/login' && unauthorized) {
                        unauthorized();
                    }

                    if (json && typeof json === 'object' && 'data' in json) {
                        var err = json.error
                            ? makeError(res.status, json.error.code, json.error.message, json.error.details)
                            : (res.ok ? null : makeError(res.status));
                        if (err && json.error) {
                            Object.keys(json.error).forEach(function (k) {
                                if (!(k in err)) {
                                    err[k] = json.error[k];
                                }
                            });
                        }
                        return { ok: res.ok && !err, status: res.status, data: json.data, error: err };
                    }

                    return {
                        ok: false,
                        status: res.status,
                        data: null,
                        error: makeError(res.status, res.ok ? 'INVALID_RESPONSE' : null, res.ok ? 'รูปแบบข้อมูลจากเซิร์ฟเวอร์ไม่ถูกต้อง' : null)
                    };
                });
            })
            .catch(function () {
                return { ok: false, status: 0, data: null, error: makeError(0, 'NETWORK_ERROR', 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต') };
            });
    }

    // ---------- รหัสระดับ Bloom ----------
    var bloomDb = { remember: 'REM', understand: 'UND', apply: 'APP', analyze: 'ANA', evaluate: 'EVA', create: 'CRE' };
    var bloomUi = {};
    Object.keys(bloomDb).forEach(function (k) { bloomUi[bloomDb[k]] = k; });

    function bloomKey(value) {
        var v = String(value || '').trim();
        return bloomUi[v.toUpperCase()] || v.toLowerCase();
    }

    function bloomCode(value) {
        var k = bloomKey(value);
        return bloomDb[k] || String(value || '').toUpperCase();
    }

    // ---------- ชื่อบท ----------
    function chapterLabel(ch) {
        var name = String(ch && ch.name || '').trim();
        return /^บทที่\s*\d/.test(name) ? name : ('บทที่ ' + (ch ? ch.chapters_no : '') + ' ' + name).trim();
    }

    // ---------- รหัสข้อสอบที่แสดงบนหน้าจอ ----------
    var qSeq = null;
    var qSeqLoad = null;

    function setQuestionList(list) {
        qSeq = {};
        var groups = {};
        (list || []).forEach(function (q) {
            var key = q.courses_id || 'central';
            (groups[key] = groups[key] || []).push(q);
        });
        Object.keys(groups).forEach(function (key) {
            groups[key].sort(function (a, b) {
                return String(a.created_at || '').localeCompare(String(b.created_at || '')) || a.id_questions - b.id_questions;
            }).forEach(function (q, i) { qSeq[q.id_questions] = i + 1; });
        });
        qSeqLoad = Promise.resolve(qSeq);
    }

    function loadQuestionCodes(force) {
        if (!qSeqLoad || force) {
            qSeqLoad = (permissions.indexOf('question.manage') !== -1 ? request('GET', '/questions') : Promise.resolve({ ok: false }))
                .then(function (res) {
                    if (res.ok) {
                        setQuestionList(res.data.questions);
                    }
                    return qSeq;
                });
        }
        return qSeqLoad;
    }

    function questionCode(id) {
        if (qSeq && qSeq[id]) {
            return 'Q-' + String(qSeq[id]).padStart(4, '0');
        }
        return qSeq ? 'ข้อที่ไม่อยู่ในคลัง' : 'Q-' + String(id).padStart(4, '0');
    }

    // ---------- ใช้งาน ----------
    // ---------- คีย์กันส่งซ้ำ ----------
    function newKey() {
        var c = window.crypto;
        if (c && typeof c.randomUUID === 'function') {
            return c.randomUUID();
        }
        var buf = new Uint8Array(16);
        if (c && c.getRandomValues) {
            c.getRandomValues(buf);
        } else {
            for (var i = 0; i < 16; i++) {
                buf[i] = Math.floor(Math.random() * 256);
            }
        }
        return Array.prototype.map.call(buf, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('') + '.' + Date.now().toString(36);
    }

    // ---------- ติดตามการเปลี่ยนแปลงงานตรวจ ----------
    function gradingWatcher(examId) {
        var since = null;
        var path = '/exams/' + encodeURIComponent(examId) + '/grading-changes';
        function prime() {
            return request('GET', path).then(function (res) {
                since = res.ok ? res.data.server_time : null;
                return res.ok;
            });
        }
        function check() {
            if (!since) {
                return prime().then(function () { return true; });
            }
            return request('GET', path + '?since=' + encodeURIComponent(since)).then(function (res) {
                if (!res.ok) {
                    since = null;
                    return true;
                }
                since = res.data.server_time || since;
                return ['assignments', 'graded_answers', 'new_answers'].some(function (k) { return (res.data[k] || []).length > 0; });
            });
        }
        return { prime: prime, check: check };
    }

    // ---------- ไฟล์ส่งออก ----------
    function csvCell(v) {
        var s = String(v === null || v === undefined ? '' : v);
        if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) {
            s = "'" + s;
        }
        return '"' + s.replace(/"/g, '""') + '"';
    }

    function localDay(daysAgo) {
        var d = new Date();
        d.setDate(d.getDate() - (daysAgo || 0));
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    window.Api = {
        newKey: newKey,
        csvCell: csvCell,
        localDay: localDay,
        gradingWatcher: gradingWatcher,
        questionCode: questionCode,
        loadQuestionCodes: loadQuestionCodes,
        setQuestionList: setQuestionList,
        chapterLabel: chapterLabel,
        bloomKey: bloomKey,
        bloomCode: bloomCode,
        url: function (path) { return baseUrl + path; },
        mediaUrl: function (v) {
            v = String(v || '');
            return /^https?:\/\//i.test(v) ? v : (v ? baseUrl + (v.charAt(0) === '/' ? '' : '/') + v : '');
        },
        can: function (code) { return permissions.indexOf(code) !== -1; },
        isAdmin: function () { return roles.indexOf('admin') !== -1 || roles.indexOf('super_admin') !== -1; },
        programLabel: function (code, name) {
            return [code, name].filter(function (x) { return x !== null && x !== undefined && String(x).trim() !== ''; }).join(' ');
        },
        canManageStudents: function () { return permissions.indexOf('user.manage') !== -1 || roles.indexOf('academic_staff') !== -1; },
        get: function (path) { return request('GET', path); },
        post: function (path, body, opts) { return request('POST', path, body || {}, opts); },
        upload: function (path, formData, opts) { return request('POST', path, formData, opts); },
        remove: function (path, opts) { return request('POST', path + '/delete', {}, opts); },
        onUnauthorized: function (fn) { unauthorized = fn; }
    };

    // ---------- แจ้งเตือนชั่วคราว ----------
    var toastZone = null;

    function zone() {
        if (!toastZone) {
            toastZone = document.createElement('div');
            toastZone.className = 'toast-zone';
            toastZone.setAttribute('role', 'status');
            toastZone.setAttribute('aria-live', 'polite');
            document.body.appendChild(toastZone);
        }
        return toastZone;
    }

    if (document.body) {
        zone();
    } else {
        document.addEventListener('DOMContentLoaded', zone);
    }

    var toastIcons = {
        success: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
        danger: '<path d="M12 7v6"/><path d="M12 17h.01"/>',
        info: '<path d="M12 11v6"/><path d="M12 7h.01"/>'
    };

    window.UI = {
        toast: function (text, kind, opts) {
            var box = zone();
            var type = toastIcons[kind] ? kind : 'success';
            var ms = Math.min(9000, 4000 + String(text).length * 45);
            var item = document.createElement('div');
            item.className = 'toast toast--' + type;
            if (opts && opts.auto) {
                item.dataset.auto = String(Date.now());
            } else {
                lastToastAt = Date.now();
                flashReplace(text, type);
                Array.prototype.forEach.call(box.querySelectorAll('.toast[data-auto]'), function (old) {
                    if (Date.now() - Number(old.dataset.auto) < 4000 && (type === 'danger') === old.classList.contains('toast--danger')) {
                        old.remove();
                    }
                });
            }
            item.innerHTML = '<span class="toast__icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' + toastIcons[type] + '</svg></span>'
                + '<p class="toast__text"></p>'
                + '<button class="toast__close" type="button" aria-label="ปิดการแจ้งเตือน">✕</button>'
                + '<span class="toast__timer" aria-hidden="true"></span>';
            item.querySelector('.toast__text').textContent = text;
            item.querySelector('.toast__timer').style.animationDuration = ms + 'ms';
            var hide = function () {
                if (item.classList.contains('is-leaving')) {
                    return;
                }
                item.classList.add('is-leaving');
                setTimeout(function () { item.remove(); }, 220);
            };
            item.querySelector('.toast__timer').addEventListener('animationend', hide);
            item.querySelector('.toast__close').addEventListener('click', hide);
            Array.prototype.forEach.call(box.querySelectorAll('.toast__text'), function (old) {
                if (old.textContent === String(text)) {
                    old.parentNode.remove();
                }
            });
            while (box.children.length >= 3) {
                box.firstChild.remove();
            }
            box.appendChild(item);
        },
        loadFailed: function (box, res, opts) {
            opts = opts || {};
            var hints = {
                403: opts.denied || 'รายการนี้อยู่ในรายวิชาที่คุณไม่ได้สอน หากต้องใช้งาน ให้ติดต่ออาจารย์ผู้สอนรายวิชาหรือเจ้าหน้าที่วิชาการ',
                404: opts.missing || 'รายการนี้อาจถูกลบไปแล้ว หรือลิงก์ไม่ถูกต้อง'
            };
            box.querySelector('b').textContent = res.error ? res.error.message : 'โหลดข้อมูลไม่สำเร็จ';
            Array.prototype.forEach.call(box.querySelectorAll('.alert__more'), function (old) { old.remove(); });
            box.classList.add('alert--stack');
            var more = document.createElement('div');
            more.className = 'alert__more';
            if (hints[res.status]) {
                var p = document.createElement('p');
                p.textContent = hints[res.status];
                more.appendChild(p);
            }
            if (opts.href) {
                var a = document.createElement('a');
                a.className = 'btn btn--secondary btn--sm';
                a.href = baseUrl + opts.href;
                a.textContent = opts.label || '← กลับ';
                more.appendChild(a);
            }
            if (more.children.length) {
                box.appendChild(more);
            }
            box.hidden = false;
        },
        modal: modal,
        confirm: confirmBox,
        prompt: promptBox,
        countdown: function (box, ms) {
            var s = Math.max(0, Math.floor(ms / 1000));
            var d = Math.floor(s / 86400);
            var h = Math.floor(s / 3600) % 24;
            var m = Math.floor(s / 60) % 60;
            var parts = d > 0 ? [[d, 'วัน'], [h, 'ชม.'], [m, 'นาที']]
                : Math.floor(s / 3600) > 0 ? [[Math.floor(s / 3600), 'ชม.'], [m, 'นาที'], [s % 60, 'วินาที']]
                : [[m, 'นาที'], [s % 60, 'วินาที']];
            box.classList.add('cd');
            var units = box.querySelectorAll('.cd__unit');
            if (units.length !== parts.length || box.dataset.cdKey !== parts.map(function (p) { return p[1]; }).join()) {
                box.textContent = '';
                parts.forEach(function () {
                    var u = document.createElement('span');
                    u.className = 'cd__unit';
                    u.appendChild(document.createElement('b'));
                    u.appendChild(document.createElement('small'));
                    box.appendChild(u);
                });
                box.dataset.cdKey = parts.map(function (p) { return p[1]; }).join();
                units = box.querySelectorAll('.cd__unit');
            }
            parts.forEach(function (p, i) {
                units[i].querySelector('b').textContent = i === 0 ? String(p[0]) : String(p[0]).padStart(2, '0');
                units[i].querySelector('small').textContent = p[1];
            });
            box.setAttribute('aria-label', parts.map(function (p) { return p[0] + ' ' + p[1]; }).join(' '));
        },
        ask: function (message, ok) {
            var parts = String(message).split('\n');
            var title = parts.shift();
            return confirmBox({
                title: title,
                text: parts.join('\n').trim(),
                ok: ok || 'ยืนยัน',
                danger: /ลบ|ปิด|ยกเลิก|ออกจาก|เพิกถอน|บังคับ|เก็บถาวร|ใช้ไม่ได้/.test(title)
            });
        },
        flash: function (text, kind) {
            flashSave({ text: text, kind: kind || 'success' });
        },
        documentError: function (file) {
            if (!/\.(pdf|docx?)$/i.test(file.name)) {
                return 'ใช้ได้เฉพาะไฟล์ PDF หรือ Word (.pdf, .doc, .docx)';
            }
            if (!file.size) {
                return 'ไฟล์นี้ว่างเปล่า ลองเลือกไฟล์อื่น';
            }
            return file.size > 20 * 1024 * 1024 ? 'ไฟล์ใหญ่เกิน 20 MB (ไฟล์นี้ ' + (file.size / 1048576).toFixed(1) + ' MB)' : '';
        },
        copy: function (text, message) {
            var done = function () { UI.toast(message || 'คัดลอกเรียบร้อยแล้ว'); };
            var fallback = function () {
                var area = document.createElement('textarea');
                area.value = text;
                area.setAttribute('readonly', '');
                area.style.position = 'fixed';
                area.style.opacity = '0';
                document.body.appendChild(area);
                area.select();
                var ok = false;
                try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
                area.remove();
                if (ok) {
                    done();
                } else {
                    UI.toast('คัดลอกไม่สำเร็จ กรุณากดค้างที่ลิงก์แล้วเลือกคัดลอก', 'danger');
                }
            };
            if (navigator.clipboard && window.isSecureContext) {
                return navigator.clipboard.writeText(text).then(done, fallback);
            }
            fallback();
            return Promise.resolve();
        },
        scrollTop: function () {
            var main = document.querySelector('.main');
            if (main) {
                main.scrollTo({ top: 0 });
            }
            window.scrollTo({ top: 0 });
        }
    };

    // ---------- ปุ่มล้างตัวกรอง ----------
    function filterReset(box) {
        var own = '.qb-reset, .cm-reset, .ad-clear, .sr-filters__clear, [id$="Reset"], [id$="Clear"]';
        if (box.dataset.resetReady || box.querySelector(own) || (box.parentElement && box.parentElement.querySelector(own))) {
            return;
        }
        box.dataset.resetReady = '1';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn--ghost btn--sm qb-autoreset';
        btn.textContent = 'ล้างตัวกรอง';
        btn.hidden = true;
        box.appendChild(btn);
        function fields() {
            return Array.prototype.filter.call(box.querySelectorAll('select, input[type="search"], input[type="text"]'), function (f) {
                return !f.disabled && !f.closest('[hidden]');
            });
        }
        function base(f) {
            if (f.tagName !== 'SELECT') {
                return f.defaultValue || '';
            }
            var d = Array.prototype.filter.call(f.options, function (o) { return o.defaultSelected; })[0] || f.options[0];
            return d ? d.value : '';
        }
        function sync() {
            btn.hidden = !fields().some(function (f) { return f.value !== base(f); });
        }
        box.addEventListener('input', sync);
        box.addEventListener('change', sync);
        btn.addEventListener('click', function () {
            var changed = fields().filter(function (f) { return f.value !== base(f); });
            changed.forEach(function (f) { f.value = base(f); });
            if (changed.length) {
                var last = changed[changed.length - 1];
                last.dispatchEvent(new Event(last.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
            }
            sync();
            var first = fields()[0];
            if (first) {
                first.focus();
            }
        });
        sync();
        window.setTimeout(sync, 1500);
    }

    window.UI.filterReset = filterReset;

    function initFilterResets() {
        Array.prototype.forEach.call(document.querySelectorAll('.qb-filters'), filterReset);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initFilterResets);
    } else {
        initFilterResets();
    }

    // ---------- ปิดเมนูลอยเมื่อเลื่อนเนื้อหา ----------
    document.addEventListener('scroll', function (e) {
        if (e.target && e.target.classList && e.target.classList.contains('main')) {
            if (document.querySelector('[role="menu"]:not([hidden])')) {
                document.body.click();
            }
        }
    }, true);

    // ---------- หน้าต่าง ----------
    var modalStack = [];

    function focusables(box) {
        return Array.prototype.filter.call(box.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'), function (n) {
            return !n.disabled && n.offsetParent !== null;
        });
    }

    function modal(el) {
        var api = {
            el: el,
            open: function (trigger, focusEl) {
                api.trigger = trigger || document.activeElement;
                el.classList.add('is-open');
                document.body.classList.add('modal-open');
                if (modalStack.indexOf(api) === -1) {
                    modalStack.push(api);
                }
                var f = focusEl || el.querySelector('[autofocus]') || focusables(el)[0];
                if (f) {
                    f.focus();
                }
            },
            close: function () {
                if (el.querySelector('[aria-busy="true"]')) {
                    return;
                }
                el.classList.remove('is-open');
                modalStack = modalStack.filter(function (m) { return m !== api; });
                if (!modalStack.length) {
                    document.body.classList.remove('modal-open');
                }
                if (api.onclose) {
                    api.onclose();
                }
                if (api.trigger && document.contains(api.trigger)) {
                    api.trigger.focus();
                }
            }
        };
        el.addEventListener('click', function (e) {
            if (e.target === el || e.target.closest('[data-modal-close]')) {
                api.close();
            }
        });
        return api;
    }

    document.addEventListener('keydown', function (e) {
        var top = modalStack[modalStack.length - 1];
        if (!top) {
            return;
        }
        if (e.key === 'Escape') {
            top.close();
            return;
        }
        if (e.key === 'Tab') {
            var items = focusables(top.el);
            if (!items.length) {
                return;
            }
            if (e.shiftKey && document.activeElement === items[0]) {
                e.preventDefault();
                items[items.length - 1].focus();
            } else if (!e.shiftKey && document.activeElement === items[items.length - 1]) {
                e.preventDefault();
                items[0].focus();
            }
        }
    });

    // ---------- ยืนยัน ----------
    var confirmApi = null;

    function confirmBox(opts) {
        if (!confirmApi) {
            var wrap = document.createElement('div');
            wrap.className = 'modal';
            wrap.setAttribute('role', 'alertdialog');
            wrap.setAttribute('aria-modal', 'true');
            wrap.setAttribute('aria-labelledby', 'uiConfirmTitle');
            wrap.setAttribute('aria-describedby', 'uiConfirmText');
            wrap.innerHTML = '<div class="modal__box modal__box--sm ui-confirm">'
                + '<span class="ui-confirm__icon" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8v5"/><path d="M12 16.5h.01"/><circle cx="12" cy="12" r="9"/></svg></span>'
                + '<h2 id="uiConfirmTitle"></h2><p id="uiConfirmText"></p>'
                + '<div class="modal__foot"><button class="btn btn--ghost" type="button" data-modal-close></button><button class="btn" type="button" data-ok></button></div></div>';
            document.body.appendChild(wrap);
            confirmApi = modal(wrap);
        }
        var el = confirmApi.el;
        var o = opts || {};
        el.querySelector('h2').textContent = o.title || 'ยืนยันการทำรายการ';
        el.querySelector('p').textContent = o.text || '';
        el.querySelector('[data-modal-close]').textContent = o.cancel || 'ยกเลิก';
        var ok = el.querySelector('[data-ok]');
        ok.textContent = o.ok || 'ยืนยัน';
        ok.className = 'btn ' + (o.danger ? 'btn--danger' : 'btn--primary');
        el.querySelector('.ui-confirm').classList.toggle('is-danger', !!o.danger);
        return new Promise(function (resolve) {
            var done = false;
            var finish = function (v) {
                if (done) {
                    return;
                }
                done = true;
                ok.removeEventListener('click', onOk);
                resolve(v);
            };
            var onOk = function () {
                confirmApi.onclose = null;
                confirmApi.close();
                finish(true);
            };
            ok.addEventListener('click', onOk);
            confirmApi.onclose = function () { finish(false); };
            confirmApi.open(null, ok);
        });
    }

    // ---------- กรอกข้อความ ----------
    var promptApi = null;

    function promptBox(opts) {
        if (!promptApi) {
            var wrap = document.createElement('div');
            wrap.className = 'modal';
            wrap.setAttribute('role', 'dialog');
            wrap.setAttribute('aria-modal', 'true');
            wrap.setAttribute('aria-labelledby', 'uiPromptTitle');
            wrap.innerHTML = '<form class="modal__box modal__box--sm ui-prompt" novalidate>'
                + '<h2 id="uiPromptTitle"></h2><p class="muted" id="uiPromptText"></p>'
                + '<div class="field"><label class="field__label" for="uiPromptInput"></label><input class="input" id="uiPromptInput" autocomplete="off">'
                + '<span class="field__error" id="uiPromptError" hidden></span></div>'
                + '<div class="modal__foot"><button class="btn btn--ghost" type="button" data-modal-close></button><button class="btn btn--primary" type="submit" data-ok></button></div></form>';
            document.body.appendChild(wrap);
            promptApi = modal(wrap);
        }
        var el = promptApi.el;
        var o = opts || {};
        var input = el.querySelector('input');
        var err = el.querySelector('#uiPromptError');
        el.querySelector('h2').textContent = o.title || 'กรอกข้อมูล';
        el.querySelector('#uiPromptText').textContent = o.text || '';
        el.querySelector('#uiPromptText').hidden = !o.text;
        el.querySelector('label').textContent = o.label || '';
        el.querySelector('[data-modal-close]').textContent = o.cancel || 'ยกเลิก';
        el.querySelector('[data-ok]').textContent = o.ok || 'บันทึก';
        input.value = o.value || '';
        input.placeholder = o.placeholder || '';
        input.maxLength = o.maxLength || 255;
        err.hidden = true;
        input.removeAttribute('aria-invalid');
        return new Promise(function (resolve) {
            var form = el.querySelector('form');
            var done = false;
            var finish = function (v) {
                if (done) {
                    return;
                }
                done = true;
                form.removeEventListener('submit', onSubmit);
                resolve(v);
            };
            var onSubmit = function (e) {
                e.preventDefault();
                var v = input.value.trim();
                if (o.required && !v) {
                    err.textContent = o.requiredText || 'กรุณากรอกข้อมูล';
                    err.hidden = false;
                    input.setAttribute('aria-invalid', 'true');
                    input.focus();
                    return;
                }
                promptApi.onclose = null;
                promptApi.close();
                finish(v);
            };
            form.addEventListener('submit', onSubmit);
            promptApi.onclose = function () { finish(null); };
            promptApi.open(null, input);
        });
    }

    // ---------- เมนูมือถือ ----------
    function setupMenu() {
        var btn = document.getElementById('menuToggle');
        var nav = document.getElementById('sideNav');
        var shade = document.getElementById('sideBackdrop');
        if (!btn || !nav) {
            return;
        }
        function toggle(open) {
            nav.classList.toggle('is-open', open);
            if (shade) {
                shade.classList.toggle('is-visible', open);
            }
            document.body.classList.toggle('sidebar-open', open);
            btn.setAttribute('aria-expanded', String(open));
            btn.setAttribute('aria-label', open ? 'ปิดเมนู' : 'เปิดเมนู');
            if (open) {
                var first = nav.querySelector('a, button');
                if (first) {
                    first.focus();
                }
            }
        }
        btn.addEventListener('click', function () { toggle(!nav.classList.contains('is-open')); });
        if (shade) {
            shade.addEventListener('click', function () { toggle(false); });
        }
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && nav.classList.contains('is-open')) {
                toggle(false);
                btn.focus();
            }
        });
        window.matchMedia('(min-width: 961px)').addEventListener('change', function (m) {
            if (m.matches) {
                toggle(false);
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', setupMenu);
        document.addEventListener('DOMContentLoaded', flashShow);
    } else {
        setupMenu();
        flashShow();
    }

    // ---------- ออกจากระบบ ----------
    document.addEventListener('submit', function (e) {
        var form = e.target.closest('form[data-logout]');
        if (!form) {
            return;
        }
        e.preventDefault();
        var btn = form.querySelector('button[type="submit"]');
        if (btn) {
            btn.disabled = true;
            btn.setAttribute('aria-busy', 'true');
        }
        request('POST', '/logout', {}).then(function (res) {
            if (res.ok || res.status === 401) {
                window.location.replace(baseUrl + '/login');
                return;
            }
            if (btn) {
                btn.disabled = false;
                btn.removeAttribute('aria-busy');
            }
            UI.toast('ออกจากระบบไม่สำเร็จ: ' + res.error.message, 'danger');
        });
    });
})();
