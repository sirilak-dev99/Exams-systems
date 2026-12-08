(function () {
    'use strict';

    var root = document.getElementById('examReport');
    var panel = document.getElementById('erPanel-grade');
    if (!window.Api || !root || !panel) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var examId = root.dataset.exam;
    var me = String(root.dataset.user || '');
    var ACTIVE = ['assigned', 'in_progress', 'completed'];
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var tabBtn = document.getElementById('erTab-grade');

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

    function setAlert(id, text) {
        var box = $(id);
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function num(v) {
        var n = Number(v);
        return Math.round(n * 100) / 100 + '';
    }

    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] : '';
    }

    function empty(text, sub) {
        var box = $('grEmpty');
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

    // ---------- ยังไม่มีคำตอบให้ตรวจ ----------
    function emptyNoQueue() {
        var box = $('grEmpty');
        box.textContent = '';
        var e = el('div', 'ed-panel empty gr-none');
        e.appendChild(el('b', '', 'ยังไม่มีคำตอบข้อเขียนให้ตรวจ'));
        e.appendChild(el('span', 'muted', 'คำตอบอัตนัย ตอบสั้น และจับคู่จะขึ้นที่นี่เมื่อนิสิตส่งข้อสอบแล้ว'));
        var a = el('a', 'btn btn--secondary', 'ดาวน์โหลดคำตอบข้อเขียน (Word)');
        a.href = Api.url('/reports/exams/' + encodeURIComponent(examId) + '/subjective-export');
        e.appendChild(a);
        box.appendChild(e);
    }

    // ---------- สถานะ ----------
    var answers = [];
    var questions = [];
    var qIndex = 0;
    var cur = null;
    var detail = null;
    var staff = [];

    var typeNames = { short_answer: 'ตอบสั้น', matching: 'จับคู่' };

    function isMine(a) {
        return !!a.ga && String(a.ga.grader_id) === me;
    }

    function graderName(a) {
        return a.ga ? a.ga.grader_name || 'ผู้ตรวจ' : 'ยังไม่มอบหมายผู้ตรวจ';
    }

    function stateOf(a) {
        if (a.score !== null || (a.ga && a.ga.status === 'completed')) {
            return 'done';
        }
        if (a.ga && a.ga.status === 'in_progress' && !isMine(a)) {
            return 'busy';
        }
        return 'wait';
    }

    function qLabel(i) {
        var q = questions[i];
        return 'ข้อเขียน ' + (i + 1) + (typeNames[q.type] ? ' (' + typeNames[q.type] + ')' : '') + ' · ' + num(q.max) + ' คะแนน';
    }

    function visible() {
        var q = questions[qIndex];
        if (!q) {
            return [];
        }
        return q.items.filter(function (a) { return !$('grMine').checked || isMine(a); });
    }

    // ---------- โหลดข้อมูล ----------
    function load(keepId) {
        var base = '/exams/' + encodeURIComponent(examId);
        return Promise.all([Api.get(base + '/essay-answers'), Api.get(base + '/grading-assignments')]).then(function (rs) {
            var res = rs[0];
            if (!res.ok) {
                $('grWork').hidden = true;
                empty('โหลดคำตอบข้อเขียนไม่สำเร็จ', res.error.message);
                return;
            }
            var gaOf = {};
            (rs[1].ok ? rs[1].data.assignments || [] : []).forEach(function (ga) {
                var k = ga.attempt_answer_id;
                if (ACTIVE.indexOf(ga.status) !== -1 && (!gaOf[k] || Number(ga.id_grading_assignments) > Number(gaOf[k].id_grading_assignments))) {
                    gaOf[k] = ga;
                }
            });
            var byAnswer = {};
            (res.data.answers || []).forEach(function (r) {
                var k = r.id_attempt_answers;
                if (!byAnswer[k]) {
                    byAnswer[k] = {
                        id: k,
                        ga: gaOf[k] || null,
                        text: r.answer_text,
                        score: r.score === null ? null : Number(r.score),
                        max: Number(r.max_score),
                        qid: r.exam_question_id,
                        question: r.question_text,
                        type: r.question_type
                    };
                }
            });
            answers = Object.keys(byAnswer).map(function (k) { return byAnswer[k]; }).sort(function (a, b) { return a.id - b.id; });
            var groups = {};
            questions = [];
            answers.forEach(function (a) {
                if (!groups[a.qid]) {
                    groups[a.qid] = { text: a.question || '', max: a.max, type: a.type, items: [] };
                    questions.push(groups[a.qid]);
                }
                groups[a.qid].items.push(a);
            });
            var waiting = answers.filter(function (a) { return stateOf(a) !== 'done'; }).length;
            Array.prototype.forEach.call(tabBtn.querySelectorAll('.gr-badge'), function (b) { b.remove(); });
            tabBtn.removeAttribute('aria-label');
            if (waiting) {
                tabBtn.appendChild(el('span', 'gr-badge', String(waiting)));
                tabBtn.setAttribute('aria-label', 'ตรวจข้อเขียน รอตรวจ ' + waiting + ' คำตอบ');
            }
            if (qIndex >= questions.length) {
                qIndex = 0;
            }
            renderSide();
            var list = visible();
            var next = keepId ? list.filter(function (a) { return String(a.id) === String(keepId); })[0] : null;
            open(next || list.filter(function (a) { return stateOf(a) === 'wait'; })[0] || list[0] || null);
        });
    }

    // ---------- แถบซ้าย ----------
    function renderSide() {
        var box = $('grQs');
        box.textContent = '';
        if (!questions.length) {
            box.appendChild(el('p', 'muted', 'ยังไม่มีคำตอบข้อเขียน'));
        }
        questions.forEach(function (q, i) {
            var done = q.items.filter(function (a) { return stateOf(a) === 'done'; }).length;
            var b = el('button', 'gr-q' + (i === qIndex ? ' is-on' : ''));
            b.type = 'button';
            b.dataset.q = i;
            b.setAttribute('aria-pressed', String(i === qIndex));
            b.appendChild(el('b', '', qLabel(i)));
            b.appendChild(el('span', 'muted', q.text.length > 60 ? q.text.slice(0, 58) + '…' : q.text));
            b.appendChild(el('small', '', 'ตรวจแล้ว ' + done + ' / ' + q.items.length));
            var bar = el('span', 'rc-meter');
            var fill = el('span', 'rc-meter__fill');
            fill.style.width = (q.items.length ? 100 * done / q.items.length : 0) + '%';
            bar.appendChild(fill);
            b.appendChild(bar);
            box.appendChild(b);
        });
        var gl = $('grGraders');
        gl.textContent = '';
        var q = questions[qIndex];
        var per = {};
        (q ? q.items : []).forEach(function (a) {
            var k = graderName(a);
            per[k] = per[k] || { n: 0, done: 0 };
            per[k].n++;
            if (stateOf(a) === 'done') {
                per[k].done++;
            }
        });
        Object.keys(per).forEach(function (k) {
            var li = el('li');
            li.appendChild(el('span', '', k));
            li.appendChild(el('span', 'muted', per[k].done + ' / ' + per[k].n));
            gl.appendChild(li);
        });
        if (!gl.children.length) {
            gl.appendChild(el('li', 'muted', '—'));
        }
        $('grWord').href = Api.url('/reports/exams/' + encodeURIComponent(examId) + '/subjective-export');
    }

    $('grQs').addEventListener('click', function (e) {
        var b = e.target.closest('[data-q]');
        if (!b) {
            return;
        }
        qIndex = Number(b.dataset.q);
        renderSide();
        var list = visible();
        open(list.filter(function (a) { return stateOf(a) === 'wait'; })[0] || list[0] || null);
    });

    $('grMine').addEventListener('change', function () {
        var list = visible();
        open(list.filter(function (a) { return stateOf(a) === 'wait'; })[0] || list[0] || null);
    });

    // ---------- เปิดคำตอบ ----------
    function open(a) {
        cur = a;
        setAlert('grError', '');
        if (!a) {
            $('grWork').hidden = true;
            if (!answers.length) {
                emptyNoQueue();
            } else {
                empty('ไม่มีคำตอบที่มอบหมายให้คุณในข้อนี้', 'เอาเครื่องหมายออกจาก "เฉพาะงานที่มอบหมายให้ฉัน" เพื่อดูทั้งหมด');
            }
            return;
        }
        empty('');
        $('grWork').hidden = false;
        var q = questions[qIndex];
        var list = visible();
        $('grQHead').textContent = qLabel(qIndex);
        $('grStem').textContent = q.text;
        renderGrid(list);
        $('grCur').textContent = 'คำตอบที่ ' + (list.indexOf(a) + 1) + ' จาก ' + list.length;
        $('grWho').textContent = (a.ga ? 'ผู้ตรวจ: ' : '') + graderName(a) + ' · ซ่อนชื่อนิสิตระหว่างตรวจ';
        $('grReassign').textContent = a.ga ? 'เปลี่ยนผู้ตรวจ' : 'มอบหมายผู้ตรวจ';
        $('grAnswer').textContent = a.text && String(a.text).trim() ? a.text : '(ไม่ได้ตอบ)';
        $('grAnswer').classList.toggle('muted', !(a.text && String(a.text).trim()));
        $('grPrev').disabled = list.indexOf(a) <= 0;
        $('grCrit').textContent = '';
        $('grSum').textContent = '…';
        Api.get('/attempt-answers/' + encodeURIComponent(a.id) + '/grading').then(function (res) {
            if (cur !== a) {
                return;
            }
            detail = res.ok ? res.data : null;
            var crit = detail && detail.rubric_details && detail.rubric_details.length
                ? detail.rubric_details.map(function (r) { return { name: r.criterion_name, max: Number(r.max_score), score: Number(r.score_given), comments: r.comments || '' }; })
                : savedCriteria(q.text, a.max);
            renderCrit(crit);
            $('grComment').value = crit[0] && crit[0].comments ? crit[0].comments : '';
            var scored = a.score !== null;
            $('grReasonBox').hidden = !scored;
            $('grReason').value = '';
            $('grReasonError').hidden = true;
            $('grReason').removeAttribute('aria-invalid');
            $('grSave').textContent = scored ? 'บันทึกการแก้คะแนน ›' : 'บันทึก แล้วไปคำตอบถัดไป ›';
            renderHistory(detail ? detail.score_versions || [] : []);
        });
        if (isMine(a) && a.ga.status === 'assigned') {
            Api.post('/grading-assignments/' + encodeURIComponent(a.ga.id_grading_assignments) + '/status', { status: 'in_progress' }, { quiet: true }).then(function (r) {
                if (r.ok) {
                    a.ga.status = 'in_progress';
                }
            });
        }
    }

    function renderGrid(list) {
        var box = $('grGrid');
        box.textContent = '';
        list.forEach(function (a, i) {
            var st = stateOf(a);
            var b = el('button', 'gr-cell gr-cell--' + st + (a === cur ? ' is-on' : ''));
            b.type = 'button';
            b.dataset.answer = a.id;
            var tip = 'คำตอบที่ ' + (i + 1) + ' · ' + (st === 'done' ? 'ตรวจแล้ว ' + num(a.score) + ' คะแนน' + (a.ga ? ' โดย ' + graderName(a) : '') : st === 'busy' ? graderName(a) + ' กำลังตรวจ' : 'รอตรวจ');
            b.title = tip;
            b.setAttribute('aria-label', tip);
            if (a === cur) {
                b.setAttribute('aria-current', 'true');
            }
            b.appendChild(el('b', '', String(i + 1)));
            b.appendChild(el('span', '', st === 'done' ? num(a.score) : st === 'busy' ? 'กำลังตรวจ' : 'รอ'));
            box.appendChild(b);
        });
    }

    $('grGrid').addEventListener('click', function (e) {
        var b = e.target.closest('[data-answer]');
        if (b) {
            open(answers.filter(function (a) { return String(a.id) === b.dataset.answer; })[0]);
        }
    });

    // ---------- เกณฑ์คะแนน ----------
    function criteriaKey(text) {
        return 'grCrit:' + examId + ':' + text.slice(0, 80);
    }

    function savedCriteria(text, max) {
        try {
            var v = JSON.parse(window.localStorage.getItem(criteriaKey(text)) || 'null');
            if (Array.isArray(v) && v.length) {
                return v.map(function (c) { return { name: c.name, max: c.max, score: null, comments: '' }; });
            }
        } catch (e) { /* ไม่มีที่เก็บ */ }
        return [{ name: 'คะแนนรวม', max: max, score: null, comments: '' }];
    }

    function renderCrit(list) {
        var box = $('grCrit');
        box.textContent = '';
        list.forEach(function (c, i) {
            var row = el('div', 'gr-crit__row');
            var name = el('input', 'input');
            name.value = c.name;
            name.maxLength = 155;
            name.dataset.f = 'name';
            name.setAttribute('aria-label', 'ชื่อเกณฑ์ที่ ' + (i + 1));
            var max = el('input', 'input gr-num');
            max.type = 'number';
            max.min = '0';
            max.step = '0.5';
            max.value = c.max;
            max.dataset.f = 'max';
            max.setAttribute('aria-label', 'คะแนนเต็มเกณฑ์ที่ ' + (i + 1));
            var score = el('input', 'input gr-num gr-num--score');
            score.type = 'number';
            score.min = '0';
            score.step = '0.5';
            score.value = c.score === null ? '' : c.score;
            score.dataset.f = 'score';
            score.setAttribute('aria-label', 'คะแนนที่ได้ เกณฑ์ที่ ' + (i + 1));
            var quick = el('span', 'gr-quick');
            [0, 0.5, 1].forEach(function (f) {
                var b = el('button', 'gr-chip', f === 0 ? '0' : f === 1 ? 'เต็ม' : 'ครึ่ง');
                b.type = 'button';
                b.dataset.frac = f;
                quick.appendChild(b);
            });
            var del = el('button', 'gr-del', '✕');
            del.type = 'button';
            del.dataset.del = i;
            del.setAttribute('aria-label', 'ลบเกณฑ์ที่ ' + (i + 1));
            del.hidden = list.length === 1;
            var label = el('div', 'gr-crit__name');
            label.appendChild(name);
            row.appendChild(label);
            var nums = el('div', 'gr-crit__nums');
            nums.appendChild(score);
            nums.appendChild(el('span', 'muted', '/'));
            nums.appendChild(max);
            nums.appendChild(quick);
            nums.appendChild(del);
            row.appendChild(nums);
            box.appendChild(row);
        });
        updateSum();
    }

    function readCrit() {
        return Array.prototype.map.call($('grCrit').querySelectorAll('.gr-crit__row'), function (row) {
            var v = function (f) { return row.querySelector('[data-f="' + f + '"]').value; };
            return { name: v('name').trim(), max: v('max') === '' ? NaN : Number(v('max')), score: v('score') === '' ? null : Number(v('score')), row: row };
        });
    }

    function updateSum() {
        var list = readCrit();
        var sum = list.reduce(function (s, c) { return s + (c.score || 0); }, 0);
        var max = list.reduce(function (s, c) { return s + (isNaN(c.max) ? 0 : c.max); }, 0);
        $('grSum').textContent = num(sum) + ' / ' + num(cur ? cur.max : max);
        $('grSum').classList.toggle('is-bad', !!cur && sum > cur.max);
    }

    $('grCrit').addEventListener('input', updateSum);
    $('grCrit').addEventListener('click', function (e) {
        var q = e.target.closest('[data-frac]');
        if (q) {
            var row = q.closest('.gr-crit__row');
            var max = Number(row.querySelector('[data-f="max"]').value) || 0;
            row.querySelector('[data-f="score"]').value = Math.round(max * Number(q.dataset.frac) * 2) / 2;
            updateSum();
            return;
        }
        var d = e.target.closest('[data-del]');
        if (d) {
            var list = readCrit().map(function (c) { return { name: c.name, max: c.max, score: c.score }; });
            list.splice(Number(d.dataset.del), 1);
            renderCrit(list);
        }
    });

    $('grAddCrit').addEventListener('click', function () {
        var list = readCrit().map(function (c) { return { name: c.name, max: c.max, score: c.score }; });
        list.push({ name: '', max: 1, score: null });
        renderCrit(list);
        var inputs = $('grCrit').querySelectorAll('[data-f="name"]');
        inputs[inputs.length - 1].focus();
    });

    // ---------- บันทึก ----------
    $('grForm').addEventListener('submit', function (e) {
        e.preventDefault();
        if (!cur) {
            return;
        }
        setAlert('grError', '');
        var list = readCrit();
        var bad = list.filter(function (c) { return !c.name || isNaN(c.max) || c.max < 0 || c.score === null || c.score < 0 || c.score > c.max; })[0];
        if (bad) {
            setAlert('grError', !bad.name ? 'กรอกชื่อเกณฑ์ให้ครบ' : bad.score === null ? 'ให้คะแนนทุกเกณฑ์ก่อนบันทึก' : 'คะแนนแต่ละเกณฑ์ต้องอยู่ระหว่าง 0 ถึงคะแนนเต็มของเกณฑ์');
            var f = bad.row.querySelector(!bad.name ? '[data-f="name"]' : '[data-f="score"]');
            f.focus();
            return;
        }
        var names = list.map(function (c) { return c.name.toLowerCase(); });
        if (names.some(function (n, i) { return names.indexOf(n) !== i; })) {
            setAlert('grError', 'ชื่อเกณฑ์ซ้ำกัน');
            return;
        }
        var sum = list.reduce(function (s, c) { return s + c.score; }, 0);
        if (sum > cur.max + 0.001) {
            setAlert('grError', 'คะแนนรวม ' + num(sum) + ' เกินคะแนนเต็มของข้อ (' + num(cur.max) + ')');
            return;
        }
        var reason = $('grReason').value.trim();
        if (cur.score !== null && !reason) {
            $('grReasonError').textContent = 'ระบุเหตุผลทุกครั้งที่แก้คะแนน';
            $('grReasonError').hidden = false;
            $('grReason').setAttribute('aria-invalid', 'true');
            $('grReason').focus();
            return;
        }
        $('grReasonError').hidden = true;
        $('grReason').removeAttribute('aria-invalid');
        var comment = $('grComment').value.trim();
        var body = {
            criteria: list.map(function (c, i) { return { criterion_name: c.name, max_score: c.max, score_given: c.score, comments: i === 0 && comment ? comment : null }; }),
            reason: reason || null,
            mark_completed: true
        };
        var mine = isMine(cur);
        if (mine) {
            body.grading_assignment_id = Number(cur.ga.id_grading_assignments);
        }
        try {
            window.localStorage.setItem(criteriaKey(questions[qIndex].text), JSON.stringify(list.map(function (c) { return { name: c.name, max: c.max }; })));
        } catch (err) { /* ไม่มีที่เก็บ */ }
        var btn = $('grSave');
        btn.disabled = true;
        var was = cur;
        Api.post('/attempt-answers/' + encodeURIComponent(cur.id) + '/rubric-grade', body).then(function (res) {
            btn.disabled = false;
            if (!res.ok) {
                setAlert('grError', res.error.message);
                return;
            }
            UI.toast('บันทึกคะแนน ' + num(sum) + ' / ' + num(was.max) + ' แล้ว' + (mine || !was.ga ? '' : ' (ตรวจแทนผู้ตรวจที่ได้รับมอบหมาย)'));
            var list2 = visible();
            var after = list2.slice(list2.indexOf(was) + 1).filter(function (a) { return stateOf(a) === 'wait'; })[0];
            load(was.score === null && after ? after.id : was.id);
        });
    });

    $('grPrev').addEventListener('click', function () {
        var list = visible();
        var i = list.indexOf(cur);
        if (i > 0) {
            open(list[i - 1]);
        }
    });

    function renderHistory(list) {
        var box = $('grHist');
        box.textContent = '';
        $('grHistBox').hidden = !list.length;
        list.slice().reverse().forEach(function (v) {
            var li = el('li');
            var t = el('div');
            t.appendChild(el('b', 'block', (v.old_score === null ? '—' : num(v.old_score)) + ' → ' + num(v.new_score) + ' คะแนน'));
            t.appendChild(el('small', 'muted', when(v.created_at) + ' · ' + (v.graded_by_name || '') + (v.reason ? ' · ' + v.reason : '')));
            li.appendChild(t);
            box.appendChild(li);
        });
    }

    // ---------- เปลี่ยนผู้ตรวจ ----------
    var modal = $('grModal');
    var lastTrigger = null;

    function closeModal() {
        modal.classList.remove('is-open');
        document.body.classList.remove('modal-open');
        if (lastTrigger) {
            lastTrigger.focus();
        }
    }

    $('grReassign').addEventListener('click', function () {
        if (!cur) {
            return;
        }
        lastTrigger = this;
        setAlert('grModalError', '');
        $('grModalTitle').textContent = cur.ga ? 'เปลี่ยนผู้ตรวจ' : 'มอบหมายผู้ตรวจ';
        modal.querySelector('.modal__head p').textContent = cur.ga
            ? 'คำตอบนี้จะย้ายไปให้ผู้ตรวจที่เลือก · ผู้ตรวจเดิมจะไม่เห็นงานนี้อีก'
            : 'คำตอบนี้จะขึ้นในหน้า "งานตรวจของฉัน" ของผู้ตรวจที่เลือก';
        var sel = $('grGrader');
        sel.textContent = '';
        var fill = function () {
            sel.textContent = '';
            staff.filter(function (s) { return !cur.ga || String(s.user_id) !== String(cur.ga.grader_id); }).forEach(function (s) {
                var o = el('option', '', s.display_name);
                o.value = s.user_id;
                sel.appendChild(o);
            });
            if (!sel.options.length) {
                var o = el('option', '', 'ไม่มีอาจารย์คนอื่นในกลุ่มเรียนของชุดสอบนี้');
                o.value = '';
                sel.appendChild(o);
            }
        };
        if (staff.length) {
            fill();
        } else {
            Api.get('/exams/' + encodeURIComponent(examId)).then(function (r) {
                var secs = r.ok ? r.data.sections || [] : [];
                return Promise.all(secs.map(function (s) { return Api.get('/sections/' + encodeURIComponent(s.sections_id) + '/staff'); }));
            }).then(function (rs) {
                var seen = {};
                (rs || []).forEach(function (r) {
                    (r.ok ? r.data.staff || [] : []).forEach(function (s) {
                        if (!seen[s.user_id]) {
                            seen[s.user_id] = true;
                            staff.push(s);
                        }
                    });
                });
                fill();
            });
        }
        modal.classList.add('is-open');
        document.body.classList.add('modal-open');
        sel.focus();
    });

    modal.addEventListener('click', function (e) {
        if (e.target === modal || e.target.closest('[data-modal-close]')) {
            closeModal();
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && modal.classList.contains('is-open')) {
            closeModal();
        }
    });

    $('grModalForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var gid = $('grGrader').value;
        if (!gid) {
            setAlert('grModalError', 'เลือกผู้ตรวจ');
            return;
        }
        var old = cur;
        Api.post('/exams/' + encodeURIComponent(examId) + '/grading-assignments', { attempt_answer_id: Number(old.id), grader_id: Number(gid) }).then(function (res) {
            if (!res.ok) {
                setAlert('grModalError', res.error.message);
                return null;
            }
            if (!old.ga) {
                return res;
            }
            return Api.post('/grading-assignments/' + encodeURIComponent(old.ga.id_grading_assignments) + '/status', { status: 'reassigned', note: 'เปลี่ยนผู้ตรวจ' });
        }).then(function (r) {
            if (!r) {
                return;
            }
            closeModal();
            UI.toast(old.ga ? 'เปลี่ยนผู้ตรวจแล้ว' : 'มอบหมายผู้ตรวจแล้ว');
            load(old.id);
        });
    });

    // ---------- เริ่มต้น: มาจากหน้างานตรวจของฉัน ----------
    if (new URLSearchParams(window.location.search).get('mine') === '1') {
        $('grMine').checked = true;
    }
    load();
})();
