(function () {
    'use strict';

    var panel = document.getElementById('groupsPanel');
    if (!panel || !window.Api) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var offeringId = panel.dataset.offering;
    var canManage  = panel.dataset.canManage === '1';
    var roleLabels = { coordinator: 'ผู้ประสานงาน', teacher: 'ผู้สอน', assistant: 'ผู้ช่วยสอน' };
    var sections = [];
    var staffBySection = {};
    var membersBySection = {};
    var people = {};
    var formerRole = {};

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined) {
            node.textContent = text;
        }
        return node;
    }

    function option(value, label) {
        var o = el('option', '', label);
        o.value = value;
        return o;
    }

    function setBusy(btn, busy) {
        btn.disabled = busy;
        if (busy) {
            btn.setAttribute('aria-busy', 'true');
        } else {
            btn.removeAttribute('aria-busy');
        }
    }

    function setAlert(box, message) {
        box.querySelector('b').textContent = message || '';
        box.hidden = !message;
    }

    function setFieldError(input, message) {
        var box = $(input.id + 'Error');
        input.setAttribute('aria-invalid', message ? 'true' : 'false');
        if (box) {
            box.textContent = message || '';
            box.hidden = !message;
        }
    }

    // ---------- หน้าต่าง ----------
    var openModal = null;
    var lastTrigger = null;

    function showModal(modal, trigger, focusTarget) {
        openModal = modal;
        lastTrigger = trigger;
        modal.classList.add('is-open');
        document.body.classList.add('modal-open');
        (focusTarget || modal.querySelector('input, select, button')).focus();
    }

    function hideModal() {
        if (!openModal || openModal.querySelector('[aria-busy="true"]')) {
            return;
        }
        openModal.classList.remove('is-open');
        document.body.classList.remove('modal-open');
        openModal = null;
        if (lastTrigger && document.body.contains(lastTrigger)) {
            lastTrigger.focus();
        }
    }

    document.addEventListener('keydown', function (e) {
        if (openModal && e.key === 'Escape') {
            hideModal();
        }
    });

    document.addEventListener('click', function (e) {
        if (e.target.closest('[data-modal-close]') || (openModal && e.target === openModal)) {
            hideModal();
        }
    });

    function icon(name) {
        var t = $('coIcons');
        var src = t && t.content.querySelector('[data-i="' + name + '"] svg');
        return src ? src.cloneNode(true) : document.createTextNode('');
    }

    function iconBtn(name, label, danger) {
        var b = el('button', 'qb-act' + (danger ? ' qb-act--danger' : ''));
        b.type = 'button';
        b.title = label;
        b.setAttribute('aria-label', label);
        b.appendChild(icon(name));
        return b;
    }

    // ---------- รายชื่อผู้สอนในระบบ ----------
    function loadPeople() {
        if (Api.can('user.manage')) {
            return Promise.all(['teacher', 'instructor'].map(function (role) {
                return Api.get('/api/admin/users?active=1&limit=200&role=' + role);
            })).then(function (rs) {
                rs.forEach(function (r) {
                    (r.ok ? r.data.users || [] : []).forEach(function (u) {
                        if (u.active === undefined || Number(u.active) === 1 || u.active === true) {
                            people[u.id_users] = u.display_name || u.email;
                        }
                    });
                });
            });
        }
        return Api.get('/course-offerings').then(function (res) {
            var offerings = res.ok ? (res.data.course_offerings || []) : [];
            return Promise.all(offerings.map(function (o) {
                return Api.get('/course-offerings/' + encodeURIComponent(o.id_course_offerings) + '/sections');
            }));
        }).then(function (results) {
            var ids = [];
            results.forEach(function (r) {
                (r.ok ? (r.data.sections || []) : []).forEach(function (s) { ids.push(s.id_sections); });
            });
            return Promise.all(ids.map(function (id) {
                return Api.get('/sections/' + encodeURIComponent(id) + '/staff');
            }));
        }).then(function (results) {
            results.forEach(function (r) {
                (r.ok ? (r.data.staff || []) : []).forEach(function (s) {
                    people[s.user_id] = s.display_name;
                });
            });
        });
    }

    // ---------- โหลดกลุ่มเรียน ----------
    function load() {
        return Api.get('/course-offerings/' + encodeURIComponent(offeringId) + '/sections').then(function (res) {
            if (!res.ok) {
                setAlert($('groupsError'), res.error.message);
                $('groupsTable').textContent = '';
                return;
            }
            sections = (res.data.sections || []).slice().sort(function (a, b) {
                return String(a.section_no).localeCompare(String(b.section_no), 'th', { numeric: true });
            });
            return Promise.all(sections.map(function (s) {
                return Promise.all([
                    Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/staff'),
                    Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/members')
                ]).then(function (r) {
                    staffBySection[s.id_sections] = r[0].ok ? (r[0].data.staff || []) : [];
                    membersBySection[s.id_sections] = r[1].ok ? (r[1].data.members || []) : [];
                    staffBySection[s.id_sections].forEach(function (p) { people[p.user_id] = p.display_name; });
                });
            })).then(function () {
                render();
                renderCoordinator();
                renderStats();
            });
        });
    }

    // ---------- ตัวเลขสรุป ----------
    function renderStats() {
        var staff = {};
        var students = 0;
        allStaff().forEach(function (p) { staff[p.user_id] = true; });
        sections.forEach(function (s) {
            students += (membersBySection[s.id_sections] || []).filter(function (m) { return m.enrollment_status !== 'dropped'; }).length;
        });
        $('coStatSections').textContent = sections.length;
        $('coStatStaff').textContent = Object.keys(staff).length;
        $('coStatStudents').textContent = students;
    }

    // ---------- ผู้ประสานงาน ----------
    function allStaff() {
        var list = [];
        sections.forEach(function (s) {
            (staffBySection[s.id_sections] || []).forEach(function (p) { list.push(p); });
        });
        return list;
    }

    function renderCoordinator() {
        var select = $('coordSelect');
        var staff = allStaff();
        var names = {};
        staff.forEach(function (p) { names[p.user_id] = p.display_name; });
        var current = staff.filter(function (p) { return p.staff_role === 'coordinator'; })[0];

        select.textContent = '';
        select.appendChild(option('', Object.keys(names).length ? 'ยังไม่กำหนด' : 'ยังไม่มีผู้สอนในวิชานี้'));
        Object.keys(names).forEach(function (id) {
            select.appendChild(option(id, names[id]));
        });
        select.value = current ? String(current.user_id) : '';
        select.dataset.current = select.value;
        select.disabled = !canManage || !Object.keys(names).length;
    }

    $('coordSelect').addEventListener('change', function () {
        var select = $('coordSelect');
        var chosen = select.value;
        var calls = [];
        var staff = allStaff();
        var chosenRows = staff.filter(function (p) { return String(p.user_id) === chosen; });
        var keepRow = chosenRows.filter(function (p) { return p.staff_role === 'coordinator'; })[0] || chosenRows[0] || null;
        staff.forEach(function (p) {
            if (p === keepRow) {
                if (p.staff_role !== 'coordinator') {
                    formerRole[p.id_section_staff] = p.staff_role;
                    calls.push(Api.post('/section-staff/' + encodeURIComponent(p.id_section_staff), { staff_role: 'coordinator' }));
                }
            } else if (p.staff_role === 'coordinator' && String(p.user_id) !== chosen) {
                calls.push(Api.post('/section-staff/' + encodeURIComponent(p.id_section_staff), { staff_role: formerRole[p.id_section_staff] || 'teacher' }));
                delete formerRole[p.id_section_staff];
            }
        });
        $('coordError').hidden = true;
        select.disabled = true;
        Promise.all(calls).then(function (results) {
            var failed = results.filter(function (r) { return !r.ok; })[0];
            if (failed) {
                $('coordError').textContent = failed.error.message;
                $('coordError').hidden = false;
            }
            load();
        });
    });

    // ---------- ตารางกลุ่มเรียน ----------
    function staffChip(p) {
        var chip = el('span', 'person-chip' + (p.staff_role === 'coordinator' ? ' person-chip--lead' : ''));
        chip.appendChild(el('span', '', p.display_name));
        if (canManage && p.staff_role !== 'coordinator') {
            var role = el('select', 'person-chip__role');
            role.setAttribute('aria-label', 'บทบาทของ ' + p.display_name);
            ['teacher', 'assistant'].forEach(function (k) { role.appendChild(option(k, roleLabels[k])); });
            role.value = p.staff_role;
            role.addEventListener('change', function () {
                role.disabled = true;
                Api.post('/section-staff/' + encodeURIComponent(p.id_section_staff), { staff_role: role.value }).then(function (res) {
                    if (!res.ok) {
                        setAlert($('groupsError'), res.error.message);
                    }
                    load();
                });
            });
            chip.appendChild(role);
        } else if (p.staff_role !== 'teacher') {
            chip.appendChild(el('small', '', roleLabels[p.staff_role] || p.staff_role));
        }
        if (canManage) {
            var x = el('button', 'person-chip__remove', '✕');
            x.type = 'button';
            x.setAttribute('aria-label', 'นำ ' + p.display_name + ' ออกจากกลุ่ม');
            x.addEventListener('click', function () {
                UI.ask('นำ ' + p.display_name + ' ออกจากกลุ่มเรียนนี้?').then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    setBusy(x, true);
                    Api.remove('/section-staff/' + encodeURIComponent(p.id_section_staff)).then(function (res) {
                        if (!res.ok) {
                            setBusy(x, false);
                            setAlert($('groupsError'), res.error.message);
                            return;
                        }
                        load();
                    });
                });
            });
            chip.appendChild(x);
        }
        return chip;
    }

    function addStaffSelect(s) {
        var current = {};
        (staffBySection[s.id_sections] || []).forEach(function (p) { current[p.user_id] = true; });
        var select = el('select', 'select select--inline co-add');
        select.setAttribute('aria-label', 'เพิ่มผู้สอนในกลุ่ม ' + s.section_no);
        var rest = Object.keys(people).filter(function (id) { return !current[id]; });
        select.appendChild(option('', rest.length ? '+ เพิ่มผู้สอน' : 'ไม่มีอาจารย์ให้เพิ่ม'));
        rest.sort(function (a, b) { return people[a].localeCompare(people[b], 'th'); })
            .forEach(function (id) { select.appendChild(option(id, people[id])); });
        select.disabled = !rest.length;
        select.addEventListener('change', function () {
            if (!select.value) {
                return;
            }
            select.disabled = true;
            Api.post('/sections/' + encodeURIComponent(s.id_sections) + '/staff', { user_id: parseInt(select.value, 10), staff_role: 'teacher' }).then(function (res) {
                if (!res.ok) {
                    setAlert($('groupsError'), res.error.message);
                }
                load();
            });
        });
        return select;
    }

    function render() {
        var box = $('groupsTable');
        setAlert($('groupsError'), '');
        box.textContent = '';
        if (!sections.length) {
            var empty = el('div', 'empty');
            empty.appendChild(el('b', '', 'ยังไม่มีกลุ่มเรียน'));
            empty.appendChild(el('span', 'muted', canManage ? 'กด "+ เพิ่มกลุ่มเรียน" เพื่อเริ่ม' : 'รอเจ้าหน้าที่เพิ่มกลุ่มเรียน'));
            box.appendChild(empty);
            return;
        }

        var table = el('table', 'table qb-table');
        var head = el('tr');
        [['กลุ่มเรียน', ''], ['ผู้สอน', ''], ['นิสิต', 'num'], ['จัดการ', 'center']].forEach(function (c) {
            var th = el('th', c[1], c[0]);
            th.scope = 'col';
            head.appendChild(th);
        });
        table.appendChild(el('thead')).appendChild(head);
        var body = table.appendChild(el('tbody'));

        sections.forEach(function (s) {
            var tr = el('tr');
            var noCell = el('td', 'nowrap');
            noCell.appendChild(el('span', 'cat-code', 'กลุ่ม ' + s.section_no));
            tr.appendChild(noCell);

            var staffCell = el('td');
            var wrap = el('div', 'person-chips');
            (staffBySection[s.id_sections] || []).forEach(function (p) { wrap.appendChild(staffChip(p)); });
            if (canManage) {
                wrap.appendChild(addStaffSelect(s));
            } else if (!wrap.children.length) {
                wrap.appendChild(el('span', 'muted', 'ยังไม่มีผู้สอน'));
            }
            staffCell.appendChild(wrap);
            tr.appendChild(staffCell);

            var active = (membersBySection[s.id_sections] || []).filter(function (m) { return m.enrollment_status !== 'dropped'; });
            tr.appendChild(el('td', 'num nowrap', active.length + ' คน'));

            var actions = el('td', 'qb-actions');
            var view = iconBtn('users', 'ดูรายชื่อนิสิตกลุ่ม ' + s.section_no);
            view.addEventListener('click', function () { openMembers(view, s); });
            actions.appendChild(view);
            if (canManage) {
                var edit = iconBtn('pencil', 'แก้ไขกลุ่ม ' + s.section_no);
                edit.addEventListener('click', function () { openSection(edit, s); });
                var del = iconBtn('trash', 'ลบกลุ่ม ' + s.section_no, true);
                del.addEventListener('click', function () { removeSection(del, s); });
                actions.appendChild(edit);
                actions.appendChild(del);
            }
            tr.appendChild(actions);
            body.appendChild(tr);
        });
        box.appendChild(el('div', 'table-wrap')).appendChild(table);
    }

    // ---------- เพิ่ม/แก้ไข/ลบกลุ่ม ----------
    var sectionForm  = $('sectionForm');
    var sectionError = $('sectionFormError');

    function openSection(trigger, s) {
        sectionForm.reset();
        setAlert(sectionError, '');
        setFieldError($('sectionNo'), '');
        sectionForm.elements.id.value = s ? s.id_sections : '';
        var title = $('sectionModalTitle');
        title.textContent = s ? title.dataset.titleEdit : title.dataset.titleNew;
        if (s) {
            $('sectionNo').value = s.section_no;
        } else {
            var max = sections.reduce(function (m, x) { return Math.max(m, parseInt(x.section_no, 10) || 0); }, 0);
            $('sectionNo').value = String(max + 1).padStart(2, '0');
        }
        showModal($('sectionModal'), trigger, $('sectionNo'));
    }

    if ($('sectionAddBtn')) {
        $('sectionAddBtn').addEventListener('click', function () { openSection($('sectionAddBtn'), null); });
    }

    sectionForm.addEventListener('submit', function (e) {
        e.preventDefault();
        setAlert(sectionError, '');
        setFieldError($('sectionNo'), '');
        var no = $('sectionNo').value.trim();
        if (no === '') {
            setFieldError($('sectionNo'), 'กรุณากรอกเลขกลุ่ม');
            $('sectionNo').focus();
            return;
        }
        var id = sectionForm.elements.id.value;
        var btn = sectionForm.querySelector('button[type="submit"]');
        setBusy(btn, true);
        var path = id ? '/sections/' + encodeURIComponent(id) : '/course-offerings/' + encodeURIComponent(offeringId) + '/sections';
        Api.post(path, { section_no: no }).then(function (res) {
            setBusy(btn, false);
            if (res.ok) {
                hideModal();
                load();
                return;
            }
            if (res.status === 409 || res.status === 422) {
                setFieldError($('sectionNo'), res.error.message);
                $('sectionNo').focus();
            } else {
                setAlert(sectionError, res.error.message);
            }
        });
    });

    function removeSection(btn, s) {
        UI.ask('ลบกลุ่ม ' + s.section_no + '?').then(function (yes) {
            if (!yes) {
                return;
            }
            setBusy(btn, true);
            Api.remove('/sections/' + encodeURIComponent(s.id_sections)).then(function (res) {
                if (!res.ok) {
                    setBusy(btn, false);
                    setAlert($('groupsError'), res.error.message);
                    return;
                }
                load();
            });
        });
    }

    // ---------- รายชื่อนิสิต ----------
    var memberStatus = { enrolled: 'กำลังเรียน', dropped: 'นำออกแล้ว', completed: 'เรียนจบแล้ว' };

    function renderMembers(s) {
        var box = $('membersList');
        var list = membersBySection[s.id_sections] || [];
        box.textContent = '';
        if (!list.length) {
            var empty = el('div', 'empty empty--sm');
            empty.appendChild(el('b', '', 'ยังไม่มีนิสิตในกลุ่มนี้'));
            box.appendChild(empty);
            return;
        }
        var table = el('table', 'table');
        var head = el('tr');
        ['รหัสนิสิต', 'ชื่อ-สกุล', 'สถานะ', ''].forEach(function (label, i) {
            var th = el('th', '', label);
            th.scope = 'col';
            if (i === 3) {
                th.appendChild(el('span', 'sr-only', 'จัดการ'));
            }
            head.appendChild(th);
        });
        table.appendChild(el('thead')).appendChild(head);
        var body = table.appendChild(el('tbody'));
        list.forEach(function (m) {
            var tr = el('tr');
            tr.appendChild(el('td', 'code nowrap', m.student_code || '—'));
            tr.appendChild(el('td', '', m.display_name));
            var st = el('td');
            st.appendChild(el('span', 'badge badge--' + (m.enrollment_status === 'enrolled' ? 'active' : 'archived'), memberStatus[m.enrollment_status] || m.enrollment_status));
            tr.appendChild(st);
            var act = el('td', 'num nowrap');
            if (canManage && m.enrollment_status === 'enrolled' && sections.length > 1) {
                var mv = el('select', 'select select--sm');
                mv.setAttribute('aria-label', 'ย้าย ' + m.display_name + ' ไปกลุ่มอื่น');
                mv.appendChild(option('', 'ย้ายกลุ่ม…'));
                sections.filter(function (x) { return x.id_sections !== s.id_sections; }).forEach(function (x) { mv.appendChild(option(x.id_sections, 'ไปกลุ่ม ' + x.section_no)); });
                mv.addEventListener('change', function () {
                    if (!mv.value) {
                        return;
                    }
                    mv.disabled = true;
                    Api.post('/course-members/' + encodeURIComponent(m.id_course_members), { section_id: parseInt(mv.value, 10) }).then(function (res) {
                        if (!res.ok) {
                            mv.disabled = false;
                            mv.value = '';
                            setAlert($('membersError'), res.error.message);
                            return;
                        }
                        load().then(function () { renderMembers(s); });
                    });
                });
                act.appendChild(mv);
            }
            if (canManage && m.enrollment_status !== 'dropped') {
                var drop = el('button', 'link-btn link-btn--danger', 'นำออกจากกลุ่ม');
                drop.type = 'button';
                drop.setAttribute('aria-label', 'นำ ' + m.display_name + ' ออกจากกลุ่ม');
                drop.addEventListener('click', function () {
                    UI.ask('นำ ' + m.display_name + ' ออกจากกลุ่ม ' + s.section_no + '?\nประวัติและผลสอบเดิมยังอยู่').then(function (yes) {
                        if (!yes) {
                            return;
                        }
                        setBusy(drop, true);
                        Api.post('/course-members/' + encodeURIComponent(m.id_course_members) + '/drop', {}).then(function (res) {
                            setBusy(drop, false);
                            if (!res.ok) {
                                setAlert($('membersError'), res.error.message);
                                return;
                            }
                            load().then(function () { renderMembers(s); });
                        });
                    });
                });
                act.appendChild(drop);
            }
            tr.appendChild(act);
            body.appendChild(tr);
        });
        box.appendChild(el('div', 'table-wrap')).appendChild(table);
    }

    function openMembers(trigger, s) {
        setAlert($('membersError'), '');
        $('membersModalTitle').textContent = 'รายชื่อนิสิต กลุ่ม ' + s.section_no;
        var active = (membersBySection[s.id_sections] || []).filter(function (m) { return m.enrollment_status !== 'dropped'; });
        $('membersModalSub').textContent = 'กำลังเรียน ' + active.length + ' คน';
        renderMembers(s);
        showModal($('membersModal'), trigger, $('membersModal').querySelector('.modal__close'));
    }

    // ---------- ลงทะเบียนนิสิต ----------
    var enrollBtn = $('enrollBtn');
    var candidates = [];
    var picked = {};

    function offeringMembers() {
        var byUser = {};
        sections.forEach(function (s) {
            (membersBySection[s.id_sections] || []).forEach(function (m) {
                var cur = byUser[m.user_id];
                if (!cur || cur.enrollment_status === 'dropped') {
                    byUser[m.user_id] = Object.assign({ section_no: s.section_no }, m);
                }
            });
        });
        return byUser;
    }

    function enrollFilter() {
        var year = $('enYear').value;
        var q = $('enSearch').value.trim().toLowerCase();
        return candidates.filter(function (c) {
            if (year && String(c.enrollment.current_year_level) !== year) {
                return false;
            }
            return !q || String(c.student_code || '').indexOf(q) !== -1 || String(c.display_name || '').toLowerCase().indexOf(q) !== -1;
        });
    }

    function enrollCount() {
        var n = Object.keys(picked).length;
        $('enSave').disabled = n === 0;
        $('enSave').textContent = n ? 'ลงทะเบียน ' + n + ' คน' : 'ลงทะเบียน';
    }

    function renderCandidates() {
        var box = $('enList');
        var members = offeringMembers();
        var list = enrollFilter();
        box.textContent = '';
        var open = list.filter(function (c) { var m = members[c.id_users]; return !m || m.enrollment_status === 'dropped'; });
        $('enCount').textContent = 'แสดง ' + list.length + ' คน · ลงได้ ' + open.length + ' คน';
        $('enAll').checked = open.length > 0 && open.every(function (c) { return picked[c.id_users]; });
        $('enAll').disabled = open.length === 0;
        if (!list.length) {
            var empty = el('div', 'empty empty--sm');
            empty.appendChild(el('b', '', candidates.length ? 'ไม่พบนิสิตตามตัวกรอง' : 'ไม่มีนิสิตที่กำลังศึกษาในหลักสูตรฉบับนี้'));
            empty.appendChild(el('span', 'muted', 'นิสิตต้องลงทะเบียนหลักสูตรฉบับเดียวกับรายวิชาก่อน ที่หน้าจัดการนิสิต'));
            box.appendChild(empty);
            return;
        }
        var ul = el('ul', 'en-items');
        list.forEach(function (c) {
            var m = members[c.id_users];
            var inside = m && m.enrollment_status !== 'dropped';
            var li = el('li', inside ? 'is-in' : '');
            var label = el('label');
            var cb = el('input');
            cb.type = 'checkbox';
            cb.disabled = !!inside;
            cb.checked = !!picked[c.id_users];
            cb.addEventListener('change', function () {
                if (cb.checked) {
                    picked[c.id_users] = c;
                } else {
                    delete picked[c.id_users];
                }
                enrollCount();
                renderCandidates();
            });
            label.appendChild(cb);
            label.appendChild(el('span', 'code', c.student_code || '—'));
            label.appendChild(el('b', 'grow', c.display_name));
            label.appendChild(el('span', 'muted nowrap', 'ปี ' + c.enrollment.current_year_level));
            if (inside) {
                label.appendChild(el('span', 'badge badge--active', 'อยู่กลุ่ม ' + m.section_no));
            } else if (m) {
                label.appendChild(el('span', 'badge badge--archived', 'เคยถูกนำออก · รับกลับได้'));
            }
            li.appendChild(label);
            ul.appendChild(li);
        });
        box.appendChild(ul);
    }

    function fetchCandidates(pv, offset, acc) {
        return Api.get('/api/admin/students?status=studying&limit=200&offset=' + offset + '&program_versions_id=' + encodeURIComponent(pv)).then(function (res) {
            if (!res.ok) {
                return res;
            }
            var list = res.data.students || [];
            acc = acc.concat(list);
            return list.length === 200 ? fetchCandidates(pv, offset + 200, acc) : { ok: true, data: { students: acc } };
        });
    }

    function loadCandidates(pv) {
        $('enList').textContent = '';
        $('enList').appendChild(el('p', 'muted', 'กำลังโหลดรายชื่อนิสิต…'));
        return Promise.all([
            fetchCandidates(pv, 0, []),
            Api.get('/program-versions/' + encodeURIComponent(pv) + '/courses')
        ]).then(function (r) {
            if (!r[0].ok) {
                setAlert($('enrollError'), r[0].error.message);
                candidates = [];
                renderCandidates();
                return;
            }
            candidates = (r[0].data.students || []).filter(function (c) {
                return c.active !== false && c.enrollment && String(c.enrollment.program_versions_id) === String(pv) && c.enrollment.status === 'studying';
            }).sort(function (a, b) { return String(a.student_code).localeCompare(String(b.student_code)); });
            var years = {};
            candidates.forEach(function (c) { years[c.enrollment.current_year_level] = true; });
            var ysel = $('enYear');
            ysel.length = 1;
            Object.keys(years).sort().forEach(function (y) { ysel.appendChild(option(y, 'ปี ' + y)); });
            var pvc = r[1].ok ? (r[1].data.courses || r[1].data.program_version_courses || []) : [];
            var mine = pvc.filter(function (x) { return String(x.courses_id || x.course_id) === enrollBtn.dataset.course; })[0];
            if (mine && years[mine.year_level]) {
                ysel.value = String(mine.year_level);
            }
            renderCandidates();
        });
    }

    if (enrollBtn) {
        enrollBtn.addEventListener('click', function () {
            setAlert($('enrollError'), '');
            picked = {};
            enrollCount();
            $('enProgress').textContent = '';
            $('enSearch').value = '';
            $('enPickMsg').textContent = '';
            var sel = $('enSection');
            sel.textContent = '';
            sections.forEach(function (s) { sel.appendChild(option(s.id_sections, 'กลุ่ม ' + s.section_no)); });
            var noPerm = !Api.can('user.manage');
            $('enrollNoPerm').hidden = !noPerm;
            $('enrollBody').hidden = noPerm;
            $('enSave').hidden = noPerm;
            showModal($('enrollModal'), enrollBtn, noPerm ? $('enrollModal').querySelector('.modal__close') : sel);
            if (noPerm) {
                return;
            }
            if (!sections.length) {
                setAlert($('enrollError'), 'ยังไม่มีกลุ่มเรียน กรุณาเพิ่มกลุ่มเรียนก่อน');
                $('enrollBody').hidden = true;
                $('enSave').hidden = true;
                return;
            }
            loadCandidates(enrollBtn.dataset.pv);
        });

        $('enYear').addEventListener('change', renderCandidates);
        $('enSearch').addEventListener('input', renderCandidates);

        $('enAll').addEventListener('change', function () {
            var members = offeringMembers();
            var on = this.checked;
            enrollFilter().forEach(function (c) {
                var m = members[c.id_users];
                if (m && m.enrollment_status !== 'dropped') {
                    return;
                }
                if (on) {
                    picked[c.id_users] = c;
                } else {
                    delete picked[c.id_users];
                }
            });
            enrollCount();
            renderCandidates();
        });

        $('enPick').addEventListener('click', function () {
            var codes = $('enCodes').value.split(/[\s,;]+/).filter(Boolean);
            var members = offeringMembers();
            var found = 0;
            var inside = 0;
            var missing = [];
            codes.forEach(function (code) {
                var c = candidates.filter(function (x) { return String(x.student_code) === code; })[0];
                if (!c) {
                    missing.push(code);
                    return;
                }
                var m = members[c.id_users];
                if (m && m.enrollment_status !== 'dropped') {
                    inside++;
                    return;
                }
                picked[c.id_users] = c;
                found++;
            });
            $('enYear').value = '';
            $('enSearch').value = '';
            enrollCount();
            renderCandidates();
            $('enPickMsg').textContent = 'เลือกแล้ว ' + found + ' คน' + (inside ? ' · อยู่ในวิชาแล้ว ' + inside + ' คน' : '') + (missing.length ? ' · ไม่พบ ' + missing.length + ' คน (' + missing.slice(0, 5).join(', ') + (missing.length > 5 ? '…' : '') + ')' : '');
        });

        $('enSave').addEventListener('click', function () {
            var list = Object.keys(picked).map(function (k) { return picked[k]; });
            var sectionId = $('enSection').value;
            var members = offeringMembers();
            var btn = this;
            var ok = 0;
            var fails = [];
            var i = 0;
            setAlert($('enrollError'), '');
            setBusy(btn, true);
            (function next() {
                if (i >= list.length) {
                    setBusy(btn, false);
                    picked = {};
                    load().then(function () {
                        renderCandidates();
                        enrollCount();
                    });
                    $('enProgress').textContent = '';
                    if (fails.length) {
                        setAlert($('enrollError'), 'ลงทะเบียนสำเร็จ ' + ok + ' คน · ไม่สำเร็จ ' + fails.length + ' คน: ' + fails.slice(0, 3).join(' / ') + (fails.length > 3 ? ' …' : ''));
                    }
                    if (ok && window.UI && UI.toast) {
                        UI.toast('ลงทะเบียนนิสิต ' + ok + ' คนเข้ากลุ่ม ' + $('enSection').selectedOptions[0].textContent.replace('กลุ่ม ', ''), 'success');
                    }
                    return;
                }
                var c = list[i++];
                $('enProgress').textContent = 'กำลังลงทะเบียน ' + i + ' / ' + list.length + '…';
                var old = members[c.id_users];
                var call = old && old.enrollment_status === 'dropped'
                    ? Api.post('/course-members/' + encodeURIComponent(old.id_course_members), { enrollment_status: 'enrolled', section_id: parseInt(sectionId, 10) })
                    : Api.post('/sections/' + encodeURIComponent(sectionId) + '/members', { user_id: c.id_users, enrollments_id: c.enrollment.id_enrollments });
                call.then(function (res) {
                    if (res.ok) {
                        ok++;
                    } else {
                        fails.push(c.student_code + ' ' + res.error.message);
                    }
                    next();
                });
            })();
        });
    }

    // ---------- เริ่มต้น ----------
    load().then(function () {
        if (canManage) {
            loadPeople().then(render);
        }
        if (enrollBtn && new URLSearchParams(window.location.search).get('enroll') === '1') {
            enrollBtn.click();
        }
    });
})();
