(function () {
    'use strict';

    var root = document.getElementById('adminUsers');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var me = root.dataset.user;
    var teachersOnly = root.dataset.mode === 'teachers';
    var canAll = Api.isAdmin();
    var noun = teachersOnly ? 'อาจารย์' : 'ผู้ใช้';
    var roleLabels = { student: 'นิสิต', teacher: 'อาจารย์ผู้สอน', academic_staff: 'เจ้าหน้าที่วิชาการ', admin: 'ผู้ดูแลระบบ' };
    var roleHints = {
        student: 'เข้าสอบและดูผลสอบของตัวเอง',
        teacher: 'ออกข้อสอบ จัดชุดสอบ ตรวจ และดูรายงาน',
        academic_staff: 'จัดการหลักสูตร รายวิชา และการเปิดสอน',
        admin: 'จัดการผู้ใช้ สิทธิ์ และตั้งค่าระบบ'
    };
    var roleOrder = ['teacher', 'student', 'academic_staff', 'admin'];
    var roleIcons = {
        teacher: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
        student: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
        academic_staff: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
        admin: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'
    };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var PAGE = 25;
    var icons = {
        eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
        unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
        pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'
    };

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

    function iconButton(cls, name, label) {
        var b = el('button', 'qb-act' + (cls ? ' ' + cls : ''));
        b.type = 'button';
        b.title = label;
        b.setAttribute('aria-label', label);
        b.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
        return b;
    }

    function setAlert(id, text) {
        var box = $(id);
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function dateText(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) : '—';
    }

    function initials(name) {
        var parts = String(name || '').replace(/^(นาย|นางสาว|นาง|อ\.|ดร\.|ผศ\.|รศ\.|ศ\.)+/, '').trim().split(/\s+/);
        return (parts[0] || '?').charAt(0) + (parts[1] ? parts[1].charAt(0) : '');
    }

    // ---------- สถานะ ----------
    var roles = [];
    var users = [];
    var page = 1;
    var total = 0;
    var editing = null;
    var searchTimer = null;
    var loadSeq = 0;
    var depts = {};

    // ---------- โหลดข้อมูล ----------
    function loadRoles() {
        return Api.get('/api/admin/roles').then(function (res) {
            if (!res.ok) {
                setAlert('auError', res.error.message);
                return;
            }
            roles = res.data.roles || [];
            var sel = $('auRole');
            sel.length = 1;
            roles.forEach(function (r) {
                var o = el('option', '', roleLabels[r.name] || r.name);
                o.value = r.name;
                sel.appendChild(o);
            });
            var box = $('fRoles');
            box.textContent = '';
            roles.slice().sort(function (a, b) { return roleOrder.indexOf(a.name) - roleOrder.indexOf(b.name); }).forEach(function (r) {
                var lab = el('label', 'au-role');
                var input = el('input');
                input.type = 'checkbox';
                input.name = 'role';
                input.value = r.id_roles;
                lab.appendChild(input);
                var ic = el('span', 'au-role__icon au-role__icon--' + r.name);
                ic.setAttribute('aria-hidden', 'true');
                ic.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (roleIcons[r.name] || roleIcons.teacher) + '</svg>';
                lab.appendChild(ic);
                var t = el('span', 'au-role__text');
                t.appendChild(el('b', '', roleLabels[r.name] || r.name));
                t.appendChild(el('small', '', roleHints[r.name] || ''));
                lab.appendChild(t);
                box.appendChild(lab);
            });
        });
    }

    function loadStats() {
        if (window.UserSummary) {
            window.UserSummary.refresh();
        }
        if (teachersOnly) {
            loadKpis();
        }
    }

    // ---------- ตัวเลขสรุปอาจารย์ ----------
    function loadKpis() {
        var path = '/api/admin/users?role=teacher&per_page=1&active=';
        Promise.all([Api.get(path + '1'), Api.get(path + '0')]).then(function (res) {
            var ok = res[0].ok && res[1].ok;
            var on = ok ? Number(res[0].data.total) || 0 : 0;
            var off = ok ? Number(res[1].data.total) || 0 : 0;
            $('auKpiTotal').textContent = ok ? (on + off).toLocaleString('th-TH') : '—';
            $('auKpiOn').textContent = ok ? on.toLocaleString('th-TH') : '—';
            $('auKpiOff').textContent = ok ? off.toLocaleString('th-TH') : '—';
        });
    }

    function query() {
        var p = new URLSearchParams();
        var role = teachersOnly ? 'teacher' : $('auRole').value;
        if (role) {
            p.set('role', role);
        }
        if ($('auActive').value) {
            p.set('active', $('auActive').value);
        }
        if ($('auDept').value) {
            p.set('department', $('auDept').value);
        }
        if ($('auSearch').value.trim()) {
            p.set('q', $('auSearch').value.trim());
        }
        p.set('sort', $('auSort').value);
        p.set('page', String(page));
        p.set('per_page', String(PAGE));
        return '/api/admin/users?' + p.toString();
    }

    function loadUsers(toPage) {
        if (toPage) {
            page = toPage;
        }
        var body = $('auRows');
        body.setAttribute('aria-busy', 'true');
        var my = ++loadSeq;
        Api.get(query()).then(function (res) {
            if (my !== loadSeq) {
                return;
            }
            body.removeAttribute('aria-busy');
            if (!res.ok) {
                setAlert('auError', 'โหลดรายชื่อ' + noun + 'ไม่สำเร็จ (' + res.error.message + ')');
                $('auRetry').hidden = false;
                users = [];
                total = 0;
                renderRows(true);
                return;
            }
            setAlert('auError', '');
            $('auRetry').hidden = true;
            users = res.data.users || [];
            total = Number(res.data.total) || 0;
            var pages = Math.max(1, Math.ceil(total / PAGE));
            if (page > pages) {
                loadUsers(pages);
                return;
            }
            rememberDepts(users);
            renderRows();
        });
    }

    // ---------- เลขหน้า ----------
    function renderPager() {
        var nav = $('auPager');
        nav.textContent = '';
        var pages = Math.ceil(total / PAGE);
        if (pages < 2) {
            return;
        }
        var nums = [1, page - 1, page, page + 1, pages].filter(function (n, i, a) { return n >= 1 && n <= pages && a.indexOf(n) === i; }).sort(function (a, b) { return a - b; });
        nums.forEach(function (n, i) {
            if (i && n - nums[i - 1] > 1) {
                nav.appendChild(el('span', 'pager__gap', '…'));
            }
            var b = el('button', 'pager__btn' + (n === page ? ' is-current' : ''), String(n));
            b.type = 'button';
            b.dataset.page = n;
            b.setAttribute('aria-label', 'หน้า ' + n);
            if (n === page) {
                b.setAttribute('aria-current', 'page');
            }
            nav.appendChild(b);
        });
    }

    $('auPager').addEventListener('click', function (e) {
        var b = e.target.closest('[data-page]');
        if (b && Number(b.dataset.page) !== page) {
            loadUsers(Number(b.dataset.page));
            $('auListTitle').scrollIntoView({ block: 'start', behavior: 'smooth' });
        }
    });

    // ---------- สาขาวิชา ----------
    function rememberDepts(list) {
        var added = false;
        list.forEach(function (u) {
            if (u.department && !depts[u.department]) {
                depts[u.department] = true;
                added = true;
            }
        });
        if (!added) {
            return;
        }
        var names = Object.keys(depts).sort(function (a, b) { return a.localeCompare(b, 'th'); });
        var sel = $('auDept');
        var keep = sel.value;
        sel.length = 1;
        var dl = $('fDeptList');
        dl.textContent = '';
        names.forEach(function (n) {
            var o = el('option', '', n);
            o.value = n;
            sel.appendChild(o);
            var d = el('option');
            d.value = n;
            dl.appendChild(d);
        });
        sel.value = keep;
        $('auDeptBox').hidden = false;
    }

    function fullName(u) {
        var t = (u.academic_title || '').trim();
        return t && String(u.display_name || '').indexOf(t) !== 0 ? t + ' ' + u.display_name : u.display_name;
    }

    function teacherOnly(u) {
        var names = (u.roles || []).map(function (r) { return r.name; });
        return names.length === 1 && names[0] === 'teacher';
    }

    function canOpen(u) {
        return canAll || teacherOnly(u);
    }

    // ---------- ตาราง ----------
    function renderRows(failed) {
        var body = $('auRows');
        body.textContent = '';
        var shown = users;
        if (!shown.length) {
            var tr0 = el('tr');
            var td0 = el('td');
            td0.colSpan = 6;
            var e = el('div', 'empty empty--sm');
            var filtered = $('auSearch').value.trim() || $('auRole').value || $('auActive').value || $('auDept').value;
            e.appendChild(el('b', '', failed ? 'ยังแสดงรายชื่อไม่ได้' : filtered ? 'ไม่พบ' + noun + 'ตามที่ค้นหา' : 'ยังไม่มี' + noun));
            e.appendChild(el('span', 'muted', failed ? 'กด "ลองอีกครั้ง" หรือแจ้งผู้ดูแลระบบถ้ายังไม่หาย' : filtered ? 'ลองเปลี่ยนคำค้นหรือตัวกรอง' : 'กด "เพิ่ม' + noun + '" เพื่อเริ่ม'));
            td0.appendChild(e);
            tr0.appendChild(td0);
            body.appendChild(tr0);
        }
        shown.forEach(function (u) {
            var tr = el('tr', u.active ? '' : 'is-muted');
            var who = el('td');
            var wrap = el('div', 'au-user');
            wrap.appendChild(el('span', 'au-avatar', initials(u.display_name)));
            var t = el('div');
            if (teachersOnly && canOpen(u)) {
                var open = el('button', 'tc-name', fullName(u));
                open.type = 'button';
                open.dataset.view = u.id_users;
                open.setAttribute('aria-label', 'ดูรายละเอียด ' + fullName(u));
                t.appendChild(open);
            } else {
                t.appendChild(el('b', 'block', fullName(u)));
            }
            t.appendChild(el('small', 'muted', u.email + (u.department && !teachersOnly ? ' · ' + u.department : '')));
            wrap.appendChild(t);
            who.appendChild(wrap);
            tr.appendChild(who);
            var code = teachersOnly ? u.staff_code : u.student_code || u.staff_code;
            var cc = el('td', 'nowrap', code ? null : '—');
            if (code) {
                cc.appendChild(el('span', 'cat-code', code));
            }
            tr.appendChild(cc);
            var rc = el('td', teachersOnly && !u.department ? 'muted' : '', teachersOnly ? u.department || 'ยังไม่ระบุ' : null);
            var pills = el('div', 'au-pills');
            (u.roles || []).forEach(function (r) {
                if (teachersOnly && r.name === 'teacher') {
                    return;
                }
                pills.appendChild(el('span', 'au-pill au-pill--' + r.name, roleLabels[r.name] || r.name));
            });
            if (!(u.roles || []).length) {
                pills.appendChild(el('span', 'muted', 'ไม่มีบทบาท'));
            }
            if (!teachersOnly) {
                rc.appendChild(pills);
            } else if (pills.firstChild) {
                t.appendChild(pills);
            }
            tr.appendChild(rc);
            var st = el('td');
            st.appendChild(el('span', 'badge ' + (u.active ? 'badge--active' : 'badge--archived'), u.active ? 'ใช้งานอยู่' : 'ปิดใช้งาน'));
            tr.appendChild(st);
            tr.appendChild(el('td', 'nowrap', dateText(u.created_at)));
            var act = el('td', 'qb-actions');
            if (!canOpen(u)) {
                act.appendChild(el('span', 'au-me', 'แก้ไขได้เฉพาะผู้ดูแลระบบ'));
                tr.appendChild(act);
                body.appendChild(tr);
                return;
            }
            if (teachersOnly) {
                var eye = iconButton('', 'eye', 'ดูรายละเอียด ' + u.display_name);
                eye.dataset.view = u.id_users;
                act.appendChild(eye);
            }
            var edit = iconButton('', 'pencil', 'แก้ไข ' + u.display_name);
            edit.dataset.edit = u.id_users;
            act.appendChild(edit);
            if (String(u.id_users) !== String(me)) {
                var tog = iconButton(u.active ? 'qb-act--danger' : 'au-act--on', u.active ? 'lock' : 'unlock', (u.active ? 'ปิดใช้งานบัญชี ' : 'เปิดใช้งานบัญชี ') + u.display_name);
                tog.dataset.toggle = u.id_users;
                act.appendChild(tog);
            } else {
                act.appendChild(el('span', 'au-me', 'บัญชีของคุณ'));
            }
            tr.appendChild(act);
            body.appendChild(tr);
        });
        var start = (page - 1) * PAGE;
        $('auCount').textContent = shown.length ? 'แสดง ' + (start + 1).toLocaleString('th-TH') + ' – ' + (start + shown.length).toLocaleString('th-TH') + ' จาก ' + total.toLocaleString('th-TH') + ' คน' : '';
        renderPager();
    }

    $('auSearch').addEventListener('input', function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () { loadUsers(1); }, 300);
    });
    ['auRole', 'auActive', 'auDept', 'auSort'].forEach(function (id) {
        $(id).addEventListener('change', function () { loadUsers(1); });
    });
    $('auRetry').addEventListener('click', function () { loadUsers(); });

    $('auRows').addEventListener('click', function (e) {
        var t = e.target.closest('[data-toggle]');
        if (t) {
            toggle(t);
            return;
        }
        var v = e.target.closest('[data-view]');
        if (v) {
            openDetail(users.filter(function (u) { return String(u.id_users) === v.dataset.view; })[0], v);
            return;
        }
        var b = e.target.closest('[data-edit]');
        if (b) {
            openForm(users.filter(function (u) { return String(u.id_users) === b.dataset.edit; })[0], b);
        }
    });

    function toggle(btn) {
        var u = users.filter(function (x) { return String(x.id_users) === btn.dataset.toggle; })[0];
        if (!u) {
            return;
        }
        var off = u.active;
        UI.confirm({
            title: off ? 'ปิดใช้งานบัญชีนี้?' : 'เปิดใช้งานบัญชีนี้?',
            text: off ? u.display_name + ' จะเข้าสู่ระบบไม่ได้จนกว่าจะเปิดใช้งานอีกครั้ง ข้อมูลเดิมยังอยู่ครบ' : u.display_name + ' จะเข้าสู่ระบบได้ตามปกติ',
            ok: off ? 'ปิดใช้งาน' : 'เปิดใช้งาน',
            danger: off
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            Api.post('/api/admin/users/' + encodeURIComponent(u.id_users) + '/toggle-active', {}).then(function (res) {
                btn.disabled = false;
                if (!res.ok) {
                    setAlert('auError', res.error.message);
                    return;
                }
                UI.toast((off ? 'ปิดใช้งานบัญชี ' : 'เปิดใช้งานบัญชี ') + u.display_name + ' แล้ว');
                loadUsers();
                loadStats();
            });
        });
    }

    // ---------- รายละเอียดอาจารย์ ----------
    var tcDialog = teachersOnly ? UI.modal($('tcModal')) : null;
    var viewing = null;
    var viewTrigger = null;

    function openDetail(u, trigger) {
        if (!u) {
            return;
        }
        viewing = u;
        viewTrigger = trigger;
        $('tcAvatar').textContent = initials(u.display_name);
        $('tcTitle').textContent = fullName(u);
        $('tcSub').textContent = u.email;
        var facts = $('tcFacts');
        facts.textContent = '';
        [
            ['ตำแหน่งวิชาการ', u.academic_title],
            ['รหัสบุคลากร', u.staff_code],
            ['สาขาวิชา', u.department],
            ['บทบาท', (u.roles || []).map(function (r) { return roleLabels[r.name] || r.name; }).join(', ')],
            ['สถานะบัญชี', u.active ? 'ใช้งานอยู่' : 'ปิดใช้งาน'],
            ['สร้างเมื่อ', dateText(u.created_at)]
        ].forEach(function (f) {
            var d = el('div');
            d.appendChild(el('dt', '', f[0]));
            d.appendChild(el('dd', f[1] ? '' : 'is-empty', f[1] || 'ยังไม่ระบุ'));
            facts.appendChild(d);
        });
        var missing = [['ตำแหน่งวิชาการ', u.academic_title], ['รหัสบุคลากร', u.staff_code], ['สาขาวิชา', u.department]].filter(function (f) { return !f[1]; }).map(function (f) { return f[0]; });
        $('tcMissing').textContent = 'ข้อมูลยังไม่ครบ: ' + missing.join(' · ') + ' กด "แก้ไขข้อมูล" เพื่อเติม';
        $('tcMissing').hidden = !missing.length;
        setAlert('tcError', '');
        $('tcNote').hidden = true;
        $('tcLoads').hidden = false;
        var counts = $('tcLoads').querySelectorAll('[data-load]');
        Array.prototype.forEach.call(counts, function (b) { b.textContent = '…'; });
        tcDialog.open(trigger);
        Api.get('/api/admin/users/' + encodeURIComponent(u.id_users) + '/role-impact').then(function (res) {
            if (viewing !== u) {
                return;
            }
            if (!res.ok) {
                $('tcLoads').hidden = true;
                setAlert('tcError', 'โหลดภาระงานไม่สำเร็จ: ' + res.error.message);
                return;
            }
            var impact = res.data.impact || {};
            Array.prototype.forEach.call(counts, function (b) { b.textContent = Number(impact[b.dataset.load] || 0).toLocaleString('th-TH'); });
            var busyNow = Number(impact.teaching_sections) || Number(impact.grading_assignments);
            $('tcNote').textContent = 'นับรวมทุกภาคการศึกษา' + (busyNow ? ' · อาจารย์คนนี้มีกลุ่มเรียนหรืองานตรวจในชื่อ ควรตรวจสอบก่อนปิดใช้งานหรือลบบัญชี' : '');
            $('tcNote').hidden = false;
        });
    }

    if (teachersOnly) {
        $('tcEdit').addEventListener('click', function () {
            tcDialog.close();
            openForm(viewing, viewTrigger);
        });
    }

    // ---------- ฟอร์ม ----------
    var form = $('auForm');
    var dialog = UI.modal($('auModal'));
    var fields = { display_name: 'fName', email: 'fEmail', student_code: 'fCode', password: 'fPass', role_ids: 'fRoles' };

    function fieldError(id, text) {
        var box = $(id + 'Error');
        var input = $(id);
        box.textContent = text || '';
        box.hidden = !text;
        if (input && input.tagName !== 'DIV') {
            if (text) {
                input.setAttribute('aria-invalid', 'true');
            } else {
                input.removeAttribute('aria-invalid');
            }
        }
    }

    function clearErrors() {
        ['fName', 'fEmail', 'fCode', 'fPass', 'fRoles'].forEach(function (id) { fieldError(id, ''); });
        setAlert('auFormError', '');
    }

    function staffRoleOn() {
        return Array.prototype.some.call(form.querySelectorAll('input[name="role"]:checked'), function (x) {
            var role = roles.filter(function (r) { return String(r.id_roles) === x.value; })[0];
            return role && (role.name === 'teacher' || role.name === 'academic_staff');
        });
    }

    function studentRoleOn() {
        return Array.prototype.some.call(form.querySelectorAll('input[name="role"]:checked'), function (x) {
            var role = roles.filter(function (r) { return String(r.id_roles) === x.value; })[0];
            return role && role.name === 'student';
        });
    }

    function syncStaffBox() {
        $('fStaffBox').hidden = !staffRoleOn();
        $('fCodeBox').hidden = !studentRoleOn() && !$('fCode').value;
    }

    function passMode() {
        return form.querySelector('input[name="passMode"]:checked').value;
    }

    function syncPass() {
        var set = passMode() === 'set';
        $('fPassBox').hidden = !set;
        $('fPassNote').hidden = set || !!editing;
        if (!set) {
            $('fPass').value = '';
            fieldError('fPass', '');
        }
    }

    $('fRoles').addEventListener('change', syncStaffBox);
    form.querySelectorAll('input[name="passMode"]').forEach(function (x) {
        x.addEventListener('change', function () {
            syncPass();
            if (passMode() === 'set') {
                $('fPass').focus();
            }
        });
    });

    function chosenRoles() {
        return Array.prototype.map.call(form.querySelectorAll('input[name="role"]:checked'), function (x) { return Number(x.value); });
    }

    if (!teachersOnly) {
        $('auNew').addEventListener('click', function () { openForm(null, this); });
    }

    function openForm(u, trigger) {
        editing = u || null;
        form.reset();
        clearErrors();
        $('auModalTitle').textContent = u ? 'แก้ไขข้อมูล' + noun : 'เพิ่ม' + noun;
        $('auModalSub').textContent = u ? u.email : 'สร้างบัญชีและกำหนดบทบาทในระบบ';
        $('fName').value = u ? u.display_name : '';
        $('fEmail').value = u ? u.email : '';
        $('fCode').value = u && u.student_code ? u.student_code : '';
        $('fPass').value = '';
        $('fPassAutoText').textContent = u ? 'ใช้รหัสผ่านเดิม' : 'ให้ระบบสุ่มรหัสผ่าน';
        $('fPassSetText').textContent = u ? 'ตั้งรหัสผ่านใหม่' : 'ตั้งรหัสผ่านเอง';
        form.querySelector('input[name="passMode"][value="auto"]').checked = true;
        $('fTitle').value = u && u.academic_title ? u.academic_title : '';
        $('fStaff').value = u && u.staff_code ? u.staff_code : '';
        $('fDept').value = u && u.department ? u.department : '';
        var mine = u && String(u.id_users) === String(me);
        $('fActive').checked = u ? !!u.active : true;
        $('fActive').disabled = !!mine;
        var ids = u ? (u.roles || []).map(function (r) { return String(r.id_roles); }) : [];
        form.querySelectorAll('input[name="role"]').forEach(function (x) {
            x.checked = ids.indexOf(x.value) !== -1;
            var role = roles.filter(function (r) { return String(r.id_roles) === x.value; })[0];
            x.disabled = !!(mine && role && role.name === 'admin');
        });
        var wantRole = teachersOnly ? 'teacher' : $('auRole').value;
        if (!u && wantRole) {
            var want = roles.filter(function (r) { return r.name === wantRole; })[0];
            form.querySelectorAll('input[name="role"]').forEach(function (x) { x.checked = want && x.value === String(want.id_roles); });
        }
        syncStaffBox();
        syncPass();
        $('auDelete').hidden = !u || !!mine || !canAll;
        dialog.open(trigger, u || teachersOnly ? $('fName') : form.querySelector('input[name="role"]:not(:disabled)'));
    }

    function validate() {
        var errs = [];
        var name = $('fName').value.trim();
        var email = $('fEmail').value.trim();
        var code = $('fCode').value.trim();
        var pass = $('fPass').value;
        if (!chosenRoles().length) {
            errs.push(['fRoles', 'เลือกบทบาทอย่างน้อย 1 บทบาท']);
        }
        if (!name) {
            errs.push(['fName', 'กรุณากรอกชื่อ–นามสกุล']);
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            errs.push(['fEmail', 'รูปแบบอีเมลไม่ถูกต้อง']);
        }
        if (code && !/^\d{8}$/.test(code)) {
            errs.push(['fCode', 'รหัสนิสิตต้องเป็นตัวเลข 8 หลัก']);
        }
        if (passMode() === 'set' && pass.length < 6) {
            errs.push(['fPass', 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร']);
        }
        errs.forEach(function (e) { fieldError(e[0], e[1]); });
        if (errs.length) {
            var first = $(errs[0][0]);
            (first.tagName === 'DIV' ? first.querySelector('input') : first).focus();
        }
        return !errs.length;
    }

    function busy(on) {
        var b = $('auSave');
        b.disabled = on;
        if (on) {
            b.setAttribute('aria-busy', 'true');
        } else {
            b.removeAttribute('aria-busy');
        }
    }

    function showServerError(err, data) {
        if (err.code === 'DUPLICATE_EMAIL') {
            fieldError('fEmail', 'อีเมลนี้มีบัญชีอยู่ในระบบแล้ว');
            var id = data && data.existing_user_id;
            if (id) {
                var box = $('fEmailError');
                box.appendChild(document.createTextNode(' · '));
                var a = el('button', 'au-linkbtn', 'เปิดบัญชีเดิม');
                a.type = 'button';
                a.addEventListener('click', function () { openExisting(id); });
                box.appendChild(a);
            }
            $('fEmail').focus();
            return;
        }
        if (err.code === 'DUPLICATE_USER') {
            fieldError('fEmail', 'อีเมลหรือรหัสนิสิตนี้มีในระบบแล้ว');
            $('fEmail').focus();
            return;
        }
        var key = Object.keys(fields).filter(function (k) { return err.message && err.message.indexOf(k) !== -1; })[0];
        if (/อีเมล/.test(err.message)) {
            fieldError('fEmail', err.message);
        } else if (/รหัสนิสิต/.test(err.message)) {
            fieldError('fCode', err.message);
        } else if (/รหัสผ่าน/.test(err.message)) {
            fieldError('fPass', err.message);
        } else if (/ชื่อ/.test(err.message)) {
            fieldError('fName', err.message);
        } else if (key) {
            fieldError(fields[key], err.message);
        } else {
            setAlert('auFormError', err.message);
        }
    }

    function openExisting(id) {
        var found = users.filter(function (u) { return String(u.id_users) === String(id); })[0];
        if (found) {
            dialog.close();
            openForm(found, $('auNew'));
            return;
        }
        Api.get('/api/admin/users?limit=5&q=' + encodeURIComponent($('fEmail').value.trim())).then(function (res) {
            var u = res.ok ? (res.data.users || []).filter(function (x) { return String(x.id_users) === String(id); })[0] : null;
            if (!u) {
                setAlert('auFormError', 'ไม่พบบัญชีเดิมในรายการ');
                return;
            }
            users.push(u);
            dialog.close();
            openForm(u, $('auNew'));
        });
    }

    var passDialog = UI.modal($('auPassModal'));

    function showTempPassword(name, email, pass) {
        $('auPassWho').textContent = name + ' · ' + email;
        $('auPassCode').textContent = pass;
        passDialog.open($('auNew'), $('auPassCopy'));
    }

    $('auPassCopy').addEventListener('click', function () {
        UI.copy($('auPassCode').textContent, 'คัดลอกรหัสผ่านแล้ว');
    });

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        clearErrors();
        if (!validate()) {
            return;
        }
        var body = {
            display_name: $('fName').value.trim(),
            email: $('fEmail').value.trim(),
            student_code: $('fCode').value.trim() || null,
            active: $('fActive').checked ? 1 : 0
        };
        if (passMode() === 'set' && $('fPass').value) {
            body.password = $('fPass').value;
        }
        if (staffRoleOn()) {
            body.academic_title = $('fTitle').value.trim();
            body.staff_code = $('fStaff').value.trim();
            body.department = $('fDept').value.trim();
        }
        var roleIds = chosenRoles();
        busy(true);
        var job;
        if (!editing) {
            body.role_ids = roleIds;
            job = Api.post('/api/admin/users', body);
        } else {
            var id = encodeURIComponent(editing.id_users);
            var before = (editing.roles || []).map(function (r) { return Number(r.id_roles); }).sort().join(',');
            if (String(editing.id_users) === String(me)) {
                delete body.active;
            }
            job = Api.post('/api/admin/users/' + id, body).then(function (res) {
                if (!res.ok || teachersOnly || roleIds.slice().sort().join(',') === before) {
                    return res;
                }
                return Api.post('/api/admin/users/' + id + '/roles', { role_ids: roleIds });
            });
        }
        job.then(function (res) {
            busy(false);
            if (!res.ok) {
                showServerError(res.error, res.data);
                return;
            }
            var name = body.display_name;
            var temp = !editing && res.data && res.data.temporary_password;
            dialog.close();
            if (temp) {
                showTempPassword(name, body.email, temp);
            } else {
                UI.toast(editing ? 'บันทึกข้อมูล ' + name + ' แล้ว' : 'เพิ่ม' + noun + ' ' + name + ' แล้ว');
            }
            loadUsers();
            loadRoles().then(loadStats);
        });
    });

    $('auDelete').addEventListener('click', function () {
        var u = editing;
        if (!u) {
            return;
        }
        UI.confirm({
            title: 'ลบ' + noun + ' ' + u.display_name + '?',
            text: 'บัญชีจะถูกลบออกจากรายการและเข้าสู่ระบบไม่ได้อีก ถ้าแค่ต้องการระงับชั่วคราว ให้ใช้ "ปิดใช้งาน" แทน',
            ok: 'ลบ' + noun,
            danger: true
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            busy(true);
            Api.post('/api/admin/users/' + encodeURIComponent(u.id_users) + '/delete', {}).then(function (res) {
                busy(false);
                if (!res.ok) {
                    setAlert('auFormError', res.error.message);
                    return;
                }
                dialog.close();
                UI.toast('ลบ' + noun + ' ' + u.display_name + ' แล้ว');
                loadUsers();
                loadRoles().then(loadStats);
            });
        });
    });

    // ---------- เริ่มต้น ----------
    loadRoles().then(function () {
        var want = new URLSearchParams(window.location.search).get('role');
        if (want && roles.some(function (r) { return r.name === want; })) {
            $('auRole').value = want;
        }
        loadUsers();
        if (teachersOnly) {
            loadKpis();
        }
    });
})();
