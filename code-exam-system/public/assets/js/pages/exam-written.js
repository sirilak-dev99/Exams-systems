(function () {
    'use strict';

    var root = document.getElementById('examReport');
    var panel = document.getElementById('erPanel-grade');
    if (!window.Api || !root || !panel) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var examId = root.dataset.exam;
    var ACTIVE = ['assigned', 'in_progress', 'completed'];
    var typeNames = { essay: 'อัตนัย', short_answer: 'ตอบสั้น', matching: 'จับคู่' };
    var students = [];
    var REFRESH_SEC = 10;
    var watcher = Api.gradingWatcher(examId);
    watcher.prime();

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function el(tag, className, text) {
        var n = document.createElement(tag);
        if (className) {
            n.className = className;
        }
        if (text !== undefined && text !== null) {
            n.textContent = text;
        }
        return n;
    }

    function num(v) {
        return String(Math.round(Number(v) * 100) / 100);
    }

    function plain(text) {
        return String(text || '').replace(/\s+/g, ' ').trim();
    }

    function cell(tr, text, className) {
        var td = el('td', className || '', text);
        tr.appendChild(td);
        return td;
    }

    function bar(done, all) {
        var wrap = el('div', 'wr-progress');
        var b = el('div', 'gq-bar');
        b.setAttribute('role', 'progressbar');
        b.setAttribute('aria-valuemin', '0');
        b.setAttribute('aria-valuemax', String(all));
        b.setAttribute('aria-valuenow', String(done));
        b.setAttribute('aria-label', 'ตรวจแล้ว ' + done + ' จาก ' + all);
        var fill = el('span');
        fill.style.width = (all ? Math.round(done / all * 100) : 0) + '%';
        b.appendChild(fill);
        wrap.appendChild(b);
        wrap.appendChild(el('small', 'muted', (all ? Math.round(done / all * 100) : 0) + '%'));
        return wrap;
    }

    function empty(text, sub) {
        var box = $('wrEmpty');
        box.textContent = '';
        if (!text) {
            return;
        }
        var e = el('div', 'ed-panel empty');
        e.appendChild(el('b', '', text));
        if (sub) {
            e.appendChild(el('span', 'muted', sub));
        }
        box.appendChild(e);
    }

    function setAlert(text) {
        $('wrError').querySelector('b').textContent = text || '';
        $('wrError').hidden = !text;
    }

    function badge(waiting) {
        var tab = $('erTab-grade');
        if (!tab) {
            return;
        }
        Array.prototype.forEach.call(tab.querySelectorAll('.gr-badge'), function (b) { b.remove(); });
        tab.removeAttribute('aria-label');
        if (waiting) {
            tab.appendChild(el('span', 'gr-badge', String(waiting)));
            tab.setAttribute('aria-label', 'ข้อเขียน รอตรวจ ' + waiting + ' คำตอบ');
        }
    }

    function showTab(on) {
        var tab = $('erTab-grade');
        if (tab.hidden === !on) {
            return;
        }
        tab.hidden = !on;
        window.dispatchEvent(new Event('resize'));
    }

    // ---------- ลำดับข้อในชุดสอบ ----------
    var orderOf = {};
    var order = Api.get('/exams/' + encodeURIComponent(examId)).then(function (res) {
        (res.ok ? res.data.questions || [] : []).forEach(function (q) {
            orderOf[q.id_exam_questions] = Number(q.sort_order);
        });
    });

    // ---------- โหลดข้อมูล ----------
    function load() {
        var base = '/exams/' + encodeURIComponent(examId);
        Promise.all([Api.get(base + '/essay-answers'), Api.get(base + '/grading-assignments'), order]).then(function (rs) {
            if (!rs[0].ok) {
                setAlert(rs[0].error.message);
                return;
            }
            var gaOf = {};
            (rs[1].ok ? rs[1].data.assignments || [] : []).forEach(function (ga) {
                var k = ga.attempt_answer_id;
                if (ACTIVE.indexOf(ga.status) !== -1 && (!gaOf[k] || Number(ga.id_grading_assignments) > Number(gaOf[k].id_grading_assignments))) {
                    gaOf[k] = ga;
                }
            });
            var seen = {};
            var answers = [];
            (rs[0].data.answers || []).forEach(function (r) {
                if (seen[r.id_attempt_answers]) {
                    return;
                }
                seen[r.id_attempt_answers] = true;
                answers.push({
                    id: Number(r.id_attempt_answers),
                    attempt: r.attempts_id,
                    qid: Number(r.exam_question_id),
                    question: plain(r.question_text),
                    type: r.question_type,
                    max: Number(r.max_score),
                    score: r.score === null ? null : Number(r.score),
                    code: r.student_code || '',
                    name: r.student_name || '',
                    ga: gaOf[r.id_attempt_answers] || null
                });
            });
            render(answers);
            stamp();
        });
    }

    // ---------- อัปเดตอัตโนมัติ ----------
    function stamp() {
        var d = new Date();
        var p = function (n) { return String(n).padStart(2, '0'); };
        $('wrUpdated').textContent = 'อัปเดตล่าสุด ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + ' · อัปเดตเองทุก ' + REFRESH_SEC + ' วินาที';
    }

    window.setInterval(function () {
        if (document.hidden || panel.hidden) {
            return;
        }
        watcher.check().then(function (hasChange) {
            if (hasChange) {
                load();
            } else {
                stamp();
            }
        });
    }, REFRESH_SEC * 1000);

    // ---------- วาดรายงาน ----------
    function render(answers) {
        var done = answers.filter(function (a) { return a.score !== null; });
        var waiting = answers.length - done.length;
        $('wrStatAll').textContent = answers.length;
        $('wrStatDone').textContent = done.length;
        $('wrStatWait').textContent = waiting;
        var got = done.reduce(function (s, a) { return s + a.score; }, 0);
        var full = done.reduce(function (s, a) { return s + a.max; }, 0);
        $('wrStatMean').textContent = full ? Math.round(got / full * 100) + '%' : '—';
        badge(waiting);
        $('wrGo').hidden = !waiting;
        showTab(answers.length > 0);

        if (!answers.length) {
            $('wrBody').hidden = true;
            empty('ชุดสอบนี้ยังไม่มีคำตอบข้อเขียน', 'คำตอบอัตนัย ตอบสั้น และจับคู่จะขึ้นที่นี่เมื่อนิสิตส่งข้อสอบ');
            return;
        }
        empty('');
        $('wrBody').hidden = false;
        renderQuestions(answers);
        renderGraders(answers);
        renderStudents(answers);
        ReportCharts.labelCells($('wrQs'));
        ReportCharts.labelCells($('wrGraders'));
    }

    function renderQuestions(answers) {
        var byQ = {};
        var list = [];
        answers.slice().sort(function (a, b) { return a.qid - b.qid; }).forEach(function (a) {
            if (!byQ[a.qid]) {
                byQ[a.qid] = { qid: a.qid, text: a.question, type: a.type, max: a.max, items: [] };
                list.push(byQ[a.qid]);
            }
            byQ[a.qid].items.push(a);
        });
        list.sort(function (x, y) { return (orderOf[x.qid] || 0) - (orderOf[y.qid] || 0); });
        var body = $('wrQs');
        body.textContent = '';
        list.forEach(function (q, i) {
            var scored = q.items.filter(function (a) { return a.score !== null; }).map(function (a) { return a.score; });
            var tr = el('tr');
            var c = cell(tr, '', 'wr-q');
            c.appendChild(el('b', '', orderOf[q.qid] ? 'ข้อ ' + orderOf[q.qid] : 'ข้อเขียน ' + (i + 1)));
            c.appendChild(el('span', 'wr-q__text', q.text || '—'));
            cell(tr, typeNames[q.type] || q.type || '—');
            cell(tr, num(q.max), 'num');
            cell(tr, '').appendChild(bar(scored.length, q.items.length));
            cell(tr, scored.length ? num(scored.reduce(function (s, v) { return s + v; }, 0) / scored.length) : '—', 'num');
            cell(tr, scored.length ? num(Math.min.apply(null, scored)) + ' – ' + num(Math.max.apply(null, scored)) : '—', 'num nowrap');
            body.appendChild(tr);
        });
    }

    function renderGraders(answers) {
        var byG = {};
        var list = [];
        answers.forEach(function (a) {
            var key = a.ga ? String(a.ga.grader_id) : '';
            if (!byG[key]) {
                byG[key] = { name: a.ga ? a.ga.grader_name || 'ผู้ตรวจ' : 'ยังไม่มีผู้ตรวจ', none: !a.ga, all: 0, done: 0 };
                list.push(byG[key]);
            }
            byG[key].all++;
            if (a.score !== null) {
                byG[key].done++;
            }
        });
        list.sort(function (a, b) { return a.none - b.none || String(a.name).localeCompare(String(b.name), 'th'); });
        var body = $('wrGraders');
        body.textContent = '';
        list.forEach(function (g) {
            var tr = el('tr', g.none ? 'wr-row--none' : '');
            cell(tr, g.name);
            cell(tr, String(g.all), 'num');
            cell(tr, String(g.done), 'num');
            cell(tr, String(g.all - g.done), 'num');
            cell(tr, '').appendChild(bar(g.done, g.all));
            body.appendChild(tr);
        });
    }

    function renderStudents(answers) {
        var byS = {};
        students = [];
        answers.forEach(function (a) {
            if (!byS[a.attempt]) {
                byS[a.attempt] = { code: a.code, name: a.name, got: 0, max: 0, wait: 0 };
                students.push(byS[a.attempt]);
            }
            var s = byS[a.attempt];
            s.max += a.max;
            if (a.score === null) {
                s.wait++;
            } else {
                s.got += a.score;
            }
        });
        students.sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
        drawStudents();
    }

    function drawStudents() {
        var q = $('wrSearch').value.trim().toLowerCase();
        var body = $('wrStudents');
        body.textContent = '';
        var shown = students.filter(function (s) {
            return !q || String(s.code).toLowerCase().indexOf(q) !== -1 || String(s.name).toLowerCase().indexOf(q) !== -1;
        });
        if (!shown.length) {
            var tr = el('tr');
            var td = cell(tr, 'ไม่พบนิสิตตามคำค้น', 'muted center');
            td.colSpan = 4;
            body.appendChild(tr);
            return;
        }
        shown.forEach(function (s) {
            var tr = el('tr');
            cell(tr, s.code || '—', 'nowrap');
            cell(tr, s.name || '—');
            cell(tr, num(s.got) + ' / ' + num(s.max), 'num nowrap');
            var st = cell(tr, '');
            st.appendChild(el('span', 'gq-chip ' + (s.wait ? 'gq-chip--wait' : 'gq-chip--done'), s.wait ? 'รอตรวจ ' + s.wait + ' ข้อ' : 'ตรวจครบ'));
            body.appendChild(tr);
        });
        ReportCharts.labelCells(body);
    }

    // ---------- เริ่มต้น ----------
    $('wrGo').href = Api.url('/exams?view=grading');
    $('wrManage').href = Api.url('/exams?view=grading&manage=' + encodeURIComponent(examId));
    $('wrSearch').addEventListener('input', drawStudents);
    load();
})();
