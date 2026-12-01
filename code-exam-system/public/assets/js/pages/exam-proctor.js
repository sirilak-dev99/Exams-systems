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

    // ---------- สถานะ ----------
    var detail = null;
    var offering = null;
    var students = [];
    var codes = [];
    var filter = '';
    var lastLoad = null;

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
                setAlert('pcError', r[0].error.message);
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
            document.title = 'คุมสอบ ' + x.title + ' · ' + document.title.split('·').slice(1).join('·').trim();
            $('pcCodeBox').hidden = !Number(x.require_exam_code);
            renderHead();
            refresh();
            loadCodes();
            loadReleases();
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
        var done = function () { UI.toast('คัดลอกลิงก์เข้าสอบแล้ว ส่งให้นิสิตได้เลย'); };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(link).then(done, function () { window.prompt('คัดลอกลิงก์เข้าสอบ', link); });
        } else {
            window.prompt('คัดลอกลิงก์เข้าสอบ', link);
        }
    });

    function refresh() {
        Api.get('/reports/exams/' + encodeURIComponent(examId) + '/scores').then(function (res) {
            if (!res.ok) {
                setAlert('pcError', res.error.message);
                return;
            }
            students = res.data.students || [];
            lastLoad = new Date();
            renderRows();
        });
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
        $('pcSub').textContent = 'คุมสอบ · ' + x.title + (offering ? ' · ' + offering.course_code : '');
        $('pcMeta').textContent = [
            (detail.sections || []).length ? 'กลุ่ม ' + detail.sections.map(function (s) { return s.section_no; }).join(', ') : null,
            detail.total_questions + ' ข้อ · ' + x.duration_min + ' นาทีต่อคน',
            open && close ? 'เปิด ' + dayTime(x.open_at) + ' – ' + hm(close) : null
        ].filter(Boolean).join(' · ');
        var st = statusOf();
        $('pcClose').hidden = x.status !== 'published';
        $('pcFixOpen').hidden = x.status !== 'published';
        $('pcNewCode').hidden = x.status !== 'published' && x.status !== 'draft';
        root.classList.toggle('is-ended', st !== 'live' && st !== 'before');
        tick();
    }

    function tick() {
        if (!detail) {
            return;
        }
        var x = detail.exam;
        var st = statusOf();
        var clock = $('pcClock');
        clock.textContent = '';
        if (st === 'live') {
            clock.appendChild(document.createTextNode('ปิดรับคำตอบในอีก '));
            clock.appendChild(el('span', 'pc-time', span(parseSql(x.close_at) - new Date())));
        } else if (st === 'before') {
            clock.appendChild(document.createTextNode('เริ่มสอบในอีก '));
            clock.appendChild(el('span', 'pc-time', span(parseSql(x.open_at) - new Date())));
        } else if (st === 'ended') {
            clock.textContent = 'หมดเวลาสอบแล้ว · ยังไม่ได้กดปิดการสอบ';
        } else if (st === 'closed' || st === 'archived') {
            clock.textContent = 'ปิดการสอบแล้ว';
        } else {
            clock.textContent = 'ชุดสอบยังเป็นฉบับร่าง';
        }
        var left = $('pcCodeLeft');
        if (left.dataset.until) {
            var ms = parseSql(left.dataset.until) - new Date();
            if (ms <= 0) {
                left.dataset.until = '';
                loadCodes();
            } else {
                left.textContent = 'หมดอายุใน ' + span(ms);
                left.classList.toggle('is-low', ms < 60000);
            }
        }
        if (lastLoad) {
            $('pcUpdated').textContent = 'อัปเดตเมื่อ ' + Math.round((new Date() - lastLoad) / 1000) + ' วินาทีที่แล้ว';
        }
    }

    // ---------- รหัสเข้าสอบ ----------
    function loadCodes() {
        if ($('pcCodeBox').hidden) {
            return;
        }
        Api.get('/exams/' + encodeURIComponent(examId) + '/access-codes').then(function (res) {
            codes = res.ok ? res.data.access_codes || [] : [];
            var now = new Date();
            var active = codes.filter(function (c) { return c.status === 'active' && parseSql(c.valid_until) > now; });
            var c = active.filter(function (z) { return !z.sections_id; })[0] || active[0];
            var left = $('pcCodeLeft');
            if (c) {
                var sec = (detail.sections || []).filter(function (s) { return String(s.sections_id) === String(c.sections_id); })[0];
                $('pcCodeScope').textContent = 'รหัสเข้าสอบ · ' + (sec ? 'กลุ่ม ' + sec.section_no : 'ทุกกลุ่ม') + (active.length > 1 ? ' (+' + (active.length - 1) + ' รหัส)' : '');
                $('pcCode').textContent = c.access_code;
                left.dataset.until = c.valid_until;
            } else {
                $('pcCodeScope').textContent = 'รหัสเข้าสอบ';
                $('pcCode').textContent = '—';
                left.dataset.until = '';
                left.textContent = 'ยังไม่มีรหัสที่ใช้ได้';
                left.classList.remove('is-low');
            }
            tick();
        });
    }

    $('pcNewCode').addEventListener('click', function () {
        var b = this;
        b.disabled = true;
        Api.post('/exams/' + encodeURIComponent(examId) + '/access-codes', {}).then(function (res) {
            b.disabled = false;
            if (!res.ok) {
                setAlert('pcError', res.error.message);
                return;
            }
            UI.toast('สร้างรหัสใหม่แล้ว · รหัสเดิมใช้ไม่ได้ทันที');
            loadCodes();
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

        var chips = $('pcChips');
        chips.textContent = '';
        [['', 'ทั้งหมด', students.length], ['in_progress', 'กำลังทำ', count.in_progress], ['not_taken', 'ยังไม่เข้าสอบ', count.not_taken], ['submitted', 'ส่งแล้ว', count.submitted]].forEach(function (c) {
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
                && (!filter || s.participation_status === filter)
                && (!term || (String(s.student_code || '') + ' ' + s.display_name).toLowerCase().indexOf(term) !== -1);
        }).sort(function (a, b) {
            return order[a.participation_status] - order[b.participation_status] || String(a.student_code || '').localeCompare(String(b.student_code || ''));
        });
        var body = $('pcRows');
        body.textContent = '';
        if (!list.length) {
            var tr0 = el('tr');
            var td0 = el('td');
            td0.colSpan = 6;
            var e = el('div', 'empty empty--sm');
            e.appendChild(el('b', '', students.length ? 'ไม่พบนิสิตตามตัวกรอง' : 'ยังไม่มีนิสิตที่มีสิทธิ์สอบชุดนี้'));
            td0.appendChild(e);
            tr0.appendChild(td0);
            body.appendChild(tr0);
        }
        list.forEach(function (s) {
            var st = s.participation_status;
            var tr = el('tr', st === 'not_taken' ? 'is-muted' : '');
            var who = el('td');
            who.appendChild(el('b', 'block', s.display_name));
            who.appendChild(el('small', 'muted', s.student_code || ''));
            tr.appendChild(who);
            tr.appendChild(el('td', '', s.section_no || '—'));
            var td = el('td');
            td.appendChild(el('span', 'badge ex-status--' + stClass[st], stLabels[st]));
            tr.appendChild(td);
            tr.appendChild(el('td', 'center', s.attempt_no ? String(s.attempt_no) : '—'));
            tr.appendChild(el('td', 'nowrap', st === 'submitted' ? dayTime(s.submitted_at) : '—'));
            tr.appendChild(el('td', 'center nowrap', st === 'submitted' && s.score !== null ? Number(s.score) + ' / ' + Number(s.max_score) : '—'));
            body.appendChild(tr);
        });
        $('pcCount').textContent = 'แสดง ' + list.length + ' จาก ' + students.length + ' คน';
        tick();
    }

    $('pcChips').addEventListener('click', function (e) {
        var b = e.target.closest('[data-st]');
        if (b) {
            filter = b.dataset.st;
            renderRows();
        }
    });
    $('pcSection').addEventListener('change', renderRows);
    $('pcSearch').addEventListener('input', renderRows);

    // ---------- ปิดการสอบ ----------
    $('pcClose').addEventListener('click', function () {
        var live = students.filter(function (s) { return s.participation_status === 'in_progress'; }).length;
        var msg = 'ปิดการสอบ "' + detail.exam.title + '"?\nนิสิตจะเริ่มหรือกลับเข้าสอบชุดนี้ไม่ได้อีก' + (live ? '\nขณะนี้ยังมีนิสิตกำลังทำอยู่ ' + live + ' คน' : '');
        if (!window.confirm(msg)) {
            return;
        }
        var b = this;
        b.disabled = true;
        Api.post('/exams/' + encodeURIComponent(examId) + '/close', {}).then(function (res) {
            b.disabled = false;
            if (!res.ok) {
                setAlert('pcError', res.error.message);
                return;
            }
            detail.exam = res.data.exam || detail.exam;
            detail.exam.status = 'closed';
            UI.toast('ปิดการสอบแล้ว');
            renderHead();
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

    // ---------- เริ่มต้น ----------
    loadAll();
})();
