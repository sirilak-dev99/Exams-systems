(function () {
    'use strict';

    var root = document.getElementById('gradingQueue');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var ACTIVE = ['assigned', 'in_progress', 'completed'];
    var POOL = 4;
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var kindLabels = { quiz: 'สอบย่อย', midterm: 'สอบกลางภาค', final: 'สอบปลายภาค', pre_post: 'สอบก่อน/หลังเรียน' };
    var stateLabels = { wait: 'รอตรวจ', doing: 'กำลังตรวจ', done: 'ตรวจแล้ว' };
    var groups = [];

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

    function setAlert(text) {
        $('gqError').querySelector('b').textContent = text || '';
        $('gqError').hidden = !text;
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
        Api.get('/exams').then(function (res) {
            if (!res.ok) {
                $('gqProgress').textContent = '';
                setAlert(res.error.message || 'โหลดรายการชุดสอบไม่สำเร็จ');
                return;
            }
            var exams = (res.data.exams || []).filter(function (x) { return x.status !== 'draft' && x.status !== 'template'; });
            var done = 0;
            $('gqProgress').textContent = 'กำลังตรวจหางานจาก ' + exams.length + ' ชุดสอบ…';
            return eachLimited(exams, function (x) {
                return Api.get('/exams/' + encodeURIComponent(x.id_exams) + '/grading-assignments?grader_id=self').then(function (r) {
                    done++;
                    $('gqProgress').textContent = 'กำลังตรวจหางาน ' + done + '/' + exams.length + ' ชุดสอบ…';
                    var list = r.ok ? (r.data.assignments || []).filter(function (ga) { return ACTIVE.indexOf(ga.status) !== -1; }) : [];
                    if (list.length) {
                        groups.push(build(x, list));
                    }
                });
            }).then(function () {
                $('gqProgress').textContent = '';
                groups.sort(function (a, b) { return b.counts.wait + b.counts.doing - (a.counts.wait + a.counts.doing) || String(b.exam.close_at).localeCompare(String(a.exam.close_at)); });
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
        Object.keys(latest).forEach(function (k) {
            var ga = latest[k];
            var st = stateOf(ga);
            counts[st]++;
            var key = ga.question_text;
            if (!byQ[key]) {
                byQ[key] = { text: plain(ga.question_text), max: Number(ga.max_score), counts: { wait: 0, doing: 0, done: 0 } };
                questions.push(byQ[key]);
            }
            byQ[key].counts[st]++;
        });
        return { exam: exam, counts: counts, questions: questions };
    }

    // ---------- วาดหน้า ----------
    function filterValue() {
        var r = root.querySelector('input[name="gqStatus"]:checked');
        return r ? r.value : '';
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
        root.querySelectorAll('[data-count]').forEach(function (n) {
            var k = n.dataset.count;
            n.textContent = '(' + (k ? total[k] : total.wait + total.doing + total.done) + ')';
        });

        var st = filterValue();
        var q = $('gqSearch').value.trim().toLowerCase();
        var box = $('gqList');
        box.textContent = '';
        var shown = groups.filter(function (g) {
            if (st && !g.counts[st]) {
                return false;
            }
            if (!q) {
                return true;
            }
            return g.exam.title.toLowerCase().indexOf(q) !== -1 || g.questions.some(function (x) { return x.text.toLowerCase().indexOf(q) !== -1; });
        });

        if (!shown.length) {
            var e = el('div', 'card empty');
            if (!groups.length) {
                e.appendChild(el('b', '', 'ยังไม่มีงานตรวจที่มอบหมายให้คุณ'));
                e.appendChild(el('span', 'muted', 'ตอนนี้ระบบยังไม่สร้างงานตรวจให้อัตโนมัติเมื่อนิสิตส่งข้อสอบ · ระหว่างนี้ดาวน์โหลดคำตอบข้อเขียน (Word) ได้จากแท็บ "ตรวจข้อเขียน" ในรายงานผลสอบ'));
            } else {
                e.appendChild(el('b', '', st === 'wait' ? 'ตรวจครบแล้ว ไม่มีงานรอตรวจ 🎉' : 'ไม่พบงานตามตัวกรอง'));
            }
            box.appendChild(e);
            return;
        }
        shown.forEach(function (g) { box.appendChild(card(g, st)); });
    }

    function card(g, st) {
        var x = g.exam;
        var all = g.counts.wait + g.counts.doing + g.counts.done;
        var left = g.counts.wait + g.counts.doing;
        var c = el('article', 'gq-card' + (left ? '' : ' gq-card--done'));

        var head = el('div', 'gq-card__head');
        var t = el('div', 'gq-card__title');
        t.appendChild(el('h2', '', x.title));
        t.appendChild(el('p', 'muted', [kindLabels[x.kind] || x.kind, x.close_at ? 'ปิดสอบ ' + when(x.close_at) : ''].filter(Boolean).join(' · ')));
        head.appendChild(t);
        var go = el('a', 'btn ' + (left ? 'btn--primary' : 'btn--secondary'), g.counts.doing ? 'ตรวจต่อ' : left ? 'เริ่มตรวจ' : 'ดูที่ตรวจแล้ว');
        go.href = Api.url('/exams?report=' + encodeURIComponent(x.id_exams) + '&mine=1#grade');
        go.setAttribute('aria-label', go.textContent + ' ' + x.title);
        head.appendChild(go);
        c.appendChild(head);

        var bar = el('div', 'gq-bar');
        bar.setAttribute('role', 'progressbar');
        bar.setAttribute('aria-valuemin', '0');
        bar.setAttribute('aria-valuemax', String(all));
        bar.setAttribute('aria-valuenow', String(g.counts.done));
        bar.setAttribute('aria-label', 'ตรวจแล้ว ' + g.counts.done + ' จาก ' + all);
        var fill = el('span');
        fill.style.width = (all ? Math.round(g.counts.done / all * 100) : 0) + '%';
        bar.appendChild(fill);
        c.appendChild(bar);
        c.appendChild(el('p', 'gq-card__sum', 'ตรวจแล้ว ' + g.counts.done + ' จาก ' + all + ' คำตอบ' + (left ? ' · เหลือ ' + left : ' · ครบแล้ว')));

        var ul = el('ul', 'gq-qs');
        g.questions.filter(function (q) { return !st || q.counts[st]; }).forEach(function (q, i) {
            var li = el('li');
            li.appendChild(el('span', 'gq-qs__no', 'ข้อ ' + (i + 1)));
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
        c.appendChild(ul);
        return c;
    }

    // ---------- ตัวกรอง ----------
    root.addEventListener('change', function (e) {
        if (e.target.name === 'gqStatus') {
            render();
        }
    });
    $('gqSearch').addEventListener('input', render);

    load();
})();
