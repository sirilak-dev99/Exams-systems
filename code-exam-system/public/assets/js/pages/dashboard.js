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


    // ---------- การ์ดรายการบนหน้าหลัก ----------
    var icons = {
        live: 'M3 12h4l3-8 4 16 3-8h4',
        info: 'M9 12l2 2 4-4M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
        warn: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
        soon: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
        grade: 'M9 4h6v3H9zM8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2M9 14l2 2 4-4',
        redo: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
        file: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6',
        video: 'M10 8v8l6-4zM12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
        link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
        news: 'M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15 9a3 3 0 0 1 0 6M18 6a7 7 0 0 1 0 12'
    };

    function svg(name, size) {
        return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + icons[name] + '"/></svg>';
    }

    function homeCard(o) {
        var li = el('li', 'home-card' + (o.tone ? ' home-card--' + o.tone : ''));
        if (o.icon) {
            var ic = el('span', 'home-card__icon');
            ic.innerHTML = svg(o.icon, 22);
            li.appendChild(ic);
        }
        var text = el('div', 'home-card__text');
        if (o.chip) {
            var chip = el('span', 'home-chip home-chip--' + o.tone);
            chip.innerHTML = svg(o.tone, 14);
            chip.appendChild(document.createTextNode(o.chip));
            text.appendChild(chip);
        }
        var title = el(o.titleHref ? 'a' : 'b', 'home-card__title', o.title);
        if (o.titleHref) {
            title.href = o.titleHref;
        }
        text.appendChild(title);
        if (o.sub) {
            text.appendChild(el('span', 'home-card__sub', o.sub));
        }
        li.appendChild(text);
        if (o.action) {
            var go = el('a', 'btn btn--sm ' + (o.ghost ? 'btn--secondary' : 'btn--primary') + (o.block ? ' btn--block' : ''), o.action);
            go.href = o.href;
            li.appendChild(go);
        }
        return li;
    }

    function homeNone(list, title, sub) {
        var li = el('li', 'home-card home-card--none');
        var text = el('div', 'home-card__text');
        text.appendChild(el('b', 'home-card__title', title));
        if (sub) {
            text.appendChild(el('span', 'home-card__sub', sub));
        }
        li.appendChild(text);
        list.appendChild(li);
    }

    // ---------- สิ่งที่ต้องทำ ----------
    var todoIcon = { live: 'live', info: 'grade', warn: 'warn', soon: 'soon' };
    var chipText = { live: 'กำลังสอบ', info: 'รอการตรวจ', warn: 'ต้องดำเนินการ', soon: 'ใกล้ถึง' };

    function makeTodo(list, sources) {
        var items = [];
        var left = sources;
        function draw() {
            list.textContent = '';
            list.removeAttribute('aria-busy');
            if (!items.length) {
                homeNone(list, 'ไม่มีงานค้าง', 'เรื่องที่ต้องทำจะแสดงที่นี่เมื่อมี');
                return;
            }
            items.sort(function (a, b) { return a.rank - b.rank; }).forEach(function (it) {
                list.appendChild(homeCard({ tone: it.tone, icon: it.icon || todoIcon[it.tone], chip: it.chip || chipText[it.tone], title: it.title, sub: it.sub, action: it.action, href: Api.url(it.href), ghost: !it.primary }));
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

    if (q('#adminKpis')) {
        loadAdmin();
    }
    return;

    function loadAdmin() {
        var todoList = q('#homeTodo');
        var todo = todoList ? makeTodo(todoList, q('#dashLive') ? 2 : 1) : { add: function () {} };

        termReady.then(function () {
            var out = [];
            if (!activeTerm) {
                out.push({ rank: 1, tone: 'warn', chip: 'ภาคการศึกษา', title: 'ยังไม่ได้กำหนดภาคการศึกษาปัจจุบัน', sub: 'การเปิดสอนและการสอบต้องอ้างอิงภาคการศึกษาปัจจุบัน', action: 'กำหนดภาค', href: '/academic-terms', primary: true });
            } else {
                var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(activeTerm.end_date || ''));
                if (m) {
                    var end = new Date(+m[1], +m[2] - 1, +m[3]);
                    var now = new Date();
                    var days = Math.ceil((end - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
                    if (days >= 0 && days <= 30) {
                        out.push({ rank: 3, tone: 'soon', chip: 'ภาคการศึกษา', title: 'ภาค ' + activeTerm.term_no + '/' + activeTerm.academic_year + ' จะสิ้นสุดใน ' + days + ' วัน', sub: 'เตรียมเพิ่มภาคถัดไปและเปิดรายวิชา', action: 'จัดการภาค', href: '/academic-terms' });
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
                    found.push({ rank: 2, tone: 'warn', chip: 'ความปลอดภัย', title: 'เข้าระบบไม่สำเร็จ ' + num(sec.failed_logins_24h) + ' ครั้งใน 24 ชั่วโมง', sub: 'ตรวจว่ามีบัญชีใดถูกลองรหัสผ่านซ้ำหรือไม่', action: 'ตรวจสอบ', href: '/admin/settings?view=logins' });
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
                    homeNone(newsList, res.ok ? 'ยังไม่มีประกาศ' : 'โหลดประกาศไม่สำเร็จ');
                    return;
                }
                items.slice(0, 3).forEach(function (a) {
                    var files = (a.attachments || []).length;
                    newsList.appendChild(homeCard({ icon: 'news', title: a.title, sub: ['ถึง' + (targetLabels[a.target_role] || 'ทุกคน'), thDate(a.created_at), files ? 'ไฟล์แนบ ' + files : null].filter(Boolean).join(' · ') }));
                });
            });
        }

    }

    // ---------- หน้าหลักอาจารย์และนิสิต ----------
    function initHome() {
        var news = document.getElementById('homeNewsList');
        if (news) {
            loadNews(news);
        }
        if (document.getElementById('homeExamList')) {
            loadExams();
        }
        if (document.getElementById('homeTodo') && !q('#adminKpis')) {
            loadTeacherTodo();
        }
        var contents = document.getElementById('homeContentList');
        if (contents) {
            loadContents(contents);
        }
    }

    // ---------- เนื้อหาการเรียนในรายวิชาที่สอน ----------
    function loadContents(list) {
        Api.get('/me/teaching-sections').then(function (res) {
            var seen = {};
            var offers = [];
            (res.ok ? res.data.sections || [] : []).forEach(function (sec) {
                if (sec.offering_status !== 'open' || seen[sec.id_course_offerings]) {
                    return;
                }
                seen[sec.id_course_offerings] = true;
                offers.push({ id: sec.id_course_offerings, course: sec.id_courses, code: sec.course_code, name: sec.course_name });
            });
            if (!offers.length) {
                list.textContent = '';
                homeNone(list, res.ok ? 'ยังไม่มีรายวิชาที่สอน' : 'โหลดข้อมูลไม่สำเร็จ');
                return;
            }
            Promise.all(offers.slice(0, 6).map(function (o) {
                return Api.get('/courses/' + encodeURIComponent(o.course) + '/learning-contents').then(function (r) {
                    return (r.ok ? r.data.learning_contents || [] : []).map(function (c) { c.homeOffer = o; return c; });
                });
            })).then(function (lists) {
                var all = [].concat.apply([], lists).filter(function (c) { return c.status !== 'archived'; }).sort(function (a, b) {
                    return String(b.created_at).localeCompare(String(a.created_at));
                });
                list.textContent = '';
                if (!all.length) {
                    homeNone(list, 'ยังไม่มีเนื้อหาการเรียน', 'เพิ่มเนื้อหาได้ในหน้ารายวิชา');
                    return;
                }
                all.slice(0, 4).forEach(function (c) {
                    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(c.created_at || ''));
                    list.appendChild(homeCard({
                        icon: c.content_type === 'video' ? 'video' : c.content_type === 'link' ? 'link' : 'file',
                        title: c.title,
                        titleHref: Api.url('/courses?offering=' + encodeURIComponent(c.homeOffer.id) + '&content=' + encodeURIComponent(c.id_learning_contents) + '#contents'),
                        sub: [c.homeOffer.code + ' ' + c.homeOffer.name, m ? Number(m[3]) + ' ' + shortMonth(Number(m[2]) - 1) : '', c.status === 'draft' ? 'ฉบับร่าง' : ''].filter(Boolean).join(' · ')
                    }));
                });
            });
        });
    }

    function num(v) {
        return (Number(v) || 0).toLocaleString('th-TH');
    }

    function kpi(id, value) {
        var n = document.getElementById(id);
        if (n) {
            n.textContent = value;
        }
    }

    // ---------- วันเวลา ----------
    function shortMonth(i) {
        return ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'][i];
    }

    function sqlDate(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(v || ''));
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    function hm(d) {
        return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }

    function dayLabel(d, now) {
        if (d.toDateString() === now.toDateString()) {
            return 'วันนี้';
        }
        var tmr = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        return d.toDateString() === tmr.toDateString() ? 'พรุ่งนี้' : d.getDate() + ' ' + shortMonth(d.getMonth());
    }

    function endOfDay(d) {
        return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
    }

    // ---------- อาจารย์: สิ่งที่ต้องทำ ----------
    function loadTeacherTodo() {
        var todo = makeTodo(document.getElementById('homeTodo'), 3);
        examsReq().then(function (res) {
            var exams = res.ok ? res.data.exams || [] : [];
            var now = new Date();
            var limit = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
            var out = [];
            var drafts = 0;
            exams.forEach(function (e) {
                if (e.status !== 'draft') {
                    return;
                }
                drafts += 1;
                var open = sqlDate(e.open_at);
                if (open && open > now && open <= limit) {
                    out.push({ rank: 3, tone: 'warn', chip: 'ยังไม่เผยแพร่', title: e.title, sub: 'กำหนดเปิดสอบ ' + dayLabel(open, now) + ' ' + hm(open) + ' น.', action: 'เปิดดู', href: '/exams?exam=' + encodeURIComponent(e.id_exams) });
                }
            });
            kpi('kpiDraft', res.ok ? num(drafts) : '—');
            todo.add(out);
            loadMakeUps(exams, todo);
        });
        Api.get('/me/grading-summary').then(function (res) {
            var rows = (res.ok ? res.data.exams || [] : []).filter(function (x) { return Number(x.pending_answers_count) > 0; });
            var total = rows.reduce(function (n, x) { return n + (Number(x.pending_answers_count) || 0); }, 0);
            kpi('kpiGrade', res.ok ? num(total) : '—');
            var box = q('[data-kpi="grade"]');
            if (box) {
                box.classList.toggle('is-warn', total > 0);
            }
            todo.add(rows.slice(0, 3).map(function (x) {
                var mine = Number(x.assigned_to_me_count) || 0;
                return { rank: 2, tone: 'info', chip: 'รอการตรวจ', title: x.exam_title, sub: 'ค้าง ' + num(x.pending_answers_count) + ' คำตอบ' + (mine ? ' · มอบให้คุณ ' + num(mine) : ''), action: 'ตรวจ', href: '/exams?view=grading&exam=' + encodeURIComponent(x.id_exams), primary: true };
            }));
        });
    }

    function loadMakeUps(exams, todo) {
        var pick = exams.filter(function (e) {
            return e.status === 'published' || e.status === 'closed';
        }).sort(function (a, b) {
            return String(b.close_at).localeCompare(String(a.close_at));
        }).slice(0, 8);
        if (!pick.length) {
            todo.add([]);
            return;
        }
        Promise.all(pick.map(function (e) {
            return Api.get('/exams/' + encodeURIComponent(e.id_exams) + '/make-up-requests').then(function (r) {
                var n = r.ok ? (r.data.make_up_requests || []).filter(function (x) { return x.status === 'pending'; }).length : 0;
                return { e: e, n: n };
            });
        })).then(function (rows) {
            todo.add(rows.filter(function (r) { return r.n > 0; }).map(function (r) {
                return { rank: 1, tone: 'info', icon: 'redo', chip: 'คำร้องขอสอบใหม่', title: r.e.title, sub: 'รอพิจารณา ' + num(r.n) + ' คำร้อง', action: 'พิจารณา', href: '/exams?exam=' + encodeURIComponent(r.e.id_exams) + '#edMuPanel', primary: true };
            }));
        });
    }

    // ---------- การสอบแบบไทม์ไลน์ ----------
    function loadExams() {
        var list = document.getElementById('homeExamList');
        var tabs = document.getElementById('homeExamTabs');
        var buttons = Array.prototype.slice.call(tabs.querySelectorAll('[data-range]'));
        var pill = el('span', 'home-tabs__pill');
        pill.setAttribute('aria-hidden', 'true');
        tabs.insertBefore(pill, tabs.firstChild);
        var range = 'today';
        var rows = [];
        var now = new Date();
        var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        function movePill() {
            var on = tabs.querySelector('[aria-selected="true"]');
            pill.style.width = on.offsetWidth + 'px';
            pill.style.transform = 'translateX(' + (on.offsetLeft - 3) + 'px)';
        }

        function groupName(x) {
            return x.open <= now ? 'ตอนนี้' : dayLabel(x.open, now);
        }

        function draw(dir) {
            var eod = endOfDay(now);
            var items = rows.filter(function (x) { return range === 'week' || x.open <= eod; });
            var from = list.offsetHeight;
            list.textContent = '';
            list.classList.toggle('is-week', range === 'week');
            if (!items.length) {
                homeNone(list, range === 'today' ? 'วันนี้ไม่มีการสอบ' : 'ไม่มีการสอบใน 7 วันข้างหน้า', range === 'today' && rows.length ? 'มีกำหนดสอบในอีก 7 วัน ' + num(rows.length) + ' ชุด' : '');
            } else {
                var last = '';
                items.forEach(function (x) {
                    var g = groupName(x);
                    if (range === 'week' && g !== last) {
                        list.appendChild(el('li', 'home-tl-day' + (x.open <= now ? ' is-live' : ''), g));
                        last = g;
                    }
                    list.appendChild(timelineRow(x, now));
                });
            }
            if (!dir || calm) {
                return;
            }
            Array.prototype.forEach.call(list.children, function (li, i) {
                li.classList.add('is-enter', dir === 'next' ? 'is-from-right' : 'is-from-left');
                li.style.animationDelay = Math.min(i, 8) * 40 + 'ms';
            });
            var to = list.offsetHeight;
            list.style.height = from + 'px';
            list.offsetHeight;
            list.style.height = to + 'px';
            window.setTimeout(function () { list.style.height = ''; }, 320);
        }

        function pick(b, animate) {
            var old = buttons.indexOf(tabs.querySelector('[aria-selected="true"]'));
            var idx = buttons.indexOf(b);
            if (idx === old && animate) {
                return;
            }
            range = b.dataset.range;
            buttons.forEach(function (o) {
                o.setAttribute('aria-selected', String(o === b));
                o.tabIndex = o === b ? 0 : -1;
            });
            movePill();
            draw(animate ? (idx > old ? 'next' : 'prev') : '');
        }

        buttons.forEach(function (b, i) {
            b.addEventListener('click', function () { pick(b, true); });
            b.addEventListener('keydown', function (ev) {
                var step = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
                if (!step) {
                    return;
                }
                ev.preventDefault();
                var next = buttons[(i + step + buttons.length) % buttons.length];
                next.focus();
                pick(next, true);
            });
        });
        movePill();
        window.addEventListener('resize', movePill);
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(movePill);
        }
        window.requestAnimationFrame(function () { tabs.classList.add('is-ready'); });

        examsReq().then(function (res) {
            if (!res.ok) {
                list.textContent = '';
                homeNone(list, 'โหลดชุดสอบไม่สำเร็จ');
                kpi('kpiToday', '—');
                return;
            }
            var limit = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
            rows = (res.data.exams || []).map(function (e) {
                return { e: e, open: sqlDate(e.open_at), close: sqlDate(e.close_at) };
            }).filter(function (x) {
                return x.e.status === 'published' && x.open && x.close && x.close > now && x.open <= limit;
            }).sort(function (a, b) { return a.open - b.open; });
            var today = rows.filter(function (x) { return x.open <= endOfDay(now); }).length;
            kpi('kpiToday', num(today));
            if (!today && rows.length) {
                pick(buttons[1], false);
                return;
            }
            draw('');
        });
    }

    function timelineRow(x, now) {
        var live = x.open <= now;
        var li = el('li', 'home-tl' + (live ? ' is-live' : ''));
        var time = el('div', 'home-tl__time');
        time.appendChild(el('b', '', hm(x.open)));
        time.appendChild(el('span', '', dayLabel(x.open, now)));
        li.appendChild(time);
        var body = el('div', 'home-tl__body');
        var chip = el('span', 'home-chip home-chip--' + (live ? 'live' : 'soon'));
        chip.innerHTML = svg(live ? 'live' : 'soon', 14);
        chip.appendChild(document.createTextNode(live ? 'กำลังสอบ' : 'ใกล้ถึง'));
        body.appendChild(chip);
        var title = el('a', 'home-card__title', x.e.title);
        title.href = Api.url('/exams?exam=' + encodeURIComponent(x.e.id_exams));
        body.appendChild(title);
        var until = x.close.toDateString() === x.open.toDateString() ? hm(x.close) : dayLabel(x.close, now) + ' ' + hm(x.close);
        body.appendChild(el('span', 'home-card__sub', 'ถึง ' + until + ' น. · ' + x.e.duration_min + ' นาที · ' + x.e.total_questions + ' ข้อ'));
        li.appendChild(body);
        var go = el('a', 'btn btn--sm ' + (live ? 'btn--primary' : 'btn--secondary'), live ? 'คุมสอบ' : 'เปิดดู');
        go.href = Api.url(live ? '/exams?proctor=' + encodeURIComponent(x.e.id_exams) : '/exams?exam=' + encodeURIComponent(x.e.id_exams));
        li.appendChild(go);
        return li;
    }

    // ---------- ข่าวประกาศ ----------
    function loadNews(list) {
        Api.get('/announcements').then(function (res) {
            var items = res.ok ? (res.data.announcements || []).slice() : [];
            items.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
            list.textContent = '';
            if (!items.length) {
                homeNone(list, res.ok ? 'ยังไม่มีประกาศ' : 'โหลดประกาศไม่สำเร็จ');
                return;
            }
            var more = q('.home-news .home-more');
            var href = more ? more.href : Api.url('/?view=news');
            items.slice(0, 3).forEach(function (a) {
                var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(a.created_at || ''));
                var by = a.created_by_name || a.author_name || '';
                list.appendChild(homeCard({ icon: 'news', title: a.title, titleHref: href, sub: [by ? 'โดย ' + by : '', m ? Number(m[3]) + ' ' + shortMonth(Number(m[2]) - 1) + ' ' + (Number(m[1]) + 543) : ''].filter(Boolean).join(' · ') }));
            });
        });
    }
})();
