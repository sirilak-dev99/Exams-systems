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
                var hero = document.querySelector('.cs-tiles, .at-now');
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
        return Api.get('/me/grading-summary').then(function (res) {
            if (!res.ok) {
                return null;
            }
            return (res.data.exams || []).filter(function (x) {
                return Number(x.pending_answers_count) > 0;
            }).map(function (x) {
                return {
                    id: x.id_exams,
                    title: x.exam_title,
                    course: x.course_code,
                    n: Number(x.pending_answers_count) || 0,
                    mine: Number(x.assigned_to_me_count) || 0
                };
            });
        });
    }

    function noteHref(n) {
        var u = String(n.target_url || '');
        var m = /^\/exams\/(\d+)\/(attempts\/\d+|grading)\b/.exec(u);
        if (m) {
            return '/exams?view=grading&exam=' + m[1];
        }
        m = /^\/exams\/(\d+)\/proctor\b/.exec(u);
        if (m) {
            return '/exams?proctor=' + m[1];
        }
        if (/^\/announcements\b/.test(u)) {
            return Api.can('exam.manage') ? '/?view=news' : (Api.can('attempt.take') ? '/student/news' : '/admin/news');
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
        m = /^\/exams\/(\d+)\/grading\b/.exec(u);
        if (m) {
            return '/exams?view=grading&exam=' + m[1];
        }
        m = /^\/exams\/(\d+)\/proctor\b/.exec(u);
        if (m) {
            return '/exams?exam=' + m[1];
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
        var grading = canGrade && bellGrading ? bellGrading.length : 0;
        var total = unread + grading;
        var readAll = document.getElementById('topBellReadAll');
        if (readAll) {
            readAll.hidden = !unread;
        }
        badge.hidden = !total;
        badge.textContent = total > 99 ? '99+' : String(total);
        var fresh = document.getElementById('topBellNew');
        if (fresh) {
            fresh.hidden = !unread;
            fresh.textContent = 'ใหม่ ' + unread;
        }
        btn.setAttribute('aria-label', 'การแจ้งเตือน' + (unread ? ': ยังไม่อ่าน ' + unread + ' รายการ' : '') + (grading ? (unread ? ' · ' : ': ') + 'งานรอตรวจ ' + grading + ' ชุดสอบ' : ''));
    }

    // ---------- หน้าต่างอ่านแจ้งเตือน ----------
    var noteModal = null;

    function openNote(n, trigger) {
        if (!noteModal) {
            var box = document.createElement('div');
            box.className = 'modal note-modal';
            box.id = 'noteModal';
            box.setAttribute('role', 'dialog');
            box.setAttribute('aria-modal', 'true');
            box.setAttribute('aria-labelledby', 'noteModalTitle');
            box.innerHTML = '<div class="modal__box note-modal__box">'
                + '<div class="modal__head"><span class="note-modal__ico" id="noteModalIco"></span><div class="grow"><h2 id="noteModalTitle"></h2><p class="muted" id="noteModalTime"></p></div>'
                + '<button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button></div>'
                + '<p class="note-modal__msg" id="noteModalMsg"></p>'
                + '<div class="modal__foot"><button class="btn btn--primary" type="button" data-modal-close>ปิด</button></div>'
                + '</div>';
            document.body.appendChild(box);
            noteModal = UI.modal(box);
        }
        var ico = document.getElementById('noteModalIco');
        ico.textContent = '';
        ico.appendChild(bellIcon(n.type));
        document.getElementById('noteModalTitle').textContent = n.title || 'การแจ้งเตือน';
        document.getElementById('noteModalTime').textContent = noteTime(n.created_at);
        var msg = document.getElementById('noteModalMsg');
        msg.textContent = n.message || '';
        msg.hidden = !n.message;
        bell.open = false;
        noteModal.open(document.getElementById('topBellBtn'));
    }

    function drawBell() {
        var body = document.getElementById('topBellBody');
        var base = (document.querySelector('meta[name="app-url"]') || {}).content || '';
        body.textContent = '';
        drawBadge();

        var notes = bellNotes ? bellNotes.notifications || [] : [];
        var tasks = canGrade && bellGrading ? bellGrading : [];
        if (!bellNotes && !tasks.length) {
            body.appendChild(bellEmpty('โหลดการแจ้งเตือนไม่สำเร็จ', 'ลองรีเฟรชหน้าอีกครั้ง'));
            return;
        }
        if (!notes.length && !tasks.length) {
            var empty = bellEmpty('ยังไม่มีการแจ้งเตือน', 'เรื่องที่เกี่ยวกับการสอบของคุณจะขึ้นที่นี่');
            empty.insertBefore(bellIcon('default'), empty.firstChild);
            body.appendChild(empty);
            return;
        }
        var nl = document.createElement('ul');
        nl.className = 'top-bell__list';
        tasks.forEach(function (x) {
            var li = document.createElement('li');
            var a = document.createElement('a');
            a.className = 'top-bell__item top-bell__note top-bell__task';
            a.href = base + '/exams?view=grading&exam=' + encodeURIComponent(x.id);
            a.appendChild(bellIcon('grading'));
            var gt = document.createElement('div');
            gt.className = 'top-bell__txt';
            var t = document.createElement('b');
            t.textContent = 'รอตรวจ ' + x.n + ' คำตอบ';
            gt.appendChild(t);
            var m = document.createElement('small');
            m.textContent = (x.course ? x.course + ' · ' : '') + x.title + (x.mine && x.mine < x.n ? ' (มอบหมายให้คุณ ' + x.mine + ')' : '');
            gt.appendChild(m);
            var tag = document.createElement('span');
            tag.className = 'top-bell__tag';
            tag.textContent = 'งานค้าง · หายเมื่อตรวจครบ';
            gt.appendChild(tag);
            a.appendChild(gt);
            var go = document.createElement('span');
            go.className = 'top-bell__go';
            go.setAttribute('aria-hidden', 'true');
            go.textContent = '›';
            a.appendChild(go);
            li.appendChild(a);
            nl.appendChild(li);
        });
        notes.forEach(function (n) {
            var li = document.createElement('li');
            var href = noteHref(n);
            var a = document.createElement(href ? 'a' : 'button');
            a.className = 'top-bell__item top-bell__note' + (n.is_read ? '' : ' is-unread');
            if (href) {
                a.href = base + href;
            } else {
                a.type = 'button';
                a.setAttribute('aria-haspopup', 'dialog');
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
            var sr = document.createElement('span');
            sr.className = 'sr-only';
            sr.textContent = n.is_read ? '' : 'ยังไม่อ่าน';
            a.appendChild(sr);
            a.addEventListener('click', function (e) {
                var wasUnread = !n.is_read;
                var done = readNote(n);
                if (wasUnread) {
                    a.classList.remove('is-unread');
                    sr.textContent = '';
                    drawBadge();
                }
                if (!href) {
                    openNote(n, a);
                    return;
                }
                if (!wasUnread || e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) {
                    return;
                }
                e.preventDefault();
                var go = function () { window.location.href = base + href; };
                var timer = setTimeout(go, 600);
                done.then(function () {
                    clearTimeout(timer);
                    go();
                }, function () {
                    clearTimeout(timer);
                    go();
                });
            });
            li.appendChild(a);
            nl.appendChild(li);
        });
        body.appendChild(nl);
        if (canGrade) {
            var all = document.createElement('a');
            all.className = 'top-bell__all';
            all.href = base + '/exams?view=grading';
            all.textContent = 'ไปที่งานตรวจของฉัน';
            body.appendChild(all);
        }
    }

    // ---------- รูปโปรไฟล์ ----------
    var avatarKey = 'avatar:' + ((document.querySelector('meta[name="user-id"]') || {}).content || '');

    function paintAvatar(url) {
        document.querySelectorAll('.user__avatar, [data-my-avatar]').forEach(function (box) {
            var img = box.querySelector('img.avatar-img');
            if (!url) {
                if (img) {
                    img.remove();
                }
                box.classList.remove('has-img');
                return;
            }
            if (!img) {
                img = document.createElement('img');
                img.className = 'avatar-img';
                img.alt = '';
                img.decoding = 'async';
                img.addEventListener('error', function () {
                    img.remove();
                    box.classList.remove('has-img');
                });
                box.appendChild(img);
            }
            img.src = Api.url(url);
            box.classList.add('has-img');
        });
    }

    function loadAvatar() {
        var cached = null;
        try {
            cached = JSON.parse(window.sessionStorage.getItem(avatarKey) || 'null');
        } catch (e) { cached = null; }
        if (cached && Date.now() - cached.at < 600000) {
            paintAvatar(cached.url);
            return;
        }
        Api.get('/me/profile').then(function (res) {
            if (!res.ok) {
                return;
            }
            var url = res.data.user && res.data.user.avatar_url || '';
            try {
                window.sessionStorage.setItem(avatarKey, JSON.stringify({ at: Date.now(), url: url }));
            } catch (e) { /* ไม่มีที่เก็บ */ }
            paintAvatar(url);
        });
    }

    if (window.Api && document.querySelector('.user__avatar')) {
        loadAvatar();
        document.addEventListener('avatar:changed', function (e) {
            var url = e.detail && e.detail.url || '';
            try {
                window.sessionStorage.setItem(avatarKey, JSON.stringify({ at: Date.now(), url: url }));
            } catch (err) { /* ไม่มีที่เก็บ */ }
            paintAvatar(url);
        });
    }

    // ---------- อ่านทั้งหมด ----------
    var readAllBtn = document.getElementById('topBellReadAll');
    if (readAllBtn && window.Api) {
        readAllBtn.addEventListener('click', function () {
            if (!bellNotes || readAllBtn.disabled) {
                return;
            }
            readAllBtn.disabled = true;
            Api.post('/me/notifications/read-all', {}, { quiet: true }).then(function (res) {
                readAllBtn.disabled = false;
                if (!res.ok) {
                    UI.toast('ทำเครื่องหมายว่าอ่านแล้วไม่สำเร็จ', 'danger');
                    return;
                }
                (bellNotes.notifications || []).forEach(function (n) { n.is_read = true; });
                bellNotes.unread_count = 0;
                drawBell();
                document.getElementById('topBellBtn').focus();
            });
        });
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
