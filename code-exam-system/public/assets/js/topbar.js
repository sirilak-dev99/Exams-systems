(function () {
    'use strict';

    var input = document.getElementById('topSearchInput');
    var list = document.getElementById('topSearchList');
    if (!window.Api || !input || !list) {
        return;
    }

    // ---------- หน้าย่อยที่ไม่อยู่ในเมนู: [ชื่อ, path, สิทธิ์, คำค้นเพิ่ม] ----------
    var extras = [
        ['เพิ่มข้อสอบในคลัง', '/questions/create', 'question.manage', 'สร้างข้อสอบ เขียนข้อใหม่'],
        ['นำเข้าข้อสอบจากไฟล์', '/import/questions', 'question.manage', 'import excel'],
        ['สถานการณ์ข้อสอบ', '/questions?scenarios=1', 'question.manage', 'scenario โจทย์สถานการณ์'],
        ['สร้างชุดสอบ', '/exams/create', 'exam.manage', 'ชุดสอบใหม่'],
        ['รายวิชาที่สอน', '/courses/mine', 'course.view', 'วิชาของฉัน'],
        ['ภาคการศึกษา', '/academic-terms', 'program.manage', 'เทอม ปีการศึกษา'],
        ['กลุ่มวิชา', '/course-groups', 'program.manage', 'หมวดวิชา'],
        ['เปิดสอนและกลุ่มเรียน', '/course-offerings', 'course.manage', 'section ผู้สอน'],
        ['นำเข้ารายวิชา', '/import/courses', 'course.manage', 'import excel'],
        ['นำเข้ารายชื่อนิสิต', '/import/students', 'user.manage', 'import excel'],
        ['บทบาทและสิทธิ์', '/admin/roles', 'system.settings', 'role permission'],
        ['โปรไฟล์ของฉัน', '/?view=profile', '', 'บัญชี รหัสผ่าน']
    ];

    // ---------- รวมรายการ ----------
    var items = [];
    var seen = {};
    function add(label, href, keys) {
        var path = href.replace(Api.url(''), '') || '/';
        if (seen[path]) {
            return;
        }
        seen[path] = true;
        items.push({ label: label, href: href, text: (label + ' ' + (keys || '')).toLowerCase() });
    }
    document.querySelectorAll('#sideNav a.nav__link').forEach(function (a) {
        add(a.textContent.trim(), a.getAttribute('href'));
    });
    document.querySelectorAll('.profile__menu a.profile__item').forEach(function (a) {
        add(a.textContent.trim(), a.getAttribute('href'));
    });
    var student = Api.can('attempt.take') && !Api.can('exam.manage');
    extras.forEach(function (x) {
        if ((x[2] ? Api.can(x[2]) : !student) && !(student && x[1] === '/?view=profile')) {
            add(x[0], Api.url(x[1]), x[3]);
        }
    });

    // ---------- แสดงผล ----------
    var active = -1;
    var shown = [];

    function close() {
        list.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
        active = -1;
    }

    function mark(i) {
        active = i;
        Array.prototype.forEach.call(list.children, function (li, k) {
            li.setAttribute('aria-selected', k === i ? 'true' : 'false');
        });
        if (i >= 0 && list.children[i]) {
            input.setAttribute('aria-activedescendant', list.children[i].id);
            list.children[i].scrollIntoView({ block: 'nearest' });
        }
    }

    function render() {
        var q = input.value.trim().toLowerCase();
        list.textContent = '';
        if (!q) {
            close();
            return;
        }
        var words = q.split(/\s+/);
        shown = items.filter(function (it) {
            return words.every(function (w) { return it.text.indexOf(w) !== -1; });
        }).slice(0, 8);
        if (!shown.length) {
            var none = document.createElement('li');
            none.className = 'top-search__none';
            none.textContent = 'ไม่พบเมนูที่ตรงกับ "' + input.value.trim() + '"';
            list.appendChild(none);
        }
        shown.forEach(function (it, i) {
            var li = document.createElement('li');
            li.id = 'topSearchOpt' + i;
            li.setAttribute('role', 'option');
            var a = document.createElement('a');
            a.href = it.href;
            a.tabIndex = -1;
            a.textContent = it.label;
            li.appendChild(a);
            list.appendChild(li);
        });
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        mark(shown.length ? 0 : -1);
    }

    input.addEventListener('input', render);
    input.addEventListener('focus', render);
    input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (!shown.length) {
                return;
            }
            e.preventDefault();
            var n = shown.length;
            mark(((active < 0 ? -1 : active) + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
        } else if (e.key === 'Enter') {
            if (active >= 0 && shown[active]) {
                e.preventDefault();
                location.href = shown[active].href;
            }
        } else if (e.key === 'Escape') {
            if (!list.hidden) {
                e.preventDefault();
                close();
            } else {
                input.value = '';
            }
        }
    });
    document.addEventListener('click', function (e) {
        if (!e.target.closest('#topSearch')) {
            close();
        }
    });

    // ---------- แท็บหลักสูตรและรายวิชา: แถบเลื่อนจากแท็บเดิมไปแท็บใหม่ ----------
    var catTabs = document.querySelector('.cat-tabs');
    if (catTabs) {
        var tabLinks = Array.prototype.slice.call(catTabs.querySelectorAll('a'));
        var curTab = tabLinks.filter(function (x) { return x.getAttribute('aria-current') === 'page'; })[0];
        var curIdx = tabLinks.indexOf(curTab);
        var fromIdx = -1;
        try {
            fromIdx = parseInt(sessionStorage.getItem('catTabFrom') || '-1', 10);
            sessionStorage.removeItem('catTabFrom');
        } catch (err) {
            fromIdx = -1;
        }
        catTabs.addEventListener('click', function (e) {
            var link = e.target.closest('a');
            if (link && link !== curTab && curIdx >= 0) {
                try { sessionStorage.setItem('catTabFrom', String(curIdx)); } catch (err) { }
            }
        });
        if (curTab && curTab.parentNode.scrollWidth > curTab.parentNode.clientWidth) {
            catTabs.scrollLeft = curTab.offsetLeft - (catTabs.clientWidth - curTab.offsetWidth) / 2;
        }
        if (curTab) {
            var ink = document.createElement('span');
            ink.className = 'cv-tabs__ink is-instant';
            ink.setAttribute('aria-hidden', 'true');
            catTabs.insertBefore(ink, catTabs.firstChild);
            var place = function (link) {
                ink.style.width = link.offsetWidth + 'px';
                ink.style.transform = 'translateX(' + link.offsetLeft + 'px)';
            };
            var moved = fromIdx >= 0 && fromIdx !== curIdx && tabLinks[fromIdx];
            place(moved ? tabLinks[fromIdx] : curTab);
            void ink.offsetWidth;
            ink.classList.add('is-ready');
            requestAnimationFrame(function () {
                ink.classList.remove('is-instant');
                place(curTab);
            });
            var settle = function () {
                ink.classList.add('is-instant');
                place(curTab);
                requestAnimationFrame(function () { ink.classList.remove('is-instant'); });
            };
            window.addEventListener('resize', settle);
            if (document.fonts && document.fonts.ready) {
                document.fonts.ready.then(settle);
            }
            if (moved) {
                var dir = fromIdx < curIdx ? 'cv-enter-next' : 'cv-enter-prev';
                [catTabs.closest('.cat-tabbar'), catTabs.closest('.cat-card')].forEach(function (box) {
                    var node = box && box.nextElementSibling;
                    while (node) {
                        if (node.tagName !== 'SCRIPT' && !node.classList.contains('modal')) {
                            node.classList.add(dir);
                        }
                        node = node.nextElementSibling;
                    }
                });
                var hero = document.querySelector('.cat-hero, .at-now');
                if (hero) {
                    hero.classList.add('cat-fade');
                }
            }
        }
    }

    // ---------- กระดิ่ง: การแจ้งเตือนและงานรอตรวจ ----------
    var bell = document.getElementById('topBell');
    var canGrade = !!bell && bell.dataset.grading === '1';
    var bellNotes = null;
    var bellGrading = null;
    var BELL_POLL_MS = 90000;
    var BELL_STALE_MS = 30000;
    var bellLoading = false;
    var bellLoadedAt = 0;
    var bellPending = false;
    if (bell && window.Api) {
        loadBell();
        setInterval(function () {
            if (document.visibilityState === 'visible') {
                loadBell();
            }
        }, BELL_POLL_MS);
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible' && Date.now() - bellLoadedAt > BELL_STALE_MS) {
                loadBell();
            }
        });
        bell.addEventListener('toggle', function () {
            if (bell.open) {
                if (Date.now() - bellLoadedAt > BELL_STALE_MS) {
                    loadBell(true);
                }
            } else if (bellPending) {
                bellPending = false;
                drawBell();
            }
        });
    }

    function loadBell(force) {
        if (bellLoading) {
            return;
        }
        bellLoading = true;
        Promise.all([
            Api.get('/me/notifications?limit=8'),
            canGrade ? loadGrading() : Promise.resolve(null)
        ]).then(function (r) {
            bellLoading = false;
            bellLoadedAt = Date.now();
            var notes = r[0].ok ? r[0].data || {} : null;
            if (!notes && bellNotes) {
                return;
            }
            bellNotes = notes;
            bellGrading = r[1] || bellGrading;
            if (bell.open && !force) {
                bellPending = true;
                drawBadge();
                return;
            }
            drawBell();
        }, function () {
            bellLoading = false;
        });
    }

    function bellIcon(type) {
        var tpl = document.getElementById('topBellIcons');
        var src = tpl ? tpl.content.querySelector('[data-type="' + type + '"]') || tpl.content.querySelector('[data-type="default"]') : null;
        var i = document.createElement('i');
        i.className = 'top-bell__ico top-bell__ico--' + (src ? src.dataset.type : 'default');
        i.setAttribute('aria-hidden', 'true');
        if (src) {
            i.appendChild(src.firstElementChild.cloneNode(true));
        }
        return i;
    }

    function loadGrading() {
        var cacheKey = 'topBell:' + ((document.querySelector('meta[name="user-id"]') || {}).content || '');
        var cached = null;
        try {
            cached = JSON.parse(window.sessionStorage.getItem(cacheKey) || 'null');
        } catch (e) { cached = null; }
        if (cached && Date.now() - cached.at < 60000) {
            return Promise.resolve(cached.items);
        }
        return Api.get('/exams').then(function (res) {
            if (!res.ok) {
                return null;
            }
            var exams = (res.data.exams || []).filter(function (x) { return x.status !== 'draft'; });
            var items = [];
            var i = 0;
            function next() {
                var x = exams[i++];
                if (!x) {
                    return Promise.resolve();
                }
                return Api.get('/exams/' + encodeURIComponent(x.id_exams) + '/grading-assignments?grader_id=self').then(function (r) {
                    var latest = {};
                    (r.ok ? r.data.assignments || [] : []).forEach(function (ga) {
                        var k = ga.attempt_answer_id;
                        if (String(ga.exams_id) === String(x.id_exams) && ['assigned', 'in_progress', 'completed'].indexOf(ga.status) !== -1 && (!latest[k] || Number(ga.id_grading_assignments) > Number(latest[k].id_grading_assignments))) {
                            latest[k] = ga;
                        }
                    });
                    var n = Object.keys(latest).filter(function (k) {
                        var ga = latest[k];
                        return ga.status !== 'completed' && (ga.current_score === null || ga.current_score === undefined);
                    }).length;
                    if (n) {
                        items.push({ id: x.id_exams, title: x.title, n: n });
                    }
                }).then(next);
            }
            var pool = [];
            for (var k = 0; k < Math.min(4, exams.length); k++) {
                pool.push(next());
            }
            return Promise.all(pool).then(function () {
                items.sort(function (a, b) { return b.n - a.n; });
                try {
                    window.sessionStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), items: items }));
                } catch (e) { /* ไม่มีที่เก็บ */ }
                return items;
            });
        });
    }

    function noteHref(n) {
        var u = String(n.target_url || '');
        var m = /^\/exams\/(\d+)\/attempts\/\d+/.exec(u);
        if (m) {
            return '/exams?view=grading&exam=' + m[1];
        }
        m = /^\/exams\/(\d+)\/make-up-requests/.exec(u);
        if (m) {
            return '/exams?exam=' + m[1] + '#edMuPanel';
        }
        m = /^\/me\/results\/(\d+)/.exec(u);
        if (m) {
            return '/student/results?attempt=' + m[1];
        }
        m = /^\/me\/(results|exams|courses|make-up-requests)\b/.exec(u);
        if (m) {
            return '/student/' + (m[1] === 'make-up-requests' ? 'exams' : m[1]);
        }
        if (/^\/(?!api\/|me\/)[^\/]/.test(u) || u === '/') {
            return u;
        }
        return '';
    }

    function noteTime(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        if (!m) {
            return '';
        }
        var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        return +m[3] + ' ' + months[+m[2] - 1] + ' ' + m[4] + ':' + m[5] + ' น.';
    }

    function bellEmpty(title, text) {
        var e = document.createElement('div');
        e.className = 'empty empty--sm';
        var b = document.createElement('b');
        b.textContent = title;
        e.appendChild(b);
        if (text) {
            var s = document.createElement('span');
            s.textContent = text;
            e.appendChild(s);
        }
        return e;
    }

    function bellHead(text) {
        var h = document.createElement('div');
        h.className = 'top-bell__sec';
        h.textContent = text;
        return h;
    }

    function readNote(n) {
        if (n.is_read) {
            return Promise.resolve();
        }
        n.is_read = true;
        bellNotes.unread_count = Math.max(0, (Number(bellNotes.unread_count) || 0) - 1);
        return Api.post('/me/notifications/' + encodeURIComponent(n.id_notifications) + '/read', {}, { quiet: true });
    }

    function drawBadge() {
        var badge = document.getElementById('topBellN');
        var btn = document.getElementById('topBellBtn');
        var unread = bellNotes ? Number(bellNotes.unread_count) || 0 : 0;
        var grading = (bellGrading || []).reduce(function (s, x) { return s + x.n; }, 0);
        var total = unread + grading;
        badge.hidden = !total;
        badge.textContent = total > 99 ? '99+' : String(total);
        btn.setAttribute('aria-label', 'การแจ้งเตือน' + (unread ? ': ยังไม่อ่าน ' + unread + ' รายการ' : '') + (grading ? (unread ? ' · ' : ': ') + 'งานรอตรวจ ' + grading + ' คำตอบ' : ''));
    }

    function drawBell() {
        var body = document.getElementById('topBellBody');
        var base = (document.querySelector('meta[name="app-url"]') || {}).content || '';
        body.textContent = '';
        drawBadge();

        var notes = bellNotes ? bellNotes.notifications || [] : [];
        if (canGrade) {
            body.appendChild(bellHead('ความเคลื่อนไหวล่าสุด'));
        }
        if (!bellNotes) {
            body.appendChild(bellEmpty('โหลดการแจ้งเตือนไม่สำเร็จ', 'ลองรีเฟรชหน้าอีกครั้ง'));
        } else if (!notes.length) {
            body.appendChild(bellEmpty('ยังไม่มีการแจ้งเตือน', canGrade ? '' : 'เรื่องที่เกี่ยวกับการสอบของคุณจะขึ้นที่นี่'));
        } else {
            var nl = document.createElement('ul');
            nl.className = 'top-bell__list';
            notes.forEach(function (n) {
                var li = document.createElement('li');
                var href = noteHref(n);
                var a = document.createElement(href ? 'a' : 'button');
                a.className = 'top-bell__item top-bell__note' + (n.is_read ? '' : ' is-unread');
                if (href) {
                    a.href = base + href;
                } else {
                    a.type = 'button';
                }
                a.appendChild(bellIcon(n.type));
                var txt = document.createElement('div');
                txt.className = 'top-bell__txt';
                var t = document.createElement('b');
                t.textContent = n.title;
                txt.appendChild(t);
                if (n.message) {
                    var msg = document.createElement('small');
                    msg.textContent = n.message;
                    txt.appendChild(msg);
                }
                var when = document.createElement('time');
                when.textContent = noteTime(n.created_at);
                txt.appendChild(when);
                a.appendChild(txt);
                if (!n.is_read) {
                    var sr = document.createElement('span');
                    sr.className = 'sr-only';
                    sr.textContent = 'ยังไม่อ่าน';
                    a.appendChild(sr);
                }
                a.addEventListener('click', function (e) {
                    if (n.is_read) {
                        return;
                    }
                    e.preventDefault();
                    readNote(n).then(function () {
                        if (href) {
                            window.location.href = base + href;
                        } else {
                            drawBell();
                        }
                    });
                });
                li.appendChild(a);
                nl.appendChild(li);
            });
            body.appendChild(nl);
        }

        if (!canGrade) {
            return;
        }
        body.appendChild(bellHead('งานรอตรวจ'));
        var items = bellGrading;
        if (!items || !items.length) {
            body.appendChild(bellEmpty(items ? 'ไม่มีงานรอตรวจ' : 'โหลดงานรอตรวจไม่สำเร็จ', items ? '' : 'ลองรีเฟรชหน้าอีกครั้ง'));
        } else {
            var ul = document.createElement('ul');
            ul.className = 'top-bell__list';
            items.slice(0, 6).forEach(function (x) {
                var li = document.createElement('li');
                var a = document.createElement('a');
                a.className = 'top-bell__item';
                a.href = base + '/exams?view=grading&exam=' + encodeURIComponent(x.id);
                a.classList.add('top-bell__grade');
                a.appendChild(bellIcon('grading'));
                var gt = document.createElement('div');
                gt.className = 'top-bell__txt';
                var t = document.createElement('b');
                t.textContent = x.title;
                gt.appendChild(t);
                var m = document.createElement('span');
                m.textContent = 'รอตรวจ ' + x.n + ' คำตอบ';
                gt.appendChild(m);
                a.appendChild(gt);
                li.appendChild(a);
                ul.appendChild(li);
            });
            body.appendChild(ul);
        }
        var all = document.createElement('a');
        all.className = 'top-bell__all';
        all.href = base + '/exams?view=grading';
        all.textContent = 'ไปที่งานตรวจของฉัน';
        body.appendChild(all);
    }

    // ---------- ปิดกล่องแจ้งเตือนเมื่อคลิกข้างนอก ----------
    document.addEventListener('click', function (e) {
        document.querySelectorAll('details.top-bell[open]').forEach(function (d) {
            if (!d.contains(e.target)) {
                d.open = false;
            }
        });
    });
})();
