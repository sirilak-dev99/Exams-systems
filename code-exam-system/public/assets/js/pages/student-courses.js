(function () {
    'use strict';

    var list = document.getElementById('scList');
    if (!window.Stu || !list) {
        return;
    }
    var S = window.Stu;
    var el = S.el;

    // ---------- ข้อความ ----------
    var statusLabels = { enrolled: 'กำลังเรียน', completed: 'เรียนจบแล้ว', dropped: 'ถอนรายวิชา' };

    // ---------- สถานะ ----------
    var courses = [];
    var terms = [];
    var current = null;

    function termKey(c) {
        return c.academic_year + '/' + c.term_no;
    }

    // ---------- โหลดข้อมูล ----------
    function load() {
        S.loading(list, 3);
        S.load('/me/courses').then(function (r) {
            S.done(list);
            if (r.state === 'error') {
                S.failed(list, r.error, load);
                return;
            }
            courses = r.data.courses || [];
            if (!courses.length) {
                S.empty(list, {
                    icon: 'book',
                    title: 'ยังไม่มีรายวิชาที่ลงทะเบียน',
                    text: 'เมื่อคณะเพิ่มรายชื่อคุณในรายวิชา รายวิชาจะแสดงที่นี่'
                });
                return;
            }
            var seen = {};
            terms = [];
            courses.forEach(function (c) {
                var k = termKey(c);
                if (!seen[k]) {
                    seen[k] = { key: k, year: Number(c.academic_year), no: Number(c.term_no), active: c.term_status === 'active' };
                    terms.push(seen[k]);
                }
            });
            terms.sort(function (a, b) { return b.year - a.year || b.no - a.no; });
            current = (terms.filter(function (t) { return t.active; })[0] || terms[0]).key;
            renderTerms();
            render();
        });
    }

    // ---------- ภาคการศึกษา ----------
    function renderTerms() {
        var box = document.getElementById('scTerms');
        box.textContent = '';
        box.hidden = terms.length < 2;
        terms.forEach(function (t) {
            var b = el('button', 'stu-tab' + (t.key === current ? ' is-on' : ''), 'ภาค ' + t.no + '/' + t.year + (t.active ? ' (ปัจจุบัน)' : ''));
            b.type = 'button';
            b.dataset.term = t.key;
            b.setAttribute('aria-pressed', String(t.key === current));
            box.appendChild(b);
        });
    }

    document.getElementById('scTerms').addEventListener('click', function (e) {
        var b = e.target.closest('[data-term]');
        if (b) {
            current = b.dataset.term;
            renderTerms();
            render();
        }
    });

    // ---------- รายวิชา ----------
    function render() {
        var shown = courses.filter(function (c) { return termKey(c) === current; })
            .sort(function (a, b) { return String(a.course_code).localeCompare(String(b.course_code)); });
        var t = terms.filter(function (x) { return x.key === current; })[0];
        var by = function (st) { return courses.filter(function (c) { return c.enrollment_status === st; }).length; };
        document.getElementById('scKpiTerm').textContent = shown.filter(function (c) { return c.enrollment_status !== 'dropped'; }).length + ' วิชา';
        document.getElementById('scKpiTermLabel').textContent = 'รายวิชา · ภาค ' + (t ? t.no + '/' + t.year : '');
        document.getElementById('scKpiStudying').textContent = by('enrolled') + ' วิชา';
        document.getElementById('scKpiDone').textContent = by('completed') + ' วิชา';
        document.getElementById('scKpiTerms').textContent = terms.length + ' ภาค';
        list.textContent = '';
        shown.forEach(function (c) {
            var label = c.course_code + ' ' + c.course_name;
            var contentUrl = Api.url('/student/courses?course=' + encodeURIComponent(c.courses_id));
            var li = el('li', 'home-card scc-card' + (c.enrollment_status === 'dropped' ? ' is-dropped' : ''));
            var code = el('span', 'home-card__icon scc-card__code', c.course_code);
            code.setAttribute('aria-hidden', 'true');
            li.appendChild(code);
            var text = el('div', 'home-card__text');
            var chips = el('div', 'scc-card__chips');
            var st = c.enrollment_status || 'enrolled';
            chips.appendChild(el('span', 'home-chip home-chip--' + (st === 'enrolled' ? 'live' : st === 'completed' ? 'soon' : 'warn'), statusLabels[st] || st));
            chips.appendChild(el('span', 'home-chip scc-card__sec', 'กลุ่ม ' + (c.section_no || '—')));
            text.appendChild(chips);
            var title = el('a', 'home-card__title', label);
            title.href = contentUrl;
            text.appendChild(title);
            var names = (c.instructors || []).map(function (i) { return i.display_name; }).filter(Boolean);
            text.appendChild(el('span', 'home-card__sub', names.length ? 'ผู้สอน ' + names.join(', ') : 'ยังไม่ระบุอาจารย์ผู้สอน'));
            li.appendChild(text);
            var actions = el('div', 'scc-card__actions');
            var lc = el('a', 'btn btn--primary btn--sm', 'เนื้อหาบทเรียน');
            lc.href = contentUrl;
            lc.setAttribute('aria-label', 'เนื้อหาบทเรียนวิชา ' + label);
            actions.appendChild(lc);
            var a = el('a', 'btn btn--secondary btn--sm', 'ดูการสอบ');
            a.href = Api.url('/student/exams?course=' + encodeURIComponent(c.courses_id));
            a.setAttribute('aria-label', 'ดูการสอบของวิชา ' + label);
            actions.appendChild(a);
            li.appendChild(actions);
            list.appendChild(li);
        });
        if (!shown.length) {
            S.empty(list, { icon: 'book', title: 'ไม่มีรายวิชาในภาคนี้' });
        }
    }

    // ---------- เนื้อหาบทเรียน ----------
    var typeInfo = {
        text: { label: 'บทความ', icon: 'text' },
        file: { label: 'ไฟล์', icon: 'file' },
        video: { label: 'วิดีโอ', icon: 'play' },
        link: { label: 'ลิงก์', icon: 'link' },
        mixed: { label: 'หลายรูปแบบ', icon: 'book' }
    };
    var detail = { course: null, items: [], type: '', q: '' };

    function safeUrl(u) {
        if (!u) {
            return null;
        }
        if (/^\/uploads\//.test(u)) {
            return Api.url(u);
        }
        return /^https?:\/\//i.test(u) ? u : null;
    }

    function fileExt(u) {
        var m = /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(String(u || ''));
        return m ? m[1].toLowerCase() : '';
    }

    function youtubeId(u) {
        var m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i.exec(String(u || ''));
        return m ? m[1] : null;
    }

    function linkBtn(href, text, iconName, primary, download) {
        var a = el('a', 'btn ' + (primary ? 'btn--primary' : 'btn--secondary') + ' btn--sm slc__btn');
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        if (download) {
            a.setAttribute('download', '');
        }
        a.appendChild(S.icon(iconName, 18));
        a.appendChild(el('span', '', text));
        return a;
    }

    function media(box, c) {
        var url = safeUrl(c.source_url);
        if (!url) {
            return;
        }
        var ext = fileExt(c.source_url);
        var yt = youtubeId(c.source_url);
        var local = /^\/uploads\//.test(c.source_url);
        if (yt) {
            var frame = el('iframe', 'slc__video');
            frame.src = 'https://www.youtube-nocookie.com/embed/' + yt;
            frame.title = c.title;
            frame.loading = 'lazy';
            frame.allow = 'accelerometer; encrypted-media; gyroscope; picture-in-picture';
            frame.allowFullscreen = true;
            box.appendChild(frame);
        } else if (/^(mp4|webm|mov)$/.test(ext)) {
            var v = el('video', 'slc__video');
            v.controls = true;
            v.preload = 'metadata';
            v.src = url;
            box.appendChild(v);
        } else if (/^(jpg|jpeg|png|webp|gif)$/.test(ext)) {
            var img = el('img', 'slc__img');
            img.src = url;
            img.alt = c.title;
            img.loading = 'lazy';
            img.addEventListener('error', function () {
                var note = el('p', 'slc__missing');
                note.appendChild(S.icon('file', 18));
                note.appendChild(el('span', '', 'แสดงตัวอย่างรูปไม่ได้ ลองกดเปิดไฟล์ หรือแจ้งอาจารย์ผู้สอน'));
                img.replaceWith(note);
            });
            box.appendChild(img);
        }
        var acts = el('div', 'slc__acts');
        if (local) {
            acts.appendChild(linkBtn(url, ext === 'pdf' ? 'เปิดไฟล์ PDF' : 'เปิดไฟล์', 'eye', true));
            acts.appendChild(linkBtn(url, 'ดาวน์โหลด', 'download', false, true));
        } else {
            acts.appendChild(linkBtn(url, yt ? 'เปิดใน YouTube' : 'เปิดลิงก์', 'external', !yt));
        }
        box.appendChild(acts);
    }

    function itemCard(c) {
        var t = typeInfo[c.content_type] || { label: c.content_type, icon: 'book' };
        var card = el('details', 'slc__item slc__item--' + (typeInfo[c.content_type] ? c.content_type : 'mixed'));
        var sum = el('summary', 'slc__sum');
        var tile = el('span', 'slc__tile');
        tile.appendChild(S.icon(t.icon, 22));
        sum.appendChild(tile);
        var text = el('div', 'slc__sumtext');
        var title = el('b', 'slc__title', c.title);
        text.appendChild(title);
        var meta = el('span', 'slc__sub');
        meta.appendChild(el('span', 'slc__type slc__type--' + (typeInfo[c.content_type] ? c.content_type : 'mixed'), t.label));
        var when = c.updated_at || c.created_at;
        meta.appendChild(el('span', '', 'อัปเดต ' + S.dateText(when)));
        var atts = c.attachments || [];
        if (atts.length) {
            meta.appendChild(el('span', '', 'ไฟล์แนบ ' + atts.length));
        }
        var d = S.parseSql(when);
        if (d && Date.now() - d.getTime() < 7 * 864e5) {
            meta.appendChild(el('span', 'slc__new', 'ใหม่'));
        }
        text.appendChild(meta);
        if (c.description) {
            text.appendChild(el('span', 'slc__desc', c.description));
        }
        sum.appendChild(text);
        var chev = el('span', 'slc__chev');
        chev.appendChild(S.icon('arrow', 18));
        sum.appendChild(chev);
        card.appendChild(sum);

        var body = el('div', 'slc__body');
        if (c.content_body) {
            body.appendChild(el('div', 'slc__article', c.content_body));
        }
        media(body, c);
        if (atts.length) {
            var h = el('h3', 'slc__h', 'ไฟล์แนบ');
            body.appendChild(h);
            var ul = el('ul', 'slc__files');
            atts.forEach(function (f) {
                var href = safeUrl(f.file_url);
                var li = el('li');
                li.appendChild(S.icon('file', 18));
                if (href) {
                    var a = el('a', '', f.file_name || 'ไฟล์แนบ');
                    a.href = href;
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer';
                    li.appendChild(a);
                } else {
                    li.appendChild(el('span', '', f.file_name || 'ไฟล์แนบ'));
                }
                ul.appendChild(li);
            });
            body.appendChild(ul);
        }
        if (!body.children.length) {
            body.appendChild(el('p', 'muted', 'อาจารย์ยังไม่ได้ใส่รายละเอียดของเนื้อหานี้'));
        }
        card.appendChild(body);
        return card;
    }

    function renderTypes() {
        var box = document.getElementById('slcTypes');
        box.textContent = '';
        var counts = {};
        detail.items.forEach(function (c) { counts[c.content_type] = (counts[c.content_type] || 0) + 1; });
        var keys = [''].concat(Object.keys(counts));
        keys.forEach(function (k) {
            var on = detail.type === k;
            var b = el('button', 'stu-tab' + (on ? ' is-on' : ''), (k ? (typeInfo[k] ? typeInfo[k].label : k) : 'ทั้งหมด') + ' (' + (k ? counts[k] : detail.items.length) + ')');
            b.type = 'button';
            b.dataset.type = k;
            b.setAttribute('aria-pressed', String(on));
            box.appendChild(b);
        });
    }

    function setCount(text) {
        var n = document.getElementById('slcCount');
        n.textContent = text;
        n.hidden = false;
    }

    function renderStats() {
        var by = function (types) { return detail.items.filter(function (c) { return types.indexOf(c.content_type) !== -1; }).length; };
        var fresh = detail.items.filter(function (c) {
            var d = S.parseSql(c.updated_at || c.created_at);
            return d && Date.now() - d.getTime() < 7 * 864e5;
        }).length;
        var last = detail.items.map(function (c) { return S.parseSql(c.updated_at || c.created_at); }).filter(Boolean).sort(function (a, b) { return b - a; })[0];
        document.getElementById('slcStAll').textContent = detail.items.length + ' รายการ';
        document.getElementById('slcStAllSub').textContent = fresh ? 'ใหม่ใน 7 วัน ' + fresh + ' รายการ' : last ? 'อัปเดตล่าสุด ' + S.dateText(last) : 'ยังไม่มีเนื้อหา';
        var files = detail.items.reduce(function (n, c) { return n + (c.attachments || []).length; }, 0);
        document.getElementById('slcStDoc').textContent = by(['text', 'file', 'mixed']) + ' รายการ';
        document.getElementById('slcStDocSub').textContent = files ? 'ไฟล์แนบรวม ' + files + ' ไฟล์' : 'บทความและไฟล์ประกอบการเรียน';
        document.getElementById('slcStVideo').textContent = by(['video']) + ' รายการ';
        document.getElementById('slcStLink').textContent = by(['link']) + ' รายการ';
        document.getElementById('slcStats').hidden = false;
    }

    function renderItems() {
        var box = document.getElementById('slcList');
        var q = detail.q.toLowerCase();
        var shown = detail.items.filter(function (c) {
            return (!detail.type || c.content_type === detail.type)
                && (!q || (c.title + ' ' + (c.description || '')).toLowerCase().indexOf(q) !== -1);
        });
        box.textContent = '';
        setCount(shown.length === detail.items.length ? detail.items.length + ' รายการ' : 'แสดง ' + shown.length + ' จาก ' + detail.items.length);
        if (!shown.length) {
            S.empty(box, { icon: 'inbox', title: 'ไม่พบเนื้อหาที่ค้นหา', text: 'ลองเปลี่ยนคำค้นหรือประเภทเนื้อหา', small: true });
            return;
        }
        shown.forEach(function (c) { box.appendChild(itemCard(c)); });
    }

    function loadDetail(courseId) {
        document.getElementById('scMain').hidden = true;
        document.getElementById('scHero').hidden = true;
        document.getElementById('scDetail').hidden = false;
        document.getElementById('slcExams').href = Api.url('/student/exams?course=' + encodeURIComponent(courseId));
        var box = document.getElementById('slcList');
        S.loading(box, 3);
        Promise.all([
            S.load('/me/courses/' + encodeURIComponent(courseId) + '/learning-contents'),
            S.load('/me/courses')
        ]).then(function (r) {
            S.done(box);
            var res = r[0];
            var mine = r[1].state === 'ok' ? (r[1].data.courses || []).filter(function (c) { return String(c.courses_id) === String(courseId); })[0] : null;
            if (res.state === 'error') {
                S.failed(box, res.error, function () { loadDetail(courseId); });
                return;
            }
            if (res.state === 'unavailable') {
                document.getElementById('slcTitle').textContent = 'เปิดรายวิชานี้ไม่ได้';
                S.empty(box, { icon: 'lock', title: 'คุณไม่ได้ลงทะเบียนรายวิชานี้', text: 'เนื้อหาบทเรียนเปิดให้เฉพาะนิสิตในรายวิชา', link: { text: 'กลับไปรายวิชาของฉัน', href: '/student/courses' } });
                return;
            }
            var course = res.data.course || {};
            detail.items = res.data.learning_contents || [];
            document.title = (course.code || '') + ' เนื้อหาบทเรียน' + document.title.replace(/^[^·]*/, ' ');
            document.getElementById('slcCode').textContent = course.code || (mine && mine.course_code) || '';
            document.getElementById('slcTitle').textContent = course.name || (mine && mine.course_name) || 'เนื้อหาบทเรียน';
            var names = mine ? (mine.instructors || []).map(function (i) { return i.display_name; }).filter(Boolean) : [];
            document.getElementById('slcMeta').textContent = [
                mine && mine.section_no ? 'กลุ่มเรียน ' + mine.section_no : null,
                names.length ? 'ผู้สอน ' + names.join(', ') : null
            ].filter(Boolean).join(' · ');
            if (!detail.items.length) {
                S.empty(box, { icon: 'book', title: 'ยังไม่มีเนื้อหาบทเรียน', text: 'เมื่ออาจารย์เผยแพร่เอกสาร วิดีโอ หรือลิงก์ จะแสดงที่นี่' });
                return;
            }
            document.getElementById('slcBar').hidden = false;
            renderStats();
            renderTypes();
            renderItems();
        });
    }

    document.getElementById('slcTypes').addEventListener('click', function (e) {
        var b = e.target.closest('[data-type]');
        if (b) {
            detail.type = b.dataset.type;
            renderTypes();
            renderItems();
        }
    });
    document.getElementById('slcSearch').addEventListener('input', function (e) {
        detail.q = e.target.value.trim();
        renderItems();
    });

    var courseParam = new URLSearchParams(window.location.search).get('course');
    if (courseParam && /^\d+$/.test(courseParam)) {
        loadDetail(courseParam);
    } else {
        load();
    }
})();

