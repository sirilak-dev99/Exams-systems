(function () {
    'use strict';

    var page = document.getElementById('coursePage');
    if (!window.Api || !page) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var canManage = page.dataset.canManage === '1';
    var canBind   = page.dataset.canBind === '1';
    var months    = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var courses   = {};

    try {
        JSON.parse(document.getElementById('courseData').textContent || '[]').forEach(function (c) {
            courses[c.id] = c;
        });
    } catch (e) {
        courses = {};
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

    function clearErrors(form) {
        form.querySelectorAll('[aria-invalid="true"]').forEach(function (n) { setFieldError(n, ''); });
    }

    function thaiDateTime(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(value || '');
        if (!m) {
            return '—';
        }
        return +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] + ' น.';
    }

    // ---------- หน้าต่าง ----------
    var openModalEl = null;
    var lastTrigger = null;

    function showModal(modal, trigger, focusTarget) {
        if (openModalEl) {
            openModalEl.classList.remove('is-open');
        }
        openModalEl = modal;
        lastTrigger = trigger || lastTrigger;
        modal.classList.add('is-open');
        document.body.classList.add('modal-open');
        (focusTarget || modal.querySelector('.modal__close')).focus();
    }

    function hideModal() {
        if (!openModalEl || openModalEl.querySelector('[aria-busy="true"]')) {
            return;
        }
        openModalEl.classList.remove('is-open');
        document.body.classList.remove('modal-open');
        openModalEl = null;
        if (lastTrigger && document.contains(lastTrigger)) {
            lastTrigger.focus();
        }
    }

    document.addEventListener('click', function (e) {
        if (openModalEl && (e.target === openModalEl || e.target.closest('[data-modal-close]'))) {
            hideModal();
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            hideModal();
            return;
        }
        if (e.key === 'Tab' && openModalEl) {
            var items = Array.prototype.filter.call(
                openModalEl.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled])'),
                function (n) { return n.offsetParent !== null; }
            );
            if (!items.length) {
                return;
            }
            var first = items[0];
            var last  = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    });

    // ---------- ตัวกรอง ----------
    var query   = $('fQuery');
    var group   = $('fGroup');
    var program = $('fProgram');
    var inProgram = null;
    var programSeq = 0;
    var rows    = Array.prototype.slice.call($('courseRows').querySelectorAll('tr[data-id]'));
    var total   = rows.length;

    function applyFilter() {
        var term = query.value.trim().toLowerCase();
        var shown = 0;
        rows.forEach(function (tr) {
            var c = courses[tr.dataset.id] || {};
            var hit = (!group.value || String(c.group_id) === group.value)
                && (!program.value || (inProgram && inProgram[tr.dataset.id]))
                && (term === '' || (c.code + ' ' + c.name).toLowerCase().indexOf(term) !== -1);
            tr.hidden = !hit;
            if (hit) {
                shown++;
            }
        });
        $('courseEmpty').hidden = shown > 0;
        $('courseEmptyText').textContent = total ? 'ไม่พบรายวิชาตามตัวกรอง' : 'ยังไม่มีรายวิชา';
        $('courseCount').textContent = shown === total
            ? 'ทั้งหมด ' + total + ' รายวิชา'
            : 'แสดง ' + shown + ' จาก ' + total + ' รายวิชา';
    }

    query.addEventListener('input', applyFilter);
    group.addEventListener('change', applyFilter);

    // ---------- กรองตามหลักสูตร (ถามจากระบบ) ----------
    program.addEventListener('change', function () {
        var seq = ++programSeq;
        if (!program.value) {
            inProgram = null;
            applyFilter();
            return;
        }
        inProgram = {};
        applyFilter();
        $('courseCount').textContent = 'กำลังกรอง…';
        Api.get('/courses?program_versions_id=' + encodeURIComponent(program.value)).then(function (res) {
            if (seq !== programSeq) {
                return;
            }
            inProgram = {};
            (res.ok ? res.data.courses || [] : []).forEach(function (c) { inProgram[c.id_courses] = true; });
            applyFilter();
        });
    });

    Api.get('/programs').then(function (res) {
        var programs = res.ok ? res.data.programs || [] : [];
        return Promise.all(programs.map(function (p) {
            return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (r) {
                return { p: p, versions: r.ok ? r.data.versions || [] : [] };
            });
        }));
    }).then(function (list) {
        list.forEach(function (x) {
            x.versions.forEach(function (v) {
                var o = document.createElement('option');
                o.value = v.id_program_versions;
                o.textContent = Api.programLabel(x.p.code, x.p.name) + (x.versions.length > 1 ? ' · ฉบับ ' + (v.version_no || v.id_program_versions) : '');
                program.appendChild(o);
            });
        });
        program.disabled = !program.options.length;
    });
    applyFilter();

    // ---------- ปุ่มในตาราง ----------
    $('courseRows').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-act]');
        if (!btn) {
            return;
        }
        var course = courses[btn.closest('tr').dataset.id];
        if (!course) {
            return;
        }
        var act = btn.dataset.act;
        if (act === 'view') {
            showCourse(course, btn);
        } else if (act === 'edit' && canManage) {
            openForm(btn, course);
        } else if (act === 'bind' && canBind) {
            openBind(btn, course);
        } else if (act === 'delete' && canManage) {
            removeCourse(btn, course);
        }
    });

    // ---------- หลักสูตรที่ผูกไว้ ----------
    var programs = null;

    function loadPrograms() {
        if (programs) {
            return Promise.resolve(programs);
        }
        return Api.get('/programs').then(function (res) {
            if (!res.ok) {
                return Promise.reject(res.error);
            }
            var list = res.data.programs || [];
            return Promise.all(list.map(function (p) {
                return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (r) {
                    p.versions = r.ok ? (r.data.versions || []) : [];
                    return p;
                });
            })).then(function (all) {
                programs = all;
                return programs;
            });
        });
    }

    function loadBindings(courseId) {
        return loadPrograms().then(function (list) {
            var jobs = [];
            list.forEach(function (p) {
                p.versions.forEach(function (v) {
                    jobs.push(Api.get('/program-versions/' + encodeURIComponent(v.id_program_versions) + '/courses').then(function (r) {
                        var hit = r.ok ? (r.data.courses || []).filter(function (b) { return String(b.courses_id) === String(courseId); })[0] : null;
                        return hit ? { program: p, version: v, binding: hit } : null;
                    }));
                });
            });
            return Promise.all(jobs).then(function (found) {
                return found.filter(Boolean);
            });
        });
    }

    // ---------- รายละเอียด ----------
    var viewModal = $('courseViewModal');
    var viewCourse = null;

    function showCourse(course, trigger) {
        viewCourse = course;
        $('courseViewTitle').textContent = course.name;
        $('courseViewCode').textContent = course.code;

        var dl = $('courseViewInfo');
        dl.textContent = '';
        [
            ['กลุ่มวิชา', course.group_name],
            ['ผู้สร้าง', course.creator || '—'],
            ['สร้างเมื่อ', thaiDateTime(course.created_at)],
            ['แก้ไขล่าสุด', thaiDateTime(course.updated_at)]
        ].forEach(function (row) {
            dl.appendChild(el('dt', '', row[0]));
            dl.appendChild(el('dd', '', row[1]));
        });

        var box = $('courseViewBindings');
        if (box) {
            box.textContent = '';
            box.appendChild(el('p', 'muted', 'กำลังโหลด…'));
            loadBindings(course.id).then(function (found) {
                if (viewCourse !== course) {
                    return;
                }
                box.textContent = '';
                if (!found.length) {
                    box.appendChild(el('p', 'muted', 'ยังไม่ได้ผูกกับรุ่นหลักสูตรใด'));
                    return;
                }
                var ul = el('ul', 'course-bindings');
                found.forEach(function (f) {
                    var li = el('li');
                    var pl = el('a', 'course-cell__link', Api.programLabel(f.program.code, f.program.name));
                    pl.href = Api.url('/programs?program=' + encodeURIComponent(f.program.id_programs) + '&group=' + encodeURIComponent(course.group_id));
                    li.appendChild(pl);
                    var where = ['รุ่น ' + f.version.version_no];
                    if (f.binding.year_level) {
                        where.push('ปี ' + f.binding.year_level);
                    }
                    if (f.binding.semester_no) {
                        where.push('ภาค ' + f.binding.semester_no);
                    }
                    li.appendChild(el('span', 'muted', where.join(' · ')));
                    ul.appendChild(li);
                });
                box.appendChild(ul);
            }, function (err) {
                if (viewCourse !== course) {
                    return;
                }
                box.textContent = '';
                var alert = el('div', 'alert alert--danger');
                alert.appendChild(el('b', '', (err && err.message) || 'โหลดข้อมูลหลักสูตรไม่สำเร็จ'));
                box.appendChild(alert);
            });
        }

        showModal(viewModal, trigger);
    }

    if ($('courseViewEdit')) {
        $('courseViewEdit').addEventListener('click', function () {
            if (viewCourse) {
                openForm(lastTrigger, viewCourse);
            }
        });
    }

    // ---------- ฟอร์มรายวิชา ----------
    var form     = $('courseForm');
    var editing  = null;
    var groupsLoaded = false;

    function loadGroups() {
        var sel = $('cGroup');
        if (groupsLoaded) {
            return Promise.resolve();
        }
        return Api.get('/course-groups').then(function (res) {
            sel.textContent = '';
            if (!res.ok) {
                sel.appendChild(option('', 'โหลดกลุ่มวิชาไม่สำเร็จ'));
                setFieldError(sel, res.error.message);
                return;
            }
            var list = res.data.course_groups || [];
            sel.appendChild(option('', list.length ? 'เลือกกลุ่มวิชา' : 'ยังไม่มีกลุ่มวิชา'));
            list.forEach(function (g) {
                sel.appendChild(option(g.id_course_groups, g.name));
            });
            groupsLoaded = true;
        });
    }

    function openForm(trigger, course) {
        editing = course || null;
        form.reset();
        clearErrors(form);
        setAlert($('courseFormError'), '');
        $('courseModalTitle').textContent = editing ? 'แก้ไขข้อมูลรายวิชา' : 'เพิ่มรายวิชา';
        $('courseModalSub').textContent = editing ? editing.code + ' ' + editing.name : 'รหัสวิชาต้องไม่ซ้ำกับรายวิชาอื่นในระบบ';
        if (editing) {
            $('cCode').value = editing.code;
            $('cName').value = editing.name;
        }
        loadGroups().then(function () {
            if (editing) {
                $('cGroup').value = String(editing.group_id);
            }
        });
        showModal($('courseModal'), trigger, editing ? $('cName') : $('cGroup'));
    }

    if (form) {
        $('courseNewBtn').addEventListener('click', function () {
            openForm(this, null);
        });

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            clearErrors(form);
            setAlert($('courseFormError'), '');

            var values = {
                course_groups_id: $('cGroup').value,
                code: $('cCode').value.trim().toUpperCase(),
                name: $('cName').value.trim()
            };

            var invalid = [];
            if (!values.course_groups_id) {
                setFieldError($('cGroup'), 'กรุณาเลือกกลุ่มวิชา');
                invalid.push($('cGroup'));
            }
            if (values.code === '') {
                setFieldError($('cCode'), 'กรุณากรอกรหัสวิชา');
                invalid.push($('cCode'));
            } else if (!/^[A-Z0-9-]+$/.test(values.code)) {
                setFieldError($('cCode'), 'ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และ -');
                invalid.push($('cCode'));
            }
            if (values.name === '') {
                setFieldError($('cName'), 'กรุณากรอกชื่อวิชา');
                invalid.push($('cName'));
            }
            if (invalid.length) {
                invalid[0].focus();
                return;
            }

            var btn = form.querySelector('button[type="submit"]');
            setBusy(btn, true);
            var path = editing ? '/courses/' + encodeURIComponent(editing.id) : '/courses';
            Api.post(path, values).then(function (res) {
                if (res.ok) {
                    window.location.reload();
                    return;
                }
                setBusy(btn, false);
                if (res.error.code === 'DUPLICATE_COURSE_CODE') {
                    setFieldError($('cCode'), res.error.message);
                    $('cCode').focus();
                } else if (res.error.code === 'GROUP_NOT_FOUND') {
                    setFieldError($('cGroup'), res.error.message);
                    $('cGroup').focus();
                } else {
                    setAlert($('courseFormError'), res.error.message);
                }
            });
        });
    }

    // ---------- ลบรายวิชา ----------
    function removeCourse(btn, course) {
        UI.confirm({ title: 'ลบรายวิชา "' + course.code + ' ' + course.name + '"?', text: 'รายวิชาจะถูกซ่อนจากระบบ แต่ข้อมูลเดิมยังเก็บไว้', ok: 'ลบรายวิชา', danger: true }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            Api.remove('/courses/' + encodeURIComponent(course.id)).then(function (res) {
                if (!res.ok) {
                    btn.disabled = false;
                    return;
                }
                UI.flash('ลบรายวิชา ' + course.code + ' แล้ว');
                window.location.reload();
            });
        });
    }

    // ---------- ผูกกับรุ่นหลักสูตร ----------
    var bindForm   = $('bindForm');
    var bindCourse = null;

    function fillVersions() {
        var sel = $('bVersion');
        var p = (programs || []).filter(function (x) { return String(x.id_programs) === $('bProgram').value; })[0];
        sel.textContent = '';
        setFieldError(sel, '');
        if (!p) {
            sel.appendChild(option('', 'เลือกหลักสูตรก่อน'));
            sel.disabled = true;
            return;
        }
        sel.disabled = false;
        sel.appendChild(option('', p.versions.length ? 'เลือกรุ่นหลักสูตร' : 'หลักสูตรนี้ยังไม่มีรุ่น'));
        p.versions.forEach(function (v) {
            sel.appendChild(option(v.id_program_versions, 'รุ่น ' + v.version_no + (v.status !== 'active' ? ' (ไม่ใช้งาน)' : '')));
        });
        if (p.versions.length === 1) {
            sel.value = String(p.versions[0].id_program_versions);
        }
    }

    function openBind(trigger, course) {
        bindCourse = course;
        bindForm.reset();
        clearErrors(bindForm);
        setAlert($('bindFormError'), '');
        $('bindModalSub').textContent = course.code + ' ' + course.name;
        fillVersions();

        var sel = $('bProgram');
        loadPrograms().then(function (list) {
            sel.textContent = '';
            sel.appendChild(option('', list.length ? 'เลือกหลักสูตร' : 'ยังไม่มีหลักสูตร'));
            list.forEach(function (p) {
                sel.appendChild(option(p.id_programs, Api.programLabel(p.code, p.name)));
            });
        }, function (err) {
            sel.textContent = '';
            sel.appendChild(option('', 'โหลดหลักสูตรไม่สำเร็จ'));
            setFieldError(sel, (err && err.message) || '');
        });

        showModal($('bindModal'), trigger, sel);
    }

    if (bindForm) {
        $('bProgram').addEventListener('change', fillVersions);

        bindForm.addEventListener('submit', function (e) {
            e.preventDefault();
            clearErrors(bindForm);
            setAlert($('bindFormError'), '');

            if (!$('bProgram').value) {
                setFieldError($('bProgram'), 'กรุณาเลือกหลักสูตร');
                $('bProgram').focus();
                return;
            }
            if (!$('bVersion').value) {
                setFieldError($('bVersion'), 'กรุณาเลือกรุ่นหลักสูตร');
                $('bVersion').focus();
                return;
            }

            var btn = bindForm.querySelector('button[type="submit"]');
            setBusy(btn, true);
            Api.post('/program-versions/' + encodeURIComponent($('bVersion').value) + '/courses', {
                courses_id: bindCourse.id,
                year_level: $('bYear').value || null,
                semester_no: $('bSemester').value || null
            }).then(function (res) {
                setBusy(btn, false);
                if (!res.ok) {
                    if (res.error.code === 'DUPLICATE_BINDING') {
                        setFieldError($('bVersion'), res.error.message);
                        $('bVersion').focus();
                    } else {
                        setAlert($('bindFormError'), res.error.message);
                    }
                    return;
                }
                hideModal();
                showCourse(bindCourse, lastTrigger);
            });
        });
    }
})();
