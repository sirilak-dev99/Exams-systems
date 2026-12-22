(function () {
    'use strict';

    if (!window.Api) {
        return;
    }

    var types = { text: 'ข้อความ', file: 'ไฟล์', video: 'วิดีโอ', link: 'ลิงก์', mixed: 'หลายรูปแบบ' };

    // ---------- ตัวช่วย ----------
    function q(selector) {
        return document.querySelector(selector);
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined) {
            node.textContent = text;
        }
        return node;
    }


    function setStat(id, value, sub) {
        var v = document.getElementById(id);
        var t = document.getElementById(id + 'Sub');
        if (v) {
            v.textContent = value;
        }
        if (t) {
            t.textContent = sub || '';
        }
    }

    // ---------- สิ่งที่ต้องทำ ----------
    function makeTodo(list, sources) {
        var items = [];
        var left = sources;
        function draw() {
            list.textContent = '';
            list.removeAttribute('aria-busy');
            if (!items.length) {
                var none = el('li', 'home-todo__none');
                none.appendChild(el('b', '', 'ไม่มีงานค้าง'));
                none.appendChild(el('span', '', 'เรื่องที่ต้องทำจะแสดงที่นี่เมื่อมี'));
                list.appendChild(none);
                return;
            }
            items.sort(function (a, b) { return a.rank - b.rank; }).forEach(function (it) {
                var li = el('li', 'home-todo__item home-todo__item--' + it.tone);
                var dot = el('span', 'home-todo__dot');
                dot.setAttribute('aria-hidden', 'true');
                li.appendChild(dot);
                var text = el('div', 'home-todo__text');
                text.appendChild(el('b', '', it.title));
                if (it.sub) {
                    text.appendChild(el('span', '', it.sub));
                }
                li.appendChild(text);
                var go = el('a', 'btn btn--sm ' + (it.primary ? 'btn--primary' : 'btn--secondary'), it.action);
                go.href = Api.url(it.href);
                li.appendChild(go);
                list.appendChild(li);
            });
        }
        return {
            add: function (more) {
                items = items.concat(more || []);
                left -= 1;
                if (left <= 0) {
                    draw();
                }
            }
        };
    }

    var examsPromise = null;

    function examsReq() {
        if (!examsPromise) {
            examsPromise = Api.get('/exams');
        }
        return examsPromise;
    }

    function timeLabel(value) {
        var d = new Date(String(value).replace(' ', 'T'));
        if (isNaN(d)) {
            return '';
        }
        var today = new Date();
        if (d.toDateString() === today.toDateString()) {
            return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
        }
        var y = new Date(today);
        y.setDate(today.getDate() - 1);
        if (d.toDateString() === y.toDateString()) {
            return 'เมื่อวาน';
        }
        return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
    }

    // ---------- ภาคการศึกษาปัจจุบัน ----------
    var termSlot = q('[data-current-term]');
    var termChip = q('[data-term-chip]');
    var activeTerm = null;

    var termReady = (termSlot || termChip) ? Api.get('/academic-terms').then(function (res) {
        var terms = res.ok ? (res.data.academic_terms || []) : [];
        activeTerm = terms.filter(function (t) { return t.status === 'active'; })[0] || null;
        if (!activeTerm) {
            return;
        }
        var label = activeTerm.term_no + '/' + activeTerm.academic_year;
        if (termSlot && termSlot.textContent.trim() === '') {
            termSlot.textContent = ' · ภาคการศึกษา ' + label;
        }
        if (termChip) {
            q('[data-term-chip-text]').textContent = 'ภาคการศึกษา ' + label + ' (ปัจจุบัน)';
            termChip.hidden = false;
        }
    }) : Promise.resolve();

    initHome();

    if (q('#adminTiles')) {
        loadAdmin();
    }
    return;

    function loadAdmin() {
        var todoList = q('#homeTodo');
        var todo = todoList ? makeTodo(todoList, q('#dashLive') ? 2 : 1) : { add: function () {} };

        termReady.then(function () {
            var out = [];
            if (!activeTerm) {
                out.push({ rank: 1, tone: 'warn', title: 'ยังไม่ได้กำหนดภาคการศึกษาปัจจุบัน', sub: 'การเปิดสอนและการสอบต้องอ้างอิงภาคการศึกษาปัจจุบัน', action: 'กำหนดภาค', href: '/academic-terms', primary: true });
            } else {
                var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(activeTerm.end_date || ''));
                if (m) {
                    var end = new Date(+m[1], +m[2] - 1, +m[3]);
                    var now = new Date();
                    var days = Math.ceil((end - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
                    if (days >= 0 && days <= 30) {
                        out.push({ rank: 3, tone: 'info', title: 'ภาค ' + activeTerm.term_no + '/' + activeTerm.academic_year + ' จะสิ้นสุดใน ' + days + ' วัน', sub: 'เตรียมเพิ่มภาคถัดไปและเปิดรายวิชา', action: 'จัดการภาค', href: '/academic-terms' });
                    }
                }
            }
            todo.add(out);
        }, function () { todo.add([]); });

        // ---------- ตัวเลขสรุป ----------
        var targetLabels = { all: 'ทุกคน', student: 'นิสิต', teacher: 'อาจารย์', academic_staff: 'เจ้าหน้าที่วิชาการ', admin: 'ผู้ดูแลระบบ' };
        var thMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

        function has(key) {
            return !!q('[data-tile-value="' + key + '"]');
        }

        function tileText(key, text, sub) {
            var v = q('[data-tile-value="' + key + '"]');
            var s = q('[data-tile-sub="' + key + '"]');
            if (v) {
                v.textContent = text;
            }
            if (s) {
                s.textContent = sub;
            }
        }

        function count(n, max) {
            return n >= max ? max.toLocaleString('th-TH') + '+' : n.toLocaleString('th-TH');
        }

        function thDate(v) {
            var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || '');
            return m ? +m[3] + ' ' + thMonths[+m[2] - 1] + ' ' + (+m[1] + 543) : '';
        }

        function today() {
            var d = new Date();
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        }

        function failTile(key) {
            tileText(key, '—', 'โหลดข้อมูลไม่สำเร็จ');
        }

        // ---------- การสอบตอนนี้ (/api/admin/dashboard/overview) ----------
        if (q('#dashLive')) {
            Api.get('/api/admin/dashboard/overview').then(function (res) {
                if (!res.ok) {
                    todo.add([]);
                    return;
                }
                var o = res.data || {};
                var sm = o.summary || {};
                var ex = sm.exams || {};
                var sec = o.security || {};
                var live = o.live_exams || [];
                var num = function (v) { return (Number(v) || 0).toLocaleString('th-TH'); };
                var found = [];
                if (live.length) {
                    found.push({ rank: 1, tone: 'live', title: 'มีการสอบกำลังดำเนินอยู่ ' + num(live.length) + ' ชุด', sub: 'กำลังทำข้อสอบ ' + num(sec.active_attempts_now) + ' คน', action: 'ติดตาม', href: '/?view=results', primary: true });
                }
                if (Number(sec.failed_logins_24h) > 0 && Api.can('system.settings')) {
                    found.push({ rank: 2, tone: 'warn', title: 'เข้าระบบไม่สำเร็จ ' + num(sec.failed_logins_24h) + ' ครั้งใน 24 ชั่วโมง', sub: 'ตรวจว่ามีบัญชีใดถูกลองรหัสผ่านซ้ำหรือไม่', action: 'ตรวจสอบ', href: '/admin/settings?view=logins' });
                }
                todo.add(found);
                q('#dlActive').textContent = num(sec.active_attempts_now) + ' คน';
                q('#dlOpen').textContent = num(live.length) + ' ชุด';
                q('#dlExams').textContent = num((+ex.draft || 0) + (+ex.published || 0) + (+ex.closed || 0) + (+ex.archived || 0));
                q('#dlExamsSub').textContent = 'เผยแพร่ ' + num(ex.published) + ' · ปิด ' + num(ex.closed) + ' · ร่าง ' + num(ex.draft);
                q('#dlFailed').textContent = num(sec.failed_logins_24h) + ' ครั้ง';
                q('#dlFailed').classList.toggle('is-warn', Number(sec.failed_logins_24h) > 0);

                var list = q('#dlList');
                list.textContent = '';
                if (!live.length) {
                    list.appendChild(el('li', 'dash-live__empty', 'ไม่มีชุดสอบที่เปิดอยู่ตอนนี้'));
                }
                live.forEach(function (x) {
                    var li = el('li');
                    var head = el('div', 'dash-live__row');
                    head.appendChild(el('b', '', x.exam_title));
                    if (Number(x.in_progress_count)) {
                        head.appendChild(el('span', 'badge ex-status--live', 'กำลังสอบ ' + num(x.in_progress_count)));
                    }
                    li.appendChild(head);
                    li.appendChild(el('small', 'muted', [x.course_code, x.course_name].filter(Boolean).join(' ') + (x.close_at ? ' · ปิด ' + thDate(x.close_at) + ' ' + String(x.close_at).slice(11, 16) + ' น.' : '')));
                    var all = Number(x.eligible_count) || 0;
                    var done = Number(x.submitted_count) || 0;
                    var bar = el('div', 'dash-live__bar');
                    bar.setAttribute('role', 'progressbar');
                    bar.setAttribute('aria-valuemin', '0');
                    bar.setAttribute('aria-valuemax', String(all));
                    bar.setAttribute('aria-valuenow', String(done));
                    bar.setAttribute('aria-label', 'ส่งแล้ว ' + done + ' จาก ' + all + ' คน');
                    var fill = el('span');
                    fill.style.width = (all ? Math.min(100, Math.round(done / all * 100)) : 0) + '%';
                    bar.appendChild(fill);
                    var prog = el('div', 'dash-live__progress');
                    prog.appendChild(bar);
                    prog.appendChild(el('small', 'dash-live__count', 'ส่งแล้ว ' + num(done) + '/' + num(all) + ' คน'));
                    li.appendChild(prog);
                    list.appendChild(li);
                });

                var evLabels = { extend_time: 'ขยายเวลา', pause: 'หยุดการสอบชั่วคราว', resume: 'ให้สอบต่อ', force_exit: 'บังคับออกจากการสอบ', close_early: 'ปิดการสอบก่อนเวลา' };
                var evs = q('#dlEvents');
                evs.textContent = '';
                var events = (o.recent_control_events || []).slice(0, 5);
                if (!events.length) {
                    evs.appendChild(el('li', 'dash-live__empty', 'ยังไม่มีการขยายเวลาหรือควบคุมการสอบ'));
                }
                events.forEach(function (e) {
                    var li = el('li', 'dash-live__event dash-live__event--' + (e.event_type || 'other'));
                    var what = (evLabels[e.event_type] || e.event_type) + (e.minutes ? ' ' + e.minutes + ' นาที' : '');
                    var head = el('b');
                    head.appendChild(el('span', 'dash-live__what', what));
                    head.appendChild(document.createTextNode(' ' + (e.exam_title || '')));
                    li.appendChild(head);
                    li.appendChild(el('small', 'muted', [e.reason ? 'เหตุผล: ' + e.reason : '', e.affected_attempts_count ? 'มีผล ' + e.affected_attempts_count + ' คน' : '', e.triggered_by_name, thDate(e.triggered_at) + ' ' + String(e.triggered_at || '').slice(11, 16) + ' น.'].filter(Boolean).join(' · ')));
                    evs.appendChild(li);
                });
                q('#dashLive').hidden = false;
            });
        }

        if (has('users')) {
            Promise.all([Api.get('/api/admin/users?limit=200'), Api.get('/api/admin/users?active=0&limit=200')]).then(function (r) {
                if (!r[0].ok) {
                    failTile('users');
                    return;
                }
                var all = (r[0].data.users || []).length;
                var off = r[1].ok ? (r[1].data.users || []).length : 0;
                tileText('users', count(all, 200) + ' คน', 'ใช้งานอยู่ ' + Math.max(0, all - off).toLocaleString('th-TH') + ' · ระงับ ' + off.toLocaleString('th-TH'));
            });
        }

        if (has('instructors') || has('students')) {
            Api.get('/api/admin/roles').then(function (res) {
                var roles = res.ok ? res.data.roles || [] : [];
                var n = function (name) {
                    var r = roles.filter(function (x) { return x.name === name; })[0];
                    return r ? Number(r.user_count) || 0 : 0;
                };
                if (!res.ok) {
                    failTile('instructors');
                    failTile('students');
                    return;
                }
                tileText('instructors', n('teacher').toLocaleString('th-TH') + ' คน', 'เจ้าหน้าที่วิชาการ ' + n('academic_staff') + ' คน');
                tileText('students', n('student').toLocaleString('th-TH') + ' คน', 'กำลังโหลด…');
                Api.get('/api/admin/students?status=studying&limit=200').then(function (s) {
                    tileText('students', n('student').toLocaleString('th-TH') + ' คน', s.ok ? 'กำลังศึกษา ' + count((s.data.students || []).length, 200) + ' คน' : '');
                });
            });
        }

        if (has('programs')) {
            Api.get('/programs').then(function (res) {
                if (!res.ok) {
                    failTile('programs');
                    return;
                }
                var list = res.data.programs || [];
                var active = list.filter(function (p) { return p.status === 'active'; }).length;
                tileText('programs', list.length.toLocaleString('th-TH') + ' หลักสูตร', !list.length ? 'ยังไม่มีหลักสูตรในระบบ' : active === list.length ? 'ใช้งานอยู่ทุกหลักสูตร' : 'ใช้งานอยู่ ' + active + ' · ปิดใช้งาน ' + (list.length - active));
            });
        }

        if (has('courses') || has('offerings')) {
            Promise.all([Api.get('/courses'), termReady]).then(function (r) {
                var total = r[0].ok ? (r[0].data.courses || []).length : null;
                if (total === null) {
                    failTile('courses');
                }
                if (!activeTerm) {
                    tileText('courses', total === null ? '—' : total.toLocaleString('th-TH') + ' วิชา', 'ยังไม่ได้ตั้งภาคการศึกษาปัจจุบัน');
                    tileText('offerings', '—', 'ยังไม่ได้ตั้งภาคการศึกษาปัจจุบัน');
                    return;
                }
                Api.get('/course-offerings?academic_terms_id=' + encodeURIComponent(activeTerm.id_academic_terms)).then(function (res) {
                    var offers = res.ok ? res.data.course_offerings || [] : [];
                    var ids = {};
                    offers.forEach(function (o) { ids[o.courses_id] = true; });
                    var opened = Object.keys(ids).length;
                    var sections = offers.reduce(function (n, o) { return n + (Number(o.sections_count) || 0); }, 0);
                    if (total !== null) {
                        var rest = Math.max(0, total - opened);
                        tileText('courses', total.toLocaleString('th-TH') + ' วิชา', !total ? 'ยังไม่มีรายวิชาในระบบ' : rest ? 'ยังไม่เปิดสอนภาคนี้ ' + rest + ' วิชา' : 'เปิดสอนภาคนี้ครบทุกวิชา');
                    }
                    if (!res.ok) {
                        failTile('offerings');
                        return;
                    }
                    tileText('offerings', opened.toLocaleString('th-TH') + ' วิชา', 'ภาค ' + activeTerm.term_no + '/' + activeTerm.academic_year + ' · ' + (sections ? sections + ' กลุ่มเรียน' : 'ยังไม่มีกลุ่มเรียน'));
                });
            });
        }

        if (has('logins')) {
            var day = today();
            Promise.all([Api.get('/api/admin/login-logs?date_from=' + day + '&limit=1'), Api.get('/api/admin/login-logs?date_from=' + day + '&is_success=0&limit=1')]).then(function (r) {
                if (!r[0].ok) {
                    failTile('logins');
                    return;
                }
                var fail = r[1].ok ? Number(r[1].data.total) || 0 : 0;
                tileText('logins', (Number(r[0].data.total) || 0).toLocaleString('th-TH') + ' ครั้ง', fail ? 'ไม่สำเร็จ ' + fail + ' ครั้ง' : 'ไม่มีครั้งที่ไม่สำเร็จ');
            });
        }

        // ---------- ประกาศล่าสุด ----------
        var newsList = q('#dashNewsList');
        if (newsList) {
            var newsPath = Api.can('system.settings') ? '/api/admin/announcements?limit=3' : '/announcements';
            Api.get(newsPath).then(function (res) {
                var items = res.ok ? (res.data.announcements || []).slice() : [];
                items.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
                newsList.textContent = '';
                if (!items.length) {
                    newsList.appendChild(el('li', 'dash-list__empty', res.ok ? 'ยังไม่มีประกาศ' : 'โหลดประกาศไม่สำเร็จ'));
                    return;
                }
                items.slice(0, 3).forEach(function (a) {
                    var li = el('li');
                    li.appendChild(el('b', '', a.title));
                    var files = (a.attachments || []).length;
                    li.appendChild(el('span', '', ['ถึง' + (targetLabels[a.target_role] || 'ทุกคน'), thDate(a.created_at), files ? 'ไฟล์แนบ ' + files : null].filter(Boolean).join(' · ')));
                    newsList.appendChild(li);
                });
            });
        }

        // ---------- กิจกรรมล่าสุด ----------
        var logList = q('#dashLogList');
        if (logList) {
            Api.get('/audit-logs?limit=5').then(function (res) {
                var logs = res.ok ? (res.data.logs || []) : [];
                logList.textContent = '';
                if (!logs.length) {
                    logList.appendChild(el('li', 'dash-list__empty', res.ok ? 'ยังไม่มีกิจกรรม' : 'โหลดกิจกรรมไม่สำเร็จ'));
                    return;
                }
                logs.slice(0, 5).forEach(function (l) {
                    var li = el('li');
                    li.appendChild(el('span', 'dash-list__time', timeLabel(l.created_at)));
                    var text = el('span');
                    text.appendChild(el('b', '', l.actor_name || 'ระบบ'));
                    text.appendChild(document.createTextNode(' ' + String(l.reason || l.action || '').replace(/\s*\(FR-\d+\)\s*$/, '')));
                    li.appendChild(text);
                    logList.appendChild(li);
                });
            });
        }

        // ---------- การเข้าสู่ระบบ 24 ชั่วโมงล่าสุด ----------
        var loginBody = q('#dashLoginBody');
        if (loginBody) {
            var loginReasons = { invalid_password: 'รหัสผ่านไม่ถูกต้อง', user_not_found: 'ไม่พบบัญชีนี้', account_inactive: 'บัญชีถูกปิดใช้งาน', rate_limited: 'ลองผิดบ่อยเกินไป' };
            var loginRoles = { admin: 'ผู้ดูแลระบบ', academic_staff: 'เจ้าหน้าที่วิชาการ', teacher: 'อาจารย์ผู้สอน', student: 'นิสิต' };
            var LOGIN_PAGE = 200;
            var LOGIN_MAX = 1000;
            var loginCutoff = new Date(Date.now() - 864e5);
            var loginYesterday = new Date(loginCutoff.getFullYear(), loginCutoff.getMonth(), loginCutoff.getDate());
            var loginFrom = loginYesterday.getFullYear() + '-' + String(loginYesterday.getMonth() + 1).padStart(2, '0') + '-' + String(loginYesterday.getDate()).padStart(2, '0');

            var loginDate = function (v) {
                var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(v || ''));
                return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null;
            };

            var loginWhen = function (v) {
                var d = loginDate(v);
                if (!d) {
                    return '—';
                }
                var hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' น.';
                return d.toDateString() === new Date().toDateString() ? hm : 'เมื่อวาน ' + hm;
            };

            var loginInitial = function (name) {
                var s = String(name || '').replace(/^(นาย|นางสาว|นาง|อ\.|ดร\.|ผศ\.|รศ\.|ศ\.)+/, '').trim().replace(/^[เแโใไ]+/, '');
                return s ? s.charAt(0).toUpperCase() : '?';
            };

            var loginDevice = function (ua) {
                ua = String(ua || '');
                if (!ua) {
                    return '';
                }
                var os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
                var br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /curl/.test(ua) ? 'curl' : 'เบราว์เซอร์อื่น';
                return br + (os ? ' · ' + os : '');
            };

            var loginOk = function (l) {
                return !!l.is_success && l.is_success !== '0';
            };

            var fetchLogins = function (offset, acc) {
                return Api.get('/api/admin/login-logs?limit=' + LOGIN_PAGE + '&offset=' + offset + '&date_from=' + loginFrom).then(function (res) {
                    if (!res.ok) {
                        return acc.length ? { ok: true, logs: acc, partial: true } : res;
                    }
                    var got = res.data.logs || [];
                    var rows = acc.concat(got.filter(function (l) {
                        var d = loginDate(l.attempted_at);
                        return d && d >= loginCutoff;
                    }));
                    var last = got.length ? loginDate(got[got.length - 1].attempted_at) : null;
                    if (got.length === LOGIN_PAGE && last && last >= loginCutoff && offset + LOGIN_PAGE < LOGIN_MAX) {
                        return fetchLogins(offset + LOGIN_PAGE, rows);
                    }
                    return { ok: true, logs: rows, partial: got.length === LOGIN_PAGE && !!last && last >= loginCutoff };
                });
            };

            var loginItem = function (cls, avatar, title, sub, meta, time) {
                var li = el('li', 'dlg__row' + (cls ? ' ' + cls : ''));
                var av = el('span', 'dlg__avatar', avatar);
                av.setAttribute('aria-hidden', 'true');
                li.appendChild(av);
                var who = el('div', 'dlg__who');
                who.appendChild(title);
                who.appendChild(el('small', '', sub));
                li.appendChild(who);
                li.appendChild(el('span', 'dlg__meta', meta));
                li.appendChild(time);
                return li;
            };

            var loginTime = function (v) {
                var t = el('time', 'dlg__time', loginWhen(v));
                t.dateTime = String(v || '').replace(' ', 'T');
                return t;
            };

            var renderFails = function (fails) {
                var box = q('#dashLoginFailBox');
                var list = q('#dashLoginFails');
                list.textContent = '';
                box.hidden = !fails.length;
                q('#dashLoginFailN').textContent = fails.length ? '(' + fails.length.toLocaleString('th-TH') + ')' : '';
                fails.slice(0, 5).forEach(function (l) {
                    var title = el('b', '', l.display_name || l.identifier || 'ไม่ทราบบัญชี');
                    var sub = (loginReasons[l.failure_reason] || l.failure_reason || 'ไม่ทราบสาเหตุ') + (l.display_name ? ' · ' + (l.user_email || l.identifier || '') : '');
                    var meta = [loginDevice(l.user_agent), l.ip_address ? 'IP ' + l.ip_address : ''].filter(Boolean).join(' · ') || '—';
                    var li = loginItem('dlg__row--fail', '!', title, sub, meta, loginTime(l.attempted_at));
                    if (l.user_agent) {
                        li.querySelector('.dlg__meta').title = l.user_agent;
                    }
                    list.appendChild(li);
                });
                if (fails.length > 5) {
                    var more = el('li', 'dlg__more');
                    var a = el('a', '', 'ดูอีก ' + (fails.length - 5) + ' รายการในประวัติการเข้าสู่ระบบ ›');
                    a.href = q('#dashLogins .dash-card__more').href;
                    more.appendChild(a);
                    list.appendChild(more);
                }
            };

            var renderUsers = function (oks) {
                var list = q('#dashLoginUsers');
                list.textContent = '';
                var groups = {};
                var order = [];
                oks.forEach(function (l) {
                    var key = l.users_id ? 'u' + l.users_id : 'i' + l.identifier;
                    if (!groups[key]) {
                        groups[key] = { log: l, count: 0 };
                        order.push(key);
                    }
                    groups[key].count++;
                });
                if (!order.length) {
                    list.appendChild(el('li', 'dlg__empty', 'ยังไม่มีผู้ใช้เข้าสู่ระบบใน 24 ชั่วโมงล่าสุด'));
                    return 0;
                }
                order.slice(0, 5).forEach(function (key) {
                    var g = groups[key];
                    var l = g.log;
                    var name = l.display_name || l.identifier || '—';
                    var title = el('b', '');
                    title.appendChild(document.createTextNode(name));
                    var role = el('span', 'dlg__role', '');
                    role.hidden = true;
                    title.appendChild(role);
                    var meta = g.count.toLocaleString('th-TH') + ' ครั้ง' + (loginDevice(l.user_agent) ? ' · ' + loginDevice(l.user_agent) : '');
                    var li = loginItem('', loginInitial(name), title, l.user_email || l.identifier || '', meta, loginTime(l.attempted_at));
                    list.appendChild(li);
                    if (l.users_id && (l.user_email || l.identifier)) {
                        Api.get('/api/admin/users?limit=5&q=' + encodeURIComponent(l.user_email || l.identifier)).then(function (res) {
                            var u = (res.ok ? res.data.users || [] : []).filter(function (x) { return Number(x.id_users) === Number(l.users_id); })[0];
                            var names = u ? (u.roles || []).map(function (r) { return loginRoles[r.name] || r.name; }) : [];
                            if (names.length) {
                                role.textContent = names.join(', ');
                                role.hidden = false;
                            }
                        });
                    }
                });
                if (order.length > 5) {
                    list.appendChild(el('li', 'dlg__more dlg__more--muted', 'และผู้ใช้อีก ' + (order.length - 5) + ' คน'));
                }
                return order.length;
            };

            Promise.all([fetchLogins(0, []), Api.get('/api/admin/login-logs/summary?window_min=1440')]).then(function (r) {
                var res = r[0];
                var sum = r[1];
                loginBody.removeAttribute('aria-busy');
                var box = q('#dashLoginStatus');
                if (!res.ok) {
                    box.className = 'dlg__status dlg__status--neutral';
                    q('#dashLoginHead').textContent = 'โหลดข้อมูลการเข้าสู่ระบบไม่สำเร็จ';
                    q('#dashLoginStats').textContent = res.error && res.error.message ? res.error.message : '';
                    q('#dashLoginUsers').textContent = '';
                    return;
                }
                var logs = res.logs;
                var fails = logs.filter(function (l) { return !loginOk(l); });
                var oks = logs.filter(loginOk);
                renderFails(fails);
                var people = renderUsers(oks);

                var o = sum.ok ? sum.data.overview || {} : {};
                var total = sum.ok ? Number(o.total_attempts) || 0 : logs.length;
                var failN = sum.ok ? Number(o.failed_count) || 0 : fails.length;
                var flagged = sum.ok ? (sum.data.flagged_identifiers || []).concat(sum.data.flagged_ips || []) : [];
                var threshold = sum.ok ? Number(sum.data.failed_threshold) || 0 : 0;

                var state = !total ? 'neutral' : flagged.length ? 'danger' : failN ? 'warn' : 'ok';
                box.className = 'dlg__status dlg__status--' + state;
                var head = {
                    neutral: 'ยังไม่มีการเข้าสู่ระบบใน 24 ชั่วโมงล่าสุด',
                    ok: 'ปกติ · ไม่พบการเข้าสู่ระบบที่ผิดปกติ',
                    warn: 'มีการเข้าสู่ระบบไม่สำเร็จ ' + failN.toLocaleString('th-TH') + ' ครั้ง',
                    danger: 'พบการลองรหัสผ่านผิดซ้ำ ' + flagged.length + ' รายการ'
                }[state];
                q('#dashLoginHead').textContent = head;
                var parts = [];
                if (total) {
                    parts.push('ผู้ใช้ ' + people.toLocaleString('th-TH') + ' คน' + (res.partial ? '+' : ''));
                    parts.push('สำเร็จ ' + (total - failN).toLocaleString('th-TH') + ' ครั้ง');
                    parts.push('ไม่สำเร็จ ' + failN.toLocaleString('th-TH') + ' ครั้ง');
                }
                if (state === 'warn' && threshold) {
                    parts.push('ยังไม่มีบัญชีหรือ IP ที่ผิดถึง ' + threshold + ' ครั้ง');
                }
                if (state === 'danger') {
                    var f = flagged[0];
                    parts.unshift((f.identifier || 'IP ' + f.ip_address) + ' ผิด ' + f.failed_attempts + ' ครั้ง' + (flagged.length > 1 ? ' และอื่น ๆ' : ''));
                }
                q('#dashLoginStats').textContent = parts.join(' · ');
            });
        }

    }

    // ---------- รายวิชาที่สอนและเนื้อหาล่าสุด ----------
    var homeCourses = null;
    var homeContents = null;
    function bookSvg() {
        return '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2z"/><path d="M22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8z"/></svg>';
    }
    function fileSvg() {
        return '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>';
    }
    function playSvg() {
        return '<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
    }

    function initHome() {
        homeCourses = document.getElementById('homeCourses');
        homeContents = document.getElementById('homeContents');
        if (homeCourses && !homeCourses.dataset.filled && Api.can('course.view')) {
            loadTeaching();
        }
        var news = document.getElementById('homeNewsList');
        if (news) {
            loadNews(news);
        }
        var examList = document.getElementById('homeExamList');
        if (examList) {
            loadExams(examList);
        }
        if (document.getElementById('homeTodo') && !q('#adminTiles')) {
            loadTeacherHome();
        }
    }

    // ---------- อาจารย์: สิ่งที่ต้องทำและตัวเลขสรุป ----------
    function loadTeacherHome() {
        var todo = makeTodo(document.getElementById('homeTodo'), 2);
        var num = function (v) { return (Number(v) || 0).toLocaleString('th-TH'); };
        examsReq().then(function (res) {
            var out = [];
            var exams = res.ok ? res.data.exams || [] : [];
            var now = new Date();
            var limit = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
            var pub = 0;
            var draft = 0;
            var soon = 0;
            exams.forEach(function (e) {
                var open = sqlDate(e.open_at);
                var close = sqlDate(e.close_at);
                pub += e.status === 'published' ? 1 : 0;
                draft += e.status === 'draft' ? 1 : 0;
                if (e.status === 'published' && open && close && close > now && open <= limit) {
                    soon += 1;
                    if (open <= now) {
                        out.push({ rank: 1, tone: 'live', title: 'กำลังสอบ: ' + e.title, sub: whenText(open, close, now), action: 'คุมสอบ', href: '/exams?proctor=' + encodeURIComponent(e.id_exams), primary: true });
                    }
                }
                if (e.status === 'draft' && open && open > now && open <= limit) {
                    out.push({ rank: 3, tone: 'warn', title: 'ยังไม่เผยแพร่: ' + e.title, sub: 'กำหนดเปิดสอบ ' + whenText(open, close || open, now), action: 'เปิดดู', href: '/exams?exam=' + encodeURIComponent(e.id_exams) });
                }
            });
            setStat('thStExam', res.ok ? num(exams.length) + ' ชุด' : '—', res.ok ? 'เผยแพร่ ' + num(pub) + ' · ร่าง ' + num(draft) : 'โหลดไม่สำเร็จ');
            setStat('thStSoon', res.ok ? num(soon) + ' ชุด' : '—', soon ? 'นับรวมที่กำลังสอบอยู่' : 'ไม่มีกำหนดสอบ');
            todo.add(out);
        });
        Api.get('/me/grading-summary').then(function (res) {
            var rows = (res.ok ? res.data.exams || [] : []).filter(function (x) { return Number(x.pending_answers_count) > 0; });
            var total = rows.reduce(function (n, x) { return n + (Number(x.pending_answers_count) || 0); }, 0);
            setStat('thStGrade', num(total) + ' คำตอบ', rows.length ? 'ใน ' + num(rows.length) + ' ชุดสอบ' : 'ไม่มีงานค้าง');
            todo.add(rows.slice(0, 3).map(function (x) {
                var mine = Number(x.assigned_to_me_count) || 0;
                return { rank: 2, tone: 'info', title: 'ตรวจคำตอบ: ' + x.exam_title, sub: 'ค้าง ' + num(x.pending_answers_count) + ' คำตอบ' + (mine ? ' · มอบให้คุณ ' + num(mine) : ''), action: 'ตรวจ', href: '/exams?view=grading&exam=' + encodeURIComponent(x.id_exams) };
            }));
        });
    }

    // ---------- ข่าวประกาศ ----------
    function loadNews(list) {
        var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        Api.get('/announcements').then(function (res) {
            var items = res.ok ? (res.data.announcements || []).slice() : [];
            items.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
            list.textContent = '';
            if (!items.length) {
                list.appendChild(el('li', 'dash-list__empty', res.ok ? 'ยังไม่มีประกาศ' : 'โหลดประกาศไม่สำเร็จ'));
                return;
            }
            items.slice(0, 4).forEach(function (a) {
                var li = el('li');
                var link = el('a', '', a.title);
                link.href = Api.url('/?view=news');
                li.appendChild(el('b')).appendChild(link);
                var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(a.created_at || ''));
                if (m) {
                    li.appendChild(el('span', '', Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543)));
                }
                list.appendChild(li);
            });
        });
    }

    // ---------- การสอบวันนี้และที่ใกล้ถึง ----------
    function sqlDate(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(v || ''));
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    function whenText(open, close, now) {
        var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        function hm(d) {
            return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
        }
        function day(d) {
            if (d.toDateString() === now.toDateString()) {
                return 'วันนี้';
            }
            var tmr = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
            return d.toDateString() === tmr.toDateString() ? 'พรุ่งนี้' : d.getDate() + ' ' + months[d.getMonth()] + ' ' + (d.getFullYear() + 543);
        }
        var start = day(open) + ' ' + hm(open);
        return start + ' – ' + (close.toDateString() === open.toDateString() ? hm(close) : day(close) + ' ' + hm(close)) + ' น.';
    }

    function loadExams(list) {
        examsReq().then(function (res) {
            list.textContent = '';
            if (!res.ok) {
                list.appendChild(el('li', 'muted', 'โหลดชุดสอบไม่สำเร็จ'));
                return;
            }
            var now = new Date();
            var limit = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
            var rows = (res.data.exams || []).map(function (e) {
                return { e: e, open: sqlDate(e.open_at), close: sqlDate(e.close_at) };
            }).filter(function (x) {
                return x.e.status === 'published' && x.open && x.close && x.close > now && x.open <= limit;
            }).sort(function (a, b) { return a.open - b.open; });
            if (!rows.length) {
                list.appendChild(el('li', 'muted', 'ไม่มีการสอบที่เปิดอยู่หรือจะเปิดใน 7 วันข้างหน้า'));
                return;
            }
            rows.slice(0, 5).forEach(function (x) {
                var live = x.open <= now;
                var li = el('li', 'home-exam' + (live ? ' is-live' : ''));
                var text = el('div', 'home-exam__text');
                var title = el('a', 'home-exam__title', x.e.title);
                title.href = Api.url('/exams?exam=' + encodeURIComponent(x.e.id_exams));
                text.appendChild(title);
                text.appendChild(el('span', '', whenText(x.open, x.close, now) + ' · ' + x.e.duration_min + ' นาที · ' + x.e.total_questions + ' ข้อ'));
                li.appendChild(text);
                li.appendChild(el('span', 'badge ex-status--' + (live ? 'live' : 'published'), live ? 'กำลังสอบ' : 'ใกล้ถึง'));
                if (live) {
                    var go = el('a', 'btn btn--primary btn--sm', 'คุมสอบ');
                    go.href = Api.url('/exams?proctor=' + encodeURIComponent(x.e.id_exams));
                    li.appendChild(go);
                }
                list.appendChild(li);
            });
        });
    }

    function homeEmpty(box, title, hint) {
        var old = box.querySelector('.empty, ul');
        var ico = old && old.classList.contains('empty') ? old.querySelector('svg') : null;
        if (old) {
            old.remove();
        }
        var e = el('div', 'empty empty--sm');
        if (ico) {
            e.appendChild(ico);
        }
        e.appendChild(el('b', '', title));
        if (hint) {
            e.appendChild(el('span', '', hint));
        }
        box.appendChild(e);
    }

    function clearEmpty(box) {
        var old = box.querySelector('.empty');
        if (old) {
            old.remove();
        }
    }

    function loadTeaching() {
        Api.get('/me/teaching-sections').then(function (res) {
            var byOffering = {};
            var rows = [];
            (res.ok ? res.data.sections || [] : []).forEach(function (sec) {
                if (sec.offering_status !== 'open') {
                    return;
                }
                var row = byOffering[sec.id_course_offerings];
                if (!row) {
                    row = byOffering[sec.id_course_offerings] = {
                        o: { id_course_offerings: sec.id_course_offerings, courses_id: sec.id_courses, course_code: sec.course_code, course_name: sec.course_name },
                        sections: [],
                        current: sec.term_status === 'active'
                    };
                    rows.push(row);
                }
                row.sections.push(sec.section_no);
            });
            return rows;
        }).then(function (rows) {
            rows = (rows || []).filter(Boolean).sort(function (a, b) {
                return (b.current ? 1 : 0) - (a.current ? 1 : 0) || String(a.o.course_code).localeCompare(String(b.o.course_code));
            });
            var current = rows.filter(function (row) { return row.current; }).length;
            setStat('thStCourse', rows.length + ' วิชา', rows.length ? (current ? 'ภาคปัจจุบัน ' + current + ' วิชา' : 'ไม่มีวิชาในภาคปัจจุบัน') : 'ยังไม่มีรายวิชา');
            if (!rows.length) {
                homeEmpty(homeCourses, 'ยังไม่มีรายวิชาที่สอน', 'เมื่อเจ้าหน้าที่วิชาการเพิ่มคุณเป็นผู้สอนในกลุ่มเรียน รายวิชาจะแสดงที่นี่');
                if (homeContents && !homeContents.dataset.filled) {
                    homeEmpty(homeContents, 'ยังไม่มีเนื้อหาการเรียน', 'จะแสดงเมื่อเพิ่มเนื้อหาในรายวิชาที่สอน');
                }
                return;
            }
            clearEmpty(homeCourses);
            var now = rows.filter(function (row) { return row.current; });
            var tabs = now.length && now.length < rows.length ? [
                { label: 'ภาคเรียนปัจจุบัน', items: now },
                { label: 'ทั้งหมด', items: rows }
            ] : [{ label: 'ทั้งหมด', items: rows }];
            homeTabs(homeCourses, tabs, 'course-cards', courseCard, 6, 'รายวิชาที่สอน');
            if (homeContents && !homeContents.dataset.filled) {
                loadContents(rows);
            }
        });
    }

    function courseCard(row) {
        var li = el('li', 'course-card');
        var img = el('div', 'course-card__img');
        var icon = el('span', 'course-card__icon');
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = bookSvg().replace(/width="30" height="30"/, 'width="22" height="22"');
        img.appendChild(icon);
        img.appendChild(el('span', 'course-card__code', row.o.course_code));
        li.appendChild(img);
        var body = el('div', 'course-card__body');
        body.appendChild(el('b', 'course-card__name', row.o.course_name));
        var tags = el('div', 'course-card__tags');
        tags.appendChild(el('span', 'tag', 'กลุ่ม ' + row.sections.join(', ')));
        if (row.current) {
            tags.appendChild(el('span', 'tag tag--warm', 'ภาคเรียนปัจจุบัน'));
        }
        body.appendChild(tags);
        var a = el('a', 'course-card__link', 'เข้าสู่รายวิชา');
        var chev = el('span', 'chev');
        chev.setAttribute('aria-hidden', 'true');
        chev.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
        a.appendChild(chev);
        a.href = Api.url('/courses?offering=' + encodeURIComponent(row.o.id_course_offerings));
        body.appendChild(a);
        li.appendChild(body);
        return li;
    }

    function contentCard(c) {
        var isVideo = c.content_type === 'video';
        var li = el('li', 'content-card' + (isVideo ? ' content-card--video' : ''));
        var img = el('div', 'content-card__img');
        var icon = el('span', 'content-card__icon');
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = (isVideo ? playSvg() : fileSvg()).replace(/width="30" height="30"/, 'width="24" height="24"');
        img.appendChild(icon);
        li.appendChild(img);
        var body = el('div', 'content-card__body');
        body.appendChild(el('span', 'tag', types[c.content_type] || 'เนื้อหา'));
        body.appendChild(el('b', 'content-card__title', c.title));
        body.appendChild(el('span', 'muted', c.homeRow.o.course_code + ' ' + c.homeRow.o.course_name + (c.created_at ? ' · ' + timeLabel(c.created_at) : '')));
        var a = el('a', 'content-card__link', 'ดูเนื้อหา');
        var chev = el('span', 'chev');
        chev.setAttribute('aria-hidden', 'true');
        chev.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
        a.appendChild(chev);
        a.href = contentUrl(c);
        a.setAttribute('aria-label', 'ดูเนื้อหา ' + c.title);
        a.addEventListener('click', function (e) {
            if (e.ctrlKey || e.metaKey || e.shiftKey || !document.getElementById('hcModal')) {
                return;
            }
            e.preventDefault();
            openContent(c, a);
        });
        body.appendChild(a);
        li.appendChild(body);
        return li;
    }

    // ---------- ดูเนื้อหาในหน้าต่าง ----------
    var hcModal = null;

    function contentUrl(c) {
        return Api.url('/courses?offering=' + encodeURIComponent(c.homeRow.o.id_course_offerings) + '&content=' + encodeURIComponent(c.id_learning_contents) + '#contents');
    }

    function mediaUrl(u) {
        u = String(u || '').trim();
        if (/^\/uploads\//.test(u)) {
            return Api.url(u);
        }
        return /^https?:\/\//i.test(u) ? u : null;
    }

    function youtubeId(u) {
        var m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i.exec(String(u || ''));
        return m ? m[1] : null;
    }

    function openBtn(href, text, primary, download) {
        var a = el('a', 'btn ' + (primary ? 'btn--primary' : 'btn--secondary') + ' btn--sm', text);
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        if (download) {
            a.setAttribute('download', '');
        }
        return a;
    }

    function openContent(c, trigger) {
        var box = document.getElementById('hcModal');
        if (!hcModal) {
            hcModal = UI.modal(box);
            hcModal.onclose = function () { document.getElementById('hcBody').textContent = ''; };
        }
        document.getElementById('hcTitle').textContent = c.title;
        var sub = [types[c.content_type] || 'เนื้อหา', c.homeRow.o.course_code + ' ' + c.homeRow.o.course_name];
        if (c.status === 'draft') {
            sub.push('ฉบับร่าง (นิสิตยังไม่เห็น)');
        } else if (c.status === 'archived') {
            sub.push('เก็บถาวร');
        }
        if (c.updated_at || c.created_at) {
            sub.push('อัปเดต ' + timeLabel(c.updated_at || c.created_at));
        }
        document.getElementById('hcSub').textContent = sub.join(' · ');
        document.getElementById('hcGo').href = contentUrl(c);

        var body = document.getElementById('hcBody');
        body.textContent = '';
        if (c.description) {
            body.appendChild(el('p', 'hc-desc', c.description));
        }
        if (c.content_body) {
            body.appendChild(el('div', 'hc-article', c.content_body));
        }
        var url = mediaUrl(c.source_url);
        if (url) {
            var yt = youtubeId(c.source_url);
            var ext = (/\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(c.source_url) || [])[1];
            ext = ext ? ext.toLowerCase() : '';
            var local = /^\/uploads\//.test(c.source_url);
            if (yt) {
                var frame = el('iframe', 'hc-video');
                frame.src = 'https://www.youtube-nocookie.com/embed/' + yt;
                frame.title = c.title;
                frame.allow = 'accelerometer; encrypted-media; gyroscope; picture-in-picture';
                frame.allowFullscreen = true;
                body.appendChild(frame);
            } else if (/^(mp4|webm|mov)$/.test(ext)) {
                var v = el('video', 'hc-video');
                v.controls = true;
                v.preload = 'metadata';
                v.src = url;
                body.appendChild(v);
            } else if (/^(jpg|jpeg|png|webp|gif)$/.test(ext)) {
                var img = el('img', 'hc-img');
                img.src = url;
                img.alt = c.title;
                body.appendChild(img);
            } else if (ext === 'pdf' && local) {
                var pdf = el('iframe', 'hc-pdf');
                pdf.src = url;
                pdf.title = c.title;
                body.appendChild(pdf);
            }
            var acts = el('div', 'hc-acts');
            if (local) {
                acts.appendChild(openBtn(url, ext === 'pdf' ? 'เปิดไฟล์ PDF' : 'เปิดไฟล์', false));
                acts.appendChild(openBtn(url, 'ดาวน์โหลด', false, true));
            } else {
                acts.appendChild(openBtn(url, yt ? 'เปิดใน YouTube' : 'เปิดลิงก์', !yt));
            }
            body.appendChild(acts);
        }
        if (!body.children.length) {
            body.appendChild(el('p', 'muted', 'ยังไม่มีรายละเอียดเนื้อหา'));
        }
        hcModal.open(trigger, box.querySelector('.modal__close'));
    }

    // ---------- แท็บและดูทั้งหมดในการ์ด ----------
    function homeTabs(box, tabs, listClass, card, limit, label) {
        var bar = box.querySelector('.home-tabs');
        if (bar) {
            bar.remove();
        }
        var oldList = box.querySelector('ul.' + listClass);
        if (oldList) {
            oldList.remove();
        }
        var oldMore = box.querySelector('.home-showall');
        if (oldMore) {
            oldMore.remove();
        }
        var list = el('ul', listClass);
        var more = el('button', 'btn btn--secondary btn--sm home-showall');
        more.type = 'button';
        var pick = 0;
        var open = false;
        function draw() {
            var items = tabs[pick].items;
            list.textContent = '';
            (open ? items : items.slice(0, limit)).forEach(function (it) { list.appendChild(card(it)); });
            more.hidden = items.length <= limit;
            more.textContent = open ? 'แสดงน้อยลง' : 'ดูทั้งหมด ' + items.length + ' รายการ';
            more.setAttribute('aria-expanded', String(open));
            if (bar) {
                Array.prototype.forEach.call(bar.children, function (b, i) {
                    b.classList.toggle('is-on', i === pick);
                    b.setAttribute('aria-pressed', String(i === pick));
                });
            }
        }
        bar = null;
        if (tabs.length > 1) {
            bar = el('div', 'stu-tabs home-tabs');
            bar.setAttribute('role', 'group');
            bar.setAttribute('aria-label', 'กรอง' + label);
            tabs.forEach(function (t, i) {
                var b = el('button', 'stu-tab', t.label);
                b.type = 'button';
                b.appendChild(el('span', 'stu-tab__n', String(t.items.length)));
                b.addEventListener('click', function () {
                    pick = i;
                    open = false;
                    draw();
                });
                bar.appendChild(b);
            });
            box.appendChild(bar);
        }
        more.addEventListener('click', function () {
            open = !open;
            draw();
            if (!open) {
                box.scrollIntoView({ block: 'nearest' });
            }
        });
        box.appendChild(list);
        box.appendChild(more);
        draw();
    }

    function loadContents(rows) {
        var seen = {};
        var courses = rows.filter(function (row) {
            if (seen[row.o.courses_id]) {
                return false;
            }
            seen[row.o.courses_id] = true;
            return true;
        });
        Promise.all(courses.map(function (row) {
            return Api.get('/courses/' + encodeURIComponent(row.o.courses_id) + '/learning-contents').then(function (res) {
                return (res.ok ? res.data.learning_contents || [] : []).map(function (c) { c.homeRow = row; return c; });
            });
        })).then(function (lists) {
            var all = [].concat.apply([], lists).sort(function (a, b) {
                return String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || ''));
            });
            if (!all.length) {
                homeEmpty(homeContents, 'ยังไม่มีเนื้อหาการเรียน', 'เพิ่มเนื้อหาได้ที่แท็บเนื้อหาในหน้ารายวิชา');
                return;
            }
            clearEmpty(homeContents);
            var counts = {};
            all.forEach(function (c) { counts[c.content_type] = (counts[c.content_type] || 0) + 1; });
            var tabs = [{ label: 'ทั้งหมด', items: all }];
            Object.keys(types).forEach(function (k) {
                if (counts[k]) {
                    tabs.push({ label: types[k], items: all.filter(function (c) { return c.content_type === k; }) });
                }
            });
            homeTabs(homeContents, tabs.length > 2 ? tabs : tabs.slice(0, 1), 'content-cards', contentCard, 4, 'เนื้อหาการเรียน');
        });
    }
})();
