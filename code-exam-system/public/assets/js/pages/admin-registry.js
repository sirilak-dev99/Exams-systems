(function () {
    'use strict';

    var root = document.getElementById('adminStudents');
    if (!window.Api || !root) {
        return;
    }

    // ---------- แท็บ ----------
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));

    var ink = document.createElement('span');
    ink.className = 'cv-tabs__ink is-instant';
    ink.setAttribute('aria-hidden', 'true');
    tabs[0].parentNode.insertBefore(ink, tabs[0]);

    function placeInk(instant) {
        var on = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0];
        ink.classList.toggle('is-instant', instant);
        ink.style.width = on.offsetWidth + 'px';
        ink.style.transform = 'translateX(' + on.offsetLeft + 'px)';
        ink.classList.add('is-ready');
    }

    placeInk(true);
    window.addEventListener('resize', function () { placeInk(true); });
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { placeInk(true); });
    }

    function selectTab(tab, focus) {
        tabs.forEach(function (t) {
            var on = t === tab;
            t.setAttribute('aria-selected', String(on));
            t.tabIndex = on ? 0 : -1;
            document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
            var filters = root.querySelector('[data-panel="' + t.getAttribute('aria-controls') + '"]');
            if (filters) {
                filters.hidden = !on;
            }
        });
        placeInk(false);
        if (focus) {
            tab.focus();
        }
        if (tab.id === 'tabHist' && window.loadHistory) {
            window.loadHistory();
        }
    }

    tabs.forEach(function (t, i) {
        t.tabIndex = t.getAttribute('aria-selected') === 'true' ? 0 : -1;
        t.addEventListener('click', function () { selectTab(t); });
        t.addEventListener('keydown', function (e) {
            var n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (n) {
                e.preventDefault();
                selectTab(tabs[(i + n + tabs.length) % tabs.length], true);
            }
        });
    });

    if (root.dataset.manage !== '1') {
        return;
    }

    // ---------- ข้อความ ----------
    var statusLabels = { studying: 'กำลังศึกษา', suspended: 'พักการศึกษา', resigned: 'ลาออก', graduated: 'สำเร็จการศึกษา', dismissed: 'พ้นสภาพ' };
    var statusBadge = { studying: 'active', suspended: 'inactive', resigned: 'archived', graduated: 'published', dismissed: 'closed' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var PAGE = 200;
    var DEFAULT_YEARS = 4;
    var programYears = {};
    var MAX_YEARS = 8;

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

    function setAlert(id, text) {
        var box = $(id);
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function dateText(v, time) {
        var m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(v || '');
        if (!m) {
            return '—';
        }
        return +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + (time && m[4] ? ' ' + m[4] + ':' + m[5] + ' น.' : '');
    }

    function initials(name) {
        var parts = String(name || '').replace(/^(นาย|นางสาว|นาง)/, '').trim().split(/\s+/);
        return (parts[0] || '?').charAt(0) + (parts[1] ? parts[1].charAt(0) : '');
    }

    function busy(btn, on) {
        btn.disabled = on;
        if (on) {
            btn.setAttribute('aria-busy', 'true');
        } else {
            btn.removeAttribute('aria-busy');
        }
    }

    // ---------- ข้อมูลอ้างอิง ----------
    var versions = [];
    var terms = [];

    function versionLabel(v) {
        return Api.programLabel(v.code, v.name) + ' · ฉบับ ' + v.version_no + (v.status === 'archived' ? ' (เลิกใช้)' : '');
    }

    function loadRefs() {
        return Promise.all([Api.get('/programs'), Api.get('/academic-terms')]).then(function (r) {
            terms = r[1].ok ? r[1].data.academic_terms || [] : [];
            var programs = r[0].ok ? (r[0].data.programs || []).filter(function (p) { return Number(p.versions_count) > 0; }) : [];
            programs.forEach(function (p) { programYears[p.id_programs] = Number(p.duration_years) || DEFAULT_YEARS; });
            return Promise.all(programs.map(function (p) {
                return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (res) {
                    return (res.ok ? res.data.versions || [] : []).map(function (v) {
                        return { id: v.id_program_versions, programId: p.id_programs, code: p.code, name: p.name, version_no: v.version_no, status: v.status };
                    });
                });
            }));
        }).then(function (lists) {
            versions = [].concat.apply([], lists).sort(function (a, b) {
                return (a.status === 'archived') - (b.status === 'archived') || a.programId - b.programId || b.version_no - a.version_no;
            });
            var reg = $('regProgram');
            versions.forEach(function (v) { reg.appendChild(option(v.id, versionLabel(v))); });
            var years = $('regYear');
            for (var y = 1; y <= 8; y++) {
                years.appendChild(option(y, 'ปี ' + y));
            }
            var st = $('regStatus');
            Object.keys(statusLabels).forEach(function (k) { st.appendChild(option(k, statusLabels[k])); });
        });
    }

    function currentYear() {
        var active = terms.filter(function (t) { return t.status === 'active'; })[0];
        if (!active && terms.length) {
            active = terms.slice().sort(function (a, b) { return b.academic_year - a.academic_year || b.term_no - a.term_no; })[0];
        }
        return active ? Number(active.academic_year) : null;
    }

    function yearsIn(admission) {
        var cur = currentYear();
        return cur && admission ? cur - Number(admission) + 1 : null;
    }

    function finalYearOf(programId) {
        return programYears[programId] || DEFAULT_YEARS;
    }

    function yearsTag(en) {
        var y = yearsIn(en.admission_year);
        var fin = finalYearOf(en.id_programs);
        if (en.status !== 'studying' || y === null || y <= fin) {
            return null;
        }
        var tag = el('small', 'as-years' + (y >= MAX_YEARS ? ' as-years--max' : ''), 'ปีที่ ' + y + '/' + MAX_YEARS);
        tag.title = y > MAX_YEARS ? 'เกินระยะเวลาเรียนสูงสุด ' + MAX_YEARS + ' ปี' : y === MAX_YEARS ? 'ปีสุดท้ายที่เรียนได้' : 'เรียนเกิน ' + fin + ' ปี';
        return tag;
    }

    function fillVersions(select) {
        select.textContent = '';
        versions.forEach(function (v) { select.appendChild(option(v.id, versionLabel(v))); });
    }

    function fillYears(select, from, to) {
        select.textContent = '';
        for (var y = from; y <= to; y++) {
            select.appendChild(option(y, 'ปี ' + y));
        }
    }

    // ---------- ทะเบียนนิสิต ----------
    var students = [];
    var offset = 0;
    var timer = null;

    function query(more) {
        var p = new URLSearchParams();
        var q = $('regSearch').value.trim();
        if (q) {
            p.set('q', q);
        }
        ['regProgram:program_versions_id', 'regYear:year_level', 'regStatus:status'].forEach(function (pair) {
            var x = pair.split(':');
            if ($(x[0]).value) {
                p.set(x[1], $(x[0]).value);
            }
        });
        p.set('limit', String(PAGE));
        p.set('offset', String(more ? offset : 0));
        return '/api/admin/students?' + p.toString();
    }

    function loadStudents(more) {
        var body = $('regRows');
        body.setAttribute('aria-busy', 'true');
        Api.get(query(more)).then(function (res) {
            body.removeAttribute('aria-busy');
            if (!res.ok) {
                setAlert('arError', res.error.message);
                return;
            }
            setAlert('arError', '');
            var list = res.data.students || [];
            students = more ? students.concat(list) : list;
            offset = students.length;
            $('regMore').hidden = list.length < PAGE;
            renderStudents();
        });
    }

    function renderStats() {
        var box = $('regStats');
        box.textContent = '';
        var count = { total: students.length };
        students.forEach(function (s) {
            var st = s.enrollment ? s.enrollment.status : 'none';
            count[st] = (count[st] || 0) + 1;
        });
        var filtered = ['regSearch', 'regProgram', 'regYear', 'regStatus'].some(function (id) { return $(id).value.trim() !== ''; });
        var more = $('regMore').hidden ? '' : '+';
        var pct = count.total ? Math.round((count.studying || 0) * 100 / count.total) : 0;
        [[filtered ? 'นิสิตตามตัวกรอง' : 'นิสิตทั้งหมด', count.total + more + ' คน', count.none ? 'ยังไม่มีหลักสูตร ' + count.none + ' คน' : 'ลงทะเบียนหลักสูตรครบทุกคน', 'users', 'blue', count.none > 0],
            ['กำลังศึกษา', String(count.studying || 0), 'คิดเป็น ' + pct + '% ของนิสิต', 'school', 'sky'],
            ['พักการศึกษา', String(count.suspended || 0), count.suspended ? 'ควรติดตามสถานะ' : 'ไม่มีนิสิตพักการศึกษา', 'calendar', 'sun'],
            ['จบการศึกษาแล้ว', String(count.graduated || 0), 'ดูประวัติที่แท็บเลื่อนชั้นและจบ', 'check', 'sky']].forEach(function (c) {
            var card = el('li', 'cs-tile cs-tile--' + c[4]);
            var top = el('span', 'cs-tile__top');
            var ico = el('span', 'cs-tile__icon');
            ico.setAttribute('aria-hidden', 'true');
            var src = $('asStatIcons').content.querySelector('[data-icon="' + c[3] + '"]');
            ico.innerHTML = src ? src.innerHTML : '';
            top.appendChild(ico);
            top.appendChild(el('span', 'cs-tile__label', c[0]));
            card.appendChild(top);
            card.appendChild(el('b', '', c[1]));
            card.appendChild(el('span', 'cs-tile__sub' + (c[5] ? ' is-warn' : ''), c[2]));
            box.appendChild(card);
        });
    }

    function renderStudents() {
        renderStats();
        var body = $('regRows');
        body.textContent = '';
        if (!students.length) {
            var tr0 = el('tr');
            var td0 = el('td');
            td0.colSpan = 7;
            var e = el('div', 'empty empty--sm');
            e.appendChild(el('b', '', 'ไม่พบนิสิตตามที่เลือก'));
            td0.appendChild(e);
            tr0.appendChild(td0);
            body.appendChild(tr0);
        }
        students.forEach(function (s) {
            var en = s.enrollment;
            var tr = el('tr', s.active ? '' : 'is-muted');
            var who = el('td');
            var wrap = el('div', 'au-user');
            wrap.appendChild(el('span', 'au-avatar', initials(s.display_name)));
            var t = el('div');
            t.appendChild(el('b', 'block', s.display_name));
            t.appendChild(el('small', 'muted', s.email));
            wrap.appendChild(t);
            who.appendChild(wrap);
            tr.appendChild(who);
            var code = el('td', 'nowrap');
            code.appendChild(s.student_code ? el('span', 'cat-code', s.student_code) : document.createTextNode('—'));
            tr.appendChild(code);
            tr.appendChild(el('td', en ? '' : 'muted', en ? (en.program_code || en.program_name) + ' · ฉบับ ' + en.version_no : 'ยังไม่ลงทะเบียน'));
            var lv = el('td', 'center', en && en.current_year_level ? String(en.current_year_level) : '—');
            var over = en ? yearsTag(en) : null;
            if (over) {
                lv.appendChild(over);
            }
            tr.appendChild(lv);
            tr.appendChild(el('td', 'center', en && en.admission_year ? String(en.admission_year) : '—'));
            var st = el('td');
            if (en) {
                st.appendChild(el('span', 'badge badge--' + (statusBadge[en.status] || 'archived'), statusLabels[en.status] || en.status));
            } else {
                st.appendChild(el('span', 'muted', '—'));
            }
            tr.appendChild(st);
            var act = el('td', 'qb-actions');
            var b = el('button', 'qb-act');
            b.appendChild($('asEye').content.cloneNode(true));
            b.type = 'button';
            b.title = 'ดูรายละเอียด';
            b.dataset.student = s.id_users;
            b.setAttribute('aria-label', 'ดูรายละเอียด ' + s.display_name);
            act.appendChild(b);
            tr.appendChild(act);
            body.appendChild(tr);
        });
        $('regCount').textContent = students.length ? 'แสดง ' + students.length + ' คน' + ($('regMore').hidden ? '' : ' · ยังมีอีก') : '';
    }

    $('regSearch').addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(function () { loadStudents(false); }, 300);
    });
    ['regProgram', 'regYear', 'regStatus'].forEach(function (id) {
        $(id).addEventListener('change', function () { loadStudents(false); });
    });
    $('regMore').addEventListener('click', function () { loadStudents(true); });
    $('regRows').addEventListener('click', function (e) {
        var b = e.target.closest('[data-student]');
        if (b) {
            openStudent(b.dataset.student, b);
        }
    });

    // ---------- รายละเอียดนิสิต ----------
    var stDialog = UI.modal($('stModal'));
    var current = null;

    function openStudent(id, trigger) {
        $('stBody').textContent = '';
        $('stBody').appendChild(el('p', 'muted', 'กำลังโหลด…'));
        setAlert('stError', '');
        if (trigger) {
            stDialog.open(trigger);
        }
        Promise.all([
            Api.get('/api/admin/students/' + encodeURIComponent(id)),
            Api.get('/api/admin/students/' + encodeURIComponent(id) + '/progress')
        ]).then(function (r) {
            var res = r[0];
            if (!res.ok) {
                $('stBody').textContent = '';
                setAlert('stError', res.error.message);
                return;
            }
            current = res.data;
            current.progress = r[1].ok ? r[1].data : { error: r[1].status === 404 ? null : r[1].error.message };
            renderStudent();
        });
    }

    function renderStudent() {
        var s = current.student;
        $('stTitle').textContent = s.display_name;
        $('stSub').textContent = [s.student_code, s.email, s.active ? null : 'บัญชีปิดใช้งาน'].filter(Boolean).join(' · ');
        $('stAvatar').textContent = initials(s.display_name);
        var box = $('stBody');
        box.textContent = '';
        box.appendChild(el('h3', 'as-h', 'หลักสูตรที่ลงทะเบียน'));
        var list = current.enrollments || [];
        if (!list.length) {
            box.appendChild(el('p', 'as-empty', 'ยังไม่ได้ลงทะเบียนหลักสูตร กด "เพิ่มการลงทะเบียนหลักสูตร" ด้านล่าง'));
        }
        list.forEach(function (en) {
            var card = el('article', 'as-enroll');
            var head = el('div', 'as-enroll__head');
            var t = el('div');
            t.appendChild(el('b', 'block', Api.programLabel(en.program_code, en.program_name)));
            t.appendChild(el('small', 'muted', 'ฉบับที่ ' + en.version_no + ' · เข้าศึกษาปี ' + en.admission_year));
            head.appendChild(t);
            head.appendChild(el('span', 'badge badge--' + (statusBadge[en.status] || 'archived'), statusLabels[en.status] || en.status));
            card.appendChild(head);
            var facts = el('dl', 'as-enroll__facts');
            [['ชั้นปี', en.current_year_level ? 'ปี ' + en.current_year_level : '—'], ['เริ่มศึกษา', dateText(en.started_at)], ['สำเร็จการศึกษา', en.graduated_at ? dateText(en.graduated_at) : '—']].forEach(function (f) {
                var d = el('div');
                d.appendChild(el('dt', '', f[0]));
                d.appendChild(el('dd', '', f[1]));
                facts.appendChild(d);
            });
            card.appendChild(facts);
            var edit = el('button', 'btn btn--secondary btn--sm', 'แก้ไข');
            edit.type = 'button';
            edit.dataset.enroll = en.id_enrollments;
            edit.setAttribute('aria-label', 'แก้ไขการลงทะเบียน ' + (en.program_code || en.program_name));
            card.appendChild(edit);
            box.appendChild(card);
        });
        renderProgress(box);
        box.appendChild(el('h3', 'as-h', 'ประวัติชั้นปี'));
        var hist = current.year_level_histories || [];
        if (!hist.length) {
            box.appendChild(el('p', 'as-empty', 'ยังไม่มีการเปลี่ยนชั้นปี'));
            return;
        }
        var ol = el('ol', 'as-timeline');
        hist.forEach(function (h) {
            var li = el('li');
            li.appendChild(el('b', '', 'ปี ' + h.from_year_level + ' → ปี ' + h.to_year_level));
            li.appendChild(el('span', '', [h.term_label ? 'ภาค ' + h.term_label : null, h.source === 'auto' ? 'อัตโนมัติเมื่อปิดภาคเรียน' : 'แก้ไขเอง' + (h.reason ? ': ' + h.reason : '')].filter(Boolean).join(' · ')));
            li.appendChild(el('small', 'muted', dateText(h.changed_at, true) + (h.changed_by_name ? ' · ' + h.changed_by_name : '')));
            ol.appendChild(li);
        });
        box.appendChild(ol);
    }

    // ---------- ความคืบหน้าตามแผนการเรียน ----------
    var courseState = {
        passed: ['published', 'ผ่าน'],
        failed: ['closed', 'ไม่ผ่าน'],
        in_progress: ['active', 'กำลังเรียน'],
        not_taken: ['draft', 'ยังไม่ได้ลงเรียน']
    };
    var attemptResult = { passed: 'ผ่าน', failed: 'ไม่ผ่าน', pending: 'รอผล' };

    function renderProgress(box) {
        box.appendChild(el('h3', 'as-h', 'ความคืบหน้าตามแผนการเรียน'));
        box.appendChild(el('p', 'muted', 'ผ่าน/ไม่ผ่านคิดจากคะแนนสอบในระบบคลังข้อสอบนี้ ใช้ติดตามเท่านั้น ไม่ใช่เกรดทางการของมหาวิทยาลัย'));
        var p = current.progress || {};
        if (!p.courses) {
            box.appendChild(el('p', 'as-empty', p.error ? 'โหลดความคืบหน้าไม่สำเร็จ: ' + p.error : 'ยังไม่มีแผนการเรียน เพราะนิสิตยังไม่ได้ลงทะเบียนหลักสูตรที่กำลังศึกษา'));
            return;
        }
        var sum = p.summary || {};
        var facts = el('dl', 'as-enroll__facts');
        [['วิชาบังคับผ่านแล้ว', (sum.required_passed || 0) + ' / ' + (sum.required_total || 0)], ['ไม่ผ่าน ต้องลงซ้ำ', String(sum.failed_pending || 0)], ['ยังไม่ได้ลงเรียน', String(sum.not_taken || 0)]].forEach(function (f) {
            var d = el('div');
            d.appendChild(el('dt', '', f[0]));
            d.appendChild(el('dd', '', f[1]));
            facts.appendChild(d);
        });
        box.appendChild(facts);
        if (!p.courses.length) {
            box.appendChild(el('p', 'as-empty', 'หลักสูตรนี้ยังไม่ได้กำหนดรายวิชาในแผนการเรียน'));
            return;
        }
        var wrap = el('div', 'table-wrap');
        var table = el('table', 'table qb-table');
        var thead = el('thead');
        var hr = el('tr');
        ['รายวิชา', 'ปี · ภาค', 'สถานะ', 'การลงเรียน'].forEach(function (h) {
            var th = el('th', '', h);
            th.scope = 'col';
            hr.appendChild(th);
        });
        thead.appendChild(hr);
        table.appendChild(thead);
        var tbody = el('tbody');
        p.courses.forEach(function (c) {
            var tr = el('tr');
            var name = el('td');
            name.appendChild(el('b', 'block', c.code + ' ' + c.name));
            name.appendChild(el('small', 'muted', c.is_required ? 'วิชาบังคับ' : 'วิชาเลือก'));
            tr.appendChild(name);
            tr.appendChild(el('td', 'nowrap', (c.year_level ? 'ปี ' + c.year_level : '—') + ' · ' + (c.semester_no ? 'ภาค ' + c.semester_no : '—')));
            var st = el('td');
            var cs = courseState[c.overall_status] || ['archived', c.overall_status];
            st.appendChild(el('span', 'badge badge--' + cs[0], cs[1]));
            if (c.is_retaken) {
                st.appendChild(el('small', 'block muted', 'ลงเรียนซ้ำ'));
            }
            tr.appendChild(st);
            var at = el('td');
            (c.attempts || []).forEach(function (a) {
                at.appendChild(el('small', 'block', 'ครั้งที่ ' + a.attempt_no + ' · ภาค ' + (a.term_label || '—') + ' · ' + (attemptResult[a.result] || a.result)));
            });
            if (!(c.attempts || []).length) {
                at.textContent = '—';
            }
            tr.appendChild(at);
            tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        wrap.appendChild(table);
        box.appendChild(wrap);
    }

    $('stBody').addEventListener('click', function (e) {
        var b = e.target.closest('[data-enroll]');
        if (b) {
            var en = (current.enrollments || []).filter(function (x) { return String(x.id_enrollments) === b.dataset.enroll; })[0];
            openEnroll(en, b);
        }
    });
    $('stAddEnroll').addEventListener('click', function () { openEnroll(null, this); });

    // ---------- ฟอร์มลงทะเบียน ----------
    var enDialog = UI.modal($('enModal'));
    var enEditing = null;

    function syncEnrollForm() {
        $('enGradField').hidden = $('enStatus').value !== 'graduated';
    }

    function openEnroll(en, trigger) {
        enEditing = en || null;
        setAlert('enError', '');
        $('enTitle').textContent = en ? 'แก้ไขการลงทะเบียน' : 'เพิ่มการลงทะเบียนหลักสูตร';
        $('enSub').textContent = current.student.display_name + (en ? ' · ' + (en.program_code || en.program_name) + ' ฉบับ ' + en.version_no : '');
        $('enProgramField').hidden = !!en;
        fillVersions($('enProgram'));
        fillYears($('enYear'), 1, 8);
        var st = $('enStatus');
        st.textContent = '';
        Object.keys(statusLabels).forEach(function (k) { st.appendChild(option(k, statusLabels[k])); });
        $('enYear').value = en ? en.current_year_level || 1 : 1;
        $('enYear').disabled = !!en;
        $('enYearHint').hidden = !en;
        st.value = en ? en.status : 'studying';
        $('enAdmission').value = en ? en.admission_year : new Date().getFullYear() + 543;
        $('enStarted').value = en && en.started_at ? en.started_at.slice(0, 10) : '';
        $('enGraduated').value = en && en.graduated_at ? en.graduated_at.slice(0, 10) : '';
        syncEnrollForm();
        enDialog.open(trigger, en ? $('enStatus') : $('enProgram'));
    }

    $('enStatus').addEventListener('change', syncEnrollForm);

    $('enForm').addEventListener('submit', function (e) {
        e.preventDefault();
        setAlert('enError', '');
        var adm = Number($('enAdmission').value);
        if (!adm || adm < 2500) {
            setAlert('enError', 'ปีที่เข้าศึกษาต้องเป็นปี พ.ศ. เช่น ' + (new Date().getFullYear() + 543));
            $('enAdmission').focus();
            return;
        }
        if ($('enStatus').value === 'graduated' && $('enGraduated').value && $('enStarted').value && $('enGraduated').value < $('enStarted').value) {
            setAlert('enError', 'วันที่สำเร็จการศึกษาต้องไม่ก่อนวันที่เริ่มศึกษา');
            $('enGraduated').focus();
            return;
        }
        var body = {
            admission_year: adm,
            status: $('enStatus').value,
            graduated_at: $('enStatus').value === 'graduated' && $('enGraduated').value ? $('enGraduated').value : null
        };
        if ($('enStarted').value) {
            body.started_at = $('enStarted').value;
        }
        var path;
        if (enEditing) {
            path = '/api/admin/enrollments/' + encodeURIComponent(enEditing.id_enrollments);
        } else {
            path = '/api/admin/students/' + encodeURIComponent(current.student.id_users) + '/enrollments';
            body.current_year_level = Number($('enYear').value);
            body.program_versions_id = Number($('enProgram').value);
        }
        var btn = $('enSave');
        busy(btn, true);
        Api.post(path, body).then(function (res) {
            busy(btn, false);
            if (!res.ok) {
                setAlert('enError', res.error.code === 'DUPLICATE_ACTIVE_ENROLLMENT' ? 'นิสิตคนนี้กำลังศึกษาในหลักสูตรรุ่นนี้อยู่แล้ว' : res.error.message);
                return;
            }
            enDialog.close();
            UI.toast(enEditing ? 'บันทึกการลงทะเบียนแล้ว' : 'เพิ่มการลงทะเบียนหลักสูตรแล้ว');
            openStudent(current.student.id_users);
            loadStudents(false);
        });
    });

    // ---------- ประวัติเลื่อนชั้นและจบการศึกษา ----------
    var historyLoaded = false;

    window.loadHistory = function () {
        if (historyLoaded) {
            return;
        }
        historyLoaded = true;
        var body = $('histRows');
        body.setAttribute('aria-busy', 'true');
        Promise.all([
            Api.get('/api/admin/students/promotion-batches?limit=100'),
            Api.get('/api/admin/students/graduation-batches?limit=100')
        ]).then(function (r) {
            body.removeAttribute('aria-busy');
            body.textContent = '';
            var list = (r[0].ok ? r[0].data.promotion_batches || [] : []).map(function (b) {
                return { at: b.promoted_at, b: b, change: 'ปี ' + b.from_year_level + ' → ปี ' + b.to_year_level, by: b.promoted_by_name };
            }).concat((r[1].ok ? r[1].data.graduation_batches || [] : []).map(function (b) {
                return { at: b.graduated_at, b: b, change: 'จบการศึกษา ' + dateText(b.graduated_date), by: b.graduated_by_name };
            })).sort(function (a, b) { return String(b.at || '').localeCompare(String(a.at || '')); });
            var failed = [r[0], r[1]].filter(function (x) { return !x.ok; })[0];
            if (!list.length) {
                var tr0 = el('tr');
                var td0 = el('td');
                td0.colSpan = 6;
                var e = el('div', 'empty empty--sm');
                e.appendChild(el('b', '', failed ? failed.error.message : 'ยังไม่เคยเลื่อนชั้นปีหรือบันทึกจบการศึกษาทั้งรุ่น'));
                if (!failed) {
                    e.appendChild(el('span', '', 'ระบบเลื่อนชั้นปีให้อัตโนมัติเมื่อปิดภาค 2 ของทุกปีการศึกษา · ตารางนี้แสดงประวัติการแก้ไขทั้งรุ่นที่บันทึกไว้ก่อนหน้า'));
                }
                td0.appendChild(e);
                tr0.appendChild(td0);
                body.appendChild(tr0);
                return;
            }
            if (failed) {
                UI.toast('โหลดประวัติบางส่วนไม่สำเร็จ: ' + failed.error.message, 'danger');
            }
            list.forEach(function (x) {
                var b = x.b;
                var tr = el('tr');
                tr.appendChild(el('td', 'nowrap', dateText(x.at, true)));
                tr.appendChild(el('td', '', b.program_code || b.program_name ? Api.programLabel(b.program_code, b.program_name) + ' · ฉบับ ' + b.version_no : 'ทุกหลักสูตร'));
                tr.appendChild(el('td', 'nowrap', b.term_label ? 'ภาค ' + b.term_label : '—'));
                tr.appendChild(el('td', 'center nowrap', x.change));
                tr.appendChild(el('td', 'center', String(b.affected_count)));
                var who = el('td');
                who.appendChild(el('span', 'block', x.by || '—'));
                if (b.note) {
                    who.appendChild(el('small', 'muted', b.note));
                }
                tr.appendChild(who);
                body.appendChild(tr);
            });
        });
    };

    // ---------- เริ่มต้น ----------
    loadRefs().then(function () {
        loadStudents(false);
    });

})();
