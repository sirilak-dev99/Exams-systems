(function () {
    'use strict';

    var root = document.getElementById('adminRoles');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var roleInfo = JSON.parse(root.dataset.roles || '{}');
    var groups = JSON.parse(root.dataset.groups || '{}');
    var LOCKED = { admin: ['user.manage', 'system.settings'] };
    var ORDER = ['admin', 'teacher', 'academic_staff', 'student'];
    var TONE = { admin: 'blue', teacher: 'sky', academic_staff: 'blue', student: 'sun' };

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
        var box = $('arError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function label(name) {
        return roleInfo[name] ? roleInfo[name][0] : name;
    }

    // ---------- สถานะ ----------
    var roles = [];
    var permissions = [];
    var saved = {};
    var draft = {};

    // ---------- โหลดข้อมูล ----------
    function load() {
        Promise.all([Api.get('/api/admin/roles'), Api.get('/api/admin/permissions')]).then(function (r) {
            if (!r[0].ok || !r[1].ok) {
                setAlert((r[0].ok ? r[1] : r[0]).error.message);
                return;
            }
            setAlert('');
            roles = (r[0].data.roles || []).sort(function (a, b) {
                return (ORDER.indexOf(a.name) + 99) % 99 - (ORDER.indexOf(b.name) + 99) % 99;
            });
            permissions = r[1].data.permissions || [];
            saved = {};
            roles.forEach(function (role) {
                saved[role.id_roles] = (role.permissions || []).map(function (p) { return Number(p.id_permissions); });
            });
            draft = JSON.parse(JSON.stringify(saved));
            $('arHeroTitle').textContent = roles.length + ' บทบาท';
            $('arHeroSub').textContent = 'สิทธิ์ทั้งหมด ' + permissions.length + ' รายการ · ติ๊กในตารางด้านล่างเพื่อให้สิทธิ์';
            renderRoles();
            renderMatrix();
            renderBar();
        });
    }

    // ---------- การ์ดบทบาท ----------
    function renderRoles() {
        var box = $('arRoles');
        box.textContent = '';
        roles.forEach(function (role) {
            var li = el('li');
            var a = el('a', 'ar-tile ar-tile--' + (TONE[role.name] || 'blue'));
            a.href = Api.url('/admin/users?role=' + encodeURIComponent(role.name));
            a.setAttribute('aria-label', label(role.name) + ' ' + (role.user_count || 0) + ' คน · ดูรายชื่อผู้ใช้');
            var top = el('span', 'ar-tile__top');
            var ic = icon('role-' + role.name);
            ic.className = 'ar-tile__icon';
            top.appendChild(ic);
            top.appendChild(el('span', 'ar-tile__label', label(role.name)));
            a.appendChild(top);
            var num = el('span', 'ar-tile__num');
            num.appendChild(el('b', '', String(role.user_count || 0)));
            num.appendChild(document.createTextNode(' คน'));
            a.appendChild(num);
            a.appendChild(el('span', 'ar-tile__sub', (saved[role.id_roles] || []).length + ' สิทธิ์' + (roleInfo[role.name] ? ' · ' + roleInfo[role.name][1] : '')));
            li.appendChild(a);
            box.appendChild(li);
        });
    }

    // ---------- ตารางสิทธิ์ ----------
    function groupOf(code) {
        var g = Object.keys(groups).filter(function (k) { return groups[k][code] !== undefined; })[0];
        return g || 'อื่น ๆ';
    }

    function icon(key) {
        var src = $('arIcons').content.querySelector('[data-group="' + key + '"]');
        var s = el('span', 'ar-ico');
        s.setAttribute('aria-hidden', 'true');
        if (src) {
            s.innerHTML = src.innerHTML;
        }
        return s;
    }

    function renderMatrix() {
        var table = $('arMatrix');
        table.textContent = '';
        var thead = el('thead');
        var hr = el('tr');
        var th0 = el('th', '', 'สิทธิ์');
        th0.scope = 'col';
        hr.appendChild(th0);
        roles.forEach(function (role) {
            var th = el('th', 'center ar-colhead');
            th.scope = 'col';
            th.appendChild(el('b', 'block', label(role.name)));
            th.appendChild(el('small', '', (role.user_count || 0) + ' คน'));
            hr.appendChild(th);
        });
        thead.appendChild(hr);
        table.appendChild(thead);
        var order = Object.keys(groups).concat(['อื่น ๆ']);
        order.forEach(function (g) {
            var list = permissions.filter(function (p) { return groupOf(p.code) === g; });
            if (!list.length) {
                return;
            }
            var tbody = el('tbody');
            var gr = el('tr', 'table__group ar-group');
            var gth = el('th');
            gth.appendChild(icon(g));
            gth.appendChild(el('span', '', g));
            gth.appendChild(el('small', '', list.length + ' สิทธิ์'));
            gth.scope = 'rowgroup';
            gth.colSpan = roles.length + 1;
            gr.appendChild(gth);
            tbody.appendChild(gr);
            list.forEach(function (p) {
                var tr = el('tr');
                var th = el('th', 'ar-perm');
                th.scope = 'row';
                var name = (groups[g] && groups[g][p.code]) || p.description || p.code;
                th.appendChild(el('b', 'block', name));
                if (p.description && p.description !== name) {
                    th.appendChild(el('small', '', p.description));
                }
                tr.appendChild(th);
                roles.forEach(function (role) {
                    var td = el('td', 'center ar-cell');
                    var locked = (LOCKED[role.name] || []).indexOf(p.code) !== -1 && saved[role.id_roles].indexOf(Number(p.id_permissions)) !== -1;
                    var box = el('input', 'ar-check');
                    box.type = 'checkbox';
                    box.dataset.role = role.id_roles;
                    box.dataset.perm = p.id_permissions;
                    box.checked = draft[role.id_roles].indexOf(Number(p.id_permissions)) !== -1;
                    box.disabled = locked;
                    box.setAttribute('aria-label', label(role.name) + ' · ' + name);
                    if (locked) {
                        var lk = el('span', 'ar-lock');
                        lk.title = 'ผู้ดูแลระบบต้องมีสิทธิ์นี้เสมอ';
                        lk.setAttribute('role', 'img');
                        lk.setAttribute('aria-label', label(role.name) + ' · ' + name + ' · สิทธิ์จำเป็น แก้ไม่ได้');
                        lk.appendChild(icon('lock'));
                        td.appendChild(lk);
                    } else {
                        td.appendChild(box);
                    }
                    tr.appendChild(td);
                });
                tbody.appendChild(tr);
            });
            table.appendChild(tbody);
        });
        markDirty();
    }

    function changedRoles() {
        return roles.filter(function (role) {
            return draft[role.id_roles].slice().sort().join(',') !== saved[role.id_roles].slice().sort().join(',');
        });
    }

    function markDirty() {
        Array.prototype.forEach.call($('arMatrix').querySelectorAll('.ar-check'), function (box) {
            var was = saved[box.dataset.role].indexOf(Number(box.dataset.perm)) !== -1;
            box.closest('td').classList.toggle('is-changed', was !== box.checked);
        });
    }

    function renderBar() {
        var changed = changedRoles();
        var count = $('arMatrix').querySelectorAll('td.is-changed').length;
        $('arBar').hidden = !changed.length;
        $('arDirty').textContent = changed.length ? 'เปลี่ยน ' + count + ' จุด ใน ' + changed.map(function (r) { return label(r.name); }).join(', ') + ' · ยังไม่ได้บันทึก' : '';
    }

    $('arMatrix').addEventListener('change', function (e) {
        var box = e.target.closest('.ar-check');
        if (!box) {
            return;
        }
        var list = draft[box.dataset.role];
        var id = Number(box.dataset.perm);
        var at = list.indexOf(id);
        if (box.checked && at === -1) {
            list.push(id);
        } else if (!box.checked && at !== -1) {
            list.splice(at, 1);
        }
        markDirty();
        renderBar();
    });

    $('arReset').addEventListener('click', function () {
        draft = JSON.parse(JSON.stringify(saved));
        renderMatrix();
        renderBar();
    });

    $('arSave').addEventListener('click', function () {
        var changed = changedRoles();
        if (!changed.length) {
            return;
        }
        var btn = this;
        UI.confirm({
            title: 'บันทึกสิทธิ์ใหม่?',
            text: 'มีผลกับผู้ใช้ทุกคนใน ' + changed.map(function (r) { return label(r.name) + ' (' + (r.user_count || 0) + ' คน)'; }).join(', ') + ' ตั้งแต่การใช้งานครั้งถัดไป',
            ok: 'บันทึกสิทธิ์'
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            btn.setAttribute('aria-busy', 'true');
            changed.reduce(function (p, role) {
                return p.then(function (fail) {
                    if (fail) {
                        return fail;
                    }
                    return Api.post('/api/admin/roles/' + encodeURIComponent(role.id_roles) + '/permissions', { permission_ids: draft[role.id_roles] }).then(function (res) {
                        return res.ok ? null : label(role.name) + ': ' + res.error.message;
                    });
                });
            }, Promise.resolve(null)).then(function (fail) {
                btn.disabled = false;
                btn.removeAttribute('aria-busy');
                if (fail) {
                    setAlert('บันทึกไม่สำเร็จ · ' + fail);
                } else {
                    UI.toast('บันทึกสิทธิ์แล้ว');
                }
                load();
            });
        });
    });

    window.addEventListener('beforeunload', function (e) {
        if (changedRoles().length) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    load();
})();
