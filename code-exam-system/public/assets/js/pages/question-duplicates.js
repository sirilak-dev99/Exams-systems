(function () {
    'use strict';

    var root = document.getElementById('dupPage');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var MAX_PAIRS = 300;
    var typeLabels = { multiple_choice: 'ปรนัย', multi_select: 'เลือกหลายข้อ', true_false: 'ถูก/ผิด', short_answer: 'ตอบสั้น', essay: 'อัตนัย', matching: 'จับคู่' };
    var statusLabels = { draft: 'ฉบับร่าง', published: 'เผยแพร่', archived: 'เก็บถาวร' };
    var questions = [];
    var courses = {};
    var timer = null;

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

    function plain(html) {
        var d = document.createElement('div');
        d.innerHTML = html || '';
        return (d.textContent || '').replace(/\s+/g, ' ').trim();
    }

    function norm(text) {
        return text.toLowerCase().replace(/[\s​.,;:!?()[\]{}"'“”‘’\-–—_/\\…]+/g, '');
    }

    function code(id) {
        return 'Q-' + String(id).padStart(4, '0');
    }

    // ---------- ความคล้าย (Dice ของ bigram) ----------
    function bigrams(s) {
        var m = {};
        for (var i = 0; i < s.length - 1; i++) {
            var g = s.substr(i, 2);
            m[g] = (m[g] || 0) + 1;
        }
        return m;
    }

    function dice(a, b) {
        if (a.key === b.key) {
            return 1;
        }
        var total = a.len - 1 + b.len - 1;
        if (total <= 0) {
            return 0;
        }
        var hit = 0;
        Object.keys(a.grams).forEach(function (g) {
            if (b.grams[g]) {
                hit += Math.min(a.grams[g], b.grams[g]);
            }
        });
        return 2 * hit / total;
    }

    // ---------- ตรวจ ----------
    function run() {
        var level = Number($('qdLevel').value) / 100;
        var course = $('qdCourse').value;
        var withArchived = $('qdArchived').checked;
        var list = questions.filter(function (q) {
            return (!course || String(q.courses_id) === course) && (withArchived || q.status !== 'archived') && q.len > 3;
        });
        var byCourse = {};
        list.forEach(function (q) {
            (byCourse[q.courses_id] = byCourse[q.courses_id] || []).push(q);
        });
        var pairs = [];
        Object.keys(byCourse).forEach(function (cid) {
            var g = byCourse[cid];
            for (var i = 0; i < g.length; i++) {
                for (var j = i + 1; j < g.length; j++) {
                    var a = g[i];
                    var b = g[j];
                    if (Math.min(a.len, b.len) / Math.max(a.len, b.len) < level) {
                        continue;
                    }
                    var s = dice(a, b);
                    if (s >= level) {
                        pairs.push({ a: a, b: b, score: s });
                    }
                }
            }
        });
        pairs.sort(function (x, y) { return y.score - x.score || x.a.id_questions - y.a.id_questions; });
        render(pairs, list.length);
    }

    function render(pairs, checked) {
        var box = $('qdList');
        box.textContent = '';
        var exact = pairs.filter(function (p) { return p.score === 1; }).length;
        $('qdSum').textContent = 'ตรวจ ' + checked.toLocaleString('th-TH') + ' ข้อ · พบ ' + pairs.length.toLocaleString('th-TH') + ' คู่' + (exact ? ' (เหมือนกันทุกตัวอักษร ' + exact + ' คู่)' : '');
        if (!pairs.length) {
            var e = el('div', 'empty empty--sm');
            e.appendChild(el('b', '', checked ? 'ไม่พบข้อสอบที่ซ้ำหรือคล้ายกัน' : 'ยังไม่มีข้อสอบให้ตรวจ'));
            if (checked) {
                e.appendChild(el('span', 'muted', 'ลองลดเกณฑ์ความคล้าย หากต้องการหาข้อที่ใกล้เคียงมากขึ้น'));
            }
            box.appendChild(e);
            return;
        }
        pairs.slice(0, MAX_PAIRS).forEach(function (p) {
            var card = el('article', 'qd-pair');
            var head = el('div', 'qd-pair__head');
            var pct = Math.round(p.score * 100);
            head.appendChild(el('span', 'qd-score' + (pct === 100 ? ' qd-score--same' : pct >= 90 ? ' qd-score--high' : ''), pct === 100 ? 'เหมือนกัน' : 'คล้าย ' + pct + '%'));
            var c = courses[p.a.courses_id];
            head.appendChild(el('span', 'muted', c ? c.code + ' ' + c.name : ''));
            card.appendChild(head);
            var cols = el('div', 'qd-pair__cols');
            [p.a, p.b].forEach(function (q) {
                var side = el('div', 'qd-q');
                var meta = el('div', 'qd-q__meta');
                var link = el('a', 'qd-q__code', code(q.id_questions));
                link.href = Api.url('/questions?view=' + encodeURIComponent(q.id_questions));
                link.target = '_blank';
                link.rel = 'noopener';
                meta.appendChild(link);
                meta.appendChild(el('span', 'badge ex-status--' + q.status, statusLabels[q.status] || q.status));
                meta.appendChild(el('span', 'muted', typeLabels[q.type] || q.type));
                side.appendChild(meta);
                side.appendChild(el('p', 'qd-q__text', q.plain));
                cols.appendChild(side);
            });
            card.appendChild(cols);
            if (p.a.type === 'matching' || p.a.scenario_id || p.b.scenario_id) {
                card.appendChild(el('p', 'qd-pair__hint muted', p.a.type === 'matching' ? 'ข้อจับคู่มักใช้โจทย์คำสั่งเดียวกัน · กดดูข้อสอบเพื่อเทียบคู่คำตอบก่อนตัดสินว่าซ้ำ' : 'ข้อในสถานการณ์อาจมีโจทย์สั้นคล้ายกัน · กดดูข้อสอบเพื่อเทียบตัวเลือกก่อนตัดสินว่าซ้ำ'));
            }
            box.appendChild(card);
        });
        if (pairs.length > MAX_PAIRS) {
            box.appendChild(el('p', 'muted', 'แสดง ' + MAX_PAIRS + ' คู่แรกที่คล้ายที่สุด · เพิ่มเกณฑ์ความคล้ายหรือเลือกรายวิชาเพื่อดูส่วนที่เหลือ'));
        }
    }

    function schedule() {
        $('qdLevelText').textContent = $('qdLevel').value + '%';
        clearTimeout(timer);
        timer = setTimeout(run, 150);
    }

    // ---------- โหลด ----------
    Promise.all([Api.get('/questions'), Api.get('/courses')]).then(function (r) {
        if (!r[0].ok) {
            $('qdSum').textContent = '';
            var e = el('div', 'alert alert--danger');
            e.setAttribute('role', 'alert');
            e.appendChild(el('b', '', r[0].error.message || 'โหลดข้อสอบไม่สำเร็จ'));
            $('qdList').appendChild(e);
            return;
        }
        (r[1].ok ? r[1].data.courses || [] : []).forEach(function (c) {
            courses[c.id_courses] = c;
        });
        questions = (r[0].data.questions || []).filter(function (q) { return !q.deleted_at; }).map(function (q) {
            q.plain = plain(q.text);
            q.key = norm(q.plain);
            q.len = q.key.length;
            q.grams = bigrams(q.key);
            return q;
        });
        var used = {};
        questions.forEach(function (q) { used[q.courses_id] = true; });
        var sel = $('qdCourse');
        Object.keys(used).map(function (id) { return courses[id] || { id_courses: id, code: '#' + id, name: '' }; })
            .sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); })
            .forEach(function (c) {
                var o = el('option', '', (c.code + ' ' + c.name).trim());
                o.value = c.id_courses;
                sel.appendChild(o);
            });
        run();
    });

    $('qdLevel').addEventListener('input', schedule);
    $('qdCourse').addEventListener('change', schedule);
    $('qdArchived').addEventListener('change', schedule);
})();
