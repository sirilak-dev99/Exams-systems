(function () {
    'use strict';

    var page = document.getElementById('offeringPage');

    // ---------- กรองทันทีเมื่อเลือก ----------
    var filters = document.getElementById('offeringFilters');
    if (filters) {
        filters.addEventListener('change', function () { filters.submit(); });
    }

    if (!window.Api || !page || page.dataset.canManage !== '1') {
        return;
    }

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function option(value, text, disabled) {
        var o = document.createElement('option');
        o.value = value;
        o.textContent = text;
        o.disabled = !!disabled;
        return o;
    }

    function fill(select, items, placeholder) {
        select.textContent = '';
        select.appendChild(option('', placeholder));
        items.forEach(function (o) { select.appendChild(o); });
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

    // ---------- สถานะ ----------
    var form = $('offeringForm');
    var dialog = UI.modal($('offeringModal'));
    var termSel = $('oTerm');
    var progSel = $('oProgram');
    var verSel = $('oVersion');
    var courseSel = $('oCourse');
    var terms = [];
    var offerings = [];
    var pvcs = [];
    var ready = null;

    function termById(id) {
        return terms.filter(function (t) { return String(t.id_academic_terms) === String(id); })[0];
    }

    // ---------- โหลดตัวเลือก ----------
    function loadBase() {
        if (ready) {
            return ready;
        }
        ready = Promise.all([Api.get('/academic-terms'), Api.get('/programs'), Api.get('/course-offerings')]).then(function (r) {
            terms = r[0].ok ? r[0].data.academic_terms || [] : [];
            var programs = r[1].ok ? r[1].data.programs || [] : [];
            offerings = r[2].ok ? r[2].data.course_offerings || [] : [];

            var order = { active: 0, upcoming: 1, inactive: 2, archived: 3 };
            var labels = { active: ' (ภาคปัจจุบัน)', upcoming: ' (ภาคถัดไป)', inactive: ' (ปิดใช้งาน)', archived: ' (จัดเก็บแล้ว)' };
            var list = terms.slice().sort(function (a, b) {
                return (order[a.status] - order[b.status]) || (b.academic_year - a.academic_year) || (b.term_no - a.term_no);
            });
            fill(termSel, list.map(function (t) {
                return option(t.id_academic_terms, 'ภาค ' + t.term_no + '/' + t.academic_year + (labels[t.status] || ''), t.status === 'archived');
            }), terms.length ? 'เลือกภาคการศึกษา' : 'ยังไม่มีภาคการศึกษา · เพิ่มที่แท็บภาคการศึกษา');
            var def = list.filter(function (t) { return t.status === 'active'; })[0] || list[0];
            if (def && def.status !== 'archived') {
                termSel.value = def.id_academic_terms;
            }

            var active = programs.filter(function (p) { return p.status !== 'archived'; });
            fill(progSel, active.map(function (p) { return option(p.id_programs, Api.programLabel(p.code, p.name)); }), active.length ? 'เลือกหลักสูตร' : 'ยังไม่มีหลักสูตร');
            if (active.length === 1) {
                progSel.value = active[0].id_programs;
                return loadVersions();
            }
        });
        return ready;
    }

    function loadVersions() {
        verSel.disabled = true;
        fill(verSel, [], progSel.value ? 'กำลังโหลด…' : 'เลือกหลักสูตรก่อน');
        resetCourses('เลือกรุ่นหลักสูตรก่อน');
        if (!progSel.value) {
            return Promise.resolve();
        }
        return Api.get('/programs/' + encodeURIComponent(progSel.value) + '/versions').then(function (res) {
            var versions = res.ok ? (res.data.versions || []).filter(function (v) { return v.status !== 'archived'; }) : [];
            versions.sort(function (a, b) { return b.version_no - a.version_no; });
            fill(verSel, versions.map(function (v) {
                return option(v.id_program_versions, 'หลักสูตรปี ' + v.version_no + (v.status === 'active' ? ' (ใช้อยู่)' : ''));
            }), versions.length ? 'เลือกรุ่นหลักสูตร' : 'หลักสูตรนี้ยังไม่มีรุ่น');
            verSel.disabled = !versions.length;
            var cur = versions.filter(function (v) { return v.status === 'active'; });
            if (cur.length === 1 || versions.length === 1) {
                verSel.value = (cur[0] || versions[0]).id_program_versions;
                return loadCourses();
            }
        });
    }

    function resetCourses(text) {
        pvcs = [];
        courseSel.disabled = true;
        fill(courseSel, [], text);
    }

    function loadCourses() {
        resetCourses(verSel.value ? 'กำลังโหลด…' : 'เลือกรุ่นหลักสูตรก่อน');
        if (!verSel.value) {
            return Promise.resolve();
        }
        return Api.get('/program-versions/' + encodeURIComponent(verSel.value) + '/courses').then(function (res) {
            pvcs = res.ok ? res.data.courses || [] : [];
            renderCourses();
        });
    }

    function renderCourses() {
        var keep = courseSel.value;
        var term = termById(termSel.value);
        var taken = {};
        offerings.forEach(function (o) {
            if (term && String(o.academic_terms_id) === String(term.id_academic_terms)) {
                taken[o.program_version_courses_id] = true;
            }
        });
        var list = pvcs.slice().sort(function (a, b) {
            var am = term && +a.semester_no === +term.term_no ? 0 : 1;
            var bm = term && +b.semester_no === +term.term_no ? 0 : 1;
            return am - bm || (a.year_level - b.year_level) || String(a.course_code).localeCompare(String(b.course_code));
        });
        var free = 0;
        fill(courseSel, list.map(function (c) {
            var used = !!taken[c.id_program_version_courses];
            if (!used) {
                free++;
            }
            var plan = c.year_level ? ' · ปี ' + c.year_level + (c.semester_no ? ' ภาค ' + c.semester_no : '') : '';
            return option(c.id_program_version_courses, c.course_code + ' ' + c.course_name + plan + (used ? ' — เปิดในภาคนี้แล้ว' : ''), used);
        }), !pvcs.length ? 'รุ่นนี้ยังไม่มีรายวิชา · ผูกรายวิชาที่แท็บหลักสูตร' : free ? 'เลือกรายวิชา' : 'ทุกรายวิชาในรุ่นนี้เปิดในภาคนี้แล้ว');
        courseSel.disabled = !free;
        if (keep && !taken[keep]) {
            courseSel.value = keep;
        }
    }

    progSel.addEventListener('change', loadVersions);
    verSel.addEventListener('change', loadCourses);
    termSel.addEventListener('change', function () {
        setFieldError(termSel, '');
        renderCourses();
    });

    // ---------- เปิดฟอร์ม ----------
    $('offeringNewBtn').addEventListener('click', function () {
        var btn = this;
        form.reset();
        [termSel, courseSel, $('oPass')].forEach(function (n) { setFieldError(n, ''); });
        setAlert($('offeringFormError'), '');
        dialog.open(btn, termSel);
        loadBase().then(function () {
            if (!termSel.value) {
                var def = terms.filter(function (t) { return t.status === 'active'; })[0];
                if (def) {
                    termSel.value = def.id_academic_terms;
                }
            }
            renderCourses();
        });
    });

    // ---------- บันทึก ----------
    form.addEventListener('submit', function (e) {
        e.preventDefault();
        [termSel, courseSel, $('oPass')].forEach(function (n) { setFieldError(n, ''); });
        setAlert($('offeringFormError'), '');

        var pass = $('oPass').value.trim();
        var bad = null;
        if (!termSel.value) {
            setFieldError(termSel, 'กรุณาเลือกภาคการศึกษา');
            bad = bad || termSel;
        }
        if (!courseSel.value) {
            setFieldError(courseSel, 'กรุณาเลือกรายวิชา');
            bad = bad || (courseSel.disabled ? progSel : courseSel);
        }
        if (pass !== '' && (isNaN(+pass) || +pass < 0 || +pass > 100)) {
            setFieldError($('oPass'), 'กรอกตัวเลข 0–100 หรือเว้นว่าง');
            bad = bad || $('oPass');
        }
        if (bad) {
            bad.focus();
            return;
        }

        var btn = $('offeringSave');
        setBusy(btn, true);
        Api.post('/course-offerings', {
            program_version_courses_id: +courseSel.value,
            academic_terms_id: +termSel.value,
            pass_percent: pass === '' ? null : +pass,
            status: $('oStatus').value
        }, { quiet: true }).then(function (res) {
            if (!res.ok) {
                setBusy(btn, false);
                var code = res.error && res.error.code;
                if (code === 'DUPLICATE_OFFERING') {
                    setFieldError(courseSel, res.error.message);
                    courseSel.focus();
                } else if (code === 'INVALID_PASS_PERCENT') {
                    setFieldError($('oPass'), 'กรอกตัวเลข 0–100 หรือเว้นว่าง');
                    $('oPass').focus();
                } else if (code === 'TERM_NOT_FOUND') {
                    setFieldError(termSel, res.error.message);
                    termSel.focus();
                } else {
                    setAlert($('offeringFormError'), (res.error && res.error.message) || 'บันทึกไม่สำเร็จ');
                }
                return;
            }
            var o = res.data.course_offering || {};
            UI.flash('เปิดสอน ' + (o.course_code || '') + ' ภาค ' + (o.term_no || '') + '/' + (o.academic_year || '') + ' แล้ว · เพิ่มกลุ่มเรียนต่อได้เลย');
            window.location.href = Api.url('/course-offerings?offering=' + encodeURIComponent(o.id_course_offerings));
        });
    });

    // ---------- ลบ ----------
    page.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-offering-del]');
        if (!btn) {
            return;
        }
        var id = btn.dataset.offeringDel;
        var name = btn.dataset.label;
        if (+btn.dataset.sections > 0) {
            UI.confirm({
                title: 'ลบการเปิดสอน ' + name + ' ไม่ได้',
                text: 'ยังมีกลุ่มเรียน ' + btn.dataset.sections + ' กลุ่ม · ลบกลุ่มเรียนในหน้า "กลุ่มเรียน · ผู้สอน" ก่อน หรือเปลี่ยนสถานะเป็นปิดแล้ว',
                ok: 'ไปที่กลุ่มเรียน'
            }).then(function (go) {
                if (go) {
                    window.location.href = Api.url('/course-offerings?offering=' + encodeURIComponent(id));
                }
            });
            return;
        }
        UI.confirm({
            title: 'ลบการเปิดสอน ' + name + '?',
            text: 'รายวิชานี้จะไม่อยู่ในภาคการศึกษานั้นอีก · รายวิชาและหลักสูตรไม่ถูกลบ',
            ok: 'ลบการเปิดสอน',
            danger: true
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            Api.remove('/course-offerings/' + encodeURIComponent(id), { quiet: true }).then(function (res) {
                if (res.ok) {
                    UI.flash('ลบการเปิดสอน ' + name + ' แล้ว');
                    window.location.reload();
                    return;
                }
                btn.disabled = false;
                UI.toast((res.error && res.error.message) || 'ลบไม่สำเร็จ', 'danger');
            });
        });
    });
})();
