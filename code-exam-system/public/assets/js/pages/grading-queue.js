(function () {
    'use strict';

    var root = document.getElementById('gradingQueue');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var ACTIVE = ['assigned', 'in_progress', 'completed'];
    var POOL = 4;
    var LATE_DAYS = 7;
    var AUTO_NOTE = 'สร้างอัตโนมัติ';
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var kindLabels = { quiz: 'สอบย่อย', midterm: 'สอบกลางภาค', final: 'สอบปลายภาค', pre_post: 'สอบก่อน/หลังเรียน' };
    var stateLabels = { wait: 'รอตรวจ', doing: 'กำลังตรวจ', done: 'ตรวจแล้ว' };
    var statusBadge = { wait: ['รอตรวจ', 'badge--closed'], doing: ['กำลังตรวจ', 'ex-status--live'], done: ['ตรวจครบแล้ว', 'badge--published'] };
    var typeLabels = { essay: 'อัตนัย', short_answer: 'ตอบสั้น', matching: 'จับคู่', multiple_choice: 'ปรนัย', true_false: 'ถูก/ผิด' };
    var groups = [];
    var courses = {};
    var open = {};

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

    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) : '';
    }

    function toDate(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    function daysSince(v) {
        var d = toDate(v);
        if (!d) {
            return null;
        }
        var start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        var now = new Date();
        var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        return Math.max(0, Math.round((today - start) / 86400000));
    }

    function plain(html) {
        var d = document.createElement('div');
        d.innerHTML = html || '';
        return (d.textContent || '').replace(/\s+/g, ' ').trim();
    }

    function stateOf(ga) {
        if (ga.status === 'completed' || ga.current_score !== null) {
            return 'done';
        }
        return ga.status === 'in_progress' ? 'doing' : 'wait';
    }

    function emptyRows(title, sub) {
        var body = $('gqRows');
        body.textContent = '';
        var tr = el('tr');
        var td = el('td');
        td.colSpan = 6;
        var box = el('div', 'empty');
        box.appendChild(el('b', '', title));
        if (sub) {
            box.appendChild(el('span', 'muted', sub));
        }
        td.appendChild(box);
        tr.appendChild(td);
        body.appendChild(tr);
    }

    function setAlert(text) {
        $('gqError').querySelector('b').textContent = text || '';
        $('gqError').hidden = !text;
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

    // ---------- โหลดทีละไม่กี่ชุดสอบ ----------
    function eachLimited(list, fn) {
        var i = 0;
        function next() {
            if (i >= list.length) {
                return Promise.resolve();
            }
            var item = list[i++];
            return fn(item).then(next);
        }
        var runners = [];
        for (var k = 0; k < Math.min(POOL, list.length); k++) {
            runners.push(next());
        }
        return Promise.all(runners);
    }

    function load() {
        Promise.all([Api.get('/exams'), Api.get('/courses')]).then(function (rs) {
            var res = rs[0];
            if (!res.ok) {
                emptyRows('โหลดงานตรวจไม่สำเร็จ');
                setAlert(res.error.message || 'โหลดรายการชุดสอบไม่สำเร็จ');
                return;
            }
            (rs[1].ok ? rs[1].data.courses || [] : []).forEach(function (c) { courses[c.id_courses] = c; });
            var exams = (res.data.exams || []).filter(function (x) { return x.status !== 'draft'; });
            var done = 0;
            $('gqProgress').textContent = 'กำลังค้นหางานจาก ' + exams.length + ' ชุดสอบ…';
            return eachLimited(exams, function (x) {
                return Api.get('/exams/' + encodeURIComponent(x.id_exams) + '/grading-assignments?grader_id=self').then(function (r) {
                    done++;
                    $('gqProgress').textContent = 'กำลังค้นหางาน ' + done + '/' + exams.length + ' ชุดสอบ…';
                    var list = r.ok ? (r.data.assignments || []).filter(function (ga) { return ACTIVE.indexOf(ga.status) !== -1; }) : [];
                    if (list.length) {
                        groups.push(build(x, list));
                    }
                });
            }).then(function () {
                fillCourses();
                groups.sort(function (a, b) {
                    var la = a.counts.wait + a.counts.doing;
                    var lb = b.counts.wait + b.counts.doing;
                    if (!la !== !lb) {
                        return la ? -1 : 1;
                    }
                    if (la) {
                        return String(a.oldest).localeCompare(String(b.oldest));
                    }
                    return String(b.finished).localeCompare(String(a.finished));
                });
                render();
            });
        });
    }

    // ---------- จัดกลุ่มตามชุดสอบและโจทย์ ----------
    function build(exam, list) {
        var latest = {};
        list.forEach(function (ga) {
            var k = ga.attempt_answer_id;
            if (!latest[k] || Number(ga.id_grading_assignments) > Number(latest[k].id_grading_assignments)) {
                latest[k] = ga;
            }
        });
        var counts = { wait: 0, doing: 0, done: 0 };
        var byQ = {};
        var questions = [];
        var oldest = '';
        var finished = '';
        var notes = [];
        Object.keys(latest).map(function (k) { return latest[k]; }).sort(function (a, b) {
            return Number(a.attempt_answer_id) - Number(b.attempt_answer_id);
        }).forEach(function (ga) {
            var st = stateOf(ga);
            counts[st]++;
            if (st !== 'done' && ga.assigned_at && (!oldest || ga.assigned_at < oldest)) {
                oldest = ga.assigned_at;
            }
            if (st === 'done' && ga.completed_at && ga.completed_at > finished) {
                finished = ga.completed_at;
            }
            var note = String(ga.note || '').trim();
            if (st !== 'done' && note && note.indexOf(AUTO_NOTE) !== 0 && notes.indexOf(note) === -1) {
                notes.push(note);
            }
            var key = ga.question_text;
            if (!byQ[key]) {
                byQ[key] = { no: questions.length + 1, text: plain(ga.question_text), type: ga.question_type, max: Number(ga.max_score), counts: { wait: 0, doing: 0, done: 0 } };
                questions.push(byQ[key]);
            }
            byQ[key].counts[st]++;
        });
        var course = courses[exam.courses_id];
        return { exam: exam, course: course ? course.code : '', counts: counts, questions: questions, oldest: oldest, finished: finished, notes: notes };
    }

    // ---------- วาดหน้า ----------
    function fillCourses() {
        var sel = $('gqCourse');
        var seen = {};
        groups.forEach(function (g) {
            if (g.course && !seen[g.exam.courses_id]) {
                seen[g.exam.courses_id] = true;
                var c = courses[g.exam.courses_id];
                var o = el('option', '', c.code + ' ' + (c.name || ''));
                o.value = g.exam.courses_id;
                sel.appendChild(o);
            }
        });
    }

    function stateOfGroup(g) {
        if (g.counts.doing) {
            return 'doing';
        }
        return g.counts.wait ? 'wait' : 'done';
    }

    function render() {
        var total = { wait: 0, doing: 0, done: 0 };
        groups.forEach(function (g) {
            Object.keys(total).forEach(function (k) { total[k] += g.counts[k]; });
        });
        $('gqWait').textContent = total.wait;
        $('gqDoing').textContent = total.doing;
        $('gqDone').textContent = total.done;
        $('gqExams').textContent = groups.length;
        Array.prototype.forEach.call($('gqStatus').options, function (o) {
            var n = o.value ? total[o.value] : total.wait + total.doing + total.done;
            o.textContent = { wait: 'รอตรวจ', doing: 'กำลังตรวจ', done: 'ตรวจแล้ว', '': 'ทั้งหมด' }[o.value] + ' (' + n + ')';
        });

        var st = $('gqStatus').value;
        var course = $('gqCourse').value;
        var q = $('gqSearch').value.trim().toLowerCase();
        var shown = groups.filter(function (g) {
            if (st && !g.counts[st]) {
                return false;
            }
            if (course && String(g.exam.courses_id) !== course) {
                return false;
            }
            if (!q) {
                return true;
            }
            return g.exam.title.toLowerCase().indexOf(q) !== -1
                || g.course.toLowerCase().indexOf(q) !== -1
                || g.questions.some(function (x) { return x.text.toLowerCase().indexOf(q) !== -1; });
        });

        var body = $('gqRows');
        $('gqCount').textContent = shown.length ? 'แสดง ' + shown.length + ' จาก ' + groups.length + ' ชุดสอบ' : '';
        if (!shown.length) {
            if (!groups.length) {
                emptyRows('ยังไม่มีงานตรวจที่มอบหมายให้คุณ', 'ระบบมอบงานให้อาจารย์ผู้สอนของกลุ่มเรียนเมื่อนิสิตส่งข้อสอบ');
            } else if (st === 'wait' && !q && !course) {
                emptyRows('ไม่มีงานรอตรวจ', 'ตรวจครบทุกคำตอบที่ได้รับมอบหมายแล้ว');
            } else {
                emptyRows('ไม่พบงานตามตัวกรอง');
            }
            return;
        }
        body.textContent = '';
        shown.forEach(function (g) {
            body.appendChild(row(g));
            if (open[g.exam.id_exams]) {
                body.appendChild(detailRow(g, st));
            }
        });
    }

    function row(g) {
        var x = g.exam;
        var all = g.counts.wait + g.counts.doing + g.counts.done;
        var left = g.counts.wait + g.counts.doing;
        var tr = el('tr', left ? '' : 'gq-row--done');

        var title = el('td', 'gq-exam');
        var head = el('div', 'gq-exam__head');
        head.appendChild(el('b', '', x.title));
        head.appendChild(el('span', 'qb-pill ex-kind--' + x.kind, kindLabels[x.kind] || x.kind));
        title.appendChild(head);
        title.appendChild(el('small', 'muted', [g.course, x.close_at ? 'ปิดสอบ ' + when(x.close_at) : ''].filter(Boolean).join(' · ')));
        g.notes.forEach(function (n) {
            title.appendChild(el('span', 'gq-note', 'หมายเหตุ: ' + n));
        });
        var more = el('button', 'gq-more', (open[x.id_exams] ? 'ซ่อนรายข้อ' : 'ดูรายข้อ (' + g.questions.length + ' ข้อ)'));
        more.type = 'button';
        more.setAttribute('aria-expanded', String(!!open[x.id_exams]));
        more.addEventListener('click', function () {
            open[x.id_exams] = !open[x.id_exams];
            render();
        });
        title.appendChild(more);
        tr.appendChild(title);

        var prog = el('td', 'gq-prog');
        prog.appendChild(bar(g.counts.done, all));
        prog.appendChild(el('small', 'muted', 'ตรวจแล้ว ' + g.counts.done + '/' + all));
        tr.appendChild(prog);

        var wait = el('td', 'center');
        wait.appendChild(el('b', left ? 'gq-left' : 'muted', String(left)));
        tr.appendChild(wait);

        var ageCell = el('td', 'nowrap');
        var age = left ? daysSince(g.oldest) : null;
        if (age !== null) {
            ageCell.appendChild(el('span', age >= LATE_DAYS ? 'gq-age gq-age--late' : 'gq-age', age ? age + ' วัน' : 'วันนี้'));
        } else if (g.finished) {
            ageCell.appendChild(el('span', 'muted', 'เสร็จ ' + when(g.finished)));
        } else {
            ageCell.textContent = '—';
        }
        tr.appendChild(ageCell);

        var stc = el('td');
        var sb = statusBadge[stateOfGroup(g)];
        stc.appendChild(el('span', 'badge ' + sb[1], sb[0]));
        tr.appendChild(stc);

        var act = el('td', 'center');
        var go = el('a', 'btn btn--sm ' + (left ? 'btn--primary' : 'btn--secondary'), g.counts.doing ? 'ตรวจต่อ' : left ? 'เริ่มตรวจ' : 'ดูผลที่ตรวจ');
        go.href = Api.url('/exams?view=grading&exam=' + encodeURIComponent(x.id_exams));
        go.setAttribute('aria-label', go.textContent + ' ' + x.title);
        act.appendChild(go);
        tr.appendChild(act);
        return tr;
    }

    function detailRow(g, st) {
        var tr = el('tr', 'gq-detail');
        var td = el('td');
        td.colSpan = 6;
        var ul = el('ul', 'gq-qs');
        g.questions.filter(function (q) { return !st || q.counts[st]; }).forEach(function (q) {
            var li = el('li');
            li.appendChild(el('span', 'gq-qs__no', 'ข้อ ' + q.no));
            if (typeLabels[q.type]) {
                li.appendChild(el('span', 'gq-type', typeLabels[q.type]));
            }
            li.appendChild(el('span', 'gq-qs__text', q.text || '—'));
            var chips = el('span', 'gq-qs__chips');
            ['wait', 'doing', 'done'].forEach(function (k) {
                if (q.counts[k]) {
                    chips.appendChild(el('span', 'gq-chip gq-chip--' + k, stateLabels[k] + ' ' + q.counts[k]));
                }
            });
            li.appendChild(chips);
            ul.appendChild(li);
        });
        td.appendChild(ul);
        tr.appendChild(td);
        return tr;
    }

    // ---------- ตัวกรอง ----------
    $('gqStatus').addEventListener('change', render);
    $('gqCourse').addEventListener('change', render);
    $('gqSearch').addEventListener('input', render);

    // ---------- เริ่มต้น ----------
    load();
})();
