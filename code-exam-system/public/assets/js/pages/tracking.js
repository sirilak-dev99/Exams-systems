(function () {
    'use strict';

    var root = document.getElementById('tracking');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ตัวช่วย ----------
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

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
        return (Number(v) || 0).toLocaleString('th-TH');
    }

    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/.exec(v || '');
        return m ? Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543) + ' · ' + m[4] + ' น.' : '—';
    }

    function setError(text) {
        $('tkError').querySelector('b').textContent = text || '';
        $('tkError').hidden = !text;
    }

    function emptyRow(text) {
        var tr = el('tr');
        var td = el('td');
        td.colSpan = 5;
        var box = el('div', 'empty');
        box.appendChild(el('b', '', text));
        td.appendChild(box);
        tr.appendChild(td);
        $('tkRows').textContent = '';
        $('tkRows').appendChild(tr);
    }

    // ---------- สรุป ----------
    function renderStats(o) {
        var ex = (o.summary || {}).exams || {};
        $('tkAll').textContent = num((+ex.draft || 0) + (+ex.published || 0) + (+ex.closed || 0) + (+ex.archived || 0));
        $('tkAllSub').textContent = 'ร่าง ' + num(ex.draft) + ' · เผยแพร่ ' + num(ex.published) + (+ex.archived ? ' · เก็บถาวร ' + num(ex.archived) : '');
        $('tkOpen').textContent = num((o.live_exams || []).length);
        $('tkActive').textContent = num((o.security || {}).active_attempts_now);
        $('tkClosed').textContent = num(ex.closed);
    }

    // ---------- ชุดสอบที่เปิดอยู่ ----------
    function renderRows(list) {
        if (!list.length) {
            emptyRow('ตอนนี้ไม่มีชุดสอบที่อยู่ในช่วงเปิดสอบ');
            return;
        }
        var body = $('tkRows');
        body.textContent = '';
        list.forEach(function (x) {
            var all = Number(x.eligible_count) || 0;
            var done = Number(x.submitted_count) || 0;
            var pct = all ? Math.min(100, Math.round(done / all * 100)) : 0;
            var tr = el('tr');
            var name = el('td');
            name.appendChild(el('b', 'block', x.exam_title));
            name.appendChild(el('small', 'muted', [x.course_code, x.course_name].filter(Boolean).join(' ')));
            tr.appendChild(name);
            tr.appendChild(el('td', 'nowrap', when(x.close_at)));
            tr.appendChild(el('td', 'center', num(all)));
            tr.appendChild(el('td', 'center', num(x.in_progress_count)));
            var sent = el('td', 'tk-sent');
            sent.appendChild(el('span', '', num(done) + ' จาก ' + num(all) + ' คน (' + pct + '%)'));
            var bar = el('div', 'dash-live__bar');
            bar.setAttribute('aria-hidden', 'true');
            var fill = el('span');
            fill.style.width = pct + '%';
            bar.appendChild(fill);
            sent.appendChild(bar);
            tr.appendChild(sent);
            body.appendChild(tr);
        });
    }

    // ---------- โหลดข้อมูล ----------
    function load() {
        $('tkReload').disabled = true;
        Api.get('/api/admin/dashboard/overview').then(function (res) {
            $('tkReload').disabled = false;
            if (!res.ok) {
                setError('โหลดข้อมูลไม่สำเร็จ: ' + res.error.message);
                if (!$('tkAsOf').textContent) {
                    emptyRow('ไม่มีข้อมูล');
                }
                return;
            }
            setError('');
            renderStats(res.data || {});
            renderRows((res.data || {}).live_exams || []);
            var d = new Date();
            $('tkAsOf').textContent = 'ข้อมูลเมื่อ ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' น.';
        });
    }

    $('tkReload').addEventListener('click', load);
    load();
})();
