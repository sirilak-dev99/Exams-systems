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
    var emails = {};
    var peopleReady = false;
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
            return Api.get('/api/admin/users?active=1&limit=200&role=teacher').then(function (r) {
                (r.ok ? r.data.users || [] : []).forEach(function (u) {
                    if (u.active === undefined || Number(u.active) === 1 || u.active === true) {
                        people[u.id_users] = u.display_name || u.email;
                        emails[u.id_users] = u.email || '';
                    }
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
                    emails[s.user_id] = s.email || '';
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
        allStaff().forEach(function (p) { staff[p.user_id] = true; });
        $('coStatSections').textContent = sections.length;
        $('coStatStaff').textContent = Object.keys(staff).length;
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

        var box = $('coordPerson');
        box.textContent = '';
        box.appendChild(current ? avatar(current.display_name, 'co-avatar--lead') : el('span', 'co-avatar co-avatar--none', '—'));
        box.appendChild(who(current ? current.display_name : 'ยังไม่กำหนด', current ? current.email : ''));
    }

    $('coordSelect').addEventListener('change', function () {
        var select = $('coordSelect');
        var chosen = select.value;
        var name = chosen ? select.options[select.selectedIndex].textContent : '';
        UI.ask(chosen ? 'ตั้ง ' + name + ' เป็นผู้ประสานงานรายวิชา?' : 'ยกเลิกผู้ประสานงานรายวิชา?\nผู้ประสานงานเดิมจะกลับเป็นผู้สอน').then(function (yes) {
            if (!yes) {
                select.value = select.dataset.current || '';
                return;
            }
            saveCoordinator(chosen);
        });
    });

    function saveCoordinator(chosen) {
        var select = $('coordSelect');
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
    }

    // ---------- ตารางกลุ่มเรียน ----------
    function avatar(name, className) {
        var parts = String(name || '').replace(/^(ผู้ช่วยศาสตราจารย์|รองศาสตราจารย์|ศาสตราจารย์|อาจารย์|ผศ\.|รศ\.|ศ\.|อ\.|นางสาว|นาย|นาง)\s*/, '').replace(/^ดร\.\s*/, '').trim().split(/\s+/);
        var text = parts.slice(0, 2).map(function (x) { return x.replace(/^[เแโใไ]/, '').charAt(0); }).join('');
        var node = el('span', 'co-avatar' + (className ? ' ' + className : ''), text || '?');
        node.setAttribute('aria-hidden', 'true');
        return node;
    }

    function who(name, email) {
        var box = el('div', 'co-who');
        box.appendChild(el('b', '', name));
        if (email) {
            box.appendChild(el('small', '', email));
        }
        return box;
    }

    function staffRow(p) {
        var chip = el('li', 'co-person');
        chip.appendChild(avatar(p.display_name, p.staff_role === 'coordinator' ? 'co-avatar--lead' : ''));
        chip.appendChild(who(p.display_name, p.email));
        if (canManage && p.staff_role !== 'coordinator') {
            var role = el('select', 'select co-person__role');
            role.setAttribute('aria-label', 'บทบาทของ ' + p.display_name);
            ['teacher', 'assistant'].forEach(function (k) { role.appendChild(option(k, roleLabels[k])); });
            role.value = p.staff_role;
            role.addEventListener('change', function () {
                UI.ask('เปลี่ยนบทบาทของ ' + p.display_name + ' เป็น' + roleLabels[role.value] + '?').then(function (yes) {
                    if (!yes) {
                        role.value = p.staff_role;
                        return;
                    }
                    role.disabled = true;
                    Api.post('/section-staff/' + encodeURIComponent(p.id_section_staff), { staff_role: role.value }).then(function (res) {
                        if (!res.ok) {
                            setAlert($('groupsError'), res.error.message);
                        }
                        load();
                    });
                });
            });
            chip.appendChild(role);
        } else {
            chip.appendChild(el('span', 'co-person__tag' + (p.staff_role === 'coordinator' ? ' co-person__tag--lead' : ''), roleLabels[p.staff_role] || p.staff_role));
        }
        if (canManage) {
            var x = el('button', 'co-person__remove', 'นำออก');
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

    // ---------- เพิ่มผู้สอน ----------
    var staffTarget = null;
    var staffPicked = {};

    function renderPicker() {
        var current = {};
        (staffBySection[staffTarget.id_sections] || []).forEach(function (p) { current[p.user_id] = true; });
        var q = $('staffSearch').value.trim().toLowerCase();
        var rest = Object.keys(people).filter(function (id) { return !current[id]; });
        var list = rest.filter(function (id) {
            return !q || (people[id] + ' ' + (emails[id] || '')).toLowerCase().indexOf(q) !== -1;
        }).sort(function (a, b) { return people[a].localeCompare(people[b], 'th'); });
        var count = Object.keys(staffPicked).length;
        $('staffSave').disabled = !count;
        $('staffSave').textContent = count ? 'เพิ่ม ' + count + ' คน' : 'เพิ่มผู้สอน';
        var box = $('staffList');
        box.textContent = '';
        if (!list.length) {
            var empty = el('div', 'empty empty--sm');
            empty.appendChild(el('b', '', !peopleReady ? 'กำลังโหลดรายชื่อ…' : rest.length ? 'ไม่พบชื่อที่ค้นหา' : 'ไม่มีอาจารย์ให้เพิ่มแล้ว'));
            box.appendChild(empty);
            return;
        }
        var ul = box.appendChild(el('ul', 'en-items'));
        list.forEach(function (id) {
            var label = ul.appendChild(el('li')).appendChild(el('label'));
            var cb = label.appendChild(el('input'));
            cb.type = 'checkbox';
            cb.checked = !!staffPicked[id];
            cb.addEventListener('change', function () {
                if (cb.checked) {
                    staffPicked[id] = true;
                } else {
                    delete staffPicked[id];
                }
                var n = Object.keys(staffPicked).length;
                $('staffSave').disabled = !n;
                $('staffSave').textContent = n ? 'เพิ่ม ' + n + ' คน' : 'เพิ่มผู้สอน';
            });
            label.appendChild(who(people[id], emails[id]));
        });
    }

    function openStaff(trigger, s) {
        staffTarget = s;
        staffPicked = {};
        $('staffForm').reset();
        setAlert($('staffError'), '');
        $('staffModalTitle').textContent = 'เพิ่มผู้สอน กลุ่ม ' + s.section_no;
        renderPicker();
        showModal($('staffModal'), trigger, $('staffSearch'));
    }

    if ($('staffForm')) {
        $('staffSearch').addEventListener('input', renderPicker);
        $('staffForm').addEventListener('submit', function (e) {
            e.preventDefault();
            var ids = Object.keys(staffPicked);
            var btn = $('staffSave');
            if (!ids.length || btn.disabled) {
                return;
            }
            setAlert($('staffError'), '');
            setBusy(btn, true);
            Promise.all(ids.map(function (id) {
                return Api.post('/sections/' + encodeURIComponent(staffTarget.id_sections) + '/staff', { user_id: parseInt(id, 10), staff_role: $('staffRole').value });
            })).then(function (results) {
                setBusy(btn, false);
                var failed = results.filter(function (r) { return !r.ok; });
                var ok = results.length - failed.length;
                if (ok) {
                    UI.toast('เพิ่มผู้สอน ' + ok + ' คนในกลุ่ม ' + staffTarget.section_no + ' แล้ว', 'success');
                }
                if (!failed.length) {
                    hideModal();
                    load();
                    return;
                }
                ids.forEach(function (id, i) {
                    if (results[i].ok) {
                        delete staffPicked[id];
                    }
                });
                load().then(function () {
                    renderPicker();
                    setAlert($('staffError'), 'เพิ่มไม่สำเร็จ ' + failed.length + ' คน: ' + failed[0].error.message);
                });
            });
        });
    }

    // ---------- การ์ดกลุ่มเรียน ----------
    function render() {
        var box = $('groupsTable');
        setAlert($('groupsError'), '');
        box.textContent = '';
        if (!sections.length) {
            var empty = el('div', 'empty co-empty');
            empty.appendChild(el('b', '', 'ยังไม่มีกลุ่มเรียน'));
            empty.appendChild(el('span', 'muted', canManage ? 'กด "+ เพิ่มกลุ่มเรียน" เพื่อเริ่ม' : 'รอเจ้าหน้าที่เพิ่มกลุ่มเรียน'));
            box.appendChild(empty);
            return;
        }

        var grid = el('div', 'co-cards');
        sections.forEach(function (s) {
            var staff = (staffBySection[s.id_sections] || []).slice().sort(function (a, b) {
                return (b.staff_role === 'coordinator') - (a.staff_role === 'coordinator') || String(a.display_name).localeCompare(String(b.display_name), 'th');
            });
            var card = el('article', 'co-card');

            var head = el('header', 'co-card__head');
            var title = el('div', 'co-card__title');
            head.appendChild(el('span', 'co-card__no', s.section_no)).setAttribute('aria-hidden', 'true');
            title.appendChild(el('h3', '', 'กลุ่มเรียน ' + s.section_no));
            title.appendChild(el('p', 'muted', staff.length ? 'ผู้สอน ' + staff.length + ' คน' : 'ยังไม่มีผู้สอน'));
            head.appendChild(title);
            var actions = el('div', 'co-card__acts');
            if (canManage) {
                var add = el('button', 'btn btn--secondary btn--sm', '+ เพิ่มผู้สอน');
                add.type = 'button';
                add.setAttribute('aria-label', 'เพิ่มผู้สอนในกลุ่ม ' + s.section_no);
                add.addEventListener('click', function () { openStaff(add, s); });
                actions.appendChild(add);
                var edit = iconBtn('pencil', 'แก้ไขกลุ่ม ' + s.section_no);
                edit.addEventListener('click', function () { openSection(edit, s); });
                var del = iconBtn('trash', 'ลบกลุ่ม ' + s.section_no, true);
                del.addEventListener('click', function () { removeSection(del, s); });
                actions.appendChild(edit);
                actions.appendChild(del);
            }
            head.appendChild(actions);
            card.appendChild(head);

            if (staff.length) {
                var list = el('ul', 'co-people');
                staff.forEach(function (p) { list.appendChild(staffRow(p)); });
                card.appendChild(list);
            } else {
                card.appendChild(el('p', 'co-card__none muted', canManage ? 'กด "+ เพิ่มผู้สอน" เพื่อกำหนดผู้สอนของกลุ่มนี้' : 'รอเจ้าหน้าที่กำหนดผู้สอน'));
            }
            grid.appendChild(card);
        });
        box.appendChild(grid);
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
        var count = (membersBySection[s.id_sections] || []).filter(function (m) { return m.enrollment_status !== 'dropped'; }).length;
        UI.ask('ลบกลุ่ม ' + s.section_no + '?' + (count ? '\nกลุ่มนี้มีนิสิต ' + count + ' คน' : '')).then(function (yes) {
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

    // ---------- เริ่มต้น ----------
    load().then(function () {
        if (canManage) {
            loadPeople().then(function () {
                peopleReady = true;
                if (openModal === $('staffModal')) {
                    renderPicker();
                }
            });
        }
    });
})();
