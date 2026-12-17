(function () {
    'use strict';

    var root = document.getElementById('adminUsers');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var me = root.dataset.user;
    var roleLabels = { student: 'นิสิต', teacher: 'อาจารย์ผู้สอน', academic_staff: 'เจ้าหน้าที่วิชาการ', admin: 'ผู้ดูแลระบบ' };
    var roleHints = {
        student: 'เข้าสอบและดูผลสอบของตัวเอง',
        teacher: 'ออกข้อสอบ จัดชุดสอบ ตรวจ และดูรายงาน',
        academic_staff: 'จัดการหลักสูตร รายวิชา และการเปิดสอน',
        admin: 'จัดการผู้ใช้ สิทธิ์ และตั้งค่าระบบ'
    };
    var roleIcons = { student: 'school', teacher: 'book', academic_staff: 'folder', admin: 'shield' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var PAGE = 200;
    var icons = {
        school: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
        book: '<path d="M2 4h7a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h8z"/>',
        folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
        shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
        lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'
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

    function svg(name, size) {
        var s = el('span', 'qb-stat__icon');
        s.setAttribute('aria-hidden', 'true');
        s.innerHTML = '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (icons[name] || '') + '</svg>';
        return s;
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
    var offset = 0;
    var editing = null;
    var searchTimer = null;
    var loadSeq = 0;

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
            roles.forEach(function (r) {
                var lab = el('label', 'check au-role');
                var input = el('input');
                input.type = 'checkbox';
                input.name = 'role';
                input.value = r.id_roles;
                lab.appendChild(input);
                var t = el('span');
                t.appendChild(el('b', '', roleLabels[r.name] || r.name));
                t.appendChild(el('small', '', roleHints[r.name] || ''));
                lab.appendChild(t);
                box.appendChild(lab);
            });
        });
    }

    function countInactive(offset, n) {
        return Api.get('/api/admin/users?active=0&limit=' + PAGE + '&offset=' + offset).then(function (res) {
            if (!res.ok) {
                return null;
            }
            var got = (res.data.users || []).length;
            return got === PAGE && offset < 5000 ? countInactive(offset + PAGE, n + got) : n + got;
        });
    }

    function loadStats() {
        countInactive(0, 0).then(function (off) {
            var box = $('auStats');
            box.textContent = '';
            roles.forEach(function (r) {
                var s = el('div', 'qb-stat');
                s.appendChild(svg(roleIcons[r.name] || 'shield', 24));
                var t = el('div');
                t.appendChild(el('small', '', roleLabels[r.name] || r.name));
                t.appendChild(el('b', '', String(r.user_count || 0)));
                s.appendChild(t);
                box.appendChild(s);
            });
            if (off !== null) {
                var s2 = el('div', 'qb-stat au-stat--off');
                s2.appendChild(svg('lock', 24));
                var t2 = el('div');
                t2.appendChild(el('small', '', 'ปิดใช้งาน'));
                t2.appendChild(el('b', '', String(off)));
                s2.appendChild(t2);
                box.appendChild(s2);
            }
        });
    }

    function query(more) {
        var p = new URLSearchParams();
        if ($('auRole').value) {
            p.set('role', $('auRole').value);
        }
        if ($('auActive').value) {
            p.set('active', $('auActive').value);
        }
        if ($('auSearch').value.trim()) {
            p.set('q', $('auSearch').value.trim());
        }
        p.set('limit', String(PAGE));
        p.set('offset', String(more ? offset : 0));
        return '/api/admin/users?' + p.toString();
    }

    function loadUsers(more) {
        var body = $('auRows');
        if (!more) {
            offset = 0;
            body.setAttribute('aria-busy', 'true');
        }
        $('auMore').disabled = true;
        var my = ++loadSeq;
        Api.get(query(more)).then(function (res) {
            if (my !== loadSeq) {
                return;
            }
            body.removeAttribute('aria-busy');
            $('auMore').disabled = false;
            if (!res.ok) {
                setAlert('auError', res.error.message);
                return;
            }
            setAlert('auError', '');
            var list = res.data.users || [];
            users = more ? users.concat(list) : list;
            offset = users.length;
            $('auMore').hidden = list.length < PAGE;
            renderRows();
        });
    }

    // ---------- ตาราง ----------
    function renderRows() {
        var body = $('auRows');
        body.textContent = '';
        var shown = users;
        if (!shown.length) {
            var tr0 = el('tr');
            var td0 = el('td');
            td0.colSpan = 6;
            var e = el('div', 'empty empty--sm');
            var filtered = $('auSearch').value.trim() || $('auRole').value || $('auActive').value;
            e.appendChild(el('b', '', filtered ? 'ไม่พบผู้ใช้ตามที่ค้นหา' : 'ยังไม่มีผู้ใช้'));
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
            t.appendChild(el('b', 'block', u.display_name));
            t.appendChild(el('small', 'muted', u.email));
            wrap.appendChild(t);
            who.appendChild(wrap);
            tr.appendChild(who);
            tr.appendChild(el('td', 'code nowrap', u.student_code || '—'));
            var rc = el('td');
            var pills = el('div', 'au-pills');
            (u.roles || []).forEach(function (r) {
                pills.appendChild(el('span', 'au-pill au-pill--' + r.name, roleLabels[r.name] || r.name));
            });
            if (!(u.roles || []).length) {
                pills.appendChild(el('span', 'muted', 'ไม่มีบทบาท'));
            }
            rc.appendChild(pills);
            tr.appendChild(rc);
            var st = el('td');
            st.appendChild(el('span', 'badge ' + (u.active ? 'badge--active' : 'badge--archived'), u.active ? 'ใช้งานอยู่' : 'ปิดใช้งาน'));
            tr.appendChild(st);
            tr.appendChild(el('td', 'nowrap', dateText(u.created_at)));
            var act = el('td', 'center nowrap');
            var edit = el('button', 'btn btn--secondary btn--sm', 'แก้ไข');
            edit.type = 'button';
            edit.dataset.edit = u.id_users;
            edit.setAttribute('aria-label', 'แก้ไข ' + u.display_name);
            act.appendChild(edit);
            if (String(u.id_users) !== String(me)) {
                var tog = el('button', 'au-toggle' + (u.active ? '' : ' is-off'), u.active ? 'ปิดใช้งาน' : 'เปิดใช้งาน');
                tog.type = 'button';
                tog.dataset.toggle = u.id_users;
                tog.setAttribute('aria-label', (u.active ? 'ปิดใช้งานบัญชี ' : 'เปิดใช้งานบัญชี ') + u.display_name);
                act.appendChild(tog);
            } else {
                act.appendChild(el('span', 'au-me', 'บัญชีของคุณ'));
            }
            tr.appendChild(act);
            body.appendChild(tr);
        });
        $('auCount').textContent = shown.length ? 'แสดง ' + shown.length + ' คน' + ($('auMore').hidden ? '' : ' · ยังมีอีก') : '';
    }

    $('auSearch').addEventListener('input', function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () { loadUsers(false); }, 300);
    });
    $('auRole').addEventListener('change', function () { loadUsers(false); });
    $('auActive').addEventListener('change', function () { loadUsers(false); });
    $('auMore').addEventListener('click', function () { loadUsers(true); });

    $('auRows').addEventListener('click', function (e) {
        var t = e.target.closest('[data-toggle]');
        if (t) {
            toggle(t);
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
                loadUsers(false);
                loadStats();
            });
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

    function chosenRoles() {
        return Array.prototype.map.call(form.querySelectorAll('input[name="role"]:checked'), function (x) { return Number(x.value); });
    }

    $('auNew').addEventListener('click', function () { openForm(null, this); });

    function openForm(u, trigger) {
        editing = u || null;
        form.reset();
        clearErrors();
        $('auModalTitle').textContent = u ? 'แก้ไขผู้ใช้' : 'เพิ่มผู้ใช้';
        $('auModalSub').textContent = u ? u.email : 'สร้างบัญชีและกำหนดบทบาทในระบบ';
        $('fName').value = u ? u.display_name : '';
        $('fEmail').value = u ? u.email : '';
        $('fCode').value = u && u.student_code ? u.student_code : '';
        $('fPass').value = '';
        $('fPassReq').hidden = !!u;
        $('fPassHint').textContent = u ? 'เว้นว่างถ้าไม่เปลี่ยนรหัสผ่าน · ถ้าเปลี่ยนต้องมีอย่างน้อย 6 ตัวอักษร' : 'อย่างน้อย 6 ตัวอักษร';
        var mine = u && String(u.id_users) === String(me);
        $('fActive').checked = u ? !!u.active : true;
        $('fActive').disabled = !!mine;
        var ids = u ? (u.roles || []).map(function (r) { return String(r.id_roles); }) : [];
        form.querySelectorAll('input[name="role"]').forEach(function (x) {
            x.checked = ids.indexOf(x.value) !== -1;
            var role = roles.filter(function (r) { return String(r.id_roles) === x.value; })[0];
            x.disabled = !!(mine && role && role.name === 'admin');
        });
        $('auDelete').hidden = !u || !!mine;
        dialog.open(trigger, $('fName'));
    }

    function validate() {
        var errs = [];
        var name = $('fName').value.trim();
        var email = $('fEmail').value.trim();
        var code = $('fCode').value.trim();
        var pass = $('fPass').value;
        if (!name) {
            errs.push(['fName', 'กรุณากรอกชื่อ–นามสกุล']);
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            errs.push(['fEmail', 'รูปแบบอีเมลไม่ถูกต้อง']);
        }
        if (code && !/^\d{8}$/.test(code)) {
            errs.push(['fCode', 'รหัสนิสิตต้องเป็นตัวเลข 8 หลัก']);
        }
        if ((!editing && pass.length < 6) || (editing && pass && pass.length < 6)) {
            errs.push(['fPass', 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร']);
        }
        if (!chosenRoles().length) {
            errs.push(['fRoles', 'เลือกบทบาทอย่างน้อย 1 บทบาท']);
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

    function showServerError(err) {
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
        if ($('fPass').value) {
            body.password = $('fPass').value;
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
                if (!res.ok || roleIds.slice().sort().join(',') === before) {
                    return res;
                }
                return Api.post('/api/admin/users/' + id + '/roles', { role_ids: roleIds });
            });
        }
        job.then(function (res) {
            busy(false);
            if (!res.ok) {
                showServerError(res.error);
                return;
            }
            var name = body.display_name;
            dialog.close();
            UI.toast(editing ? 'บันทึกข้อมูล ' + name + ' แล้ว' : 'เพิ่มผู้ใช้ ' + name + ' แล้ว');
            loadUsers(false);
            loadRoles().then(loadStats);
        });
    });

    $('auDelete').addEventListener('click', function () {
        var u = editing;
        if (!u) {
            return;
        }
        UI.confirm({
            title: 'ลบผู้ใช้ ' + u.display_name + '?',
            text: 'บัญชีจะถูกลบออกจากรายการและเข้าสู่ระบบไม่ได้อีก ถ้าแค่ต้องการระงับชั่วคราว ให้ใช้ "ปิดใช้งาน" แทน',
            ok: 'ลบผู้ใช้',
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
                UI.toast('ลบผู้ใช้ ' + u.display_name + ' แล้ว');
                loadUsers(false);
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
        loadStats();
        loadUsers(false);
    });
})();
