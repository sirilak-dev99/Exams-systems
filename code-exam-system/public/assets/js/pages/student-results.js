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
    var typeLabels = { multiple_choice: 'ปรนัย', true_false: 'ถูก / ผิด', short_answer: 'เติมคำตอบสั้น', matching: 'จับคู่', essay: 'อัตนัย' };
    var showLabels = {
        never: 'ชุดสอบนี้ไม่แสดงคะแนนและเฉลย',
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
            var visible = results.filter(function (x) { return x.score_visible && x.percent !== null && x.percent !== undefined; });
            $('srStats').hidden = false;
            var sent = {};
            results.forEach(function (x) { sent[x.exams_id] = true; });
            $('srCount').textContent = Object.keys(sent).length;
            $('srAvg').textContent = visible.length
                ? S.num(visible.reduce(function (s, x) { return s + Number(x.percent); }, 0) / visible.length) + '%'
                : '—';
            list.textContent = '';
            results.forEach(function (x) { list.appendChild(resultCard(x)); });
        });
    }

    function resultCard(x) {
        var card = el('article', 'stu-result');
        var body = el('div', 'stu-result__body');
        var top = el('div', 'stu-exam__top');
        if (x.kind) {
            top.appendChild(el('span', 'stu-pill', S.kindLabels[x.kind] || x.kind));
        }
        if (Number(x.attempt_no) > 1) {
            top.appendChild(el('span', 'stu-pill', 'ครั้งที่ ' + x.attempt_no));
        }
        body.appendChild(top);
        body.appendChild(el('h3', 'stu-exam__title', x.exam_title));
        body.appendChild(el('p', 'stu-exam__course', [x.course_code, x.course_name].filter(Boolean).join(' ')));
        body.appendChild(el('p', 'stu-result__when', 'ส่งเมื่อ ' + S.dateText(x.submitted_at, { day: true, time: true })));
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
            if (pass !== null) {
                txt.appendChild(el('span', 'stu-pill stu-pill--' + (pass ? 'done' : 'missed'), pass ? 'ผ่านเกณฑ์' : 'ยังไม่ผ่านเกณฑ์'));
            }
            score.appendChild(txt);
        } else {
            score.classList.add('is-wait');
            score.appendChild(S.icon(x.score_pending ? 'clip' : 'lock', 26));
            var w = el('div', 'stu-score__text');
            w.appendChild(el('b', '', x.score_pending ? 'รอตรวจข้อเขียน' : x.show_answer === 'never' ? 'ไม่แสดงคะแนน' : 'รอประกาศผล'));
            w.appendChild(el('span', '', x.score_pending
                ? (Number(x.pending_manual) ? 'เหลือ ' + x.pending_manual + ' ข้อ · ' : '') + 'คะแนนจะแสดงเมื่อตรวจครบ'
                : x.release_note || showLabels[x.show_answer] || ''));
            score.appendChild(w);
        }
        card.appendChild(score);

        var side = el('div', 'stu-exam__side');
        if (x.answers_visible) {
            var a = el('a', 'btn btn--secondary', 'ดูรายข้อ');
            a.href = Api.url('/student/results?attempt=' + encodeURIComponent(x.id_attempts));
            a.setAttribute('aria-label', 'ดูผลรายข้อ ' + x.exam_title);
            side.appendChild(a);
        } else {
            side.appendChild(el('span', 'stu-exam__note', x.show_answer === 'never' ? 'ไม่มีเฉลยรายข้อ' : 'เฉลยยังไม่เปิด'));
        }
        card.appendChild(side);
        return card;
    }

    // ---------- ผลรายข้อ ----------
    function loadDetail(id) {
        $('srMain').hidden = true;
        $('srHero').hidden = true;
        $('srDetail').hidden = false;
        var box = $('srItems');
        S.loading(box, 3);
        S.load('/me/results/' + encodeURIComponent(id)).then(function (r) {
            S.done(box);
            if (r.state === 'error') {
                S.failed(box, r.error, function () { loadDetail(id); });
                return;
            }
            if (r.state === 'unavailable' || !r.data.items) {
                S.empty(box, { icon: 'lock', title: 'ยังดูผลรายข้อของการสอบนี้ไม่ได้', text: 'เฉลยรายข้อจะเปิดตามเวลาที่อาจารย์กำหนด' });
                return;
            }
            renderHead(r.data.result || {});
            box.textContent = '';
            r.data.items.forEach(function (it, i) { box.appendChild(itemCard(it, i)); });
        });
    }

    function renderHead(x) {
        var head = $('srDetailHead');
        head.textContent = '';
        var t = el('div', 'grow');
        t.appendChild(el('span', 'stu-eyebrow', [x.course_code, x.course_name].filter(Boolean).join(' ')));
        var h = el('h2', '', x.exam_title || 'ผลรายข้อ');
        h.id = 'srDetailTitle';
        t.appendChild(h);
        t.appendChild(el('p', 'muted', 'ส่งเมื่อ ' + S.dateText(x.submitted_at, { day: true, time: true })));
        head.appendChild(t);
        if (x.score_pending) {
            var p = el('div', 'stu-detail__score');
            p.appendChild(el('b', '', 'รอตรวจ'));
            p.appendChild(el('span', '', 'ข้อเขียน ' + x.pending_manual + ' ข้อ'));
            head.appendChild(p);
        } else if (x.total_score !== null && x.total_score !== undefined) {
            var s = el('div', 'stu-detail__score');
            s.appendChild(el('b', '', S.num(x.total_score) + ' / ' + S.num(x.max_score)));
            s.appendChild(el('span', '', 'คะแนนรวม'));
            head.appendChild(s);
        }
        document.title = (x.exam_title || 'ผลรายข้อ') + ' · ' + document.title.split('·').slice(1).join('·').trim();
    }

    function itemCard(it, i) {
        var state = it.earned === null || it.earned === undefined ? 'wait' : Number(it.is_correct) === 1 || Number(it.earned) >= Number(it.score) ? 'ok' : Number(it.earned) > 0 ? 'part' : 'no';
        var card = el('article', 'card stu-item stu-item--' + state);
        var head = el('div', 'stu-item__head');
        head.appendChild(el('b', 'stu-item__no', 'ข้อ ' + (it.sort_order || i + 1)));
        head.appendChild(el('span', 'stu-pill', typeLabels[it.type] || it.type));
        var mark = el('span', 'stu-item__mark', state === 'wait' ? 'รอตรวจ' : S.num(it.earned) + ' / ' + S.num(it.score) + ' คะแนน');
        head.appendChild(mark);
        card.appendChild(head);
        card.appendChild(el('p', 'stu-item__text', it.text));

        var chosen = (it.selected_option_ids || []).map(Number);
        if ((it.type === 'multiple_choice' || it.type === 'true_false') && (it.options || []).length) {
            var ol = el('ul', 'stu-item__opts');
            it.options.forEach(function (o, k) {
                var mine = chosen.indexOf(Number(o.id_question_options)) !== -1;
                var right = Number(o.is_correct) === 1;
                var li = el('li', (mine ? 'is-mine ' : '') + (right ? 'is-right' : mine ? 'is-wrong' : ''));
                li.appendChild(el('b', 'stu-item__lbl', o.label || 'กขคดจฉชซ'.charAt(k)));
                li.appendChild(el('span', '', o.text));
                if (mine || right) {
                    li.appendChild(el('small', '', mine && right ? 'คำตอบของคุณ · ถูก' : mine ? 'คำตอบของคุณ' : 'คำตอบที่ถูก'));
                }
                ol.appendChild(li);
            });
            card.appendChild(ol);
            if (!chosen.length) {
                card.appendChild(el('p', 'stu-item__none', 'ไม่ได้ตอบข้อนี้'));
            }
        } else {
            var yours = el('div', 'stu-item__answer');
            yours.appendChild(el('span', '', 'คำตอบของคุณ'));
            yours.appendChild(el('p', '', it.answer_text && String(it.answer_text).trim() ? it.answer_text : 'ไม่ได้ตอบข้อนี้'));
            card.appendChild(yours);
            var right2 = (it.options || []).filter(function (o) { return Number(o.is_correct) === 1 || it.type === 'matching'; });
            if (right2.length && it.type !== 'essay') {
                var ok = el('div', 'stu-item__answer stu-item__answer--right');
                ok.appendChild(el('span', '', it.type === 'matching' ? 'คู่ที่ถูก' : 'คำตอบที่ยอมรับ'));
                ok.appendChild(el('p', '', right2.map(function (o) { return o.text; }).join(it.type === 'matching' ? '\n' : ' / ')));
                card.appendChild(ok);
            }
        }
        if (it.explanation) {
            var ex = el('div', 'stu-item__note');
            ex.appendChild(el('b', '', 'คำอธิบาย'));
            ex.appendChild(el('p', '', it.explanation));
            card.appendChild(ex);
        }
        return card;
    }

    // ---------- เริ่มต้น ----------
    var attemptId = new URLSearchParams(window.location.search).get('attempt');
    if (attemptId && /^\d+$/.test(attemptId)) {
        loadDetail(attemptId);
    } else {
        loadList();
    }
})();
