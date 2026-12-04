(function () {
    'use strict';

    var root = document.getElementById('adminStudents');
    if (!window.Api || !root) {
        return;
    }

    // ---------- แท็บ ----------
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));

    function selectTab(tab, focus) {
        tabs.forEach(function (t) {
            var on = t === tab;
            t.setAttribute('aria-selected', String(on));
            t.tabIndex = on ? 0 : -1;
            document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
        });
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
        return v.code + ' ' + v.name + ' · ฉบับ ' + v.version_no + (v.status === 'archived' ? ' (เลิกใช้)' : '');
    }

    function termLabel(t) {
        return 'ภาค ' + t.term_no + '/' + t.academic_year + (t.status === 'active' ? ' (ปัจจุบัน)' : '');
    }

    function loadRefs() {
        return Promise.all([Api.get('/programs'), Api.get('/academic-terms')]).then(function (r) {
            terms = r[1].ok ? r[1].data.academic_terms || [] : [];
            var programs = r[0].ok ? (r[0].data.programs || []).filter(function (p) { return Number(p.versions_count) > 0; }) : [];
            return Promise.all(programs.map(function (p) {
                return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (res) {
                    return (res.ok ? res.data.versions || [] : []).map(function (v) {
                        return { id: v.id_program_versions, code: p.code, name: p.name, version_no: v.version_no, status: v.status };
                    });
                });
            }));
        }).then(function (lists) {
            versions = [].concat.apply([], lists).sort(function (a, b) {
                return (a.status === 'archived') - (b.status === 'archived') || a.code.localeCompare(b.code) || b.version_no - a.version_no;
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

    function fillTerms(select) {
        select.textContent = '';
        terms.forEach(function (t) { select.appendChild(option(t.id_academic_terms, termLabel(t))); });
        var active = terms.filter(function (t) { return t.status === 'active'; })[0];
        if (active) {
            select.value = active.id_academic_terms;
        }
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
        [['total', 'นิสิตในรายการ'], ['studying', statusLabels.studying], ['suspended', statusLabels.suspended], ['graduated', statusLabels.graduated], ['none', 'ยังไม่ลงทะเบียนหลักสูตร']].forEach(function (c) {
            if (c[0] === 'none' && !count.none) {
                return;
            }
            var s = el('div', 'qb-stat as-stat--' + c[0]);
            var t = el('div');
            t.appendChild(el('small', '', c[1]));
            t.appendChild(el('b', '', String(count[c[0]] || 0)));
            s.appendChild(t);
            box.appendChild(s);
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
            tr.appendChild(el('td', 'code nowrap', s.student_code || '—'));
            tr.appendChild(el('td', '', en ? en.program_code + ' · ฉบับ ' + en.version_no : 'ยังไม่ลงทะเบียน'));
            tr.appendChild(el('td', 'center', en && en.current_year_level ? String(en.current_year_level) : '—'));
            tr.appendChild(el('td', 'center', en && en.admission_year ? String(en.admission_year) : '—'));
            var st = el('td');
            if (en) {
                st.appendChild(el('span', 'badge badge--' + (statusBadge[en.status] || 'archived'), statusLabels[en.status] || en.status));
            } else {
                st.appendChild(el('span', 'muted', '—'));
            }
            tr.appendChild(st);
            var act = el('td', 'center');
            var b = el('button', 'btn btn--secondary btn--sm', 'ดูรายละเอียด');
            b.type = 'button';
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
        Api.get('/api/admin/students/' + encodeURIComponent(id)).then(function (res) {
            if (!res.ok) {
                $('stBody').textContent = '';
                setAlert('stError', res.error.message);
                return;
            }
            current = res.data;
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
            t.appendChild(el('b', 'block', en.program_code + ' ' + en.program_name));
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
            edit.setAttribute('aria-label', 'แก้ไขการลงทะเบียน ' + en.program_code);
            card.appendChild(edit);
            box.appendChild(card);
        });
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
            li.appendChild(el('span', '', [h.term_label ? 'ภาค ' + h.term_label : null, h.promotion_batch_id ? 'เลื่อนชั้นทั้งรุ่น' : h.reason].filter(Boolean).join(' · ')));
            li.appendChild(el('small', 'muted', dateText(h.changed_at, true) + (h.changed_by_name ? ' · ' + h.changed_by_name : '')));
            ol.appendChild(li);
        });
        box.appendChild(ol);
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
        var changed = enEditing && Number($('enYear').value) !== Number(enEditing.current_year_level);
        $('enYearChange').hidden = !changed;
        $('enGradField').hidden = $('enStatus').value !== 'graduated';
    }

    function openEnroll(en, trigger) {
        enEditing = en || null;
        setAlert('enError', '');
        $('enTitle').textContent = en ? 'แก้ไขการลงทะเบียน' : 'เพิ่มการลงทะเบียนหลักสูตร';
        $('enSub').textContent = current.student.display_name + (en ? ' · ' + en.program_code + ' ฉบับ ' + en.version_no : '');
        $('enProgramField').hidden = !!en;
        fillVersions($('enProgram'));
        fillYears($('enYear'), 1, 8);
        var st = $('enStatus');
        st.textContent = '';
        Object.keys(statusLabels).forEach(function (k) { st.appendChild(option(k, statusLabels[k])); });
        fillTerms($('enTerm'));
        $('enYear').value = en ? en.current_year_level || 1 : 1;
        st.value = en ? en.status : 'studying';
        $('enAdmission').value = en ? en.admission_year : new Date().getFullYear() + 543;
        $('enStarted').value = en && en.started_at ? en.started_at.slice(0, 10) : '';
        $('enGraduated').value = en && en.graduated_at ? en.graduated_at.slice(0, 10) : '';
        $('enReason').value = '';
        syncEnrollForm();
        enDialog.open(trigger, en ? $('enYear') : $('enProgram'));
    }

    $('enYear').addEventListener('change', syncEnrollForm);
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
            current_year_level: Number($('enYear').value),
            status: $('enStatus').value,
            graduated_at: $('enStatus').value === 'graduated' && $('enGraduated').value ? $('enGraduated').value : null
        };
        if ($('enStarted').value) {
            body.started_at = $('enStarted').value;
        }
        var path;
        if (enEditing) {
            path = '/api/admin/enrollments/' + encodeURIComponent(enEditing.id_enrollments);
            if (!$('enYearChange').hidden) {
                body.academic_terms_id = Number($('enTerm').value);
                body.reason = $('enReason').value.trim() || null;
            }
        } else {
            path = '/api/admin/students/' + encodeURIComponent(current.student.id_users) + '/enrollments';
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

    // ---------- เลื่อนชั้นปี ----------
    var prDialog = UI.modal($('prModal'));
    var prTargets = [];

    function syncTo() {
        var from = Number($('prFrom').value);
        var keep = Number($('prTo').value);
        fillYears($('prTo'), from + 1, 8);
        $('prTo').value = keep > from ? keep : from + 1;
    }

    function loadTargets() {
        var list = $('prList');
        list.textContent = '';
        list.appendChild(el('p', 'muted', 'กำลังโหลดรายชื่อ…'));
        $('prCount').textContent = '';
        var p = new URLSearchParams({ program_versions_id: $('prProgram').value, year_level: $('prFrom').value, status: 'studying', limit: '200' });
        Api.get('/api/admin/students?' + p.toString()).then(function (res) {
            list.textContent = '';
            prTargets = res.ok ? (res.data.students || []).filter(function (s) { return s.enrollment; }) : [];
            if (!prTargets.length) {
                list.appendChild(el('p', 'as-empty', 'ไม่มีนิสิตสถานะกำลังศึกษาในชั้นปีนี้ของหลักสูตรรุ่นนี้'));
            }
            prTargets.forEach(function (s) {
                var lab = el('label', 'as-pick__item');
                var box = el('input');
                box.type = 'checkbox';
                box.checked = true;
                box.value = s.enrollment.id_enrollments;
                lab.appendChild(box);
                lab.appendChild(el('span', 'code', s.student_code || ''));
                lab.appendChild(el('span', '', s.display_name));
                list.appendChild(lab);
            });
            $('prAll').checked = true;
            $('prAll').disabled = !prTargets.length;
            countPicked();
        });
    }

    function picked() {
        return Array.prototype.filter.call($('prList').querySelectorAll('input'), function (x) { return x.checked; }).map(function (x) { return Number(x.value); });
    }

    function countPicked() {
        var n = picked().length;
        $('prCount').textContent = prTargets.length ? '(เลือก ' + n + ' จาก ' + prTargets.length + ' คน)' : '';
        $('prSave').disabled = !n;
        $('prSave').textContent = n ? 'เลื่อนชั้นปี ' + n + ' คน' : 'เลื่อนชั้นปี';
    }

    $('prList').addEventListener('change', function () {
        var n = picked().length;
        $('prAll').checked = n === prTargets.length;
        $('prAll').indeterminate = n > 0 && n < prTargets.length;
        countPicked();
    });
    $('prAll').addEventListener('change', function () {
        var on = this.checked;
        $('prList').querySelectorAll('input').forEach(function (x) { x.checked = on; });
        countPicked();
    });
    $('prProgram').addEventListener('change', loadTargets);
    $('prFrom').addEventListener('change', function () {
        syncTo();
        loadTargets();
    });

    $('asPromote').addEventListener('click', function () {
        setAlert('prError', '');
        fillVersions($('prProgram'));
        var active = versions.filter(function (v) { return v.status !== 'archived'; })[0];
        if (active) {
            $('prProgram').value = active.id;
        }
        fillYears($('prFrom'), 1, 7);
        fillYears($('prTo'), 2, 8);
        fillTerms($('prTerm'));
        $('prNote').value = '';
        loadTargets();
        prDialog.open(this, $('prProgram'));
    });

    $('prForm').addEventListener('submit', function (e) {
        e.preventDefault();
        setAlert('prError', '');
        var ids = picked();
        if (!ids.length) {
            return;
        }
        var v = versions.filter(function (x) { return String(x.id) === $('prProgram').value; })[0];
        var from = Number($('prFrom').value);
        var to = Number($('prTo').value);
        UI.confirm({
            title: 'เลื่อนชั้นปีนิสิต ' + ids.length + ' คน?',
            text: (v ? v.code + ' ฉบับ ' + v.version_no + ' · ' : '') + 'จากปี ' + from + ' เป็นปี ' + to + ' มีผลตั้งแต่ ' + $('prTerm').selectedOptions[0].textContent + ' ระบบบันทึกเป็นประวัติการเลื่อนชั้น',
            ok: 'เลื่อนชั้นปี'
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            var btn = $('prSave');
            busy(btn, true);
            Api.post('/api/admin/students/promote', {
                program_versions_id: Number($('prProgram').value),
                academic_terms_id: Number($('prTerm').value),
                from_year_level: from,
                to_year_level: to,
                note: $('prNote').value.trim() || null,
                enrollment_ids: ids.length === prTargets.length ? null : ids
            }).then(function (res) {
                busy(btn, false);
                if (!res.ok) {
                    setAlert('prError', res.error.message);
                    return;
                }
                prDialog.close();
                var n = (res.data.promoted_enrollment_ids || []).length || ids.length;
                UI.toast('เลื่อนชั้นนิสิต ' + n + ' คนเป็นปี ' + to + ' แล้ว');
                loadStudents(false);
                historyLoaded = false;
            });
        });
    });

    // ---------- ประวัติการเลื่อนชั้นปี ----------
    var historyLoaded = false;

    window.loadHistory = function () {
        if (historyLoaded) {
            return;
        }
        historyLoaded = true;
        var body = $('histRows');
        body.setAttribute('aria-busy', 'true');
        Api.get('/api/admin/students/promotion-batches?limit=100').then(function (res) {
            body.removeAttribute('aria-busy');
            body.textContent = '';
            var list = res.ok ? res.data.promotion_batches || [] : [];
            if (!list.length) {
                var tr0 = el('tr');
                var td0 = el('td');
                td0.colSpan = 6;
                var e = el('div', 'empty empty--sm');
                e.appendChild(el('b', '', res.ok ? 'ยังไม่เคยเลื่อนชั้นปีทั้งรุ่น' : res.error.message));
                if (res.ok) {
                    e.appendChild(el('span', '', 'ใช้ปุ่ม "เลื่อนชั้นปี" ด้านบนเมื่อสิ้นปีการศึกษา'));
                }
                td0.appendChild(e);
                tr0.appendChild(td0);
                body.appendChild(tr0);
                return;
            }
            list.forEach(function (b) {
                var tr = el('tr');
                tr.appendChild(el('td', 'nowrap', dateText(b.promoted_at, true)));
                tr.appendChild(el('td', '', b.program_code + ' ' + b.program_name + ' · ฉบับ ' + b.version_no));
                tr.appendChild(el('td', 'nowrap', b.term_label ? 'ภาค ' + b.term_label : '—'));
                tr.appendChild(el('td', 'center nowrap', 'ปี ' + b.from_year_level + ' → ปี ' + b.to_year_level));
                tr.appendChild(el('td', 'center', String(b.affected_count)));
                var who = el('td');
                who.appendChild(el('span', 'block', b.promoted_by_name || '—'));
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
        openPromoteFromUrl();
    });

    // ---------- เปิดหน้าต่างเลื่อนชั้นปีจากลิงก์ ?promote=รุ่น&from=ชั้นปี ----------
    function openPromoteFromUrl() {
        var q = new URLSearchParams(window.location.search);
        if (!q.get('promote') || !$('asPromote')) {
            return;
        }
        $('asPromote').click();
        if (versions.some(function (v) { return String(v.id) === q.get('promote'); })) {
            $('prProgram').value = q.get('promote');
        }
        var from = Number(q.get('from'));
        if (from >= 1 && from <= 7) {
            $('prFrom').value = String(from);
            syncTo();
        }
        loadTargets();
    }
})();
