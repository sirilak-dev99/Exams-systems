(function () {
    'use strict';

    var root = document.getElementById('courseView');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var offeringId = root.dataset.offering;
    var teacherView = root.dataset.view === 'teacher';
    var statusLabels = { open: 'เปิดสอน', completed: 'สิ้นสุดภาค', closed: 'ปิดแล้ว', archived: 'จัดเก็บแล้ว' };
    var statusClass = { open: 'published', completed: 'live', closed: 'archived' };
    var roleLabels = { coordinator: 'ผู้ประสานงานรายวิชา', teacher: 'อาจารย์ผู้สอน', assistant: 'ผู้ช่วยสอน' };
    var enrollLabels = { enrolled: 'ลงทะเบียน', completed: 'เรียนจบแล้ว', dropped: 'ถอน' };
    var contentTypes = { text: 'ข้อความ', file: 'ไฟล์', video: 'วิดีโอ', link: 'ลิงก์', mixed: 'หลายรูปแบบ' };
    var contentStatus = { draft: 'ร่าง', published: 'เผยแพร่', archived: 'เก็บถาวร' };
    var qStatus = { draft: 'ฉบับร่าง', published: 'เผยแพร่', archived: 'เก็บถาวร' };
    var examStatus = { draft: 'ฉบับร่าง', published: 'เผยแพร่', closed: 'ปิดการสอบ', archived: 'เก็บถาวร', live: 'กำลังสอบ', ended: 'หมดเวลาสอบ' };
    var bloom = { remember: 'จำ', understand: 'เข้าใจ', apply: 'นำไปใช้', analyze: 'วิเคราะห์', evaluate: 'ประเมินค่า', create: 'สร้างสรรค์' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var actIcons = {
        eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
        check: '<path d="m5 12 5 5 9-10"/>',
        archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
        trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'
    };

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

    function setAlert(box, text) {
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function cell(tr, text, className) {
        tr.appendChild(el('td', className || '', text));
    }

    function labelCells(body) {
        var heads = body.closest('table').querySelectorAll('thead th');
        Array.prototype.forEach.call(body.rows, function (tr) {
            if (tr.cells.length === heads.length) {
                Array.prototype.forEach.call(tr.cells, function (td, i) { td.dataset.label = heads[i].textContent; });
            }
        });
    }

    function badge(cls, text) {
        return el('span', 'badge ex-status--' + cls, text);
    }

    function emptyRow(body, cols, text) {
        body.textContent = '';
        var tr = el('tr');
        var td = el('td');
        td.colSpan = cols;
        var box = el('div', 'empty empty--sm');
        box.appendChild(el('b', '', text));
        td.appendChild(box);
        tr.appendChild(td);
        body.appendChild(tr);
    }

    function parseSql(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(value || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    function shortDate(d) {
        return d.getDate() + ' ' + months[d.getMonth()] + ' ' + String(d.getFullYear() + 543).slice(2) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }

    function code(id) {
        return Api.questionCode(id);
    }

    // ---------- สถานะ ----------
    var data = {};

    // ---------- โหลดข้อมูล ----------
    function load() {
        if (!/^\d+$/.test(offeringId) || offeringId === '0') {
            setAlert($('cvError'), 'ไม่พบรายวิชาที่ต้องการ');
            return;
        }
        Promise.all([Api.get('/course-offerings'), Api.get('/courses')]).then(function (r) {
            if (!r[0].ok) {
                setAlert($('cvError'), r[0].error.message);
                return;
            }
            var o = (r[0].data.course_offerings || []).filter(function (x) { return String(x.id_course_offerings) === offeringId; })[0];
            if (!o) {
                setAlert($('cvError'), 'ไม่พบรายวิชาที่เปิดสอนนี้');
                return;
            }
            data.offering = o;
            data.course = (r[1].ok ? r[1].data.courses || [] : []).filter(function (c) { return String(c.id_courses) === String(o.courses_id); })[0] || null;
            var cid = encodeURIComponent(o.courses_id);
            return Promise.all([
                loadSections(o),
                Api.get('/program-versions/' + encodeURIComponent(o.program_versions_id) + '/courses'),
                loadProgram(o),
                Api.get('/courses/' + cid + '/chapters'),
                loadConcepts(cid),
                Api.get('/courses/' + cid + '/learning-contents'),
                Api.can('question.manage') ? Api.get('/questions') : Promise.resolve({ ok: false }),
                Api.can('exam.manage') ? loadExams(o) : Promise.resolve([])
            ]).then(function (x) {
                data.sections = x[0];
                data.binding = (x[1].ok ? x[1].data.courses || [] : []).filter(function (b) { return String(b.courses_id) === String(o.courses_id); })[0] || null;
                data.program = x[2];
                data.chapters = (x[3].ok ? x[3].data.chapters || [] : []).sort(function (a, b) { return a.chapters_no - b.chapters_no; });
                data.concepts = x[4];
                data.contents = x[5].ok ? x[5].data.learning_contents || [] : [];
                data.questions = (x[6].ok ? x[6].data.questions || [] : []).filter(function (q) { return String(q.courses_id) === String(o.courses_id); });
                data.exams = x[7];
                render();
            });
        });
    }

    function loadSections(o) {
        return Api.get('/course-offerings/' + encodeURIComponent(o.id_course_offerings) + '/sections').then(function (res) {
            var list = res.ok ? res.data.sections || [] : [];
            return Promise.all(list.map(function (s) {
                return Promise.all([
                    Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/staff'),
                    Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/members')
                ]).then(function (r) {
                    s.staff = r[0].ok ? r[0].data.staff || [] : [];
                    s.members = r[1].ok ? r[1].data.members || [] : [];
                    return s;
                });
            }));
        });
    }

    function loadProgram(o) {
        if (!Api.can('program.manage')) {
            return Promise.resolve(null);
        }
        return Api.get('/programs').then(function (res) {
            var programs = res.ok ? res.data.programs || [] : [];
            return Promise.all(programs.map(function (p) {
                return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (v) {
                    var ver = (v.ok ? v.data.versions || [] : []).filter(function (x) { return String(x.id_program_versions) === String(o.program_versions_id); })[0];
                    return ver ? { program: p, version: ver } : null;
                });
            })).then(function (found) {
                return found.filter(Boolean)[0] || null;
            });
        });
    }

    function loadConcepts(cid) {
        return Api.get('/courses/' + cid + '/main-concepts').then(function (res) {
            var mains = res.ok ? res.data.main_concepts || [] : [];
            return Promise.all(mains.map(function (m) {
                return Api.get('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/sub-concepts').then(function (r) {
                    m.subs = r.ok ? r.data.sub_concepts || [] : [];
                    if (r.status === 403) {
                        data.subsLocked = true;
                    }
                    return m;
                });
            }));
        });
    }

    function loadExams(o) {
        return Api.get('/exams?course_offerings_id=' + encodeURIComponent(o.id_course_offerings)).then(function (res) {
            var list = res.ok ? res.data.exams || [] : [];
            return Promise.all(list.map(function (e) {
                if (e.status === 'draft') {
                    return e;
                }
                return Api.get('/reports/exams/' + encodeURIComponent(e.id_exams) + '/scores').then(function (r) {
                    e.summary = r.ok ? r.data.summary : null;
                    return e;
                });
            }));
        });
    }

    // ---------- วาดหน้า ----------
    function enrolled(s) {
        return s.members.filter(function (m) { return m.enrollment_status !== 'dropped' && !m.dropped_at; });
    }

    function renderCrumbPath(o) {
        var box = $('cvCrumbPath');
        if (!box || !data.program) {
            return;
        }
        var pid = data.program.program.id_programs;
        var base = '/programs?program=' + encodeURIComponent(pid) + '&term=' + encodeURIComponent(o.academic_terms_id);
        var links = [[base, data.program.program.name]];
        if (data.course && data.course.course_groups_id) {
            links.push([base + '&group=' + encodeURIComponent(data.course.course_groups_id), data.course.course_group_name || 'กลุ่มวิชา']);
        }
        var back = $('cvBack');
        var last = links[links.length - 1];
        back.href = Api.url(last[0]);
        back.querySelector('span').textContent = links.length > 1 ? 'กลับไปกลุ่มวิชา' : 'กลับไปหลักสูตร';
        box.textContent = '';
        var at = box.closest('li') || box;
        Array.prototype.slice.call(document.querySelectorAll('[data-crumb-extra]')).forEach(function (n) { n.remove(); });
        links.forEach(function (l) {
            var li = document.createElement('li');
            li.setAttribute('data-crumb-extra', '');
            var a = document.createElement('a');
            a.href = Api.url(l[0]);
            a.textContent = l[1];
            li.appendChild(a);
            at.parentNode.insertBefore(li, at.nextSibling);
            at = li;
        });
    }

    function render() {
        var o = data.offering;
        var title = o.course_code + ' ' + o.course_name;
        document.title = title + ' · ' + document.title.split('·').slice(1).join('·').trim();
        $('cvBody').hidden = false;
        if ($('cvHero')) {
            $('cvHero').hidden = false;
        }
        $('cvCrumb').textContent = title;
        renderCrumbPath(o);
        $('cvTitle').textContent = title;
        var st = $('cvStatus');
        st.className = 'badge ex-status--' + (statusClass[o.status] || 'archived');
        st.textContent = statusLabels[o.status] || o.status;
        var b = data.binding;
        $('cvMeta').textContent = ['ภาคการศึกษา ' + o.term_no + '/' + o.academic_year,
            data.program ? data.program.program.name + ' ฉบับที่ ' + data.program.version.version_no : null,
            b && b.year_level ? 'ชั้นปีที่ ' + b.year_level : null].filter(Boolean).join(' · ');

        var students = data.sections.reduce(function (n, s) { return n + enrolled(s).length; }, 0);
        var subs = data.concepts.reduce(function (n, m) { return n + m.subs.length; }, 0);
        $('cvStatStudents').textContent = students;
        $('cvStatSections').textContent = data.sections.length;
        $('cvStatTopics').textContent = data.concepts.length;
        var outsider = isOutsider();
        $('cvOutsider').hidden = !outsider;
        if (teacherView && outsider) {
            $('cvStatStudents').textContent = '—';
            if ($('cvManage')) {
                $('cvManage').hidden = true;
            }
        }
        $('cvStatTopicsLabel').textContent = 'หัวข้อหลัก · ' + (data.subsLocked ? 'หัวข้อรองดูได้เฉพาะผู้สอน' : subs + ' หัวข้อรอง');
        if ($('cvStatBank')) {
            $('cvStatBank').textContent = Api.can('question.manage') && !outsider ? data.questions.length : '—';
        }

        var manageUrl = Api.url('/course-offerings?offering=' + encodeURIComponent(o.id_course_offerings));
        document.querySelectorAll('[data-manage]').forEach(function (a) {
            a.href = manageUrl;
            a.hidden = !Api.can('course.manage') && !leadsCourse();
        });
        $('cvEnroll').hidden = !Api.can('course.manage') || !window.EnrollDialog;

        renderOverview();
        renderStaff();
        renderSections(manageUrl);
        renderStudents();
        if ($('cvTopicNew')) {
            $('cvTopicNew').hidden = !canAddTopic();
        }
        if ($('cvCNew')) {
            $('cvCNew').hidden = !canManageContent();
        }
        renderTopics();
        renderContents();
        if ($('cvBank')) {
            renderBank();
        }
        if ($('cvExams')) {
            renderExams();
        }
        renderQuick();
        selectTab((window.location.hash || '').replace('#', '') || 'overview', false);
        focusContent();
    }

    // ---------- ทางลัดและตัวเลขบนแบนเนอร์ ----------
    function renderQuick() {
        var box = $('cvQuick');
        if (!box) {
            return;
        }
        var shown = 0;
        box.querySelectorAll('[data-quick]').forEach(function (a) {
            var source = $(a.dataset.quick);
            a.hidden = !source || source.hidden;
            if (!a.hidden) {
                shown += 1;
                if (source.href) {
                    a.href = source.href;
                }
            }
        });
        box.hidden = !shown;
    }

    root.addEventListener('click', function (e) {
        var link = e.target.closest('[data-goto]');
        if (!link) {
            return;
        }
        e.preventDefault();
        selectTab(link.dataset.goto, true);
        if (link.dataset.quick) {
            $(link.dataset.quick).click();
        }
    });

    // ---------- เปิดจากหน้าหลัก: ชี้เนื้อหาที่เลือก ----------
    function focusContent() {
        var want = new URLSearchParams(window.location.search).get('content');
        var btn = want ? document.querySelector('#cvContents [data-content="' + want.replace(/[^0-9]/g, '') + '"]') : null;
        if (!btn) {
            return;
        }
        var tr = btn.closest('tr');
        tr.classList.add('cv-row--hl');
        window.setTimeout(function () {
            tr.scrollIntoView({ block: 'center', behavior: 'smooth' });
            btn.focus({ preventScroll: true });
        }, 150);
    }

    function thaiDay(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
        return m ? Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543) : value;
    }

    function fact(dl, label, value) {
        var item = el('div');
        item.appendChild(el('dt', '', label));
        item.appendChild(el('dd', '', value || '—'));
        dl.appendChild(item);
    }

    function coordinatorNames() {
        var names = [];
        data.sections.forEach(function (s) {
            s.staff.forEach(function (p) {
                if (p.staff_role === 'coordinator' && names.indexOf(p.display_name) === -1) {
                    names.push(p.display_name);
                }
            });
        });
        return names.join(', ');
    }

    function renderOverview() {
        var o = data.offering;
        var b = data.binding;
        var dl = $('cvFacts');
        dl.textContent = '';
        if (!teacherView) {
            fact(dl, 'รหัสวิชา', o.course_code);
            fact(dl, 'ชื่อวิชา', o.course_name);
        }
        fact(dl, 'กลุ่มวิชา', data.course ? data.course.course_group_name : '—');
        if (data.program) {
            fact(dl, 'หลักสูตร', data.program.program.name + (data.program.program.code ? ' (' + data.program.program.code + ')' : ''));
            fact(dl, 'ฉบับหลักสูตร', 'ฉบับที่ ' + data.program.version.version_no + (data.program.version.effective_from ? ' · ใช้ตั้งแต่ ' + thaiDay(data.program.version.effective_from) : ''));
        }
        fact(dl, 'อยู่ในหลักสูตร', b ? [b.year_level ? 'ชั้นปีที่ ' + b.year_level : null, b.semester_no ? 'ภาคที่ ' + b.semester_no : null].filter(Boolean).join(' · ') || 'ไม่ระบุ' : '—');
        if (teacherView) {
            fact(dl, 'ผู้ประสานงานรายวิชา', coordinatorNames());
        } else {
            fact(dl, 'ปีการศึกษา / ภาค', o.academic_year + ' / ภาค ' + o.term_no);
            fact(dl, 'สถานะการเปิดสอน', statusLabels[o.status] || o.status);
        }
        fact(dl, 'เกณฑ์ผ่านของภาคนี้', o.pass_percent !== null && o.pass_percent !== undefined ? Number(o.pass_percent) + '%' : 'ไม่ระบุ');
    }

    function renderStaff() {
        var rows = [];
        data.sections.forEach(function (s) {
            s.staff.forEach(function (p) { rows.push({ p: p, s: s }); });
        });
        $('cvStaffTitle').textContent = 'ผู้สอนในรายวิชา (' + rows.length + ' รายการ)';
        var body = $('cvStaff');
        if (!rows.length) {
            emptyRow(body, 4, 'ยังไม่มีผู้สอน');
            return;
        }
        body.textContent = '';
        rows.forEach(function (r) {
            var tr = el('tr');
            cell(tr, r.p.display_name);
            cell(tr, r.p.email || '', 'muted');
            cell(tr, 'กลุ่ม ' + r.s.section_no);
            cell(tr, roleLabels[r.p.staff_role] || r.p.staff_role);
            body.appendChild(tr);
        });
        labelCells(body);
    }

    function renderSections(manageUrl) {
        $('cvSecTitle').textContent = 'กลุ่มเรียน (' + data.sections.length + ' กลุ่ม)';
        var body = $('cvSections');
        if (!data.sections.length) {
            emptyRow(body, 5, 'ยังไม่มีกลุ่มเรียน');
            return;
        }
        body.textContent = '';
        data.sections.forEach(function (s) {
            var tr = el('tr');
            var no = el('td', 'nowrap');
            no.appendChild(el('span', 'cv-sec-chip', 'กลุ่ม ' + s.section_no));
            tr.appendChild(no);
            cell(tr, s.staff.map(function (p) { return p.display_name; }).join(', ') || '—');
            var on = el('td', 'center');
            on.appendChild(el('span', 'cv-count', String(enrolled(s).length)));
            tr.appendChild(on);
            var off = el('td', 'center');
            var dropped = s.members.length - enrolled(s).length;
            off.appendChild(el('span', 'cv-count' + (dropped ? ' cv-count--off' : ''), String(dropped)));
            tr.appendChild(off);
            var td = el('td', 'center');
            var a = el('button', 'btn btn--secondary btn--sm', 'ดูกลุ่ม');
            a.type = 'button';
            a.dataset.section = s.id_sections;
            a.setAttribute('aria-label', 'ดูนิสิตกลุ่ม ' + s.section_no);
            td.appendChild(a);
            tr.appendChild(td);
            body.appendChild(tr);
        });
        labelCells(body);
    }

    function refreshStudents() {
        return loadSections(data.offering).then(function (list) {
            data.sections = list;
            $('cvStatStudents').textContent = list.reduce(function (n, s) { return n + enrolled(s).length; }, 0);
            renderOverview();
            renderSections();
            renderStudents();
        });
    }

    function saveMember(box, path, body, done) {
        box.querySelectorAll('select, button').forEach(function (x) { x.disabled = true; });
        Api.post(path, body).then(function (res) {
            UI.toast(res.ok ? done : res.error.message, res.ok ? 'success' : 'danger');
            if (res.ok) {
                refreshStudents();
            } else {
                renderStudents();
            }
        });
    }

    function studentActions(r) {
        var box = el('div', 'cv-stu-acts');
        var url = '/course-members/' + encodeURIComponent(r.m.id_course_members);
        if (data.sections.length > 1) {
            var move = el('select', 'select');
            move.setAttribute('aria-label', 'ย้าย ' + r.m.display_name + ' ไปกลุ่มอื่น');
            move.appendChild(option('', 'ย้ายกลุ่ม…'));
            data.sections.forEach(function (s) {
                if (s.id_sections !== r.s.id_sections) {
                    move.appendChild(option(s.id_sections, 'ไปกลุ่ม ' + s.section_no));
                }
            });
            move.addEventListener('change', function () {
                var name = move.selectedOptions[0].textContent;
                if (move.value) {
                    saveMember(box, url, { section_id: parseInt(move.value, 10) }, 'ย้าย ' + r.m.display_name + ' ' + name + ' แล้ว');
                }
            });
            box.appendChild(move);
        }
        var drop = el('button', 'co-person__remove', 'ถอน');
        drop.type = 'button';
        drop.setAttribute('aria-label', 'ถอน ' + r.m.display_name + ' ออกจากรายวิชา');
        drop.addEventListener('click', function () {
            UI.ask('ถอน ' + r.m.display_name + ' ออกจากรายวิชานี้?\nประวัติและผลสอบเดิมยังอยู่').then(function (yes) {
                if (yes) {
                    saveMember(box, url + '/drop', {}, 'ถอน ' + r.m.display_name + ' ออกจากรายวิชาแล้ว');
                }
            });
        });
        box.appendChild(drop);
        return box;
    }

    function renderStudents() {
        var sel = $('cvStuSection');
        var canManage = Api.can('course.manage');
        if (sel.options.length === 1) {
            data.sections.forEach(function (s) { sel.appendChild(option(s.id_sections, 'กลุ่ม ' + s.section_no)); });
            var want = new URLSearchParams(window.location.search).get('section');
            if (data.sections.some(function (s) { return String(s.id_sections) === want; })) {
                sel.value = want;
            }
        }
        var all = [];
        data.sections.forEach(function (s) {
            s.members.forEach(function (m) { all.push({ m: m, s: s }); });
        });
        var term = $('cvStuSearch').value.trim().toLowerCase();
        var list = all.filter(function (r) {
            var status = r.m.dropped_at ? 'dropped' : r.m.enrollment_status;
            return (!sel.value || String(r.s.id_sections) === sel.value)
                && (!$('cvStuStatus').value || status === $('cvStuStatus').value)
                && (term === '' || (String(r.m.student_code) + ' ' + r.m.display_name).toLowerCase().indexOf(term) !== -1);
        });
        var body = $('cvStudents');
        if (!list.length) {
            emptyRow(body, canManage ? 6 : 5, all.length ? 'ไม่พบนิสิตตามตัวกรอง' : 'ยังไม่มีนิสิตในรายวิชานี้');
        } else {
            body.textContent = '';
            list.forEach(function (r) {
                var tr = el('tr');
                var status = r.m.dropped_at ? 'dropped' : r.m.enrollment_status;
                cell(tr, r.m.student_code || '—', 'code nowrap');
                cell(tr, r.m.display_name);
                cell(tr, r.m.email || '', 'muted');
                cell(tr, r.s.section_no);
                var td = el('td');
                td.appendChild(badge(status === 'enrolled' ? 'published' : status === 'completed' ? 'live' : 'archived', enrollLabels[status] || status));
                tr.appendChild(td);
                if (canManage) {
                    var act = el('td', 'center');
                    if (status === 'enrolled') {
                        act.appendChild(studentActions(r));
                    }
                    tr.appendChild(act);
                }
                body.appendChild(tr);
            });
        }
        labelCells(body);
        $('cvStuCount').textContent = 'แสดง ' + list.length + ' จาก ' + all.length + ' คน';
    }

    // ---------- ลงทะเบียนนิสิต ----------
    $('cvEnroll').addEventListener('click', function () {
        var o = data.offering;
        EnrollDialog.open({
            trigger: this,
            offeringId: o.id_course_offerings,
            versionId: o.program_versions_id,
            courseId: o.courses_id,
            title: o.course_code + ' ' + o.course_name,
            sectionId: $('cvStuSection').value,
            onSaved: function (sectionId) {
                if ($('cvStuSection').value) {
                    $('cvStuSection').value = String(sectionId);
                }
                refreshStudents();
            }
        });
    });

    $('cvSections').addEventListener('click', function (e) {
        var b = e.target.closest('[data-section]');
        if (!b) {
            return;
        }
        $('cvStuSection').value = b.dataset.section;
        $('cvStuStatus').value = '';
        $('cvStuSearch').value = '';
        renderStudents();
        selectTab('students', true);
    });

    ['cvStuSearch', 'cvStuSection', 'cvStuStatus'].forEach(function (id) {
        $(id).addEventListener(id === 'cvStuSearch' ? 'input' : 'change', renderStudents);
    });

    function renderTopics() {
        var chBox = $('cvChapters');
        chBox.textContent = '';
        var count = {};
        data.questions.forEach(function (q) { count[q.chapters_id] = (count[q.chapters_id] || 0) + 1; });
        if (!data.chapters.length) {
            chBox.appendChild(el('li', 'qf-hint', 'ยังไม่มีบทเรียน'));
        }
        data.chapters.forEach(function (c) {
            var li = el('li', 'cv-tree__main');
            li.appendChild(el('b', '', Api.chapterLabel(c)));
            li.appendChild(el('span', 'muted', Api.can('question.manage') ? (count[c.id_chapters] || 0) + ' ข้อ' : ''));
            chBox.appendChild(li);
        });
        var cBox = $('cvConcepts');
        cBox.textContent = '';
        if (!data.concepts.length) {
            cBox.appendChild(el('li', 'qf-hint', 'ยังไม่มีหัวข้อ' + (canAddTopic() ? ' กด “+ เพิ่มหัวข้อหลัก” เพื่อเริ่ม' : '')));
        }
        data.concepts.forEach(function (m) {
            var key = String(m.id_main_concepts);
            var open = !collapsedTopics[key];
            var group = el('li', 'cv-tree__group');
            var row = el('div', 'cv-tree__main cv-tree__row');
            var tog = el('button', 'tree-toggle');
            tog.type = 'button';
            tog.dataset.topicToggle = key;
            tog.setAttribute('aria-expanded', String(open));
            tog.setAttribute('aria-controls', 'cvSubs-' + key);
            tog.setAttribute('aria-label', 'แสดงหรือซ่อนหัวข้อรองของ ' + m.code + ' ' + m.name);
            tog.disabled = !m.subs.length;
            tog.innerHTML = chevSvg();
            row.appendChild(tog);
            var text = el('div', 'cv-tree__text');
            var title = el('b');
            title.appendChild(el('span', 'cv-tree__code', m.code));
            title.appendChild(document.createTextNode(' ' + m.name));
            text.appendChild(title);
            text.appendChild(el('span', 'muted', data.subsLocked ? 'หัวข้อรองดูได้เฉพาะผู้สอน' : m.subs.length + ' หัวข้อรอง'));
            row.appendChild(text);
            if (canAddTopic()) {
                var add = el('button', 'btn btn--secondary btn--sm', '+ หัวข้อรอง');
                add.type = 'button';
                add.dataset.addSub = m.id_main_concepts;
                add.setAttribute('aria-label', 'เพิ่มหัวข้อรองใต้ ' + m.code + ' ' + m.name);
                row.appendChild(add);
            }
            group.appendChild(row);
            var fold = el('div', 'tree-fold' + (open ? '' : ' is-collapsed'));
            fold.id = 'cvSubs-' + key;
            var list = el('ul', 'cv-tree__subs');
            m.subs.forEach(function (s) {
                var sub = el('li', 'cv-tree__sub');
                var st = el('span');
                st.appendChild(el('span', 'cv-tree__code cv-tree__code--sub', s.code));
                st.appendChild(document.createTextNode(' ' + s.name));
                sub.appendChild(st);
                list.appendChild(sub);
            });
            fold.appendChild(list);
            group.appendChild(fold);
            cBox.appendChild(group);
        });
        updateTopicTools();
    }

    // ---------- ยุบ/ขยายหัวข้อ ----------
    var collapsedTopics = {};

    function chevSvg() {
        return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
    }

    function setTopicOpen(key, open) {
        collapsedTopics[key] = !open;
        var tog = document.querySelector('[data-topic-toggle="' + key + '"]');
        var fold = $('cvSubs-' + key);
        if (tog) {
            tog.setAttribute('aria-expanded', String(open));
        }
        if (fold) {
            fold.classList.toggle('is-collapsed', !open);
        }
    }

    function updateTopicTools() {
        var withSubs = data.concepts.filter(function (m) { return m.subs.length; });
        var anyOpen = withSubs.some(function (m) { return !collapsedTopics[String(m.id_main_concepts)]; });
        var anyClosed = withSubs.some(function (m) { return collapsedTopics[String(m.id_main_concepts)]; });
        var openAll = document.querySelector('[data-topic-all="open"]');
        var closeAll = document.querySelector('[data-topic-all="close"]');
        if (openAll) {
            openAll.disabled = !anyClosed;
        }
        if (closeAll) {
            closeAll.disabled = !anyOpen;
        }
    }

    $('cvConcepts').addEventListener('click', function (e) {
        var tog = e.target.closest('[data-topic-toggle]');
        if (!tog) {
            return;
        }
        setTopicOpen(tog.dataset.topicToggle, tog.getAttribute('aria-expanded') !== 'true');
        updateTopicTools();
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-topic-all]'), function (b) {
        b.addEventListener('click', function () {
            var open = b.dataset.topicAll === 'open';
            data.concepts.forEach(function (m) {
                if (m.subs.length) {
                    setTopicOpen(String(m.id_main_concepts), open);
                }
            });
            updateTopicTools();
        });
    });

    function conceptNames(item) {
        var names = [];
        data.concepts.forEach(function (m) {
            if ((item.main_concept_ids || []).map(String).indexOf(String(m.id_main_concepts)) !== -1) {
                names.push(m.code);
            }
            m.subs.forEach(function (s) {
                if ((item.sub_concept_ids || []).map(String).indexOf(String(s.id_sub_concepts)) !== -1) {
                    names.push(s.code);
                }
            });
        });
        return names.join(', ') || '—';
    }

    function renderContents() {
        $('cvContentTitle').textContent = 'เนื้อหาการเรียน (' + data.contents.length + ')';
        var body = $('cvContents');
        if (!data.contents.length) {
            emptyRow(body, 5, 'ยังไม่มีเนื้อหาการเรียน');
            return;
        }
        body.textContent = '';
        var manage = canManageContent();
        data.contents.forEach(function (c) {
            var tr = el('tr');
            var t = el('td');
            t.appendChild(el('b', 'block', c.title));
            if (c.description) {
                t.appendChild(el('small', 'muted', c.description));
            }
            tr.appendChild(t);
            var ty = el('td');
            ty.appendChild(el('span', 'qb-pill', contentTypes[c.content_type] || c.content_type));
            tr.appendChild(ty);
            cell(tr, conceptNames(c));
            var st = el('td');
            st.appendChild(badge(c.status === 'published' ? 'published' : (c.status === 'draft' ? 'draft' : 'archived'), contentStatus[c.status] || c.status));
            tr.appendChild(st);
            var act = el('td', 'qb-actions');
            act.appendChild(actButton('eye', 'ดูเนื้อหา', c.title, { content: c.id_learning_contents }));
            if (manage) {
                var next = c.status === 'published' ? 'archived' : 'published';
                act.appendChild(actButton('pencil', 'แก้ไข', c.title, { editContent: c.id_learning_contents }));
                act.appendChild(actButton(next === 'published' ? 'check' : 'archive', next === 'published' ? 'เผยแพร่' : 'เก็บถาวร', c.title, { toggle: c.id_learning_contents, next: next }));
                act.appendChild(actButton('trash', 'ลบ', c.title, { deleteContent: c.id_learning_contents }, true));
            }
            tr.appendChild(act);
            body.appendChild(tr);
        });
        labelCells(body);
    }

    function actButton(icon, title, name, data, danger) {
        var b = el('button', 'qb-act' + (danger ? ' qb-act--danger' : ''));
        b.type = 'button';
        b.title = title;
        b.setAttribute('aria-label', title + ' ' + name);
        Object.keys(data).forEach(function (k) { b.dataset[k] = data[k]; });
        b.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + actIcons[icon] + '</svg>';
        return b;
    }

    function renderBank() {
        var sel = $('cvBankChapter');
        if (sel.options.length === 1) {
            data.chapters.forEach(function (c) { sel.appendChild(option(c.id_chapters, Api.chapterLabel(c))); });
        }
        $('cvBankAll').href = Api.url('/questions?course=' + encodeURIComponent(data.offering.courses_id));
        var chMap = {};
        data.chapters.forEach(function (c) { chMap[c.id_chapters] = c; });
        var list = data.questions.filter(function (q) { return !sel.value || String(q.chapters_id) === sel.value; });
        var body = $('cvBank');
        if (!list.length) {
            emptyRow(body, 5, isOutsider() ? 'ข้อสอบในคลังแสดงเฉพาะผู้สอนรายวิชานี้' : data.questions.length ? 'ไม่มีข้อสอบในบทนี้' : 'ยังไม่มีข้อสอบของวิชานี้');
        } else {
            body.textContent = '';
            list.forEach(function (q) {
                var tr = el('tr');
                var c = el('td');
                var a = el('a', 'ed-code', code(q.id_questions));
                a.href = Api.url('/questions?view=' + encodeURIComponent(q.id_questions));
                a.setAttribute('aria-label', 'ดูข้อสอบ ' + code(q.id_questions));
                c.appendChild(a);
                tr.appendChild(c);
                cell(tr, q.text, 'ed-qtext');
                var ch = chMap[q.chapters_id];
                cell(tr, ch ? 'บทที่ ' + ch.chapters_no : 'ไม่ระบุบท', 'nowrap');
                cell(tr, bloom[Api.bloomKey(q.bloom_levels_code)] || q.bloom_levels_code, 'nowrap');
                var st = el('td');
                st.appendChild(badge(q.status, qStatus[q.status] || q.status));
                tr.appendChild(st);
                body.appendChild(tr);
            });
        }
        labelCells(body);
        $('cvBankCount').textContent = 'แสดง ' + list.length + ' จาก ' + data.questions.length + ' ข้อ · กดรหัสเพื่อดูข้อสอบ';
    }

    if ($('cvBankChapter')) {
        $('cvBankChapter').addEventListener('change', renderBank);
    }

    function renderExams() {
        var o = data.offering;
        $('cvExamSub').textContent = 'ภาค ' + o.term_no + '/' + o.academic_year + ' · ' + data.exams.length + ' ชุดสอบ';
        if ($('cvBankNew')) {
            $('cvBankNew').href = Api.url('/questions/create?course=' + encodeURIComponent(o.courses_id));
            $('cvBankNew').hidden = isOutsider();
        }
        $('cvExamNew').href = Api.url('/exams/create?offering=' + encodeURIComponent(o.id_course_offerings));
        $('cvExamNew').hidden = o.status !== 'open' || isOutsider();
        var body = $('cvExams');
        if (!data.exams.length) {
            emptyRow(body, 6, isOutsider() ? 'ชุดสอบแสดงเฉพาะผู้สอนรายวิชานี้' : 'ยังไม่มีชุดสอบของวิชานี้');
            return;
        }
        body.textContent = '';
        var now = new Date();
        data.exams.forEach(function (e) {
            var open = parseSql(e.open_at);
            var close = parseSql(e.close_at);
            var status = e.status !== 'published' ? e.status : open && close && now >= open && now <= close ? 'live' : close && now > close ? 'ended' : e.status;
            var tr = el('tr');
            var t = el('td');
            t.appendChild(el('b', 'block', e.title));
            t.appendChild(el('small', 'muted', e.total_questions + ' ข้อ · ' + Number(e.total_score) + ' คะแนน · ' + e.duration_min + ' นาที'));
            tr.appendChild(t);
            cell(tr, open && close ? shortDate(open) + ' – ' + shortDate(close) : 'ยังไม่ตั้งเวลา', 'nowrap');
            var st = el('td');
            st.appendChild(badge(status, examStatus[status] || status));
            tr.appendChild(st);
            var sm = e.summary;
            cell(tr, sm ? sm.submitted_count + '/' + sm.eligible_count : '—', 'center');
            cell(tr, sm && sm.mean_score !== null ? Number(sm.mean_score).toFixed(1) : '—', 'center');
            var act = el('td', 'center');
            var hasResults = e.status === 'closed' || e.status === 'archived' || (sm && Number(sm.submitted_count) > 0);
            var a = el('a', 'btn btn--' + (status === 'live' ? 'primary' : 'secondary') + ' btn--sm', status === 'live' ? 'คุมสอบ' : hasResults ? 'ดูผลสอบ' : 'ดูรายละเอียด');
            a.href = Api.url(status === 'live' ? '/exams?proctor=' + encodeURIComponent(e.id_exams) : hasResults ? '/exams?report=' + encodeURIComponent(e.id_exams) : '/exams?exam=' + encodeURIComponent(e.id_exams));
            a.setAttribute('aria-label', a.textContent + ' ' + e.title);
            act.appendChild(a);
            tr.appendChild(act);
            body.appendChild(tr);
        });
        labelCells(body);
    }

    // ---------- แท็บ ----------
    var tabs = Array.prototype.slice.call(document.querySelectorAll('[data-tab]'));

    function selectTab(key, focus) {
        if (teacherView && key === 'staff') {
            key = 'sections';
        }
        var target = tabs.filter(function (t) { return t.dataset.tab === key; })[0] || tabs[0];
        var prev = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0];
        var changed = !!prev && prev !== target;
        tabs.forEach(function (t) {
            var on = t === target;
            t.setAttribute('aria-selected', String(on));
            t.tabIndex = on ? 0 : -1;
            $('cvPanel-' + t.dataset.tab).hidden = !on;
        });
        if (changed && smooth) {
            var panel = $('cvPanel-' + target.dataset.tab);
            panel.classList.remove('cv-enter-next', 'cv-enter-prev');
            void panel.offsetWidth;
            panel.classList.add(tabs.indexOf(target) > tabs.indexOf(prev) ? 'cv-enter-next' : 'cv-enter-prev');
        }
        moveInk(target, changed);
        if (focus) {
            target.focus({ preventScroll: true });
        }
        updateTabNavs();
        revealTab(target);
        if (window.location.hash.replace('#', '') !== target.dataset.tab) {
            window.history.replaceState(null, '', window.location.pathname + window.location.search + (target.dataset.tab === 'overview' ? '' : '#' + target.dataset.tab));
        }
    }

    tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { selectTab(t.dataset.tab, false); });
        t.addEventListener('keydown', function (e) {
            var next = null;
            if (e.key === 'ArrowRight') {
                next = tabs[(i + 1) % tabs.length];
            } else if (e.key === 'ArrowLeft') {
                next = tabs[(i - 1 + tabs.length) % tabs.length];
            } else if (e.key === 'Home') {
                next = tabs[0];
            } else if (e.key === 'End') {
                next = tabs[tabs.length - 1];
            }
            if (next) {
                e.preventDefault();
                selectTab(next.dataset.tab, true);
            }
        });
    });

    // ---------- เลื่อนแถบแท็บ ----------
    var tabList = $('cvTabs');
    var tabNavs = Array.prototype.slice.call(document.querySelectorAll('#cvTabbar [data-scroll]'));
    var smooth = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    function revealTab(tab) {
        if (!tabList) {
            return;
        }
        var box = tabList.getBoundingClientRect();
        var rect = tab.getBoundingClientRect();
        var left = rect.left - box.left + tabList.scrollLeft;
        var right = left + rect.width;
        var pad = 48;
        if (left - pad < tabList.scrollLeft) {
            tabList.scrollTo({ left: Math.max(0, left - pad), behavior: smooth ? 'smooth' : 'auto' });
        } else if (right + pad > tabList.scrollLeft + tabList.clientWidth) {
            tabList.scrollTo({ left: right + pad - tabList.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
        }
    }

    function updateTabNavs() {
        if (!tabList) {
            return;
        }
        var max = tabList.scrollWidth - tabList.clientWidth;
        var atStart = tabList.scrollLeft <= 1;
        var atEnd = tabList.scrollLeft >= max - 1;
        tabNavs.forEach(function (b) {
            b.hidden = max <= 1 || (b.dataset.scroll === '-1' ? atStart : atEnd);
        });
        tabList.classList.toggle('is-fade-start', max > 1 && !atStart);
        tabList.classList.toggle('is-fade-end', max > 1 && !atEnd);
    }

    var ink = null;

    function moveInk(tab, animate) {
        if (!ink || !tab) {
            return;
        }
        if (!animate || !smooth) {
            ink.classList.add('is-instant');
        }
        ink.style.width = tab.offsetWidth + 'px';
        ink.style.transform = 'translateX(' + tab.offsetLeft + 'px)';
        ink.classList.add('is-ready');
        if (ink.classList.contains('is-instant')) {
            void ink.offsetWidth;
            ink.classList.remove('is-instant');
        }
    }

    function currentTab() {
        return tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0];
    }

    if (tabList) {
        ink = el('span', 'cv-tabs__ink');
        ink.setAttribute('aria-hidden', 'true');
        tabList.insertBefore(ink, tabList.firstChild);
        window.addEventListener('resize', function () { moveInk(currentTab(), false); });
        window.addEventListener('load', function () { moveInk(currentTab(), false); });
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(function () { moveInk(currentTab(), false); });
        }
        document.addEventListener('animationend', function (e) {
            if (e.target.classList && e.target.getAttribute('role') === 'tabpanel') {
                e.target.classList.remove('cv-enter-next', 'cv-enter-prev');
            }
        });
        tabNavs.forEach(function (b) {
            b.addEventListener('click', function () {
                tabList.scrollBy({ left: Number(b.dataset.scroll) * tabList.clientWidth * 0.7, behavior: smooth ? 'smooth' : 'auto' });
            });
        });
        tabList.addEventListener('scroll', updateTabNavs, { passive: true });
        window.addEventListener('resize', updateTabNavs);
        updateTabNavs();
    }

    // ---------- ดูเนื้อหา ----------
    var modal = $('cvContentModal');
    var lastTrigger = null;

    function closeModal() {
        modal.classList.remove('is-open');
        document.body.classList.remove('modal-open');
        if (lastTrigger) {
            lastTrigger.focus();
        }
    }

    $('cvContents').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-content]');
        if (!btn) {
            return;
        }
        var c = data.contents.filter(function (x) { return String(x.id_learning_contents) === btn.dataset.content; })[0];
        if (!c) {
            return;
        }
        lastTrigger = btn;
        $('cvContentModalTitle').textContent = c.title;
        $('cvContentModalSub').textContent = (contentTypes[c.content_type] || c.content_type) + ' · ' + (contentStatus[c.status] || c.status) + ' · หัวข้อ ' + conceptNames(c);
        var body = $('cvContentModalBody');
        body.textContent = '';
        if (c.description) {
            body.appendChild(el('p', 'muted', c.description));
        }
        if (c.content_body) {
            body.appendChild(el('p', 'cv-content-body', c.content_body));
        }
        if (c.source_url && /^(https?:\/\/|\/uploads\/)/i.test(c.source_url)) {
            var local = c.source_url.charAt(0) === '/';
            var a = el('a', 'btn btn--secondary', local ? 'เปิดไฟล์' : 'เปิดลิงก์เนื้อหา');
            a.href = local ? Api.url(c.source_url) : c.source_url;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            body.appendChild(a);
        }
        if (!c.description && !c.content_body && !c.source_url) {
            body.appendChild(el('p', 'muted', 'ยังไม่มีรายละเอียดเนื้อหา'));
        }
        modal.classList.add('is-open');
        document.body.classList.add('modal-open');
        modal.querySelector('.modal__close').focus();
    });

    modal.addEventListener('click', function (e) {
        if (e.target === modal || e.target.closest('[data-modal-close]')) {
            closeModal();
        }
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && modal.classList.contains('is-open')) {
            closeModal();
        }
    });

    // ---------- เพิ่มเนื้อหา ----------
    var cForm = $('cvCForm');

    function reloadContents() {
        return Api.get('/courses/' + encodeURIComponent(data.offering.courses_id) + '/learning-contents').then(function (r) {
            data.contents = r.ok ? r.data.learning_contents || [] : data.contents;
            renderContents();
        });
    }

    $('cvContents').addEventListener('click', function (e) {
        var tg = e.target.closest('[data-toggle]');
        if (!tg) {
            return;
        }
        tg.disabled = true;
        Api.post('/learning-contents/' + encodeURIComponent(tg.dataset.toggle), { status: tg.dataset.next }).then(function (res) {
            if (!res.ok) {
                tg.disabled = false;
                setAlert($('cvError'), res.error.message);
                return;
            }
            setAlert($('cvError'), '');
            reloadContents();
        });
    });

    if (cForm) {
        var cType = function () {
            return cForm.querySelector('input[name="cType"]:checked').value;
        };
        var subParent = {};
        var urlLabels = { file: 'ลิงก์ไฟล์ (เช่น Google Drive)', video: 'ลิงก์วิดีโอ', link: 'ลิงก์', mixed: 'ลิงก์ประกอบ (ไม่บังคับ)' };
        var isUpload = function (url) {
            return /^\/uploads\//.test(url || '');
        };

        var fillSubs = function () {
            var sel = $('cSub');
            if (sel.options.length > 1) {
                return;
            }
            data.concepts.forEach(function (m) {
                var og = document.createElement('optgroup');
                og.label = m.code + ' ' + m.name;
                m.subs.forEach(function (s) {
                    subParent[s.id_sub_concepts] = m;
                    og.appendChild(option(s.id_sub_concepts, s.code + ' ' + s.name));
                });
                if (m.subs.length) {
                    sel.appendChild(og);
                }
            });
        };

        var reviewRow = function (dl, k, v, warn) {
            dl.appendChild(el('dt', '', k));
            dl.appendChild(el('dd', warn ? 'is-warn' : '', v));
        };

        var updateForm = function () {
            var t = cType();
            $('cBodyField').hidden = t !== 'text' && t !== 'mixed';
            $('cUrlField').hidden = t === 'text';
            $('cFileWrap').hidden = t === 'text' || t === 'link';
            $('cUrlLabel').textContent = $('cFileWrap').hidden ? (urlLabels[t] || 'ลิงก์') : 'หรือใส่' + (urlLabels[t] || 'ลิงก์');
            var m = subParent[$('cSub').value];
            $('cMain').textContent = m ? m.code + ' ' + m.name : '—';
            var dl = $('cReview');
            dl.textContent = '';
            var title = $('cTitle').value.trim();
            reviewRow(dl, 'ชื่อเนื้อหา', title || 'ยังไม่ได้ตั้งชื่อ', !title);
            reviewRow(dl, 'ประเภท', contentTypes[t]);
            reviewRow(dl, 'หัวข้อ', m ? m.code + ' › ' + $('cSub').options[$('cSub').selectedIndex].text : 'ไม่ระบุ');
            reviewRow(dl, 'นิสิตเห็นเมื่อ', 'กด "เผยแพร่ให้นิสิต" = เห็นทันที · "บันทึกร่าง" = ยังไม่เห็น');
        };

        var editing = null;

        var openForm = function (c) {
            editing = c || null;
            cForm.reset();
            $('cFileNow').hidden = true;
            showPicked();
            setAlert($('cvCError'), '');
            fillSubs();
            $('cvCFormTitle').textContent = c ? 'แก้ไขเนื้อหา: ' + c.title : 'เพิ่มเนื้อหาการเรียน';
            if (c) {
                $('cTitle').value = c.title || '';
                var radio = cForm.querySelector('input[name="cType"][value="' + c.content_type + '"]');
                if (radio) {
                    radio.checked = true;
                }
                $('cBody').value = c.content_body || '';
                $('cUrl').value = c.source_url || '';
                $('cFileNow').textContent = isUpload(c.source_url) ? 'ไฟล์ปัจจุบัน: ' + c.source_url.split('/').pop() + ' · เลือกไฟล์ใหม่เพื่อแทนที่' : '';
                $('cFileNow').hidden = !isUpload(c.source_url);
                $('cDesc').value = c.description || '';
                $('cSub').value = (c.sub_concept_ids || []).length ? String(c.sub_concept_ids[0]) : '';
            }
            updateForm();
            cForm.hidden = false;
            cForm.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
            $('cTitle').focus({ preventScroll: true });
        };

        $('cvCNew').addEventListener('click', function () {
            openForm(null);
        });
        $('cCancel').addEventListener('click', function () {
            cForm.hidden = true;
            editing = null;
            $('cvCNew').focus();
        });

        $('cvContents').addEventListener('click', function (e) {
            var ed = e.target.closest('[data-edit-content]');
            var del = e.target.closest('[data-delete-content]');
            var id = ed ? ed.dataset.editContent : del ? del.dataset.deleteContent : null;
            var c = id ? data.contents.filter(function (x) { return String(x.id_learning_contents) === id; })[0] : null;
            if (!c) {
                return;
            }
            if (ed) {
                openForm(c);
                return;
            }
            UI.confirm({
                title: 'ลบเนื้อหานี้?',
                text: '"' + c.title + '" จะถูกลบออกจากรายวิชา และกู้คืนไม่ได้',
                ok: 'ลบเนื้อหา',
                danger: true
            }).then(function (yes) {
                if (!yes) {
                    return;
                }
                del.disabled = true;
                Api.remove('/learning-contents/' + encodeURIComponent(c.id_learning_contents)).then(function (res) {
                    if (!res.ok) {
                        del.disabled = false;
                        setAlert($('cvError'), res.error.message);
                        return;
                    }
                    setAlert($('cvError'), '');
                    if (editing && String(editing.id_learning_contents) === id) {
                        cForm.hidden = true;
                        editing = null;
                    }
                    reloadContents();
                });
            });
        });
        // ---------- เลือกไฟล์ ----------
        var fileIn = $('cFile');
        var drop = $('cDrop');

        function fileSize(n) {
            return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
        }

        function showPicked() {
            var f = fileIn.files[0];
            $('cPicked').hidden = !f;
            drop.hidden = !!f;
            if (!f) {
                return;
            }
            var ext = (f.name.split('.').pop() || '').toUpperCase().slice(0, 4);
            $('cPickedExt').textContent = ext;
            $('cPickedName').textContent = f.name;
            var big = f.size > 50 * 1024 * 1024;
            $('cPickedMeta').textContent = fileSize(f.size) + (big ? ' · ใหญ่เกิน 50 MB เลือกไฟล์อื่น' : $('cFileNow').hidden ? ' · อัปโหลดเมื่อกดบันทึก' : ' · จะแทนที่ไฟล์เดิมเมื่อกดบันทึก');
            $('cPicked').classList.toggle('is-bad', big);
        }

        fileIn.addEventListener('change', showPicked);
        $('cPickedChange').addEventListener('click', function () { fileIn.click(); });
        $('cPickedClear').addEventListener('click', function () {
            fileIn.value = '';
            showPicked();
            fileIn.focus();
        });
        ['dragenter', 'dragover'].forEach(function (ev) {
            drop.addEventListener(ev, function (e) {
                e.preventDefault();
                drop.classList.add('is-over');
            });
        });
        ['dragleave', 'drop'].forEach(function (ev) {
            drop.addEventListener(ev, function () { drop.classList.remove('is-over'); });
        });
        drop.addEventListener('drop', function (e) {
            e.preventDefault();
            if (e.dataTransfer && e.dataTransfer.files.length) {
                fileIn.files = e.dataTransfer.files;
                showPicked();
                updateForm();
            }
        });

        cForm.addEventListener('input', updateForm);
        cForm.addEventListener('change', updateForm);

        cForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var status = e.submitter && e.submitter.dataset.status ? e.submitter.dataset.status : 'draft';
            var t = cType();
            var title = $('cTitle').value.trim();
            var url = $('cUrl').value.trim();
            ['cTitle', 'cUrl'].forEach(function (id) {
                $(id + 'Error').hidden = true;
                $(id).setAttribute('aria-invalid', 'false');
            });
            var bad = null;
            if (!title) {
                $('cTitleError').textContent = 'กรุณาตั้งชื่อเนื้อหา';
                $('cTitleError').hidden = false;
                $('cTitle').setAttribute('aria-invalid', 'true');
                bad = bad || $('cTitle');
            }
            var file = $('cFileWrap').hidden ? null : $('cFile').files[0] || null;
            var urlOk = /^https?:\/\/\S+$/i.test(url) || (t !== 'link' && isUpload(url));
            if (file && file.size > 50 * 1024 * 1024) {
                $('cUrlError').textContent = 'ไฟล์ใหญ่เกิน 50 MB';
                $('cUrlError').hidden = false;
                bad = bad || $('cFile');
            } else if (!file && (url ? !urlOk : (t === 'file' || t === 'video' || t === 'link'))) {
                $('cUrlError').textContent = t === 'link' ? 'กรุณาใส่ลิงก์ที่ขึ้นต้นด้วย http:// หรือ https://' : 'กรุณาเลือกไฟล์ หรือใส่ลิงก์ที่ขึ้นต้นด้วย http:// หรือ https://';
                $('cUrlError').hidden = false;
                $('cUrl').setAttribute('aria-invalid', 'true');
                bad = bad || $('cUrl');
            }
            if (bad) {
                bad.focus();
                return;
            }
            var sub = $('cSub').value;
            var main = subParent[sub];
            var buttons = cForm.querySelectorAll('button[type="submit"]');
            buttons.forEach(function (b) { b.disabled = true; });
            var path = editing
                ? '/learning-contents/' + encodeURIComponent(editing.id_learning_contents)
                : '/courses/' + encodeURIComponent(data.offering.courses_id) + '/learning-contents';
            Api.post(path, {
                title: title,
                content_type: t,
                content_body: $('cBodyField').hidden ? null : $('cBody').value,
                source_url: $('cUrlField').hidden || !url ? null : url,
                description: $('cDesc').value.trim(),
                status: status,
                main_concept_ids: main ? [Number(main.id_main_concepts)] : [],
                sub_concept_ids: sub ? [Number(sub)] : []
            }).then(function (res) {
                if (!res.ok || !file) {
                    return res;
                }
                var id = res.data.learning_content.id_learning_contents;
                var fd = new FormData();
                fd.append('file', file);
                return Api.upload('/learning-contents/' + encodeURIComponent(id) + '/upload', fd).then(function (up) {
                    if (!up.ok) {
                        return { ok: false, error: { message: 'บันทึกเนื้อหาแล้ว แต่อัปโหลดไฟล์ไม่สำเร็จ: ' + up.error.message }, saved: res.data.learning_content };
                    }
                    return Api.post('/learning-contents/' + encodeURIComponent(id), { source_url: up.data.file_url });
                });
            }).then(function (res) {
                buttons.forEach(function (b) { b.disabled = false; });
                if (!res.ok) {
                    setAlert($('cvCError'), res.error.message);
                    if (res.saved) {
                        editing = res.saved;
                        reloadContents();
                    }
                    return;
                }
                cForm.hidden = true;
                editing = null;
                reloadContents();
            });
        });
    }

    // ---------- เพิ่มหัวข้อหลักและหัวข้อรอง ----------
    var tForm = $('cvTopicForm');
    var tParent = null;

    function canAddTopic() {
        var btn = $('cvTopicNew');
        if (!btn) {
            return false;
        }
        return btn.dataset.scope === 'all' || teachesCourse();
    }

    function isOutsider() {
        return !Api.can('course.manage') && !teachesCourse();
    }

    function leadsCourse() {
        var me = $('courseView').dataset.user;
        return (data.sections || []).some(function (s) {
            return (s.staff || []).some(function (p) { return String(p.user_id) === me && p.staff_role === 'coordinator'; });
        });
    }

    function teachesCourse() {
        var me = $('courseView').dataset.user;
        return (data.sections || []).some(function (s) {
            return (s.staff || []).some(function (p) { return String(p.user_id) === me; });
        });
    }

    function canManageContent() {
        var btn = $('cvCNew');
        return !!btn && (btn.dataset.scope === 'all' || teachesCourse());
    }

    function topicFieldError(input, box, text) {
        box.textContent = text || '';
        box.hidden = !text;
        if (text) {
            input.setAttribute('aria-invalid', 'true');
        } else {
            input.removeAttribute('aria-invalid');
        }
    }

    function openTopicForm(main) {
        tParent = main || null;
        $('cvTopicFormTitle').textContent = main ? 'เพิ่มหัวข้อรองใต้ ' + main.code + ' ' + main.name : 'เพิ่มหัวข้อหลัก';
        $('tCode').value = main ? main.code + '.' + (main.subs.length + 1) : 'M' + (data.concepts.length + 1);
        $('tName').value = '';
        $('tDesc').value = '';
        topicFieldError($('tCode'), $('tCodeError'), '');
        topicFieldError($('tName'), $('tNameError'), '');
        setAlert($('cvTopicError'), '');
        tForm.hidden = false;
        tForm.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
        $('tName').focus({ preventScroll: true });
    }

    function refreshTopics() {
        return loadConcepts(encodeURIComponent(data.offering.courses_id)).then(function (list) {
            data.concepts = list;
            var subs = list.reduce(function (n, m) { return n + m.subs.length; }, 0);
            $('cvStatTopics').textContent = list.length;
            $('cvStatTopicsLabel').textContent = 'หัวข้อหลัก · ' + subs + ' หัวข้อรอง';
            var sel = $('cSub');
            if (sel) {
                while (sel.children.length > 1) {
                    sel.removeChild(sel.lastChild);
                }
            }
            renderTopics();
        });
    }

    if (tForm) {
        $('cvTopicNew').addEventListener('click', function () { openTopicForm(null); });
        $('cvTopicCancel').addEventListener('click', function () {
            tForm.hidden = true;
            $('cvTopicNew').focus();
        });
        $('cvConcepts').addEventListener('click', function (e) {
            var btn = e.target.closest('[data-add-sub]');
            if (!btn) {
                return;
            }
            var main = data.concepts.filter(function (m) { return String(m.id_main_concepts) === btn.dataset.addSub; })[0];
            if (main) {
                openTopicForm(main);
            }
        });
        tForm.addEventListener('submit', function (e) {
            e.preventDefault();
            var code = $('tCode').value.trim();
            var name = $('tName').value.trim();
            topicFieldError($('tCode'), $('tCodeError'), code ? '' : 'กรุณาใส่รหัสหัวข้อ');
            topicFieldError($('tName'), $('tNameError'), name ? '' : 'กรุณาใส่ชื่อหัวข้อ');
            setAlert($('cvTopicError'), '');
            if (!code || !name) {
                (code ? $('tName') : $('tCode')).focus();
                return;
            }
            var url = tParent
                ? '/main-concepts/' + encodeURIComponent(tParent.id_main_concepts) + '/sub-concepts'
                : '/courses/' + encodeURIComponent(data.offering.courses_id) + '/main-concepts';
            var save = $('cvTopicSave');
            save.disabled = true;
            Api.post(url, { code: code, name: name, description: $('tDesc').value.trim() }).then(function (res) {
                save.disabled = false;
                if (!res.ok) {
                    var errCode = (res.error && res.error.code) || '';
                    var msg = (res.error && res.error.message) || 'บันทึกหัวข้อไม่สำเร็จ';
                    if (res.status === 403) {
                        setAlert($('cvTopicError'), 'ระบบยังไม่เปิดสิทธิ์ให้อาจารย์บันทึกหัวข้อ กรุณาแจ้งผู้ดูแลระบบ');
                    } else if (/CODE$/.test(errCode)) {
                        topicFieldError($('tCode'), $('tCodeError'), 'รหัสนี้ถูกใช้แล้วในรายวิชานี้');
                        $('tCode').focus();
                    } else if (/NAME$/.test(errCode)) {
                        topicFieldError($('tName'), $('tNameError'), 'ชื่อนี้ซ้ำกับหัวข้อที่มีอยู่แล้ว');
                        $('tName').focus();
                    } else {
                        setAlert($('cvTopicError'), msg);
                    }
                    return;
                }
                var label = tParent ? 'เพิ่มหัวข้อรองแล้ว' : 'เพิ่มหัวข้อหลักแล้ว';
                if (tParent) {
                    collapsedTopics[String(tParent.id_main_concepts)] = false;
                }
                tForm.hidden = true;
                refreshTopics().then(function () {
                    if (window.UI && UI.toast) {
                        UI.toast(label);
                    }
                    $('cvTopicNew').focus();
                });
            });
        });
    }

    // ---------- เริ่มต้น ----------
    Api.loadQuestionCodes().then(load);
})();
