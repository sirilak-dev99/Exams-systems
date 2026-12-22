(function () {
    'use strict';

    var modal = document.getElementById('enrollModal');
    if (!modal || !window.Api || !window.UI) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var dialog = UI.modal(modal);
    var ctx = {};
    var token = 0;
    var sections = [];
    var membersBySection = {};
    var candidates = [];
    var picked = {};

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

    // ---------- สมาชิกในรายวิชา ----------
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

    function loadMembers() {
        var mine = token;
        return Promise.all(sections.map(function (s) {
            return Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/members');
        })).then(function (list) {
            if (mine !== token) {
                return false;
            }
            var failed = list.filter(function (r) { return !r.ok; })[0];
            if (failed) {
                blocked(failed.error.message);
                return false;
            }
            list.forEach(function (r, i) { membersBySection[sections[i].id_sections] = r.data.members || []; });
            return true;
        });
    }

    // ---------- รายชื่อนิสิตที่เลือกได้ ----------
    function enrollFilter() {
        var year = $('enrollYear').value;
        var q = $('enrollSearch').value.trim().toLowerCase();
        return candidates.filter(function (c) {
            if (year && String(c.enrollment.current_year_level) !== year) {
                return false;
            }
            return !q || String(c.student_code || '').indexOf(q) !== -1 || String(c.display_name || '').toLowerCase().indexOf(q) !== -1;
        });
    }

    function enrollCount() {
        var n = Object.keys(picked).length;
        $('enrollSave').disabled = n === 0;
        $('enrollSave').textContent = n ? 'ลงทะเบียน ' + n + ' คน' : 'ลงทะเบียน';
    }

    function renderCandidates() {
        var box = $('enrollList');
        var members = offeringMembers();
        var list = enrollFilter();
        box.textContent = '';
        var open = list.filter(function (c) { var m = members[c.id_users]; return !m || m.enrollment_status === 'dropped'; });
        $('enrollCount').textContent = 'แสดง ' + list.length + ' คน · ลงได้ ' + open.length + ' คน';
        $('enrollAll').checked = open.length > 0 && open.every(function (c) { return picked[c.id_users]; });
        $('enrollAll').disabled = open.length === 0;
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
        var mine = token;
        $('enrollList').textContent = '';
        $('enrollList').appendChild(el('p', 'muted', 'กำลังโหลดรายชื่อนิสิต…'));
        return Promise.all([
            fetchCandidates(pv, 0, []),
            Api.get('/program-versions/' + encodeURIComponent(pv) + '/courses')
        ]).then(function (r) {
            if (mine !== token) {
                return;
            }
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
            var ysel = $('enrollYear');
            ysel.length = 1;
            Object.keys(years).sort().forEach(function (y) { ysel.appendChild(option(y, 'ปี ' + y)); });
            var pvc = r[1].ok ? (r[1].data.courses || r[1].data.program_version_courses || []) : [];
            var course = pvc.filter(function (x) { return String(x.courses_id || x.course_id) === String(ctx.courseId); })[0];
            if (course && years[course.year_level]) {
                ysel.value = String(course.year_level);
            }
            renderCandidates();
        });
    }

    // ---------- เปิดหน้าต่าง ----------
    function blocked(text) {
        setAlert($('enrollError'), text);
        $('enrollBody').hidden = true;
        $('enrollSave').hidden = true;
    }

    function open(options) {
        var mine = ++token;
        var noPerm = !Api.canManageStudents();
        ctx = options;
        sections = [];
        membersBySection = {};
        candidates = [];
        picked = {};
        setAlert($('enrollError'), '');
        enrollCount();
        $('enrollTitle').textContent = 'ลงทะเบียนนิสิตเข้า ' + ctx.title;
        $('enrollProgress').textContent = '';
        $('enrollSearch').value = '';
        $('enrollCodes').value = '';
        $('enrollPickMsg').textContent = '';
        $('enrollCount').textContent = '';
        $('enrollYear').length = 1;
        $('enrollAll').checked = false;
        $('enrollAll').disabled = true;
        $('enrollSection').textContent = '';
        $('enrollList').textContent = '';
        $('enrollList').appendChild(el('p', 'muted', 'กำลังโหลด…'));
        $('enrollNoPerm').hidden = !noPerm;
        $('enrollBody').hidden = noPerm;
        $('enrollSave').hidden = noPerm;
        dialog.open(ctx.trigger, noPerm ? modal.querySelector('.modal__close') : $('enrollSection'));
        if (noPerm) {
            return;
        }
        Api.get('/course-offerings/' + encodeURIComponent(ctx.offeringId) + '/sections').then(function (res) {
            if (mine !== token) {
                return;
            }
            if (!res.ok) {
                blocked(res.error.message);
                return;
            }
            sections = (res.data.sections || []).slice().sort(function (a, b) {
                return String(a.section_no).localeCompare(String(b.section_no), 'th', { numeric: true });
            });
            if (!sections.length) {
                blocked('ยังไม่มีกลุ่มเรียน กรุณาเพิ่มกลุ่มเรียนที่หน้ารายวิชาก่อน');
                return;
            }
            sections.forEach(function (s) { $('enrollSection').appendChild(option(s.id_sections, 'กลุ่ม ' + s.section_no)); });
            if (ctx.sectionId) {
                $('enrollSection').value = String(ctx.sectionId);
            }
            return loadMembers().then(function (ready) {
                if (ready) {
                    return loadCandidates(ctx.versionId);
                }
            });
        });
    }

    // ---------- เหตุการณ์ ----------
    $('enrollYear').addEventListener('change', renderCandidates);
    $('enrollSearch').addEventListener('input', renderCandidates);

    $('enrollAll').addEventListener('change', function () {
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

    $('enrollPick').addEventListener('click', function () {
        var codes = $('enrollCodes').value.split(/[\s,;]+/).filter(Boolean);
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
        $('enrollYear').value = '';
        $('enrollSearch').value = '';
        enrollCount();
        renderCandidates();
        $('enrollPickMsg').textContent = 'เลือกแล้ว ' + found + ' คน' + (inside ? ' · อยู่ในวิชาแล้ว ' + inside + ' คน' : '') + (missing.length ? ' · ไม่พบ ' + missing.length + ' คน (' + missing.slice(0, 5).join(', ') + (missing.length > 5 ? '…' : '') + ')' : '');
    });

    $('enrollSave').addEventListener('click', function () {
        var list = Object.keys(picked).map(function (k) { return picked[k]; });
        var sectionId = $('enrollSection').value;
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
                enrollCount();
                $('enrollProgress').textContent = '';
                if (fails.length) {
                    setAlert($('enrollError'), 'ลงทะเบียนสำเร็จ ' + ok + ' คน · ไม่สำเร็จ ' + fails.length + ' คน: ' + fails.slice(0, 3).join(' / ') + (fails.length > 3 ? ' …' : ''));
                }
                if (ok && window.UI && UI.toast) {
                    UI.toast('ลงทะเบียนนิสิต ' + ok + ' คนเข้ากลุ่ม ' + $('enrollSection').selectedOptions[0].textContent.replace('กลุ่ม ', ''), 'success');
                }
                if (ok && ctx.onSaved) {
                    ctx.onSaved(sectionId);
                }
                if (!fails.length) {
                    dialog.close();
                    return;
                }
                loadMembers().then(renderCandidates);
                return;
            }
            var c = list[i++];
            $('enrollProgress').textContent = 'กำลังลงทะเบียน ' + i + ' / ' + list.length + '…';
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

    window.EnrollDialog = { open: open };
})();
