(function () {
    'use strict';

    var root = document.getElementById('examProctor');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var examId = root.dataset.exam;
    var stLabels = { in_progress: 'กำลังทำ', submitted: 'ส่งแล้ว', not_taken: 'ยังไม่เข้าสอบ' };
    var stClass = { in_progress: 'live', submitted: 'published', not_taken: 'archived' };
    var examLabels = { live: 'กำลังสอบ', before: 'รอเริ่มสอบ', ended: 'หมดเวลาสอบ', closed: 'ปิดการสอบ', archived: 'เก็บถาวร', draft: 'ฉบับร่าง' };
    var examClass = { live: 'live', before: 'draft', ended: 'archived', closed: 'closed', archived: 'archived', draft: 'draft' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var REFRESH_MS = 10000;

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

    function parseSql(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):?(\d{2})?/.exec(v || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null;
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function hm(d) {
        return pad(d.getHours()) + ':' + pad(d.getMinutes());
    }

    function dayTime(v) {
        var d = parseSql(v);
        return d ? d.getDate() + ' ' + months[d.getMonth()] + ' ' + hm(d) : '—';
    }

    function span(ms) {
        var s = Math.max(0, Math.floor(ms / 1000));
        if (s >= 86400) {
            return Math.floor(s / 86400) + ' วัน ' + Math.floor(s / 3600) % 24 + ' ชม.';
        }
        var h = Math.floor(s / 3600);
        return (h ? h + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + pad(s % 60);
    }

    function num(v) {
        return String(Math.round(Number(v) * 100) / 100);
    }

    // ---------- สถานะ ----------
    var detail = null;
    var offering = null;
    var students = [];
    var codes = [];
    var filter = '';
    var kpis = Array.prototype.slice.call(root.querySelectorAll('[data-pc-st]'));
    var lastLoad = null;
    var lastSig = null;
    var away = {};
    var needCode = false;
    var codesLoaded = false;

    // ---------- โหลดข้อมูล ----------
    function loadAll() {
        if (!/^\d+$/.test(examId) || examId === '0') {
            setAlert('pcError', 'ไม่พบชุดสอบที่ต้องการ');
            return;
        }
        Promise.all([
            Api.get('/exams/' + encodeURIComponent(examId)),
            Api.get('/course-offerings')
        ]).then(function (r) {
            if (!r[0].ok) {
                UI.loadFailed($('pcError'), r[0], { href: '/exams', label: '← กลับไปจัดการชุดสอบ' });
                return;
            }
            detail = r[0].data;
            var x = detail.exam;
            offering = (r[1].ok ? r[1].data.course_offerings || [] : []).filter(function (o) { return String(o.id_course_offerings) === String(x.course_offerings_id); })[0] || null;
            var sel = $('pcSection');
            (detail.sections || []).forEach(function (s) {
                var o = el('option', '', 'กลุ่ม ' + s.section_no);
                o.value = s.sections_id;
                sel.appendChild(o);
            });
            $('pcBody').hidden = false;
            $('pcDetail').href = Api.url('/exams?exam=' + encodeURIComponent(x.id_exams));
            $('pcCrumb').textContent = x.title;
            $('pcTitle').textContent = x.title;
            document.title = 'คุมสอบ ' + x.title + ' · ' + document.title.split('·').slice(1).join('·').trim();
            needCode = Number(x.require_exam_code) === 1;
            renderHead();
            refresh();
            loadCodes();
            loadReleases();
            loadEvents();
            setInterval(refresh, REFRESH_MS);
            setInterval(tick, 1000);
            reopenFix();
        });
    }

    // ---------- กลับมาจากหน้าแก้ข้อสอบ ----------
    function reopenFix() {
        var params = new URLSearchParams(window.location.search);
        var fix = params.get('fix');
        if (!fix) {
            return;
        }
        params.delete('fix');
        window.history.replaceState(null, '', window.location.pathname + '?' + params.toString() + window.location.hash);
        if ($('pcFixOpen').hidden || !(detail.questions || []).some(function (q) { return String(q.id_exam_questions) === fix; })) {
            return;
        }
        $('pcFixOpen').click();
        $('pcFixQ').value = fix;
        loadVersions();
    }

    // ---------- ลิงก์เข้าสอบ ----------
    $('pcLink').addEventListener('click', function () {
        var link = Api.url('/student/exams?exam=' + encodeURIComponent(examId));
        UI.copy(link, 'คัดลอกลิงก์เข้าสอบแล้ว · ส่งให้นิสิตเปิดด้วยบัญชีของตัวเอง (บัญชีอาจารย์เปิดไม่ได้)');
    });

    function refresh() {
        Api.get('/reports/exams/' + encodeURIComponent(examId) + '/scores').then(function (res) {
            if (!res.ok) {
                setAlert('pcError', res.error.message);
                return;
            }
            var next = res.data.students || [];
            if (seeing) {
                loadSee();
            }
            var sig = JSON.stringify(next);
            if (sig === lastSig) {
                return;
            }
            lastSig = sig;
            students = next;
            loadAway();
            lastLoad = new Date();
            $('pcUpdated').textContent = 'ข้อมูลเปลี่ยนล่าสุด ' + clock(lastLoad) + ' น. · ตรวจอัตโนมัติทุก ' + (REFRESH_MS / 1000) + ' วินาที';
            renderRows();
        });
    }

    // ---------- ออกนอกหน้าสอบ ----------
    function loadAway() {
        students.forEach(function (s) {
            var n = Number(s.switch_count) || 0;
            var id = s.id_attempts;
            if (!id || !n || (away[id] && away[id].n === n)) {
                return;
            }
            away[id] = { n: n, sec: away[id] ? away[id].sec : null, last: away[id] ? away[id].last : null };
            Api.get('/attempts/' + encodeURIComponent(id) + '/proctor-status', { quiet: true }).then(function (res) {
                if (!res.ok) {
                    return;
                }
                away[id] = { n: Number(res.data.switch_count) || n, sec: Number(res.data.away_seconds) || 0, last: res.data.last_switch_at || null };
                renderRows();
            });
        });
    }

    function isWatch(s) {
        var info = away[s.id_attempts] || {};
        return !!s.id_attempts && s.participation_status !== 'not_taken' && (Number(s.switch_count) >= 3 || (info.sec || 0) >= 60);
    }

    function duration(sec) {
        var m = Math.floor(sec / 60);
        var s = sec % 60;
        return m ? m + ' นาที' + (s ? ' ' + s + ' วิ' : '') : s + ' วิ';
    }

    function awayCell(s, st) {
        var td = el('td', 'nowrap');
        var n = Number(s.switch_count) || 0;
        if (st === 'not_taken' || !s.id_attempts) {
            td.textContent = '—';
            return td;
        }
        if (!n) {
            td.appendChild(el('span', 'pc-away pc-away--none', 'ไม่มี'));
            return td;
        }
        var info = away[s.id_attempts] || {};
        var see = el('button', 'pc-away pc-away--btn' + (isWatch(s) ? ' pc-away--warn' : ''), n + ' ครั้ง');
        see.type = 'button';
        see.dataset.see = s.id_attempts;
        see.setAttribute('aria-label', 'ออกนอกหน้าสอบ ' + n + ' ครั้ง ดูรายละเอียด ' + s.display_name);
        td.appendChild(see);
        var last = info.last ? parseSql(info.last) : null;
        var note = [];
        if (info.sec) {
            note.push('รวม ' + duration(info.sec));
        }
        if (last) {
            note.push('ล่าสุด ' + String(last.getHours()).padStart(2, '0') + ':' + String(last.getMinutes()).padStart(2, '0'));
        }
        if (note.length) {
            td.appendChild(el('small', 'block muted', note.join(' · ')));
        }
        td.title = 'ออกนอกหน้าสอบ ' + n + ' ครั้ง' + (info.sec ? ' รวม ' + duration(info.sec) : '') + ' · ใช้เป็นข้อสังเกต ไม่ใช่หลักฐานทุจริต';
        return td;
    }

    // ---------- หัวคุมสอบ ----------
    function statusOf() {
        var x = detail.exam;
        var now = new Date();
        var open = parseSql(x.open_at);
        var close = parseSql(x.close_at);
        if (x.status !== 'published') {
            return x.status;
        }
        if (open && now < open) {
            return 'before';
        }
        return close && now > close ? 'ended' : 'live';
    }

    function renderHead() {
        var x = detail.exam;
        var close = parseSql(x.close_at);
        var open = parseSql(x.open_at);
        var meta = $('pcMeta');
        meta.textContent = '';
        [
            offering ? ['book', offering.course_code + ' ' + offering.course_name] : null,
            (detail.sections || []).length ? ['users', 'กลุ่ม ' + detail.sections.map(function (s) { return s.section_no; }).join(', ')] : null,
            ['list', detail.total_questions + ' ข้อ · ' + num(detail.total_score) + ' คะแนน'],
            ['clock', x.duration_min + ' นาทีต่อคน']
        ].filter(Boolean).forEach(function (m) {
            meta.appendChild(el('li', 'pc-meta__' + m[0], m[1]));
        });
        $('pcWindow').textContent = open && close
            ? 'ช่วงสอบ ' + dayTime(x.open_at) + ' – ' + (open.toDateString() === close.toDateString() ? hm(close) : dayTime(x.close_at)) + ' น.'
            : '';
        var st = statusOf();
        $('pcStatus').className = 'badge ex-status--' + (examClass[st] || 'archived');
        $('pcStatus').textContent = examLabels[st] || st;
        $('pcClose').hidden = x.status !== 'published';
        $('pcFixOpen').hidden = x.status !== 'published';
        $('pcNewCode').hidden = !needCode || (x.status !== 'published' && x.status !== 'draft');
        tick();
        renderCodes();
    }

    function tick() {
        if (!detail) {
            return;
        }
        var x = detail.exam;
        var st = statusOf();
        var labels = { live: 'ปิดรับคำตอบในอีก', before: 'เริ่มสอบในอีก', ended: 'หมดเวลาสอบแล้ว' };
        $('pcClockBox').className = 'pc-clock pc-clock--' + st;
        $('pcClockLabel').textContent = labels[st] || 'สถานะการสอบ';
        var clockBox = $('pcClock');
        if (st === 'live' || st === 'before') {
            UI.countdown(clockBox, parseSql(st === 'live' ? x.close_at : x.open_at) - new Date());
        } else {
            clockBox.classList.remove('cd');
            delete clockBox.dataset.cdKey;
            clockBox.removeAttribute('aria-label');
            clockBox.textContent = st === 'ended' ? 'ยังไม่ได้กดปิดการสอบ' : st === 'draft' ? 'ยังเป็นฉบับร่าง' : 'ปิดการสอบแล้ว';
        }
        var expired = false;
        Array.prototype.forEach.call($('pcCodes').querySelectorAll('[data-until]'), function (n) {
            var ms = parseSql(n.dataset.until) - new Date();
            if (ms <= 0) {
                expired = true;
                return;
            }
            n.textContent = 'ใช้ได้อีก ' + span(ms);
            var row = n.closest('.pc-code__row');
            row.classList.toggle('is-low', ms < 60000);
            var bar = row.querySelector('.pc-code__bar span');
            var total = parseSql(n.dataset.until) - parseSql(n.dataset.from);
            if (bar && total > 0) {
                bar.style.width = Math.max(0, Math.min(100, ms / total * 100)) + '%';
            }
        });
        if (expired) {
            loadCodes();
        }
        Array.prototype.forEach.call($('pcRows').querySelectorAll('[data-student-deadline]'), function (n) {
            var ms = parseSql(n.dataset.studentDeadline) - new Date();
            if (ms <= 0) {
                n.textContent = 'หมดเวลา';
                n.classList.add('is-warn');
            } else {
                n.textContent = 'เหลือ ' + span(ms);
                n.classList.toggle('is-warn', ms < 300000);
            }
        });
    }

    function clock(d) {
        return [d.getHours(), d.getMinutes(), d.getSeconds()].map(function (n) { return String(n).padStart(2, '0'); }).join(':');
    }

    // ---------- รหัสเข้าสอบ ----------
    function activeCodes() {
        var now = new Date();
        return codes.filter(function (c) { return c.status === 'active' && parseSql(c.valid_until) > now; });
    }

    function sectionName(id) {
        var sec = (detail.sections || []).filter(function (s) { return String(s.sections_id) === String(id); })[0];
        return sec ? 'กลุ่ม ' + sec.section_no : 'ทุกกลุ่มเรียน';
    }

    function loadCodes() {
        if (!needCode) {
            renderCodes();
            return;
        }
        Api.get('/exams/' + encodeURIComponent(examId) + '/access-codes').then(function (res) {
            codes = res.ok ? res.data.access_codes || [] : [];
            codesLoaded = true;
            renderCodes();
        });
    }

    function renderCodes() {
        var box = $('pcCodes');
        box.textContent = '';
        if (!needCode) {
            var off = el('div', 'pc-code__empty');
            off.appendChild(el('b', '', 'ชุดสอบนี้ไม่ใช้รหัสเข้าสอบ'));
            off.appendChild(el('span', '', 'นิสิตที่มีสิทธิ์เข้าสอบผ่านลิงก์ได้เลย'));
            box.appendChild(off);
            return;
        }
        if (!codesLoaded) {
            box.appendChild(el('p', 'muted', 'กำลังโหลดรหัสเข้าสอบ…'));
            return;
        }
        var list = activeCodes();
        var canEdit = !$('pcNewCode').hidden;
        if (!list.length) {
            var empty = el('div', 'pc-code__empty');
            empty.appendChild(el('b', '', 'ยังไม่มีรหัสที่ใช้ได้'));
            empty.appendChild(el('span', '', canEdit
                ? 'นิสิตเริ่มสอบหรือกลับเข้าสอบไม่ได้จนกว่าจะกด "สร้างรหัสใหม่"'
                : 'การสอบนี้ไม่ได้เปิดอยู่'));
            box.appendChild(empty);
            renderPastCodes(box);
            return;
        }
        list.forEach(function (c) {
            var row = el('div', 'pc-code__row');
            var top = el('div', 'pc-code__top');
            top.appendChild(el('span', 'pc-code__scope', 'ใช้กับ' + sectionName(c.sections_id)));
            var left = el('span', 'pc-code__left');
            left.dataset.until = c.valid_until;
            left.dataset.from = c.valid_from;
            top.appendChild(left);
            row.appendChild(top);
            var main = el('div', 'pc-code__main');
            var tiles = el('div', 'pc-code__tiles');
            tiles.setAttribute('role', 'text');
            tiles.setAttribute('aria-label', 'รหัส ' + c.access_code.split('').join(' '));
            c.access_code.split('').forEach(function (ch) {
                var t = el('span', 'pc-code__tile', ch);
                t.setAttribute('aria-hidden', 'true');
                tiles.appendChild(t);
            });
            main.appendChild(tiles);
            if (canEdit) {
                var btn = el('button', 'btn btn--danger-outline', 'ปิดรหัส');
                btn.type = 'button';
                btn.dataset.revoke = c.id_exam_access_codes;
                btn.dataset.code = c.access_code;
                btn.setAttribute('aria-label', 'ปิดรหัส ' + c.access_code + ' ก่อนหมดเวลา');
                main.appendChild(btn);
            }
            row.appendChild(main);
            var bar = el('div', 'pc-code__bar');
            bar.setAttribute('aria-hidden', 'true');
            bar.appendChild(el('span'));
            row.appendChild(bar);
            box.appendChild(row);
        });
        renderPastCodes(box);
        tick();
    }

    function renderPastCodes(box) {
        var live = activeCodes();
        var past = codes.filter(function (c) { return live.indexOf(c) === -1; }).slice(0, 3);
        if (!past.length) {
            return;
        }
        var wrap = el('div', 'pc-past');
        wrap.appendChild(el('span', 'pc-past__title', 'รหัสก่อนหน้า'));
        var ul = el('ul');
        past.forEach(function (c) {
            var li = el('li');
            li.appendChild(el('b', 'pc-past__code', c.access_code));
            li.appendChild(el('span', '', sectionName(c.sections_id)));
            var closed = c.status === 'revoked';
            li.appendChild(el('span', 'pc-past__st' + (closed ? ' is-closed' : ''), closed
                ? 'ปิดแล้ว ' + (c.revoked_at ? hm(parseSql(c.revoked_at)) + ' น.' : '')
                : 'หมดอายุ ' + hm(parseSql(c.valid_until)) + ' น.'));
            ul.appendChild(li);
        });
        wrap.appendChild(ul);
        box.appendChild(wrap);
    }

    $('pcNewCode').addEventListener('click', function () {
        var b = this;
        var current = activeCodes();
        (current.length ? UI.ask('สร้างรหัสใหม่?\nรหัส ' + current.map(function (c) { return c.access_code; }).join(', ') + ' จะใช้ไม่ได้ทันที') : Promise.resolve(true)).then(function (yes) {
            if (!yes) {
                return;
            }
            b.disabled = true;
            b.setAttribute('aria-busy', 'true');
            Api.post('/exams/' + encodeURIComponent(examId) + '/access-codes', {}).then(function (res) {
                b.disabled = false;
                b.removeAttribute('aria-busy');
                if (!res.ok) {
                    setAlert('pcError', res.error.message);
                    return;
                }
                setAlert('pcError', '');
                UI.toast(current.length ? 'สร้างรหัสใหม่แล้ว · รหัสเดิมใช้ไม่ได้แล้ว' : 'สร้างรหัสเข้าสอบแล้ว');
                loadCodes();
            });
        });
    });

    $('pcCodes').addEventListener('click', function (e) {
        var b = e.target.closest('[data-revoke]');
        if (!b) {
            return;
        }
        UI.ask('ปิดรหัส ' + b.dataset.code + ' ตอนนี้เลย?\nนิสิตจะใช้รหัสนี้เริ่มสอบหรือกลับเข้าสอบไม่ได้ทันที\nนิสิตที่กำลังทำข้อสอบอยู่ทำต่อได้ตามปกติ').then(function (yes) {
            if (!yes) {
                return;
            }
            b.disabled = true;
            Api.post('/access-codes/' + encodeURIComponent(b.dataset.revoke) + '/revoke', {}).then(function (res) {
                if (!res.ok) {
                    b.disabled = false;
                    setAlert('pcError', res.error.message);
                    return;
                }
                setAlert('pcError', '');
                UI.toast('ปิดรหัส ' + b.dataset.code + ' แล้ว');
                loadCodes();
                $('pcNewCode').focus();
            });
        });
    });

    // ---------- รายชื่อนิสิต ----------
    function renderRows() {
        var count = { in_progress: 0, submitted: 0, not_taken: 0 };
        students.forEach(function (s) { count[s.participation_status]++; });
        $('pcLive').textContent = count.in_progress;
        $('pcDone').textContent = count.submitted;
        $('pcWait').textContent = count.not_taken;
        $('pcAll').textContent = students.length;
        var watch = students.filter(isWatch).length;
        $('pcWatch').textContent = watch;
        $('pcWatch').closest('.qbk-kpi').classList.toggle('is-watch', watch > 0);
        var all = students.length || 1;
        $('pcBarDone').style.width = (count.submitted / all * 100) + '%';
        $('pcBarLive').style.width = (count.in_progress / all * 100) + '%';
        $('pcProgressText').textContent = 'ส่งแล้ว ' + count.submitted + ' จาก ' + students.length + ' คน'
            + (students.length ? ' (' + Math.round(count.submitted / students.length * 100) + '%)' : '')
            + (count.in_progress ? ' · กำลังทำอยู่ ' + count.in_progress + ' คน' : '');

        kpis.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.pcSt === filter)); });
        var chips = $('pcChips');
        chips.textContent = '';
        [['', 'ทั้งหมด', students.length], ['in_progress', 'กำลังทำ', count.in_progress], ['not_taken', 'ยังไม่เข้าสอบ', count.not_taken], ['submitted', 'ส่งแล้ว', count.submitted], ['watch', 'ควรจับตา', watch]].forEach(function (c) {
            var b = el('button', 'er-chip' + (filter === c[0] ? ' is-on' : ''), c[1] + ' ' + c[2]);
            b.type = 'button';
            b.dataset.st = c[0];
            b.setAttribute('aria-pressed', String(filter === c[0]));
            chips.appendChild(b);
        });

        var sec = $('pcSection').value;
        var term = $('pcSearch').value.trim().toLowerCase();
        var order = { in_progress: 0, not_taken: 1, submitted: 2 };
        var list = students.filter(function (s) {
            return (!sec || String(s.sections_id) === sec)
                && (!filter || (filter === 'watch' ? isWatch(s) : s.participation_status === filter))
                && (!term || (String(s.student_code || '') + ' ' + s.display_name).toLowerCase().indexOf(term) !== -1);
        }).sort(function (a, b) {
            if ($('pcSort').value === 'away') {
                var d = (Number(b.switch_count) || 0) - (Number(a.switch_count) || 0) || ((away[b.id_attempts] || {}).sec || 0) - ((away[a.id_attempts] || {}).sec || 0);
                if (d) {
                    return d;
                }
            }
            return order[a.participation_status] - order[b.participation_status] || String(a.student_code || '').localeCompare(String(b.student_code || ''));
        });
        var body = $('pcRows');
        var held = body.contains(document.activeElement) ? document.activeElement : null;
        var heldKey = held ? held.className.split(' ')[0] : '';
        var heldId = held ? held.dataset.see || held.dataset.ctrlAttempt : '';
        body.textContent = '';
        if (!list.length) {
            var tr0 = el('tr');
            var td0 = el('td');
            td0.colSpan = 9;
            var e = el('div', 'empty empty--sm');
            e.appendChild(el('b', '', students.length ? 'ไม่พบนิสิตตามตัวกรอง' : 'ยังไม่มีนิสิตที่มีสิทธิ์สอบชุดนี้'));
            td0.appendChild(e);
            tr0.appendChild(td0);
            body.appendChild(tr0);
        }
        list.forEach(function (s) {
            var st = s.participation_status;
            var tr = el('tr', st === 'not_taken' ? 'is-muted' : '');
            var who = el('td', 'pc-name');
            if (s.id_attempts && st !== 'not_taken') {
                var name = el('button', 'pc-name__btn', s.display_name);
                name.type = 'button';
                name.dataset.see = s.id_attempts;
                name.title = 'ดูรายละเอียดการสอบ';
                who.appendChild(name);
            } else {
                who.appendChild(el('b', 'block', s.display_name));
            }
            who.appendChild(el('small', 'muted', s.student_code || ''));
            tr.appendChild(who);
            tr.appendChild(el('td', '', s.section_no || '—'));
            var td = el('td');
            td.appendChild(el('span', 'badge ex-status--' + stClass[st], stLabels[st]));
            tr.appendChild(td);
            tr.appendChild(el('td', 'center', s.attempt_no ? String(s.attempt_no) : '—'));
            tr.appendChild(answeredCell(s, st));
            tr.appendChild(awayCell(s, st));

            var timeTd = el('td', 'nowrap');
            if (st === 'submitted') {
                timeTd.textContent = dayTime(s.submitted_at);
            } else if (st === 'in_progress' && s.deadline_at) {
                var rem = el('span', 'pc-rem');
                rem.dataset.studentDeadline = s.deadline_at;
                timeTd.appendChild(rem);
            } else {
                timeTd.textContent = '—';
            }
            tr.appendChild(timeTd);
            tr.appendChild(el('td', 'center nowrap', st === 'submitted' && s.score !== null && s.score !== undefined ? Number(s.score) + ' / ' + Number(s.max_score) : '—'));
            var act = el('td', 'num nowrap');
            if (st === 'in_progress' && s.id_attempts) {
                var cb = el('button', 'link-btn', 'สั่งการ');
                cb.type = 'button';
                cb.dataset.ctrlAttempt = s.id_attempts;
                cb.setAttribute('aria-label', 'สั่งการเฉพาะ ' + s.display_name);
                act.appendChild(cb);
            }
            tr.appendChild(act);
            Array.prototype.forEach.call(tr.cells, function (c) { c.classList.toggle('is-none', c.textContent === '—' || (c.textContent === '' && !c.children.length)); });
            body.appendChild(tr);
        });
        $('pcCount').textContent = 'แสดง ' + list.length + ' จาก ' + students.length + ' คน';
        if (heldId) {
            var again = body.querySelector('.' + heldKey + '[data-see="' + heldId + '"], .' + heldKey + '[data-ctrl-attempt="' + heldId + '"]');
            if (again) {
                again.focus({ preventScroll: true });
            }
        }
        tick();
    }

    function answeredCell(s, st) {
        var td = el('td', 'center nowrap');
        var total = (detail.questions || []).length;
        if (st === 'not_taken' || !s.id_attempts) {
            td.textContent = '—';
            return td;
        }
        var n = Number(s.answered_count) || 0;
        td.appendChild(el('span', 'pc-ans__num', total ? n + ' / ' + total : String(n)));
        if (total && st === 'in_progress') {
            var bar = el('span', 'pc-ans__bar');
            bar.setAttribute('aria-hidden', 'true');
            var fill = el('span');
            fill.style.width = Math.min(100, Math.round(n / total * 100)) + '%';
            bar.appendChild(fill);
            td.appendChild(bar);
        }
        return td;
    }

    kpis.forEach(function (b) {
        b.addEventListener('click', function () {
            filter = b.dataset.pcSt;
            renderRows();
            $('pcListCard').scrollIntoView({ block: 'start', behavior: 'smooth' });
        });
    });

    $('pcChips').addEventListener('click', function (e) {
        var b = e.target.closest('[data-st]');
        if (b) {
            filter = b.dataset.st;
            renderRows();
        }
    });
    $('pcSection').addEventListener('change', renderRows);
    $('pcSearch').addEventListener('input', renderRows);
    $('pcSort').addEventListener('change', renderRows);

    // ---------- รายละเอียดรายคน ----------
    var typeLabels = { tab_switch: 'สลับแท็บ', visibility_hidden: 'สลับแท็บหรือย่อหน้าจอ', window_blur: 'ไปใช้หน้าต่างอื่น', fullscreen_exit: 'ออกจากเต็มจอ', copy_paste: 'คัดลอกหรือวาง' };
    var seeDialog = UI.modal($('pcSeeModal'));
    var seeing = null;

    function clockSec(d) {
        return hm(d) + ':' + pad(d.getSeconds());
    }

    function seeStudent() {
        return students.filter(function (s) { return String(s.id_attempts) === seeing; })[0];
    }

    function openSee(id, trigger) {
        seeing = String(id);
        setAlert('pcSeeError', '');
        ['pcSeeFacts', 'pcSeeTypes', 'pcSeeLog'].forEach(function (x) { $(x).textContent = ''; });
        $('pcSeeMore').hidden = true;
        $('pcSeeLog').appendChild(el('li', 'muted', 'กำลังโหลด…'));
        renderSeeHead();
        seeDialog.open(trigger);
        loadSee();
    }

    function renderSeeHead() {
        var s = seeStudent();
        if (!s) {
            return;
        }
        $('pcSeeTitle').textContent = s.display_name;
        $('pcSeeSub').textContent = [s.student_code, s.section_no ? 'กลุ่ม ' + s.section_no : '', 'ครั้งที่ ' + s.attempt_no, stLabels[s.participation_status]].filter(Boolean).join(' · ');
        $('pcSeeCtrl').hidden = s.participation_status !== 'in_progress';
    }

    function loadSee() {
        var id = seeing;
        Api.get('/attempts/' + encodeURIComponent(id) + '/proctor-status', { quiet: true }).then(function (res) {
            if (seeing !== id) {
                return;
            }
            if (!res.ok) {
                setAlert('pcSeeError', 'โหลดรายละเอียดไม่สำเร็จ: ' + res.error.message);
                if (!$('pcSeeFacts').children.length) {
                    $('pcSeeLog').textContent = '';
                }
                return;
            }
            setAlert('pcSeeError', '');
            renderSeeHead();
            renderSee(res.data);
        });
    }

    function renderSee(d) {
        var s = seeStudent() || {};
        var n = Number(d.switch_count) || 0;
        var sec = Number(d.away_seconds) || 0;
        var last = parseSql(d.last_switch_at);
        var total = (detail.questions || []).length;
        var facts = [
            ['ออกนอกหน้าสอบ', n ? n + ' ครั้ง' : 'ไม่มี', n >= 3 || sec >= 60],
            ['รวมเวลาที่ออก', sec ? duration(sec) : '—', false],
            ['ล่าสุด', last ? hm(last) + ' น.' : '—', false],
            ['ตอบแล้ว', (Number(s.answered_count) || 0) + (total ? ' / ' + total : '') + ' ข้อ', false],
            ['เริ่มสอบ', dayTime(s.started_at), false],
            s.participation_status === 'submitted' ? ['ส่งเมื่อ', dayTime(s.submitted_at), false] : ['หมดเวลา', dayTime(d.deadline_at), false]
        ];
        var dl = $('pcSeeFacts');
        dl.textContent = '';
        facts.forEach(function (f) {
            var box = el('div', f[2] ? 'is-warn' : '');
            box.appendChild(el('dt', '', f[0]));
            box.appendChild(el('dd', '', f[1]));
            dl.appendChild(box);
        });
        var types = $('pcSeeTypes');
        types.textContent = '';
        Object.keys(d.by_type || {}).forEach(function (k) {
            types.appendChild(el('li', '', (typeLabels[k] || k) + ' ' + d.by_type[k] + ' ครั้ง'));
        });
        var log = $('pcSeeLog');
        var top = log.scrollTop;
        log.textContent = '';
        var events = d.events || [];
        if (!events.length) {
            log.appendChild(el('li', 'muted', 'ยังไม่มีเหตุการณ์ · นิสิตอยู่ในหน้าสอบตลอด'));
        }
        events.forEach(function (ev) {
            var meta = ev.meta || {};
            var at = parseSql(ev.occurred_at);
            var out = Number(meta.away_seconds) || 0;
            var li = el('li');
            var when = at ? (out ? clockSec(new Date(at.getTime() - out * 1000)) + ' – ' : '') + clockSec(at) + ' น.' : '—';
            li.appendChild(el('span', 'pc-see__time', when));
            var label = typeLabels[ev.event_type] || ev.event_type;
            if (ev.event_type === 'copy_paste' && meta.action) {
                label = meta.action === 'paste' ? 'วางข้อความ' : 'คัดลอกข้อความ';
            }
            if (meta.recovered) {
                label = 'ปิดหรือโหลดหน้าใหม่';
            }
            li.appendChild(el('b', '', label));
            if (ev.event_type !== 'copy_paste') {
                li.appendChild(el('small', 'muted', out ? duration(out) : typeof meta.away_seconds === 'number' ? 'ไม่ถึง 1 วิ' : 'ไม่ทราบระยะเวลา'));
            }
            log.appendChild(li);
        });
        log.scrollTop = top;
        var rest = (Number(d.total_events) || 0) - events.length;
        $('pcSeeMore').hidden = rest <= 0;
        $('pcSeeMore').textContent = 'แสดง ' + events.length + ' รายการล่าสุด จากทั้งหมด ' + d.total_events + ' รายการ · เวลารวมคิดจากรายการที่แสดง';
    }

    seeDialog.onclose = function () {
        var id = seeing;
        seeing = null;
        var b = root.querySelector('#pcRows .pc-name__btn[data-see="' + id + '"]');
        if (b && !document.contains(seeDialog.trigger)) {
            b.focus();
        }
    };

    $('pcRows').addEventListener('click', function (e) {
        var b = e.target.closest('[data-see]');
        if (b) {
            openSee(b.dataset.see, b);
        }
    });

    $('pcSeeCtrl').addEventListener('click', function () {
        var id = seeing;
        seeDialog.close();
        openCtrl(root.querySelector('#pcRows [data-ctrl-attempt="' + id + '"]') || $('pcCtrlOpen'), id);
    });

    // ---------- ปิดการสอบ ----------
    $('pcClose').addEventListener('click', function () {
        var live = students.filter(function (s) { return s.participation_status === 'in_progress'; }).length;
        var msg = 'ปิดการสอบ "' + detail.exam.title + '"?\nนิสิตจะเริ่มหรือกลับเข้าสอบชุดนี้ไม่ได้อีก · ถ้าต้องการเปิดสอบอีกครั้ง ให้แก้วันและเวลาที่หน้าแก้ไขชุดสอบ' + (live ? '\nขณะนี้ยังมีนิสิตกำลังทำอยู่ ' + live + ' คน' : '');
        var b = this;
        UI.ask(msg, 'ปิดการสอบ').then(function (yes) {
            if (!yes) {
                return;
            }
            b.disabled = true;
            Api.post('/exams/' + encodeURIComponent(examId) + '/close', {}).then(function (res) {
                b.disabled = false;
                if (!res.ok) {
                    setAlert('pcError', res.error.message);
                    return;
                }
                detail.exam = res.data.exam || detail.exam;
                detail.exam.status = 'closed';
                var auto = Number(res.data.auto_submitted_attempts || 0);
                UI.toast('ปิดการสอบแล้ว' + (auto ? ' · ส่งคำตอบอัตโนมัติ ' + auto + ' คน' : ''));
                var failed = (res.data.failed_attempt_ids || []).map(String);
                if (failed.length) {
                    var names = students.filter(function (s) { return failed.indexOf(String(s.id_attempts)) !== -1; })
                        .map(function (s) { return s.student_code + ' ' + s.display_name; });
                    setAlert('pcError', 'ปิดการสอบแล้ว แต่ส่งคำตอบอัตโนมัติไม่สำเร็จ ' + failed.length + ' คน' + (names.length ? ': ' + names.join(', ') : '') + ' · แจ้งผู้ดูแลระบบให้ตรวจสอบ');
                }
                renderHead();
            });
        });
    });

    // ---------- แก้ข้อสอบระหว่างสอบ ----------
    var modal = $('pcFixModal');
    var lastTrigger = null;
    var versions = {};

    function closeModal() {
        modal.classList.remove('is-open');
        document.body.classList.remove('modal-open');
        if (lastTrigger) {
            lastTrigger.focus();
        }
    }

    function currentQ() {
        return (detail.questions || []).filter(function (q) { return String(q.id_exam_questions) === $('pcFixQ').value; })[0];
    }

    function loadVersions() {
        var q = currentQ();
        var sel = $('pcFixVer');
        sel.textContent = '';
        sel.disabled = true;
        $('pcFixVerHint').textContent = 'กำลังโหลดฉบับของข้อนี้…';
        var back = '/exams?proctor=' + encodeURIComponent(examId) + '&fix=' + encodeURIComponent(q.id_exam_questions);
        $('pcFixEdit').href = Api.url('/questions/create?edit=' + encodeURIComponent(q.questions_id) + '&return=' + encodeURIComponent(back));
        var fill = function (list) {
            var newer = list.filter(function (v) { return String(v.id_question_versions) !== String(q.question_version_id) && Number(v.version_no) > Number(q.version_no); });
            newer.sort(function (a, b) { return b.version_no - a.version_no; }).forEach(function (v) {
                var note = v.content_snapshot && v.content_snapshot.note ? ' · ' + v.content_snapshot.note : '';
                var o = el('option', '', 'ฉบับที่ ' + v.version_no + ' · ' + dayTime(v.created_at) + note);
                o.value = v.id_question_versions;
                sel.appendChild(o);
            });
            sel.disabled = !newer.length;
            $('pcFixVerHint').textContent = newer.length
                ? 'ตอนนี้ชุดสอบใช้ฉบับที่ ' + q.version_no + ' · นิสิตที่ยังทำอยู่จะเห็นฉบับใหม่'
                : 'ยังไม่มีฉบับใหม่กว่าฉบับที่ ' + q.version_no + ' · แก้ไขข้อสอบในคลังก่อน แล้วกลับมาเลือกที่นี่';
            $('pcFixSave').disabled = !newer.length;
        };
        if (versions[q.questions_id]) {
            fill(versions[q.questions_id]);
            return;
        }
        Api.get('/questions/' + encodeURIComponent(q.questions_id) + '/versions').then(function (res) {
            versions[q.questions_id] = res.ok ? res.data.versions || [] : [];
            if (currentQ() === q) {
                fill(versions[q.questions_id]);
            }
        });
    }

    $('pcFixOpen').addEventListener('click', function () {
        lastTrigger = this;
        setAlert('pcFixError', '');
        versions = {};
        var sel = $('pcFixQ');
        sel.textContent = '';
        (detail.questions || []).forEach(function (q) {
            var t = String(q.text || '');
            var o = el('option', '', 'ข้อ ' + q.sort_order + ' · ' + (t.length > 60 ? t.slice(0, 58) + '…' : t));
            o.value = q.id_exam_questions;
            sel.appendChild(o);
        });
        $('pcFixReason').value = '';
        $('pcFixReasonError').hidden = true;
        modal.classList.add('is-open');
        document.body.classList.add('modal-open');
        if (sel.options.length) {
            loadVersions();
        }
        sel.focus();
    });

    $('pcFixQ').addEventListener('change', loadVersions);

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

    $('pcFixForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var q = currentQ();
        var reason = $('pcFixReason').value.trim();
        if (!reason) {
            $('pcFixReasonError').textContent = 'ระบุเหตุผลที่แก้ข้อนี้';
            $('pcFixReasonError').hidden = false;
            $('pcFixReason').setAttribute('aria-invalid', 'true');
            $('pcFixReason').focus();
            return;
        }
        $('pcFixReasonError').hidden = true;
        $('pcFixReason').removeAttribute('aria-invalid');
        if (!q || !$('pcFixVer').value) {
            setAlert('pcFixError', 'เลือกฉบับใหม่ของข้อนี้ก่อน');
            return;
        }
        var b = $('pcFixSave');
        b.disabled = true;
        Api.post('/exams/' + encodeURIComponent(examId) + '/version-releases', {
            questions_id: Number(q.questions_id),
            old_question_version_id: Number(q.question_version_id),
            new_question_version_id: Number($('pcFixVer').value),
            release_reason: reason
        }).then(function (res) {
            b.disabled = false;
            if (!res.ok) {
                setAlert('pcFixError', res.error.message);
                return;
            }
            closeModal();
            UI.toast('เปลี่ยนข้อ ' + q.sort_order + ' เป็นฉบับใหม่แล้ว');
            Api.get('/exams/' + encodeURIComponent(examId)).then(function (r) {
                if (r.ok) {
                    detail = r.data;
                }
            });
            loadReleases();
        });
    });

    function loadReleases() {
        Api.get('/exams/' + encodeURIComponent(examId) + '/version-releases').then(function (res) {
            var box = $('pcReleases');
            box.textContent = '';
            var list = res.ok ? res.data.releases || [] : [];
            if (!list.length) {
                box.appendChild(el('li', 'muted', 'ยังไม่มีการแก้ข้อสอบระหว่างสอบ'));
                return;
            }
            list.forEach(function (r) {
                var q = (detail.questions || []).filter(function (z) { return String(z.id_exam_questions) === String(r.exam_question_id); })[0];
                var li = el('li');
                var t = el('div');
                t.appendChild(el('b', 'block', (q ? 'ข้อ ' + q.sort_order : 'ข้อสอบ #' + r.questions_id) + ' · เปลี่ยนเป็นฉบับใหม่'));
                t.appendChild(el('small', 'muted', dayTime(r.released_at) + ' · ' + r.release_reason));
                li.appendChild(t);
                box.appendChild(li);
            });
        });
    }

    // ---------- สั่งการระหว่างสอบ ----------
    var ctrlModal = $('pcCtrlModal');
    var ctrlTrigger = null;
    var ctrlLabels = { extend_time: 'ต่อเวลา', pause: 'พักการสอบ', resume: 'ให้สอบต่อ', force_exit: 'บังคับออก', close_early: 'ส่งข้อสอบทันที' };
    var ctrlNeedMin = { extend_time: true, pause: true };

    function option(value, label) {
        var o = el('option', '', label);
        o.value = value;
        return o;
    }

    function ctrlAct() {
        return ctrlModal.querySelector('input[name="pcAct"]:checked').value;
    }

    function ctrlFieldError(id, text) {
        var err = $(id + 'Error');
        err.textContent = text || '';
        err.hidden = !text;
        $(id).setAttribute('aria-invalid', text ? 'true' : 'false');
    }

    function ctrlTargets() {
        var scope = $('pcCtrlScope').value;
        return students.filter(function (s) {
            if (s.participation_status !== 'in_progress') {
                return false;
            }
            if (scope.indexOf('a:') === 0) {
                return String(s.id_attempts) === scope.slice(2);
            }
            if (scope.indexOf('s:') === 0) {
                return String(s.sections_id) === scope.slice(2);
            }
            return true;
        });
    }

    function ctrlSummary() {
        var act = ctrlAct();
        var n = ctrlTargets().length;
        $('pcCtrlMinWrap').hidden = !ctrlNeedMin[act];
        $('pcCtrlMin').previousElementSibling.firstChild.textContent = act === 'pause' ? 'พักนานกี่นาที' : 'ต่อเวลากี่นาที';
        var min = parseInt($('pcCtrlMin').value, 10) || 0;
        var what = ctrlLabels[act] + (ctrlNeedMin[act] && min ? ' ' + min + ' นาที' : '');
        $('pcCtrlSum').textContent = n ? what + ' · มีผลกับนิสิตที่กำลังทำอยู่ ' + n + ' คน' : 'ตอนนี้ไม่มีนิสิตที่กำลังทำข้อสอบในขอบเขตนี้';
        $('pcCtrlSum').className = 'pc-ctrl-sum' + (act === 'close_early' || act === 'force_exit' ? ' is-danger' : '');
        var save = $('pcCtrlSave');
        save.textContent = 'ยืนยัน' + ctrlLabels[act];
        save.className = 'btn ' + (act === 'close_early' || act === 'force_exit' ? 'btn--danger' : 'btn--primary');
        save.disabled = n === 0;
    }

    function openCtrl(trigger, attemptId) {
        ctrlTrigger = trigger;
        $('pcCtrlForm').reset();
        $('pcCtrlError').hidden = true;
        ctrlFieldError('pcCtrlMin', '');
        ctrlFieldError('pcCtrlReason', '');
        var sel = $('pcCtrlScope');
        sel.textContent = '';
        var live = students.filter(function (s) { return s.participation_status === 'in_progress'; });
        sel.appendChild(option('', 'ทุกคนที่กำลังทำ (' + live.length + ' คน)'));
        (detail.sections || []).forEach(function (sec) {
            var n = live.filter(function (s) { return String(s.sections_id) === String(sec.sections_id); }).length;
            sel.appendChild(option('s:' + sec.sections_id, 'เฉพาะกลุ่ม ' + sec.section_no + ' (' + n + ' คน)'));
        });
        live.forEach(function (s) {
            sel.appendChild(option('a:' + s.id_attempts, s.student_code + ' ' + s.display_name));
        });
        if (attemptId) {
            sel.value = 'a:' + attemptId;
        }
        ctrlSummary();
        ctrlModal.classList.add('is-open');
        document.body.classList.add('modal-open');
        ctrlModal.querySelector('input[name="pcAct"]').focus();
    }

    function closeCtrl() {
        ctrlModal.classList.remove('is-open');
        document.body.classList.remove('modal-open');
        if (ctrlTrigger) {
            ctrlTrigger.focus();
        }
    }

    $('pcCtrlOpen').addEventListener('click', function () { openCtrl(this, null); });

    $('pcRows').addEventListener('click', function (e) {
        var b = e.target.closest('[data-ctrl-attempt]');
        if (b) {
            openCtrl(b, b.dataset.ctrlAttempt);
        }
    });

    $('pcCtrlForm').addEventListener('change', ctrlSummary);
    $('pcCtrlMin').addEventListener('input', ctrlSummary);
    $('pcCtrlReason').addEventListener('input', function () { ctrlFieldError('pcCtrlReason', ''); });

    ctrlModal.addEventListener('click', function (e) {
        if (e.target === ctrlModal || e.target.closest('[data-ctrl-close]')) {
            closeCtrl();
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && ctrlModal.classList.contains('is-open')) {
            closeCtrl();
        }
    });

    $('pcCtrlForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var act = ctrlAct();
        var reason = $('pcCtrlReason').value.trim();
        var min = parseInt($('pcCtrlMin').value, 10);
        ctrlFieldError('pcCtrlMin', '');
        ctrlFieldError('pcCtrlReason', '');
        if (ctrlNeedMin[act] && !(min >= 1 && min <= 600)) {
            ctrlFieldError('pcCtrlMin', 'กรอก 1–600 นาที');
            $('pcCtrlMin').focus();
            return;
        }
        if (!reason) {
            ctrlFieldError('pcCtrlReason', 'กรุณาระบุเหตุผล ใช้บันทึกเป็นหลักฐานการคุมสอบ');
            $('pcCtrlReason').focus();
            return;
        }
        var targets = ctrlTargets();
        ((act === 'close_early' || act === 'force_exit') ? UI.ask(ctrlLabels[act] + ' นิสิต ' + targets.length + ' คน?\nย้อนกลับไม่ได้') : Promise.resolve(true)).then(function (yes) {
            if (!yes) {
                return;
            }
            var scope = $('pcCtrlScope').value;
            var body = { event_type: act, reason: reason };
            if (ctrlNeedMin[act]) {
                body.minutes = min;
            }
            if (scope.indexOf('s:') === 0) {
                body.sections_id = parseInt(scope.slice(2), 10);
            }
            if (scope.indexOf('a:') === 0) {
                body.attempt_ids = [parseInt(scope.slice(2), 10)];
            }
            var btn = $('pcCtrlSave');
            btn.disabled = true;
            Api.post('/exams/' + encodeURIComponent(examId) + '/control-events', body).then(function (res) {
                btn.disabled = false;
                if (!res.ok) {
                    $('pcCtrlError').querySelector('b').textContent = res.error.message;
                    $('pcCtrlError').hidden = false;
                    return;
                }
                closeCtrl();
                var n = (res.data.affected_attempt_ids || []).length;
                UI.toast(ctrlLabels[act] + 'แล้ว · มีผล ' + n + ' คน', 'success');
                refresh();
                loadEvents();
            });
        });
    });

    function loadEvents() {
        Api.get('/exams/' + encodeURIComponent(examId) + '/control-events').then(function (res) {
            var box = $('pcEvents');
            box.textContent = '';
            var list = res.ok ? res.data.control_events || [] : [];
            if (!list.length) {
                box.appendChild(el('li', 'muted', res.ok ? 'ยังไม่มีการสั่งการระหว่างสอบ' : 'โหลดประวัติไม่สำเร็จ'));
                return;
            }
            list.forEach(function (ev) {
                var li = el('li');
                var head = el('b', '', ctrlLabels[ev.event_type] || ev.event_type);
                li.appendChild(head);
                li.appendChild(el('span', '', ' · ' + (ev.sections_id ? 'กลุ่ม ' + (ev.section_no || ev.sections_id) + ' · ' : '') + 'มีผล ' + Number(ev.affected_attempts_count || 0) + ' คน'));
                li.appendChild(el('small', 'block muted', ev.reason + ' — ' + (ev.triggered_by_name || '') + ' · ' + dayTime(ev.triggered_at)));
                box.appendChild(li);
            });
        });
    }

    // ---------- เริ่มต้น ----------
    loadAll();
})();
