(function () {
    'use strict';

    var root = document.getElementById('examDetail');
    var panel = document.getElementById('ecPanel');
    if (!window.Api || !root || !panel || !Api.can('exam.manage')) {
        return;
    }

    // ---------- ข้อความ ----------
    var examId = root.dataset.exam;
    var statusLabels = { active: 'ใช้งานอยู่', revoked: 'ยกเลิกแล้ว', expired: 'หมดอายุ' };
    var statusClass = { active: 'published', revoked: 'closed', expired: 'archived' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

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

    function setAlert(text) {
        var box = $('ecError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function parseSql(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):?(\d{2})?/.exec(v || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null;
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function when(v) {
        var d = parseSql(v);
        return d ? d.getDate() + ' ' + months[d.getMonth()] + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : '—';
    }

    // ---------- สถานะ ----------
    var exam = null;
    var sections = [];
    var codes = [];
    var timer = null;

    function sectionName(id) {
        if (!id) {
            return 'ทุกกลุ่มเรียน';
        }
        var s = sections.filter(function (x) { return String(x.sections_id) === String(id); })[0];
        return s ? 'กลุ่ม ' + s.section_no : 'กลุ่ม #' + id;
    }

    function stateOf(c) {
        if (c.status === 'active') {
            var until = parseSql(c.valid_until);
            return until && until > new Date() ? 'active' : 'expired';
        }
        return c.status;
    }

    // ---------- โหลดข้อมูล ----------
    function load() {
        return Promise.all([
            Api.get('/exams/' + encodeURIComponent(examId)),
            Api.get('/exams/' + encodeURIComponent(examId) + '/access-codes')
        ]).then(function (r) {
            if (!r[0].ok) {
                return;
            }
            exam = r[0].data.exam;
            sections = r[0].data.sections || [];
            if (!Number(exam.require_exam_code)) {
                panel.hidden = true;
                return;
            }
            panel.hidden = false;
            if (!r[1].ok) {
                setAlert(r[1].error.message);
                return;
            }
            codes = r[1].data.access_codes || [];
            var sel = $('ecSection');
            if (sel.options.length === 1) {
                sections.forEach(function (s) {
                    var o = el('option', '', 'กลุ่ม ' + s.section_no);
                    o.value = s.sections_id;
                    sel.appendChild(o);
                });
            }
            if (!$('ecTtl').value) {
                $('ecTtl').value = exam.access_code_ttl_min || 10;
            }
            var canMake = exam.status === 'draft' || exam.status === 'published';
            $('ecForm').hidden = !canMake;
            $('ecSub').textContent = canMake
                ? 'นิสิตต้องกรอกรหัส 5 ตัวนี้ก่อนเริ่มทำข้อสอบ · สร้างรหัสใหม่จะยกเลิกรหัสเดิมของกลุ่มเดียวกันทันที'
                : 'ชุดสอบนี้ปิดแล้ว จึงสร้างรหัสใหม่ไม่ได้';
            render();
        });
    }

    // ---------- วาดหน้า ----------
    function render() {
        var box = $('ecActive');
        box.textContent = '';
        var active = codes.filter(function (c) { return stateOf(c) === 'active'; });
        if (!active.length) {
            var e = el('div', 'empty empty--sm');
            e.appendChild(el('b', '', 'ยังไม่มีรหัสที่ใช้งานได้'));
            e.appendChild(el('span', 'muted', $('ecForm').hidden ? '' : 'กด "สร้างรหัสใหม่" ก่อนเริ่มสอบ แล้วแจ้งรหัสให้นิสิตในห้องสอบ'));
            box.appendChild(e);
        }
        active.forEach(function (c) {
            var card = el('div', 'ec-card');
            var info = el('div', 'ec-card__info');
            info.appendChild(el('span', 'muted', sectionName(c.sections_id)));
            info.appendChild(el('b', 'ec-code', c.access_code));
            var left = el('span', 'ec-left');
            left.dataset.until = c.valid_until;
            info.appendChild(left);
            card.appendChild(info);
            var btn = el('button', 'btn btn--danger-outline btn--sm', 'ยกเลิกรหัส');
            btn.type = 'button';
            btn.dataset.revoke = c.id_exam_access_codes;
            btn.setAttribute('aria-label', 'ยกเลิกรหัส ' + c.access_code + ' ของ' + sectionName(c.sections_id));
            card.appendChild(btn);
            box.appendChild(card);
        });
        tick();
        clearInterval(timer);
        timer = active.length ? setInterval(tick, 1000) : null;

        var body = $('ecHistory');
        body.textContent = '';
        $('ecHistTitle').textContent = 'ประวัติรหัสเข้าสอบ (' + codes.length + ')';
        if (!codes.length) {
            var tr0 = el('tr');
            var td0 = el('td', 'muted', 'ยังไม่เคยสร้างรหัส');
            td0.colSpan = 4;
            tr0.appendChild(td0);
            body.appendChild(tr0);
        }
        codes.slice(0, 20).forEach(function (c) {
            var st = stateOf(c);
            var tr = el('tr');
            tr.appendChild(el('td', 'code', c.access_code));
            tr.appendChild(el('td', '', sectionName(c.sections_id)));
            tr.appendChild(el('td', 'nowrap', when(c.valid_from) + ' – ' + when(c.valid_until).replace(/^.* /, '')));
            var td = el('td');
            td.appendChild(el('span', 'badge ex-status--' + statusClass[st], statusLabels[st] + (st === 'revoked' && c.revoked_at ? ' ' + when(c.revoked_at) : '')));
            tr.appendChild(td);
            body.appendChild(tr);
        });
    }

    function tick() {
        var expired = false;
        Array.prototype.forEach.call(panel.querySelectorAll('[data-until]'), function (n) {
            var ms = parseSql(n.dataset.until) - new Date();
            if (ms <= 0) {
                expired = true;
                return;
            }
            var s = Math.floor(ms / 1000);
            n.textContent = 'หมดอายุใน ' + Math.floor(s / 60) + ':' + pad(s % 60) + ' นาที';
            n.classList.toggle('is-low', s < 60);
        });
        if (expired) {
            render();
        }
    }

    // ---------- สร้างรหัส ----------
    $('ecForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var ttl = $('ecTtl');
        var err = $('ecTtlError');
        var v = Number(ttl.value);
        if (!ttl.value || !Number.isInteger(v) || v < 1 || v > 600) {
            err.textContent = 'กรอกจำนวนนาที 1–600';
            err.hidden = false;
            ttl.setAttribute('aria-invalid', 'true');
            ttl.focus();
            return;
        }
        err.hidden = true;
        ttl.removeAttribute('aria-invalid');
        var btn = $('ecNew');
        btn.disabled = true;
        setAlert('');
        var sec = $('ecSection').value;
        Api.post('/exams/' + encodeURIComponent(examId) + '/access-codes', { sections_id: sec ? Number(sec) : null, ttl_min: v }).then(function (res) {
            btn.disabled = false;
            if (!res.ok) {
                setAlert(res.error.message);
                return;
            }
            load().then(function () {
                var code = panel.querySelector('.ec-code');
                if (code) {
                    code.closest('.ec-card').classList.add('is-new');
                }
            });
        });
    });

    // ---------- ยกเลิกรหัส ----------
    $('ecActive').addEventListener('click', function (e) {
        var b = e.target.closest('[data-revoke]');
        if (!b) {
            return;
        }
        UI.ask('ยกเลิกรหัสนี้? นิสิตที่ยังไม่เริ่มสอบจะใช้รหัสนี้ไม่ได้อีก').then(function (yes) {
            if (!yes) {
                return;
            }
            b.disabled = true;
            Api.post('/access-codes/' + encodeURIComponent(b.dataset.revoke) + '/revoke', {}).then(function (res) {
                if (!res.ok) {
                    b.disabled = false;
                    setAlert(res.error.message);
                    return;
                }
                load();
            });
        });
    });

    // ---------- เริ่มต้น ----------
    load();
})();
