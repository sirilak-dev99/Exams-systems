(function () {
    'use strict';

    if (!window.Api) {
        return;
    }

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
        // ---------- ตัวเลขสรุป ----------
        var targetLabels = { all: 'ทุกคน', student: 'นิสิต', teacher: 'อาจารย์', admin: 'ผู้ดูแลระบบ' };
        var methodLabels = { password: 'รหัสผ่าน', google: 'Google', sso: 'SSO' };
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
                    return;
                }
                var o = res.data || {};
                var sm = o.summary || {};
                var ex = sm.exams || {};
                var sec = o.security || {};
                var live = o.live_exams || [];
                var num = function (v) { return (Number(v) || 0).toLocaleString('th-TH'); };
                q('#dlActive').textContent = num(sec.active_attempts_now) + ' คน';
                q('#dlOpen').textContent = num(live.length) + ' ชุด';
                q('#dlExams').textContent = num((+ex.draft || 0) + (+ex.published || 0) + (+ex.closed || 0) + (+ex.archived || 0));
                q('#dlExamsSub').textContent = 'เผยแพร่ ' + num(ex.published) + ' · ปิดแล้ว ' + num(ex.closed) + ' · ร่าง ' + num(ex.draft);
                q('#dlFailed').textContent = num(sec.failed_logins_24h) + ' ครั้ง';
                q('#dlFailed').classList.toggle('is-warn', Number(sec.failed_logins_24h) > 0);

                var list = q('#dlList');
                list.textContent = '';
                if (!live.length) {
                    list.appendChild(el('li', 'muted', 'ไม่มีชุดสอบที่เปิดอยู่ตอนนี้'));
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
                    li.appendChild(bar);
                    li.appendChild(el('small', 'dash-live__count', 'ส่งแล้ว ' + num(done) + ' / ' + num(all) + ' คน'));
                    list.appendChild(li);
                });

                var evLabels = { extend_time: 'ขยายเวลา', pause: 'หยุดการสอบชั่วคราว', resume: 'ให้สอบต่อ', force_exit: 'บังคับออกจากการสอบ', close_early: 'ปิดการสอบก่อนเวลา' };
                var evs = q('#dlEvents');
                evs.textContent = '';
                var events = (o.recent_control_events || []).slice(0, 5);
                if (!events.length) {
                    evs.appendChild(el('li', 'muted', 'ยังไม่มีการขยายเวลาหรือควบคุมการสอบ'));
                }
                events.forEach(function (e) {
                    var li = el('li');
                    var what = (evLabels[e.event_type] || e.event_type) + (e.minutes ? ' ' + e.minutes + ' นาที' : '');
                    li.appendChild(el('b', '', what + ' · ' + e.exam_title));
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
                tileText('users', count(all, 200), 'ใช้งานอยู่ ' + Math.max(0, all - off).toLocaleString('th-TH') + ' · ระงับ ' + off.toLocaleString('th-TH'));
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
                tileText('instructors', (n('teacher') + n('instructor')).toLocaleString('th-TH'), 'เจ้าหน้าที่วิชาการ ' + n('academic_staff') + ' คน');
                tileText('students', n('student').toLocaleString('th-TH'), 'กำลังโหลด…');
                Api.get('/api/admin/students?status=studying&limit=200').then(function (s) {
                    tileText('students', n('student').toLocaleString('th-TH'), s.ok ? 'กำลังศึกษา ' + count((s.data.students || []).length, 200) + ' คน' : '');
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
                tileText('programs', list.length.toLocaleString('th-TH'), 'ใช้งานอยู่ ' + active + ' หลักสูตร');
            });
        }

        if (has('courses') || has('offerings')) {
            Promise.all([Api.get('/courses'), termReady]).then(function (r) {
                var total = r[0].ok ? (r[0].data.courses || []).length : null;
                if (total === null) {
                    failTile('courses');
                }
                if (!activeTerm) {
                    tileText('courses', total === null ? '—' : total.toLocaleString('th-TH'), 'ยังไม่ได้ตั้งภาคการศึกษาปัจจุบัน');
                    tileText('offerings', '—', 'ยังไม่ได้ตั้งภาคการศึกษาปัจจุบัน');
                    return;
                }
                Api.get('/course-offerings?academic_terms_id=' + encodeURIComponent(activeTerm.id_academic_terms)).then(function (res) {
                    var offers = res.ok ? res.data.course_offerings || [] : [];
                    var ids = {};
                    offers.forEach(function (o) { ids[o.courses_id] = true; });
                    if (total !== null) {
                        tileText('courses', total.toLocaleString('th-TH'), 'เปิดสอนภาคนี้ ' + Object.keys(ids).length + ' วิชา');
                    }
                    tileText('offerings', offers.length.toLocaleString('th-TH'), 'ภาคการศึกษา ' + activeTerm.term_no + '/' + activeTerm.academic_year);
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
                tileText('logins', (Number(r[0].data.total) || 0).toLocaleString('th-TH'), fail ? 'ไม่สำเร็จ ' + fail + ' ครั้ง' : 'ไม่มีการเข้าสู่ระบบที่ล้มเหลว');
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

        // ---------- การเข้าสู่ระบบล่าสุด ----------
        var loginRows = q('#dashLoginRows');
        if (loginRows) {
            Api.get('/api/admin/login-logs?limit=6').then(function (res) {
                var logs = res.ok ? res.data.logs || [] : [];
                loginRows.textContent = '';
                if (!logs.length) {
                    var tr0 = el('tr');
                    var td0 = el('td', 'muted', res.ok ? 'ยังไม่มีประวัติการเข้าสู่ระบบ' : 'โหลดข้อมูลไม่สำเร็จ');
                    td0.colSpan = 5;
                    tr0.appendChild(td0);
                    loginRows.appendChild(tr0);
                    return;
                }
                logs.forEach(function (l) {
                    var tr = el('tr');
                    tr.appendChild(el('td', 'nowrap', timeLabel(l.attempted_at) + (/^\d{2}:\d{2}/.test(timeLabel(l.attempted_at)) ? ' น.' : '')));
                    var who = el('td');
                    who.appendChild(el('b', 'block', l.display_name || l.identifier || '—'));
                    who.appendChild(el('small', 'muted', l.user_email || l.identifier || ''));
                    tr.appendChild(who);
                    tr.appendChild(el('td', '', methodLabels[l.login_method] || l.login_method || '—'));
                    var st = el('td');
                    st.appendChild(el('span', 'badge ' + (l.is_success ? 'badge--active' : 'badge--closed'), l.is_success ? 'สำเร็จ' : 'ไม่สำเร็จ'));
                    if (!l.is_success && l.failure_reason) {
                        st.appendChild(el('small', 'muted block', l.failure_reason));
                    }
                    tr.appendChild(st);
                    tr.appendChild(el('td', 'code nowrap', l.ip_address || '—'));
                    loginRows.appendChild(tr);
                });
                q('#dashLoginSum').textContent = 'ทั้งหมด ' + (Number(res.data.total) || logs.length).toLocaleString('th-TH') + ' ครั้ง';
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
        var box = document.getElementById('homeAnnounce');
        if (box && !box.dataset.filled) {
            loadAnnounce(box);
        }
        var examList = document.getElementById('homeExamList');
        if (examList) {
            loadExams(examList);
        }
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
        Api.get('/exams').then(function (res) {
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

    // ---------- ประกาศสำคัญ ----------
    function loadAnnounce(box) {
        Api.get('/announcements').then(function (res) {
            var items = res.ok ? (res.data.announcements || []).slice() : [];
            items.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
            var a = items[0];
            var body = box.querySelector('.announce__body');
            if (!a || !body) {
                return;
            }
            body.textContent = '';
            var link = document.createElement('a');
            link.href = Api.url('/?view=news');
            var title = document.createElement('b');
            title.textContent = a.title;
            link.appendChild(title);
            body.appendChild(link);
            var text = String(a.content || '').replace(/\s+/g, ' ').trim();
            if (text) {
                var span = document.createElement('span');
                span.textContent = text.length > 140 ? text.slice(0, 140) + '…' : text;
                body.appendChild(span);
            }
            var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(a.created_at || ''));
            if (m) {
                var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
                var date = document.createElement('span');
                date.className = 'announce__date';
                date.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/></svg>';
                date.appendChild(document.createTextNode(Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543)));
                box.appendChild(date);
            }
        });
    }

    function homeEmpty(box, title, hint) {
        var old = box.querySelector('.empty, ul');
        if (old) {
            old.remove();
        }
        var e = el('div', 'empty empty--sm');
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
        var me = homeCourses.dataset.user;
        Promise.all([Api.get('/course-offerings'), Api.get('/academic-terms')]).then(function (r) {
            var offerings = (r[0].ok ? r[0].data.course_offerings || [] : []).filter(function (o) { return o.status === 'open'; });
            var terms = r[1].ok ? r[1].data.academic_terms || [] : [];
            var current = terms.filter(function (t) { return t.status === 'active'; })[0];
            return Promise.all(offerings.map(function (o) {
                return Api.get('/course-offerings/' + encodeURIComponent(o.id_course_offerings) + '/sections').then(function (sr) {
                    var secs = sr.ok ? sr.data.sections || [] : [];
                    return Promise.all(secs.map(function (sec) {
                        return Api.get('/sections/' + encodeURIComponent(sec.id_sections) + '/staff').then(function (st) {
                            var staff = st.ok ? st.data.staff || [] : [];
                            return staff.some(function (p) { return String(p.user_id) === me; }) ? sec.section_no : null;
                        });
                    })).then(function (nos) {
                        nos = nos.filter(Boolean);
                        return nos.length ? { o: o, sections: nos, current: !!current && String(current.id_academic_terms) === String(o.academic_terms_id) } : null;
                    });
                });
            }));
        }).then(function (rows) {
            rows = (rows || []).filter(Boolean).sort(function (a, b) {
                return (b.current ? 1 : 0) - (a.current ? 1 : 0) || String(a.o.course_code).localeCompare(String(b.o.course_code));
            });
            if (!rows.length) {
                homeEmpty(homeCourses, 'ยังไม่มีข้อมูลรายวิชาที่สอน', 'จะแสดงเมื่อมีการกำหนดผู้สอนในกลุ่มเรียน');
                if (homeContents && !homeContents.dataset.filled) {
                    homeEmpty(homeContents, 'ยังไม่มีเนื้อหาการเรียน', 'จะแสดงเมื่อเพิ่มเนื้อหาในรายวิชาที่สอน');
                }
                return;
            }
            clearEmpty(homeCourses);
            var ul = el('ul', 'course-cards');
            rows.slice(0, 3).forEach(function (row) {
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
                ul.appendChild(li);
            });
            homeCourses.appendChild(ul);
            if (homeContents && !homeContents.dataset.filled) {
                loadContents(rows);
            }
        });
    }

    function loadContents(rows) {
        var types = { text: 'ข้อความ', file: 'ไฟล์', video: 'วิดีโอ', link: 'ลิงก์', mixed: 'หลายรูปแบบ' };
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
            var ul = el('ul', 'content-cards');
            all.slice(0, 2).forEach(function (c) {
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
                a.href = Api.url('/courses?offering=' + encodeURIComponent(c.homeRow.o.id_course_offerings) + '#contents');
                body.appendChild(a);
                li.appendChild(body);
                ul.appendChild(li);
            });
            homeContents.appendChild(ul);
        });
    }
})();
