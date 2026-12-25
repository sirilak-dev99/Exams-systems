(function () {
    'use strict';

    var root = document.getElementById('gradingQueue');
    if (!window.Api || !root || !document.getElementById('gmExam')) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var ACTIVE = ['assigned', 'in_progress', 'completed'];
    var typeLabels = { essay: 'อัตนัย', short_answer: 'ตอบสั้น', matching: 'จับคู่' };
    var stateLabels = { none: 'ยังไม่มีผู้ตรวจ', wait: 'รอตรวจ', busy: 'กำลังตรวจ', done: 'ตรวจแล้ว' };
    var started = false;
    var examId = '';
    var answers = [];
    var staff = [];
    var selected = {};
    var moveList = null;
    var changed = {};
    var REFRESH_SEC = 10;
    var watcher = null;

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

    function option(value, label) {
        var o = el('option', '', label);
        o.value = value;
        return o;
    }

    function setAlert(text) {
        $('gmError').querySelector('b').textContent = text || '';
        $('gmError').hidden = !text;
    }

    function stats(list) {
        var n = { all: list.length, none: 0, wait: 0, done: 0 };
        list.forEach(function (a) {
            var st = stateOf(a);
            if (st === 'done') {
                n.done++;
            } else {
                n.wait++;
                if (st === 'none') {
                    n.none++;
                }
            }
        });
        $('gmStatAll').textContent = list.length ? n.all : '—';
        $('gmStatNone').textContent = list.length ? n.none : '—';
        $('gmStatNone').closest('.qbk-kpi').classList.toggle('is-warn', n.none > 0);
        $('gmStatWait').textContent = list.length ? n.wait : '—';
        $('gmStatDone').textContent = list.length ? n.done : '—';
    }

    function empty(text, sub) {
        var box = $('gmEmpty');
        box.textContent = '';
        if (!text) {
            return;
        }
        var e = el('div', 'card empty');
        e.appendChild(el('b', '', text));
        if (sub) {
            e.appendChild(el('span', 'muted', sub));
        }
        box.appendChild(e);
    }

    function bar(done, all) {
        var b = el('div', 'gq-bar');
        b.setAttribute('role', 'progressbar');
        b.setAttribute('aria-valuemin', '0');
        b.setAttribute('aria-valuemax', String(all));
        b.setAttribute('aria-valuenow', String(done));
        b.setAttribute('aria-label', 'ตรวจแล้ว ' + done + ' จาก ' + all);
        var fill = el('span');
        fill.style.width = (all ? Math.round(done / all * 100) : 0) + '%';
        b.appendChild(fill);
        return b;
    }

    function stateOf(a) {
        if (a.score !== null || (a.ga && a.ga.status === 'completed')) {
            return 'done';
        }
        if (!a.ga) {
            return 'none';
        }
        return a.ga.status === 'in_progress' ? 'busy' : 'wait';
    }

    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    function whenOf(a) {
        var st = stateOf(a);
        if (st !== 'wait' && st !== 'busy') {
            return '';
        }
        var auto = String(a.ga.note || '').indexOf('มอบหมายอัตโนมัติ') === 0;
        var m = /^(\d+)-(\d+)-(\d+)/.exec((st === 'busy' && a.ga.started_at) || a.ga.assigned_at || '');
        if (!m) {
            return '';
        }
        return (st === 'busy' && a.ga.started_at ? 'เริ่มตรวจ ' : auto ? 'ระบบมอบหมายให้ ' : 'มอบหมายเมื่อ ') + Number(m[3]) + ' ' + months[m[2] - 1] + ' ' + (Number(m[1]) + 543);
    }

    function canMove(a) {
        var me = String(root.dataset.user);
        var st = stateOf(a);
        return (st === 'wait' || st === 'busy') && (root.dataset.admin === '1' || String(a.ga.grader_id) === me || String(a.ga.assigned_by) === me);
    }

    function canPick(a) {
        return stateOf(a) === 'none' || canMove(a);
    }

    function moveButton(label, name, value, aria) {
        var b = el('button', 'btn btn--ghost btn--sm', label);
        b.type = 'button';
        b.dataset[name] = value;
        b.setAttribute('aria-label', aria);
        return b;
    }

    // ---------- รายการชุดสอบ ----------
    function start() {
        if (started) {
            return;
        }
        started = true;
        Promise.all([Api.get('/exams'), Api.get('/courses')]).then(function (rs) {
            var sel = $('gmExam');
            sel.textContent = '';
            if (!rs[0].ok) {
                sel.appendChild(option('', 'โหลดชุดสอบไม่สำเร็จ'));
                setAlert(rs[0].error.message);
                return;
            }
            var courses = {};
            (rs[1].ok ? rs[1].data.courses || [] : []).forEach(function (c) { courses[c.id_courses] = c; });
            var exams = (rs[0].data.exams || []).filter(function (x) { return x.status !== 'draft'; })
                .sort(function (a, b) { return String(b.close_at || '').localeCompare(String(a.close_at || '')); });
            sel.appendChild(option('', exams.length ? 'เลือกชุดสอบ' : 'ยังไม่มีชุดสอบที่เปิดสอบแล้ว'));
            exams.forEach(function (x) {
                var c = courses[x.courses_id];
                sel.appendChild(option(x.id_exams, (c ? c.code + ' · ' : '') + x.title));
            });
            var want = new URLSearchParams(window.location.search).get('manage');
            if (want && sel.querySelector('option[value="' + String(want).replace(/"/g, '') + '"]')) {
                sel.value = want;
                pick();
            } else {
                empty('เลือกชุดสอบเพื่อจัดการผู้ตรวจ', 'ติ๊กคำตอบที่ยังไม่มีผู้ตรวจเพื่อมอบหมาย หรือติ๊กคำตอบที่มีผู้ตรวจแล้วเพื่อโอนงาน');
            }
        });
    }

    // ---------- โหลดคำตอบของชุดสอบ ----------
    function pick() {
        examId = $('gmExam').value;
        watcher = examId ? Api.gradingWatcher(examId) : null;
        if (watcher) {
            watcher.prime();
        }
        selected = {};
        changed = {};
        setAlert('');
        $('gmBody').hidden = true;
        $('gmQ').disabled = true;
        $('gmShow').disabled = true;
        stats([]);
        if (!examId) {
            empty('เลือกชุดสอบเพื่อจัดการผู้ตรวจ');
            return;
        }
        empty('');
        $('gmEmpty').appendChild(el('p', 'muted', 'กำลังโหลดคำตอบ…'));
        var mine = examId;
        Api.get('/exams/' + encodeURIComponent(examId)).then(function (r) {
            var secs = r.ok ? r.data.sections || [] : [];
            return Promise.all(secs.map(function (s) { return Api.get('/sections/' + encodeURIComponent(s.sections_id) + '/staff'); }));
        }).then(function (rs) {
            if (mine !== examId) {
                return;
            }
            staff = [];
            var seenStaff = {};
            rs.forEach(function (r) {
                (r.ok ? r.data.staff || [] : []).forEach(function (s) {
                    if (!seenStaff[s.user_id]) {
                        seenStaff[s.user_id] = true;
                        staff.push(s);
                    }
                });
            });
            loadAnswers(false);
        });
    }

    // ---------- โหลดคำตอบ (ใช้ซ้ำตอนอัปเดตอัตโนมัติ) ----------
    function signature(a) {
        return [stateOf(a), a.ga ? a.ga.grader_id : '', a.score].join('|');
    }

    function markTimes() {
        var byCode = {};
        answers.forEach(function (a) {
            byCode[a.code] = byCode[a.code] || [];
            if (byCode[a.code].indexOf(a.attempt) === -1) {
                byCode[a.code].push(a.attempt);
            }
        });
        answers.forEach(function (a) {
            var list = byCode[a.code].sort(function (x, y) { return x - y; });
            a.time = list.length > 1 ? list.indexOf(a.attempt) + 1 : 0;
        });
    }

    function allDone() {
        return answers.every(function (a) { return stateOf(a) === 'done'; });
    }

    function loadAnswers(silent) {
        var mine = examId;
        var base = '/exams/' + encodeURIComponent(examId);
        return Promise.all([Api.get(base + '/essay-answers'), Api.get(base + '/grading-assignments')]).then(function (rs) {
            if (mine !== examId) {
                return;
            }
            if (!rs[0].ok) {
                if (!silent) {
                    empty('');
                    setAlert(rs[0].error.message);
                }
                return;
            }
            var gaOf = {};
            (rs[1].ok ? rs[1].data.assignments || [] : []).forEach(function (ga) {
                var k = ga.attempt_answer_id;
                if (ACTIVE.indexOf(ga.status) !== -1 && (!gaOf[k] || Number(ga.id_grading_assignments) > Number(gaOf[k].id_grading_assignments))) {
                    gaOf[k] = ga;
                }
            });
            var before = {};
            answers.forEach(function (a) { before[a.id] = signature(a); });
            var qNo = {};
            var qCount = 0;
            var seen = {};
            answers = [];
            (rs[0].data.answers || []).slice().sort(function (a, b) {
                return Number(a.exam_question_id) - Number(b.exam_question_id) || Number(a.id_attempt_answers) - Number(b.id_attempt_answers);
            }).forEach(function (r) {
                if (seen[r.id_attempt_answers]) {
                    return;
                }
                seen[r.id_attempt_answers] = true;
                if (!qNo[r.exam_question_id]) {
                    qNo[r.exam_question_id] = ++qCount;
                }
                answers.push({
                    id: Number(r.id_attempt_answers),
                    qid: r.exam_question_id,
                    attempt: Number(r.attempts_id),
                    no: qNo[r.exam_question_id],
                    type: r.question_type,
                    code: r.student_code || '—',
                    text: r.answer_text,
                    max: Number(r.max_score),
                    score: r.score === null ? null : Number(r.score),
                    ga: gaOf[r.id_attempt_answers] || null
                });
            });
            markTimes();
            changed = {};
            if (silent) {
                answers.forEach(function (a) {
                    if (before[a.id] !== undefined && before[a.id] !== signature(a)) {
                        changed[a.id] = true;
                    }
                    if (selected[a.id] && (changed[a.id] || !canPick(a))) {
                        delete selected[a.id];
                    }
                });
            }
            stamp();
            empty('');
            if (!answers.length) {
                $('gmBody').hidden = true;
                empty('ชุดสอบนี้ยังไม่มีคำตอบข้อเขียน', 'คำตอบจะขึ้นที่นี่เมื่อนิสิตส่งข้อสอบที่มีข้ออัตนัย ตอบสั้น หรือจับคู่');
                return;
            }
            if (!silent) {
                fillQuestions(qCount);
            }
            stats(answers);
            $('gmQ').disabled = false;
            $('gmShow').disabled = false;
            $('gmBody').hidden = false;
            renderGraders();
            renderRows();
        });
    }

    // ---------- อัปเดตอัตโนมัติ ----------
    function stamp() {
        var d = new Date();
        var p = function (n) { return String(n).padStart(2, '0'); };
        $('gmUpdated').textContent = 'อัปเดตล่าสุด ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + ' · อัปเดตเองทุก ' + REFRESH_SEC + ' วินาที';
    }

    function busyNow() {
        return document.hidden || !examId || $('gmModal').classList.contains('is-open') || $('gsModal').classList.contains('is-open') || Object.keys(selected).length > 0;
    }

    window.setInterval(function () {
        if (busyNow() || !watcher) {
            return;
        }
        var mine = examId;
        watcher.check().then(function (hasChange) {
            if (mine !== examId) {
                return;
            }
            if (hasChange) {
                loadAnswers(true);
            } else {
                stamp();
            }
        });
    }, REFRESH_SEC * 1000);

    function fillQuestions(count) {
        var sel = $('gmQ');
        var keep = sel.value;
        sel.textContent = '';
        sel.appendChild(option('', 'ทุกข้อ'));
        var types = {};
        answers.forEach(function (a) { types[a.no] = a.type; });
        for (var i = 1; i <= count; i++) {
            sel.appendChild(option(String(i), 'ข้อเขียน ' + i + (typeLabels[types[i]] ? ' (' + typeLabels[types[i]] + ')' : '')));
        }
        sel.value = keep && keep <= count ? keep : '';
    }

    // ---------- ความคืบหน้าแยกตามผู้ตรวจ ----------
    function renderGraders() {
        var byG = {};
        var list = [];
        answers.forEach(function (a) {
            var key = a.ga ? String(a.ga.grader_id) : stateOf(a) === 'done' ? 'graded' : '';
            if (!byG[key]) {
                byG[key] = { name: a.ga ? a.ga.grader_name || 'ผู้ตรวจ' : key ? 'ตรวจแล้วโดยไม่ได้มอบหมาย' : 'ยังไม่มีผู้ตรวจ', id: key, none: !a.ga, all: 0, done: 0, move: 0 };
                list.push(byG[key]);
            }
            byG[key].all++;
            if (stateOf(a) === 'done') {
                byG[key].done++;
            }
            if (canMove(a)) {
                byG[key].move++;
            }
        });
        list.sort(function (a, b) { return a.none - b.none || String(a.name).localeCompare(String(b.name), 'th'); });
        var body = $('gmGraders');
        body.textContent = '';
        list.forEach(function (g) {
            var tr = el('tr', g.none && !g.id ? 'wr-row--none' : '');
            tr.appendChild(el('td', '', g.name));
            tr.appendChild(el('td', 'center', String(g.all)));
            tr.appendChild(el('td', 'center', String(g.done)));
            tr.appendChild(el('td', 'center', String(g.all - g.done)));
            var td = el('td', 'gq-prog');
            td.appendChild(bar(g.done, g.all));
            td.appendChild(el('small', 'muted', (g.all ? Math.round(g.done / g.all * 100) : 0) + '%'));
            tr.appendChild(td);
            var act = el('td', 'gm-act');
            if (g.move) {
                act.appendChild(moveButton('โอนงานที่ค้าง ' + g.move, 'moveAll', g.id, 'โอนงานที่ค้าง ' + g.move + ' คำตอบของ ' + g.name));
            }
            tr.appendChild(act);
            body.appendChild(tr);
        });
    }

    // ---------- รายการคำตอบ ----------
    function showValue() {
        return $('gmShow').value || 'all';
    }

    function matchesShow(a, show) {
        var st = stateOf(a);
        if (show === 'none') {
            return st === 'none';
        }
        if (show === 'open') {
            return st !== 'done';
        }
        return true;
    }

    function shownAnswers() {
        var q = $('gmQ').value;
        var show = showValue();
        var list = answers.filter(function (a) { return (!q || String(a.no) === q) && matchesShow(a, show); });
        var rank = { none: 0, wait: 1, busy: 1, done: 2 };
        return [0, 1, 2].reduce(function (all, r) {
            return all.concat(list.filter(function (a) { return rank[stateOf(a)] === r; }));
        }, []);
    }

    function renderRows() {
        var q = $('gmQ').value;
        Array.prototype.forEach.call($('gmShow').options, function (o) {
            o.textContent = o.dataset.label + ' (' + answers.filter(function (a) { return (!q || String(a.no) === q) && matchesShow(a, o.value); }).length + ')';
        });
        var list = shownAnswers();
        $('gmCountShown').textContent = 'แสดง ' + list.length + ' จาก ' + answers.length + ' คำตอบ';
        var body = $('gmRows');
        body.textContent = '';
        if (!list.length) {
            var tr = el('tr');
            var td = el('td');
            td.colSpan = 6;
            var box = el('div', 'empty');
            box.appendChild(el('b', '', showValue() === 'none' ? 'ทุกคำตอบมีผู้ตรวจแล้ว' : showValue() === 'open' ? 'ตรวจครบทุกคำตอบแล้ว' : 'ไม่มีคำตอบตามตัวกรอง'));
            td.appendChild(box);
            tr.appendChild(td);
            body.appendChild(tr);
        }
        list.forEach(function (a) {
            var st = stateOf(a);
            var tr = el('tr', (st === 'done' ? 'gq-row--done' : '') + (changed[a.id] ? ' is-changed' : ''));
            var check = el('td', 'qb-table__check');
            var box = el('input');
            box.type = 'checkbox';
            box.value = a.id;
            box.checked = !!selected[a.id];
            box.setAttribute('aria-label', 'เลือกคำตอบของ ' + a.code + ' ข้อเขียน ' + a.no);
            if (!canPick(a)) {
                var why = st === 'done' ? 'ตรวจแล้ว ไม่ต้องมอบหมาย' : 'โอนได้เฉพาะผู้ตรวจ ผู้มอบหมาย หรือผู้ดูแลระบบ';
                box.disabled = true;
                check.title = why;
                box.setAttribute('aria-label', why);
            }
            check.appendChild(box);
            tr.appendChild(check);
            var who = el('td', 'nowrap', a.code);
            if (a.time) {
                who.appendChild(el('small', 'gm-time', 'ส่งครั้งที่ ' + a.time));
            }
            tr.appendChild(who);
            var qc = el('td', 'nowrap');
            qc.appendChild(document.createTextNode('ข้อเขียน ' + a.no + ' '));
            if (typeLabels[a.type]) {
                qc.appendChild(el('span', 'gq-type', typeLabels[a.type]));
            }
            tr.appendChild(qc);
            var gr = el('td', a.ga ? '' : 'muted', a.ga ? '' : '—');
            if (a.ga) {
                gr.appendChild(document.createTextNode(a.ga.grader_name || 'ผู้ตรวจ'));
                if (whenOf(a)) {
                    gr.appendChild(el('small', 'gm-time', whenOf(a)));
                }
            }
            tr.appendChild(gr);
            var stc = el('td');
            var chip = { none: 'badge--closed', wait: '', busy: 'ex-status--live', done: 'badge--published' }[st];
            stc.appendChild(el('span', 'badge ' + chip, stateLabels[st]));
            tr.appendChild(stc);
            var sc = el('td', 'center nowrap');
            if (a.score !== null) {
                var view = el('button', 'btn btn--secondary btn--sm', num(a.score) + ' / ' + num(a.max));
                view.type = 'button';
                view.dataset.score = a.id;
                view.setAttribute('aria-label', 'ดูรายละเอียดคะแนน ' + a.code + ' ข้อเขียน ' + a.no + ' ได้ ' + num(a.score) + ' จาก ' + num(a.max));
                sc.appendChild(view);
            } else {
                sc.appendChild(el('span', 'muted', '—'));
            }
            tr.appendChild(sc);
            body.appendChild(tr);
        });
        syncBulk();
    }

    function selectedAnswers() {
        return answers.filter(function (a) { return selected[a.id] && stateOf(a) === 'none'; });
    }

    function selectedMoves() {
        return answers.filter(function (a) { return selected[a.id] && canMove(a); });
    }

    function targets() {
        return moveList || selectedAnswers();
    }

    function syncBulk() {
        var pickable = shownAnswers().filter(function (a) { return stateOf(a) === 'none'; });
        var all = $('gmAll');
        all.checked = pickable.length > 0 && pickable.every(function (a) { return selected[a.id]; });
        all.indeterminate = !all.checked && pickable.some(function (a) { return selected[a.id]; });
        all.disabled = !pickable.length;
        var list = selectedAnswers();
        var moves = selectedMoves();
        var total = list.length + moves.length;
        var finished = allDone();
        var free = answers.some(function (a) { return stateOf(a) === 'none'; });
        $('gmBody').classList.toggle('is-finished', finished);
        $('gmDone').hidden = !finished;
        $('gmCount').hidden = finished;
        $('gmOpen').hidden = finished || (!list.length && moves.length > 0);
        $('gmMove').hidden = !moves.length;
        $('gmMove').lastChild.textContent = ' โอนงาน (' + moves.length + ')';
        $('gmOpen').disabled = !list.length;
        $('gmClear').hidden = !total;
        $('gmOpen').lastChild.textContent = list.length ? ' มอบหมายผู้ตรวจ (' + list.length + ')' : ' มอบหมายผู้ตรวจ';
        $('gmCount').textContent = total ? 'เลือกแล้ว ' + total + ' คำตอบ'
            : free ? 'ติ๊กเลือกคำตอบที่ยังไม่มีผู้ตรวจ แล้วกดมอบหมายผู้ตรวจ'
                : 'ทุกคำตอบมีผู้ตรวจแล้ว' + (answers.some(canMove) ? ' · ถ้าต้องเปลี่ยนคน ติ๊กคำตอบแล้วกดโอนงาน' : ' · โอนงานได้เฉพาะผู้ตรวจ ผู้มอบหมาย หรือผู้ดูแลระบบ');
    }

    // ---------- หน้าต่างดูคะแนน ----------
    var scoreDialog = UI.modal($('gsModal'));

    function num(v) {
        return String(Math.round(Number(v) * 100) / 100);
    }

    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        var mo = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        return m ? +m[3] + ' ' + mo[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] : '';
    }

    function openScore(a, trigger) {
        $('gsSub').textContent = a.code + ' · ข้อเขียน ' + a.no + (typeLabels[a.type] ? ' (' + typeLabels[a.type] + ')' : '');
        var body = $('gsBody');
        body.textContent = '';
        body.appendChild(el('p', 'muted', 'กำลังโหลด…'));
        scoreDialog.open(trigger);
        Api.get('/attempt-answers/' + encodeURIComponent(a.id) + '/grading').then(function (res) {
            body.textContent = '';
            if (!res.ok) {
                var err = el('div', 'alert alert--danger');
                err.appendChild(el('b', '', res.error.message));
                body.appendChild(err);
                return;
            }
            var d = res.data;
            var total = el('div', 'gs-total');
            total.appendChild(el('b', '', num(d.answer ? d.answer.score : a.score) + ' / ' + num(d.question_max_score || a.max)));
            total.appendChild(el('span', 'muted', 'คะแนนรวม' + (d.rubric_details && d.rubric_details.length ? ' · ตรวจโดย ' + d.rubric_details[d.rubric_details.length - 1].grader_name : '')));
            body.appendChild(total);

            body.appendChild(el('h3', 'gs-h', 'คำตอบของนิสิต'));
            body.appendChild(el('div', 'gr-answer gs-answer', a.text && String(a.text).trim() ? a.text : '(ไม่ได้ตอบ)'));

            var crit = d.rubric_details || [];
            body.appendChild(el('h3', 'gs-h', 'คะแนนตามเกณฑ์'));
            if (!crit.length) {
                body.appendChild(el('p', 'muted', 'ไม่มีรายละเอียดเกณฑ์ (ให้คะแนนรวมอย่างเดียว)'));
            } else {
                var wrap = el('div', 'table-wrap');
                var table = el('table', 'table qb-table');
                var head = el('thead');
                var hr = el('tr');
                ['เกณฑ์', 'คะแนน', 'ความเห็น'].forEach(function (t, i) { hr.appendChild(el('th', i === 1 ? 'center' : '', t)); });
                head.appendChild(hr);
                table.appendChild(head);
                var tb = el('tbody');
                crit.forEach(function (c) {
                    var tr = el('tr');
                    tr.appendChild(el('td', '', c.criterion_name));
                    tr.appendChild(el('td', 'center nowrap', num(c.score_given) + ' / ' + num(c.max_score)));
                    tr.appendChild(el('td', c.comments ? '' : 'muted', c.comments || '—'));
                    tb.appendChild(tr);
                });
                table.appendChild(tb);
                wrap.appendChild(table);
                body.appendChild(wrap);
            }

            var vs = d.score_versions || [];
            if (vs.length) {
                body.appendChild(el('h3', 'gs-h', 'ประวัติการให้คะแนน'));
                var ul = el('ul', 'er-history');
                vs.forEach(function (v) {
                    var li = el('li');
                    var t = el('div');
                    t.appendChild(el('b', 'block', (v.old_score === null ? '—' : num(v.old_score)) + ' → ' + num(v.new_score) + ' คะแนน'));
                    t.appendChild(el('small', 'muted', when(v.created_at) + ' · ' + (v.graded_by_name || '') + (v.reason ? ' · ' + v.reason : '')));
                    li.appendChild(t);
                    ul.appendChild(li);
                });
                body.appendChild(ul);
            }
        });
    }

    // ---------- หน้าต่างมอบหมาย ----------
    var dialog = UI.modal($('gmModal'));

    function pendingOf(userId) {
        return answers.filter(function (a) { return a.ga && String(a.ga.grader_id) === String(userId) && stateOf(a) !== 'done'; }).length;
    }

    function chosenGraders() {
        return Array.prototype.map.call($('gmToList').querySelectorAll('input[name="gmTo"]:checked'), function (i) { return String(i.value); });
    }

    function staffName(id) {
        var s = staff.filter(function (x) { return String(x.user_id) === String(id); })[0];
        return s ? s.display_name : 'ผู้ตรวจ';
    }

    // ---------- แบ่งตามข้อ ----------
    var questionTo = {};

    function byQuestion() {
        return $('gmForm').querySelector('input[name="gmMode"]:checked').value === 'question';
    }

    function questionPlan(tos) {
        var qs = [];
        var byQ = {};
        targets().forEach(function (a) {
            if (!byQ[a.qid]) {
                byQ[a.qid] = { qid: a.qid, no: a.no, type: a.type, n: 0, own: {}, best: 0 };
                qs.push(byQ[a.qid]);
            }
            byQ[a.qid].n++;
        });
        answers.forEach(function (a) {
            var q = byQ[a.qid];
            if (q && a.ga && tos.indexOf(String(a.ga.grader_id)) !== -1) {
                var g = String(a.ga.grader_id);
                q.own[g] = (q.own[g] || 0) + 1;
                q.best = Math.max(q.best, q.own[g]);
            }
        });
        var given = {};
        var load = {};
        tos.forEach(function (t) {
            given[t] = 0;
            load[t] = pendingOf(t);
        });
        qs.forEach(function (q) {
            if (tos.indexOf(questionTo[q.qid]) !== -1) {
                q.to = questionTo[q.qid];
                given[q.to]++;
                load[q.to] += q.n;
            }
        });
        qs.slice().sort(function (a, b) { return b.best - a.best || a.no - b.no; }).forEach(function (q) {
            if (q.to) {
                return;
            }
            q.to = tos.slice().sort(function (x, y) {
                return given[x] - given[y] || (q.own[y] || 0) - (q.own[x] || 0) || load[x] - load[y] || tos.indexOf(x) - tos.indexOf(y);
            })[0];
            given[q.to]++;
            load[q.to] += q.n;
        });
        return qs.sort(function (a, b) { return a.no - b.no; });
    }

    function makePlan() {
        var tos = chosenGraders();
        if (!tos.length) {
            return [];
        }
        if (tos.length > 1 && byQuestion()) {
            var toOf = {};
            questionPlan(tos).forEach(function (q) { toOf[q.qid] = q.to; });
            return targets().filter(function (a) { return !a.ga || String(a.ga.grader_id) !== toOf[a.qid]; }).map(function (a) { return { a: a, to: toOf[a.qid] }; });
        }
        var load = {};
        tos.forEach(function (t) { load[t] = pendingOf(t); });
        var plan = [];
        targets().forEach(function (a) {
            if (a.ga && tos.indexOf(String(a.ga.grader_id)) !== -1) {
                return;
            }
            var best = tos.slice().sort(function (x, y) { return load[x] - load[y] || tos.indexOf(x) - tos.indexOf(y); })[0];
            load[best]++;
            plan.push({ a: a, to: best });
        });
        return plan;
    }

    function sources() {
        var seen = {};
        return (moveList || []).filter(function (a) {
            var id = String(a.ga.grader_id);
            var first = !seen[id];
            seen[id] = true;
            return first;
        });
    }

    function busyIn(list) {
        return list.filter(function (a) { return stateOf(a) === 'busy'; }).length;
    }

    function openModal(trigger) {
        var list = targets();
        if (!list.length) {
            return;
        }
        questionTo = {};
        $('gmForm').querySelector('input[name="gmMode"][value="question"]').checked = true;
        $('gmModalError').hidden = true;
        $('gmToError').hidden = true;
        $('gmNoteError').hidden = true;
        var from = sources();
        $('gmModalTitle').textContent = moveList ? 'โอนงานตรวจ' : 'มอบหมายผู้ตรวจ';
        $('gmSelLabel').textContent = moveList ? 'โอนจาก ' + from.map(function (a) { return a.ga.grader_name || 'ผู้ตรวจ'; }).join(', ') : 'คำตอบที่เลือก';
        $('gmNoteLabel').textContent = moveList ? 'เหตุผลที่โอน' : 'หมายเหตุถึงผู้ตรวจ';
        $('gmNoteHint').textContent = moveList ? 'ผู้ตรวจคนใหม่จะเห็นข้อความนี้ เช่น ลาป่วยถึงวันศุกร์' : 'แสดงในหน้างานตรวจของผู้ตรวจ เช่น ช่วยตรวจให้เสร็จภายในวันศุกร์';
        $('gmModalSub').textContent = $('gmExam').options[$('gmExam').selectedIndex].textContent;

        var byQ = {};
        var order = [];
        list.forEach(function (a) {
            if (!byQ[a.no]) {
                byQ[a.no] = { no: a.no, type: a.type, n: 0 };
                order.push(byQ[a.no]);
            }
            byQ[a.no].n++;
        });
        order.sort(function (a, b) { return a.no - b.no; });
        var ul = $('gmSel');
        ul.textContent = '';
        order.forEach(function (q) {
            var li = el('li');
            var name = el('span', 'gm-sel__q');
            name.appendChild(document.createTextNode('ข้อเขียน ' + q.no + ' '));
            if (typeLabels[q.type]) {
                name.appendChild(el('span', 'gq-type', typeLabels[q.type]));
            }
            li.appendChild(name);
            li.appendChild(el('b', '', q.n + ' คำตอบ'));
            ul.appendChild(li);
        });

        var box = $('gmToList');
        box.textContent = '';
        var people = staff.filter(function (s) { return from.length !== 1 || String(s.user_id) !== String(from[0].ga.grader_id); });
        if (!people.length) {
            box.appendChild(el('p', 'muted', (moveList ? 'ไม่มีอาจารย์คนอื่นในกลุ่มเรียนของชุดสอบนี้' : 'ไม่พบอาจารย์ในกลุ่มเรียนของชุดสอบนี้') + ' · เพิ่มผู้สอนได้ที่เมนูเปิดสอนรายวิชา'));
        }
        people.sort(function (a, b) { return String(a.display_name).localeCompare(String(b.display_name), 'th'); }).forEach(function (s) {
            var label = el('label', 'pp-choice gm-to__item');
            var input = el('input');
            input.type = 'checkbox';
            input.name = 'gmTo';
            input.value = s.user_id;
            label.appendChild(input);
            var text = el('span');
            text.appendChild(el('b', '', s.display_name));
            var load = pendingOf(s.user_id);
            text.appendChild(el('small', '', load ? 'ค้างตรวจในชุดสอบนี้ ' + load + ' คำตอบ' : 'ยังไม่มีงานค้างในชุดสอบนี้'));
            label.appendChild(text);
            box.appendChild(label);
        });
        $('gmNote').value = '';
        syncModal();
        dialog.open(trigger || $('gmOpen'), box.querySelector('input') || $('gmNote'));
    }

    function used(plan) {
        var seen = {};
        plan.forEach(function (p) { seen[p.to] = true; });
        return Object.keys(seen).length;
    }

    function syncModal() {
        var plan = makePlan();
        var tos = chosenGraders();
        var moving = !moveList ? [] : tos.length ? plan.map(function (p) { return p.a; }) : moveList;
        var busy = busyIn(moving);
        var stay = moveList ? moveList.length - moving.length : 0;
        var note = $('gmMoveNote');
        note.hidden = !moveList;
        note.querySelector('b').textContent = !moveList ? '' : [
            busy ? 'กำลังตรวจอยู่ ' + busy + ' คำตอบ' : '',
            stay ? stay + ' คำตอบเป็นงานของผู้รับอยู่แล้ว จะไม่ถูกโอน' : '',
            moving.length ? 'หลังโอนแล้ว ผู้ตรวจเดิมจะไม่เห็นงานนี้อีก' : ''
        ].filter(Boolean).join(' · ');
        $('gmNoteReq').hidden = !busy;
        $('gmNoteOpt').hidden = busy > 0;
        if (!busy) {
            $('gmNoteError').hidden = true;
        }
        $('gmAssign').disabled = tos.length > 0 && !plan.length || !$('gmToList').querySelector('input');

        var box = $('gmPlan');
        box.textContent = '';
        box.hidden = tos.length < 2;
        $('gmMode').hidden = tos.length < 2;
        if (tos.length >= 2) {
            var count = {};
            plan.forEach(function (p) { count[p.to] = (count[p.to] || 0) + 1; });
            var ul = el('ul', 'gm-sel__list');
            if (byQuestion()) {
                box.appendChild(el('b', 'field__label', 'ผู้ตรวจแต่ละข้อ'));
                questionPlan(tos).forEach(function (q) {
                    var li = el('li');
                    li.appendChild(el('span', 'gm-sel__q', 'ข้อเขียน ' + q.no + ' · ' + q.n + ' คำตอบ'));
                    var sel = el('select', 'select');
                    sel.dataset.q = q.qid;
                    sel.setAttribute('aria-label', 'ผู้ตรวจข้อเขียน ' + q.no);
                    tos.forEach(function (t) { sel.appendChild(option(t, staffName(t))); });
                    sel.value = q.to;
                    li.appendChild(sel);
                    ul.appendChild(li);
                });
                box.appendChild(ul);
                var idle = tos.filter(function (t) { return !count[t]; }).map(staffName);
                if (idle.length) {
                    box.appendChild(el('p', 'gm-plan__idle', idle.join(', ') + ' ยังไม่ได้รับข้อใด · ถ้าต้องการให้ช่วยกันตรวจ เลือก "เกลี่ยจำนวนเท่ากัน"'));
                }
            } else {
                box.appendChild(el('b', 'field__label', 'ระบบจะแบ่งให้'));
                tos.forEach(function (t) {
                    var li = el('li');
                    li.appendChild(el('span', 'gm-sel__q', staffName(t)));
                    li.appendChild(el('b', '', '+' + (count[t] || 0) + ' คำตอบ · รวมค้าง ' + (pendingOf(t) + (count[t] || 0))));
                    ul.appendChild(li);
                });
                box.appendChild(ul);
            }
        }
        $('gmAssign').textContent = (moveList ? 'โอน ' : 'มอบหมาย ') + (tos.length ? plan.length : targets().length) + ' คำตอบ' + (used(plan) >= 2 ? ' ให้ ' + used(plan) + ' คน' : '');
    }

    // ---------- มอบหมาย ----------
    function assign() {
        var tos = chosenGraders();
        if (!tos.length) {
            $('gmToError').hidden = false;
            var first = $('gmToList').querySelector('input');
            if (first) {
                first.focus();
            }
            return;
        }
        var note = $('gmNote').value.trim();
        var verb = moveList ? 'โอน' : 'มอบหมาย';
        var plan = makePlan();
        if (moveList && !note && busyIn(plan.map(function (p) { return p.a; }))) {
            $('gmNoteError').hidden = false;
            $('gmNote').focus();
            return;
        }
        var btn = $('gmAssign');
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        var failed = [];
        var bad = {};
        var i = 0;
        function next() {
            if (i >= plan.length) {
                return Promise.resolve();
            }
            var p = plan[i++];
            var a = p.a;
            btn.textContent = 'กำลัง' + verb + ' ' + i + '/' + plan.length + '…';
            var fail = function (text) {
                bad[a.id] = true;
                failed.push(a.code + ' ข้อเขียน ' + a.no + ': ' + text);
            };
            if (graded[a.id]) {
                fail('ตรวจเสร็จไปแล้ว');
                return next();
            }
            var body = { attempt_answer_id: a.id, grader_id: Number(p.to) };
            if (note) {
                body.note = note;
            }
            var create = function () {
                return Api.post('/exams/' + encodeURIComponent(examId) + '/grading-assignments', body, { quiet: true });
            };
            if (!a.ga) {
                return create().then(function (res) {
                    if (!res.ok) {
                        fail(res.error.message);
                    }
                }).then(next);
            }
            var old = '/grading-assignments/' + encodeURIComponent(a.ga.id_grading_assignments) + '/status';
            return Api.post(old, { status: 'reassigned', note: 'โอนให้ ' + staffName(p.to) + (note ? ' · ' + note : '') }, { quiet: true }).then(function (res) {
                if (!res.ok) {
                    fail(res.error.message);
                    return null;
                }
                return create().then(function (made) {
                    if (made.ok) {
                        return null;
                    }
                    fail(made.error.message);
                    return Api.post(old, { status: a.ga.status, note: a.ga.note || 'โอนไม่สำเร็จ' }, { quiet: true }).then(function (back) {
                        if (!back.ok) {
                            fail('คืนงานให้ผู้ตรวจเดิมไม่สำเร็จ กรุณามอบหมายใหม่');
                        }
                    });
                });
            }).then(next);
        }
        var graded = {};
        Api.get('/exams/' + encodeURIComponent(examId) + '/essay-answers').then(function (res) {
            (res.ok ? res.data.answers || [] : []).forEach(function (r) {
                if (r.score !== null) {
                    graded[r.id_attempt_answers] = true;
                }
            });
            return next();
        }).then(function () {
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            var ok = plan.length - Object.keys(bad).length;
            dialog.close();
            if (ok) {
                UI.toast(verb + ' ' + ok + ' คำตอบให้ ' + (used(plan) === 1 ? staffName(plan[0].to) : used(plan) + ' คน') + ' แล้ว', 'success');
            }
            var failText = failed.length ? verb + 'ไม่สำเร็จ ' + Object.keys(bad).length + ' คำตอบ · ' + failed.slice(0, 3).join(' · ') : '';
            var keep = selected;
            plan.forEach(function (p) { delete keep[p.a.id]; });
            pick();
            selected = keep;
            setAlert(failText);
        });
    }

    // ---------- เหตุการณ์ ----------
    $('gmExam').addEventListener('change', pick);
    $('gmQ').addEventListener('change', renderRows);
    $('gmShow').addEventListener('change', renderRows);
    $('gmRows').addEventListener('change', function (e) {
        if (e.target.type !== 'checkbox') {
            return;
        }
        if (e.target.checked) {
            selected[e.target.value] = true;
        } else {
            delete selected[e.target.value];
        }
        syncBulk();
    });
    $('gmAll').addEventListener('change', function () {
        var on = $('gmAll').checked;
        shownAnswers().forEach(function (a) {
            if (stateOf(a) !== 'none') {
                return;
            }
            if (on) {
                selected[a.id] = true;
            } else {
                delete selected[a.id];
            }
        });
        renderRows();
    });
    $('gmClear').addEventListener('click', function () {
        selected = {};
        renderRows();
    });
    $('gmOpen').addEventListener('click', function () {
        moveList = null;
        openModal(this);
    });
    $('gmMove').addEventListener('click', function () {
        moveList = selectedMoves();
        openModal(this);
    });
    $('gmBody').addEventListener('click', function (e) {
        var b = e.target.closest('[data-move-all]');
        if (!b) {
            return;
        }
        moveList = answers.filter(function (a) { return canMove(a) && String(a.ga.grader_id) === b.dataset.moveAll; });
        openModal(b);
    });
    $('gmNote').addEventListener('input', function () { $('gmNoteError').hidden = true; });
    $('gmRows').addEventListener('click', function (e) {
        var b = e.target.closest('[data-score]');
        if (!b) {
            return;
        }
        var a = answers.filter(function (x) { return String(x.id) === b.dataset.score; })[0];
        if (a) {
            openScore(a, b);
        }
    });
    $('gmRefresh').addEventListener('click', function () {
        if (examId) {
            loadAnswers(true);
        }
    });
    $('gmForm').addEventListener('submit', function (e) {
        e.preventDefault();
        assign();
    });
    $('gmToList').addEventListener('change', function () {
        $('gmToError').hidden = true;
        syncModal();
    });

    $('gmMode').addEventListener('change', syncModal);
    $('gmPlan').addEventListener('change', function (e) {
        var q = e.target.dataset.q;
        if (!q) {
            return;
        }
        questionPlan(chosenGraders()).forEach(function (x) { questionTo[x.qid] = x.to; });
        questionTo[q] = e.target.value;
        syncModal();
        $('gmPlan').querySelector('[data-q="' + q + '"]').focus();
    });

    // ---------- เริ่มต้น ----------
    start();
})();
