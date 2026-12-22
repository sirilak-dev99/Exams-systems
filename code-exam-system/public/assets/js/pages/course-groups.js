(function () {
    'use strict';

    var page = document.getElementById('groupPage');
    if (!window.Api || !page) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var groups = [];
    var editing = null;
    var groupPrograms = null;
    var allPrograms = [];

    try {
        groups = JSON.parse(document.getElementById('groupData').textContent || '[]');
    } catch (e) {
        groups = [];
    }

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined && text !== null) {
            node.textContent = text;
        }
        return node;
    }

    var paths = {
        pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
        trash: '<path d="M4 7h16"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/>'
    };

    function iconBtn(cls, path, label) {
        var b = el('button', cls);
        b.type = 'button';
        b.title = label.split(' ')[0];
        b.setAttribute('aria-label', label);
        b.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
        return b;
    }

    function thaiDate(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) : '—';
    }

    function norm(s) {
        return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
    }

    function setFieldError(input, text) {
        var box = $(input.id + 'Error');
        input.setAttribute('aria-invalid', text ? 'true' : 'false');
        if (box) {
            box.textContent = text || '';
            box.hidden = !text;
        }
    }

    function setAlert(box, text) {
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function setBusy(btn, busy) {
        btn.disabled = busy;
        if (busy) {
            btn.setAttribute('aria-busy', 'true');
        } else {
            btn.removeAttribute('aria-busy');
        }
    }

    // ---------- หลักสูตรของกลุ่ม ----------
    function loadPrograms() {
        return Promise.all([Api.get('/programs'), Api.get('/courses')]).then(function (r) {
            var programs = r[0].ok ? r[0].data.programs || [] : [];
            var groupOfCourse = {};
            (r[1].ok ? r[1].data.courses || [] : []).forEach(function (c) {
                groupOfCourse[c.id_courses] = String(c.course_groups_id);
            });
            return Promise.all(programs.map(function (p) {
                return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (v) {
                    var list = v.ok ? v.data.versions || [] : [];
                    var ver = list.filter(function (x) { return x.status === 'active'; })[0] || list[0];
                    if (!ver) {
                        return null;
                    }
                    return Api.get('/program-versions/' + encodeURIComponent(ver.id_program_versions) + '/courses').then(function (c) {
                        return { program: p, courses: c.ok ? c.data.courses || [] : [] };
                    });
                });
            })).then(function (found) {
                allPrograms = found.filter(Boolean).map(function (f) { return f.program; });
                var map = {};
                found.filter(Boolean).forEach(function (f) {
                    var seen = {};
                    f.courses.forEach(function (b) {
                        var gid = groupOfCourse[b.courses_id];
                        if (!gid || seen[gid]) {
                            return;
                        }
                        seen[gid] = true;
                        (map[gid] = map[gid] || []).push(f.program);
                    });
                });
                groupPrograms = map;
            });
        });
    }

    function groupUrl(programId, groupId) {
        return Api.url('/programs?program=' + encodeURIComponent(programId) + '&group=' + encodeURIComponent(groupId));
    }

    function programCell(g) {
        var td = el('td');
        if (groupPrograms === null) {
            td.appendChild(el('span', 'muted', 'กำลังโหลด…'));
            return td;
        }
        var list = groupPrograms[String(g.id_course_groups)] || [];
        if (!list.length) {
            td.appendChild(el('span', 'muted', 'ยังไม่อยู่ในหลักสูตร'));
            return td;
        }
        var wrap = el('div', 'cg-programs');
        list.forEach(function (p) {
            var a = el('a', 'cg-program', p.code || p.name);
            a.href = groupUrl(p.id_programs, g.id_course_groups);
            a.title = p.name;
            a.setAttribute('aria-label', 'ดูกลุ่ม ' + g.name + ' ในหลักสูตร ' + p.name);
            wrap.appendChild(a);
        });
        td.appendChild(wrap);
        return td;
    }

    // ---------- เลือกหลักสูตรก่อนเข้ากลุ่ม ----------
    var pickDialog = UI.modal($('pickModal'));

    function openPick(trigger, g, inPrograms) {
        var list = inPrograms.length ? inPrograms : allPrograms;
        $('pickTitle').textContent = 'เปิดกลุ่ม "' + g.name + '"';
        $('pickSub').textContent = inPrograms.length
            ? 'กลุ่มนี้ใช้ใน ' + inPrograms.length + ' หลักสูตร · เลือกหลักสูตรที่ต้องการดู'
            : 'กลุ่มนี้ยังไม่มีรายวิชา · เลือกหลักสูตรที่จะเพิ่มรายวิชาแรก';
        var ul = $('pickList');
        ul.textContent = '';
        list.forEach(function (p) {
            var li = el('li');
            var a = el('a', 'cg-pick__item');
            a.href = groupUrl(p.id_programs, g.id_course_groups);
            a.appendChild(el('b', '', p.code || p.name));
            a.appendChild(el('span', '', p.name));
            li.appendChild(a);
            ul.appendChild(li);
        });
        pickDialog.open(trigger);
    }

    // ---------- ตาราง ----------
    function render() {
        var q = norm($('q').value);
        var shown = groups.filter(function (g) { return !q || norm(g.name).indexOf(q) !== -1; })
            .sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'th'); });
        var body = $('groupRows');
        body.textContent = '';
        shown.forEach(function (g) {
            var tr = el('tr');
            var name = el('td');
            var wrap = el('div', 'at-term');
            var tile = el('span', 'at-term__tile cat-tile' + (g.courses_count ? ' at-term__tile--active' : ''));
            tile.setAttribute('aria-hidden', 'true');
            tile.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
            wrap.appendChild(tile);
            var inPrograms = groupPrograms && groupPrograms[String(g.id_course_groups)] || [];
            if (inPrograms.length === 1) {
                var link = el('a', 'course-cell__link', g.name);
                link.href = groupUrl(inPrograms[0].id_programs, g.id_course_groups);
                wrap.appendChild(link);
            } else if (groupPrograms && allPrograms.length) {
                var pick = el('button', 'link-btn cg-name', g.name);
                pick.type = 'button';
                pick.setAttribute('aria-haspopup', 'dialog');
                pick.addEventListener('click', function () { openPick(pick, g, inPrograms); });
                wrap.appendChild(pick);
            } else {
                wrap.appendChild(el('b', 'block', g.name));
            }
            name.appendChild(wrap);
            tr.appendChild(name);
            tr.appendChild(programCell(g));
            var count = el('td', 'center');
            if (g.courses_count > 0) {
                var a = el('a', 'cg-count', g.courses_count + ' วิชา');
                a.href = Api.url('/courses?catalog=1&course_groups_id=' + encodeURIComponent(g.id_course_groups));
                a.setAttribute('aria-label', 'ดูรายวิชาในกลุ่ม ' + g.name + ' ' + g.courses_count + ' วิชา');
                count.appendChild(a);
            } else {
                count.appendChild(el('span', 'muted', 'ยังไม่มี'));
            }
            tr.appendChild(count);
            tr.appendChild(el('td', 'nowrap', thaiDate(g.created_at)));
            var acts = el('td', 'qb-actions');
            var ed = iconBtn('qb-act', paths.pencil, 'แก้ไข ' + g.name);
            ed.addEventListener('click', function () { openForm(ed, g); });
            acts.appendChild(ed);
            var del = iconBtn('qb-act qb-act--danger', paths.trash, 'ลบ ' + g.name);
            del.addEventListener('click', function () { removeGroup(del, g); });
            acts.appendChild(del);
            tr.appendChild(acts);
            body.appendChild(tr);
        });
        if (!shown.length) {
            var tr0 = el('tr');
            var td0 = el('td');
            td0.colSpan = 5;
            var box = el('div', 'empty');
            box.appendChild(el('b', '', groups.length ? 'ไม่พบกลุ่มวิชาที่ตรงกับคำค้นหา' : 'ยังไม่มีกลุ่มวิชา'));
            if (!groups.length) {
                box.appendChild(el('span', '', 'สร้างกลุ่มวิชาก่อน แล้วจึงเพิ่มรายวิชาเข้ากลุ่มได้'));
            }
            td0.appendChild(box);
            tr0.appendChild(td0);
            body.appendChild(tr0);
        }
        var total = groups.reduce(function (n, g) { return n + g.courses_count; }, 0);
        $('groupCount').textContent = (shown.length === groups.length ? 'ทั้งหมด ' + groups.length : 'แสดง ' + shown.length + ' จาก ' + groups.length)
            + ' กลุ่มวิชา · รวม ' + total + ' รายวิชา';
        $('catHeroTitle').textContent = groups.length + ' กลุ่มวิชา';
        $('cgStatCourses').textContent = total;
        $('cgStatEmpty').textContent = groups.filter(function (g) { return !g.courses_count; }).length;
    }

    function reload() {
        return Api.get('/course-groups').then(function (res) {
            if (res.ok) {
                groups = (res.data.course_groups || []).map(function (g) {
                    return Object.assign({}, g, { courses_count: +g.courses_count || 0 });
                });
            }
            render();
        });
    }

    $('q').addEventListener('input', render);

    // ---------- ฟอร์ม ----------
    var form = $('groupForm');
    var dialog = UI.modal($('groupModal'));
    var nameInput = $('gName');

    function updateLen() {
        $('gNameLen').textContent = nameInput.value.length;
    }

    nameInput.addEventListener('input', function () {
        updateLen();
        setFieldError(nameInput, '');
    });

    function openForm(trigger, g) {
        editing = g || null;
        form.reset();
        setFieldError(nameInput, '');
        setAlert($('groupFormError'), '');
        $('groupModalTitle').textContent = editing ? 'แก้ชื่อกลุ่มวิชา' : 'เพิ่มกลุ่มวิชา';
        $('groupModalSub').textContent = editing
            ? 'รายวิชา ' + editing.courses_count + ' วิชาในกลุ่มนี้จะแสดงชื่อใหม่ทันที'
            : 'ใช้จัดหมวดรายวิชา เช่น กลุ่มวิชาการพยาบาลพื้นฐาน';
        nameInput.value = editing ? editing.name : '';
        updateLen();
        dialog.open(trigger, nameInput);
        nameInput.select();
    }

    $('groupNewBtn').addEventListener('click', function () { openForm(this, null); });

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        setFieldError(nameInput, '');
        setAlert($('groupFormError'), '');
        var name = nameInput.value.trim().replace(/\s+/g, ' ');
        if (!name) {
            setFieldError(nameInput, 'กรุณากรอกชื่อกลุ่มวิชา');
            nameInput.focus();
            return;
        }
        if (editing && name === editing.name) {
            dialog.close();
            return;
        }
        var dup = groups.filter(function (g) {
            return norm(g.name) === norm(name) && (!editing || g.id_course_groups !== editing.id_course_groups);
        })[0];
        if (dup) {
            setFieldError(nameInput, 'มีกลุ่มวิชาชื่อนี้อยู่แล้ว');
            nameInput.focus();
            return;
        }
        var btn = $('groupSave');
        setBusy(btn, true);
        var path = editing ? '/course-groups/' + encodeURIComponent(editing.id_course_groups) : '/course-groups';
        Api.post(path, { name: name }, { quiet: true }).then(function (res) {
            setBusy(btn, false);
            if (!res.ok) {
                var code = res.error && res.error.code;
                if (code === 'DUPLICATE_GROUP' || code === 'VALIDATION_ERROR') {
                    setFieldError(nameInput, res.error.message);
                    nameInput.focus();
                } else {
                    setAlert($('groupFormError'), (res.error && res.error.message) || 'บันทึกไม่สำเร็จ');
                }
                return;
            }
            dialog.close();
            UI.toast((editing ? 'แก้ชื่อเป็น "' : 'เพิ่มกลุ่มวิชา "') + name + '" แล้ว');
            reload();
        });
    });

    // ---------- ลบ ----------
    function removeGroup(btn, g) {
        if (g.courses_count > 0) {
            UI.confirm({
                title: 'ลบ "' + g.name + '" ไม่ได้',
                text: 'ยังมีรายวิชา ' + g.courses_count + ' วิชาในกลุ่มนี้ · ย้ายรายวิชาไปกลุ่มอื่นหรือลบรายวิชาก่อน',
                ok: 'ดูรายวิชาในกลุ่ม'
            }).then(function (go) {
                if (go) {
                    window.location.href = Api.url('/courses?catalog=1&course_groups_id=' + encodeURIComponent(g.id_course_groups));
                }
            });
            return;
        }
        UI.confirm({
            title: 'ลบกลุ่มวิชา "' + g.name + '"?',
            text: 'กลุ่มนี้ไม่มีรายวิชาแล้ว · ลบแล้วกู้คืนไม่ได้',
            ok: 'ลบกลุ่มวิชา',
            danger: true
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            Api.remove('/course-groups/' + encodeURIComponent(g.id_course_groups), { quiet: true }).then(function (res) {
                if (res.ok) {
                    UI.toast('ลบกลุ่มวิชา "' + g.name + '" แล้ว');
                    reload();
                    return;
                }
                btn.disabled = false;
                UI.toast(res.status >= 500
                    ? 'ลบ "' + g.name + '" ไม่ได้ · อาจมีรายวิชาที่ถูกลบไปแล้วยังผูกกับกลุ่มนี้ · แจ้งผู้ดูแลระบบ'
                    : (res.error && res.error.message) || 'ลบไม่สำเร็จ', 'danger');
                reload();
            });
        });
    }

    render();
    loadPrograms().then(render);
})();
