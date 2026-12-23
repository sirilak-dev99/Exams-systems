(function () {
    'use strict';

    var list = document.getElementById('srList');
    if (!window.Stu || !list) {
        return;
    }
    var S = window.Stu;
    var el = S.el;
    function $(id) {
        return document.getElementById(id);
    }

    // ---------- ข้อความ ----------
    var showLabels = {
        never: 'ชุดสอบนี้ไม่แสดงคะแนน',
        after_submit: 'แสดงผลทันทีหลังส่ง',
        after_close: 'แสดงผลหลังปิดการสอบ',
        after_announce: 'แสดงผลเมื่ออาจารย์ประกาศผล'
    };

    // ---------- รายการผลสอบ ----------
    function loadList() {
        S.loading(list, 3);
        Promise.all([S.load('/me/results'), S.load('/me/courses')]).then(function (all) {
            var r = all[0];
            var pass = {};
            (all[1].state === 'ok' ? all[1].data.courses || [] : []).forEach(function (c) {
                if (c.pass_percent !== null && c.pass_percent !== undefined && (pass[c.courses_id] === undefined || c.term_status === 'active')) {
                    pass[c.courses_id] = Number(c.pass_percent);
                }
            });
            S.done(list);
            if (r.state === 'error') {
                S.failed(list, r.error, loadList);
                return;
            }
            var results = (r.data.results || []).map(function (x) {
                if ((x.pass_percent === null || x.pass_percent === undefined) && pass[x.courses_id] !== undefined) {
                    x.pass_percent = pass[x.courses_id];
                }
                return x;
            });
            if (!results.length) {
                S.empty(list, {
                    icon: 'chart',
                    title: 'ยังไม่มีผลการสอบ',
                    text: 'เมื่อส่งข้อสอบแล้ว ผลจะแสดงที่นี่ตามเวลาที่อาจารย์กำหนด',
                    link: { href: '/student/exams', text: 'ไปที่การสอบของฉัน' }
                });
                return;
            }
            rows = results;
            renderStats();
            fillCourses();
            $('srFilter').hidden = false;
            renderTabs();
            renderList();
            focusAttempt();
        });
    }

    // ---------- เปิดจากการแจ้งเตือน ----------
    function focusAttempt() {
        var id = new URLSearchParams(window.location.search).get('attempt');
        var card = id && /^\d+$/.test(id) ? list.querySelector('[data-attempt="' + id + '"]') : null;
        if (!card) {
            return;
        }
        card.classList.add('is-flash');
        card.scrollIntoView({ block: 'center' });
    }

    // ---------- สรุปและตัวกรอง ----------
    var rows = [];
    var tab = 'all';
    var tabs = [['all', 'ทั้งหมด'], ['pass', 'ผ่านเกณฑ์'], ['fail', 'ยังไม่ผ่าน'], ['wait', 'รอผล']];

    function shownScore(x) {
        return !!(x.score_visible && x.total_score !== null && x.total_score !== undefined);
    }

    function pctOf(x) {
        return x.percent !== null && x.percent !== undefined ? Number(x.percent) : (Number(x.max_score) ? Number(x.total_score) / Number(x.max_score) * 100 : 0);
    }

    function stateOf(x) {
        if (!shownScore(x)) {
            return x.score_hidden ? 'hidden' : 'wait';
        }
        if (x.pass_percent === null || x.pass_percent === undefined) {
            return 'none';
        }
        return pctOf(x) >= Number(x.pass_percent) ? 'pass' : 'fail';
    }

    function renderStats() {
        var sent = {};
        rows.forEach(function (x) { sent[x.exams_id] = true; });
        var vis = rows.filter(shownScore);
        var st = { pass: 0, fail: 0, wait: 0, none: 0, hidden: 0 };
        rows.forEach(function (x) { st[stateOf(x)]++; });
        var pending = rows.filter(function (x) { return !shownScore(x) && x.score_pending; }).length;
        $('srCount').textContent = Object.keys(sent).length + ' ชุด';
        $('srCountSub').textContent = 'ส่งรวม ' + rows.length + ' ครั้ง';
        $('srAvg').textContent = vis.length ? S.num(vis.reduce(function (n, x) { return n + pctOf(x); }, 0) / vis.length) + '%' : '—';
        $('srAvgSub').textContent = vis.length ? 'จาก ' + vis.length + ' ครั้งที่ประกาศคะแนน' : 'ยังไม่มีคะแนนที่ประกาศ';
        $('srPass').textContent = st.pass + ' ครั้ง';
        $('srPassSub').textContent = st.fail ? 'ยังไม่ผ่าน ' + st.fail + ' ครั้ง' : st.pass ? 'ผ่านเกณฑ์ทุกครั้ง' : 'ยังไม่มีผลที่เทียบเกณฑ์';
        $('srWait').textContent = st.wait + ' ครั้ง';
        $('srWaitSub').textContent = !st.wait ? 'ไม่มีผลที่ต้องรอ' : pending ? 'รอตรวจข้อเขียน ' + pending + ' ครั้ง' : 'รออาจารย์ประกาศผล';
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-kpi]'), function (a) {
        a.addEventListener('click', function (e) {
            if (!rows.length) {
                return;
            }
            e.preventDefault();
            tab = a.dataset.kpi;
            renderTabs();
            renderList();
            $('srSec').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });

    function fillCourses() {
        var sel = $('srCourse');
        var seen = {};
        rows.forEach(function (x) {
            if (x.courses_id && !seen[x.courses_id]) {
                seen[x.courses_id] = true;
                var o = el('option', '', [x.course_code, x.course_name].filter(Boolean).join(' '));
                o.value = x.courses_id;
                sel.appendChild(o);
            }
        });
    }

    function filtered(ignoreTab) {
        var course = $('srCourse').value;
        var q = $('srSearch').value.trim().toLowerCase();
        return rows.filter(function (x) {
            var st = stateOf(x);
            return (!course || String(x.courses_id) === course)
                && (!q || [x.exam_title, x.course_code, x.course_name].join(' ').toLowerCase().indexOf(q) !== -1)
                && (ignoreTab || tab === 'all' || st === tab);
        });
    }

    function renderTabs() {
        var box = $('srTabs');
        var base = filtered(true);
        box.textContent = '';
        tabs.forEach(function (t) {
            var n = t[0] === 'all' ? base.length : base.filter(function (x) { return stateOf(x) === t[0]; }).length;
            var b = el('button', 'stu-tab' + (t[0] === tab ? ' is-on' : ''));
            b.type = 'button';
            b.dataset.tab = t[0];
            b.setAttribute('aria-pressed', String(t[0] === tab));
            b.appendChild(el('span', '', t[1]));
            b.appendChild(el('span', 'stu-tab__n', String(n)));
            box.appendChild(b);
        });
    }

    function renderList() {
        var shown = filtered(false);
        list.textContent = '';
        if (!shown.length) {
            S.empty(list, { small: true, icon: 'search', title: 'ไม่พบผลสอบที่ตรงกับตัวกรอง', text: 'ลองเปลี่ยนรายวิชา คำค้น หรือสถานะ' });
            return;
        }
        shown.forEach(function (x) { list.appendChild(resultCard(x)); });
    }

    $('srTabs').addEventListener('click', function (e) {
        var b = e.target.closest('[data-tab]');
        if (b) {
            tab = b.dataset.tab;
            renderTabs();
            renderList();
        }
    });
    $('srCourse').addEventListener('change', function () {
        renderTabs();
        renderList();
    });
    $('srSearch').addEventListener('input', function () {
        renderTabs();
        renderList();
    });

    function resultCard(x) {
        var st = stateOf(x);
        var card = el('li', 'home-card sr-card sr-card--' + st);
        card.dataset.attempt = x.id_attempts;
        var sent = S.parseSql(x.submitted_at);
        var date = el('span', 'se-card__date');
        date.setAttribute('aria-hidden', 'true');
        date.appendChild(el('b', '', sent ? String(sent.getDate()) : '—'));
        date.appendChild(el('span', '', sent ? S.dateText(x.submitted_at, { year: false }).replace(/^\d+\s*/, '') : ''));
        card.appendChild(date);
        var body = el('div', 'home-card__text');
        var top = el('div', 'se-card__chips');
        var stLabel = { pass: ['ผ่านเกณฑ์', 'live'], fail: ['ยังไม่ผ่านเกณฑ์', 'warn'], wait: ['รอผล', 'info'], hidden: ['ส่งแล้ว', 'info'], none: ['ประกาศคะแนนแล้ว', 'soon'] }[st];
        top.appendChild(el('span', 'home-chip home-chip--' + stLabel[1], stLabel[0]));
        if (x.kind) {
            top.appendChild(el('span', 'home-chip se-card__kind', S.kindLabels[x.kind] || x.kind));
        }
        if (Number(x.attempt_no) > 1) {
            top.appendChild(el('span', 'home-chip se-card__kind', 'ครั้งที่ ' + x.attempt_no));
        }
        body.appendChild(top);
        body.appendChild(el('h3', 'home-card__title', x.exam_title));
        body.appendChild(el('span', 'home-card__sub', [x.course_code, x.course_name].filter(Boolean).join(' ')));
        body.appendChild(el('span', 'home-card__sub', 'ส่งเมื่อ ' + S.dateText(x.submitted_at, { day: true, time: true })));
        card.appendChild(body);
        var score = el('div', 'stu-score');
        if (x.score_visible && x.total_score !== null && x.total_score !== undefined) {
            var pct = x.percent !== null && x.percent !== undefined ? Number(x.percent) : (Number(x.max_score) ? Number(x.total_score) / Number(x.max_score) * 100 : 0);
            var pass = x.pass_percent !== null && x.pass_percent !== undefined ? pct >= Number(x.pass_percent) : null;
            score.classList.add(pass === false ? 'is-fail' : 'is-pass');
            var ring = el('div', 'stu-score__ring');
            ring.style.setProperty('--p', Math.max(0, Math.min(100, pct)));
            ring.setAttribute('role', 'img');
            ring.setAttribute('aria-label', 'ได้ ' + S.num(pct) + ' เปอร์เซ็นต์');
            ring.appendChild(el('b', '', Math.round(pct) + '%'));
            score.appendChild(ring);
            var txt = el('div', 'stu-score__text');
            txt.appendChild(el('b', '', S.num(x.total_score) + ' / ' + S.num(x.max_score)));
            txt.appendChild(el('span', '', 'คะแนน'));
            score.appendChild(txt);
        } else {
            score.classList.add('is-wait');
            score.appendChild(S.icon(x.score_pending ? 'clip' : 'lock', 26));
            var w = el('div', 'stu-score__text');
            w.appendChild(el('b', '', x.score_pending ? 'รอตรวจข้อเขียน' : x.score_hidden ? 'ไม่แสดงคะแนน' : 'รอประกาศผล'));
            w.appendChild(el('span', '', x.score_pending
                ? (Number(x.pending_manual) ? 'เหลือ ' + x.pending_manual + ' ข้อ · ' : '') + 'คะแนนจะแสดงเมื่อตรวจครบ'
                : x.release_note || showLabels[x.show_answer] || ''));
            score.appendChild(w);
        }
        card.appendChild(score);

        return card;
    }

    // ---------- เริ่มต้น ----------
    loadList();
})();
