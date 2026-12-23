(function () {
    'use strict';

    var openBox = document.getElementById('shOpen');
    if (!window.Stu || !openBox) {
        return;
    }
    var S = window.Stu;
    var el = S.el;
    function $(id) {
        return document.getElementById(id);
    }

    // ---------- สรุป ----------
    function stat(id, value, sub) {
        $(id).textContent = value;
        $(id + 'Sub').textContent = sub;
    }

    // ---------- การสอบ ----------
    function loadExams() {
        S.loading(openBox, 1);
        S.loading($('shSoon'), 2);
        S.load('/me/exams').then(function (r) {
            S.done(openBox);
            S.done($('shSoon'));
            if (r.state === 'error') {
                S.failed(openBox, r.error, loadExams);
                $('shSoon').textContent = '';
                stat('shStOpen', '—', 'โหลดข้อมูลไม่สำเร็จ');
                stat('shStSoon', '—', 'โหลดข้อมูลไม่สำเร็จ');
                return;
            }
            var now = S.serverNow(r.data);
            var exams = (r.data.exams || []).map(function (x) {
                x._state = S.examState(x, now);
                return x;
            });
            var open = exams.filter(function (x) { return x._state === 'in_progress' || x._state === 'open'; });
            var soon = exams.filter(function (x) { return x._state === 'upcoming'; });
            renderOpen(open, now);
            renderSoon(soon, now);
            var doing = open.filter(function (x) { return x._state === 'in_progress'; }).length;
            var close = open.map(function (x) { return S.parseSql(x.close_at); }).filter(Boolean).sort(function (a, b) { return a - b; })[0];
            stat('shStOpen', open.length + ' ชุด', doing ? 'กำลังทำค้างอยู่ ' + doing + ' ชุด' : close ? 'ปิดเร็วสุดอีก ' + S.untilText(close - now) : 'ยังไม่มีชุดสอบที่เปิดให้ทำ');
            var next = soon.map(function (x) { return S.parseSql(x.open_at); }).filter(Boolean).sort(function (a, b) { return a - b; })[0];
            stat('shStSoon', soon.length + ' ชุด', next ? 'ครั้งถัดไป ' + S.dateText(next, { year: false }) + ' ' + S.hm(next) + ' น.' : 'ยังไม่มีกำหนดสอบ');
        });
    }

    function renderOpen(list, now) {
        openBox.textContent = '';
        if (!list.length) {
            S.empty(openBox, { small: true, icon: 'clip', title: 'ยังไม่มีชุดสอบที่เปิดให้ทำ', text: 'เมื่ออาจารย์เปิดสอบ ชุดสอบจะแสดงที่นี่' });
            return;
        }
        list.sort(function (a, b) { return (a._state === 'in_progress' ? -1 : 0) - (b._state === 'in_progress' ? -1 : 0) || (S.parseSql(a.close_at) || 0) - (S.parseSql(b.close_at) || 0); });
        list.forEach(function (x) {
            var card = el('article', 'stu-exam stu-exam--' + x._state + ' stu-exam--home');
            var body = el('div', 'stu-exam__body');
            var top = el('div', 'stu-exam__top');
            top.appendChild(el('span', 'stu-pill stu-pill--' + x._state, S.examLabels[x._state]));
            if (Number(x.require_exam_code) === 1) {
                top.appendChild(el('span', 'stu-pill stu-pill--flag', 'ใช้รหัสเข้าสอบ'));
            }
            body.appendChild(top);
            body.appendChild(el('h3', 'stu-exam__title', x.title));
            body.appendChild(el('p', 'stu-exam__course', [x.course_code, x.course_name].filter(Boolean).join(' ')));
            var close = S.parseSql(x.close_at);
            if (close) {
                body.appendChild(el('p', 'stu-exam__due', 'ปิดรับคำตอบ ' + S.hm(close) + ' น. · เหลืออีก ' + S.untilText(close - now)));
            }
            card.appendChild(body);
            var side = el('div', 'stu-exam__side');
            var a = el('a', 'btn btn--primary', x._state === 'in_progress' ? 'ทำข้อสอบต่อ' : 'เข้าสอบ');
            a.href = Api.url('/student/exams?exam=' + encodeURIComponent(x.id_exams));
            a.setAttribute('aria-label', a.textContent + ' ' + x.title);
            side.appendChild(a);
            card.appendChild(side);
            openBox.appendChild(card);
        });
    }

    function miniEmpty(box, text) {
        box.textContent = '';
        box.appendChild(el('li', 'stu-mini__empty', text));
    }

    function renderSoon(list, now) {
        var box = $('shSoon');
        box.textContent = '';
        if (!list.length) {
            miniEmpty(box, 'ยังไม่มีกำหนดสอบ');
            return;
        }
        list.sort(function (a, b) { return (S.parseSql(a.open_at) || 0) - (S.parseSql(b.open_at) || 0); }).slice(0, 4).forEach(function (x) {
            var d = S.parseSql(x.open_at);
            var li = el('li', 'stu-mini__row');
            var date = el('span', 'stu-mini__date');
            date.appendChild(el('b', '', d ? String(d.getDate()) : '—'));
            date.appendChild(el('span', '', d ? S.dateText(d, { year: false }).replace(/^\d+ /, '') : ''));
            li.appendChild(date);
            var t = el('div', 'stu-mini__text');
            t.appendChild(el('b', '', x.title));
            t.appendChild(el('span', '', (d ? S.hm(d) + ' น. · ' : '') + 'อีก ' + S.untilText(d - now)));
            li.appendChild(t);
            box.appendChild(li);
        });
    }

    // ---------- ผลสอบ ----------
    function loadResults() {
        var box = $('shResults');
        S.loading(box, 2);
        S.load('/me/results').then(function (r) {
            S.done(box);
            var list = r.state === 'ok' ? r.data.results || [] : [];
            box.textContent = '';
            if (r.state !== 'ok') {
                stat('shStDone', '—', 'โหลดข้อมูลไม่สำเร็จ');
            } else {
                var wait = list.filter(function (x) { return !x.score_hidden && !(x.score_visible && x.total_score !== null && x.total_score !== undefined); }).length;
                stat('shStDone', list.length + ' ครั้ง', !list.length ? 'ยังไม่มีผลสอบ' : wait ? 'รอผล ' + wait + ' ครั้ง' : 'ไม่มีผลที่ต้องรอ');
            }
            if (!list.length) {
                miniEmpty(box, 'ยังไม่มีผลสอบ');
                return;
            }
            list.slice(0, 3).forEach(function (x) {
                var li = el('li', 'stu-mini__row');
                var t = el('div', 'stu-mini__text');
                t.appendChild(el('b', '', x.exam_title));
                t.appendChild(el('span', '', [x.course_code, 'ส่ง ' + S.dateText(x.submitted_at, { year: false })].filter(Boolean).join(' · ')));
                li.appendChild(t);
                var visible = x.score_visible && x.total_score !== null && x.total_score !== undefined;
                li.appendChild(el('span', 'stu-mini__score' + (visible ? '' : ' is-wait'), visible ? S.num(x.total_score) + '/' + S.num(x.max_score) : x.score_pending ? 'รอตรวจข้อเขียน' : x.score_hidden ? 'ไม่แสดงคะแนน' : 'รอประกาศผล'));
                box.appendChild(li);
            });
        });
    }

    // ---------- รายวิชา ----------
    function loadCourses() {
        S.load('/me/courses').then(function (r) {
            if (r.state !== 'ok') {
                stat('shStCourse', '—', 'โหลดข้อมูลไม่สำเร็จ');
                return;
            }
            var n = (r.data.courses || []).length;
            stat('shStCourse', n + ' วิชา', n ? 'ดูเนื้อหาการเรียนได้ที่เมนูรายวิชา' : 'ยังไม่มีรายวิชาที่ลงทะเบียน');
        });
    }

    // ---------- ประกาศ ----------
    function loadNotice() {
        var box = $('homeNewsList');
        if (!box) {
            return;
        }
        S.load('/announcements').then(function (r) {
            var list = r.state === 'ok' ? (r.data.announcements || []).slice() : [];
            box.textContent = '';
            if (!list.length) {
                var none = document.createElement('li');
                none.className = 'home-card home-card--none';
                none.innerHTML = '<div class="home-card__text"><b class="home-card__title"></b></div>';
                none.querySelector('b').textContent = r.state === 'ok' ? 'ยังไม่มีประกาศ' : 'โหลดประกาศไม่สำเร็จ';
                box.appendChild(none);
                return;
            }
            list.sort(function (a, b) { return (S.parseSql(b.created_at) || 0) - (S.parseSql(a.created_at) || 0); });
            list.slice(0, 3).forEach(function (a) {
                var li = document.createElement('li');
                li.className = 'home-card';
                li.innerHTML = '<span class="home-card__icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15 9a3 3 0 0 1 0 6M18 6a7 7 0 0 1 0 12"/></svg></span><div class="home-card__text"><a class="home-card__title"></a><span class="home-card__sub"></span></div>';
                var link = li.querySelector('a');
                link.textContent = a.title;
                link.href = Api.url('/student/news#news-' + encodeURIComponent(a.id_announcements));
                li.querySelector('.home-card__sub').textContent = S.dateText(a.created_at, { day: true });
                box.appendChild(li);
            });
        });
    }

    loadExams();
    loadResults();
    loadNotice();
    loadCourses();
})();
