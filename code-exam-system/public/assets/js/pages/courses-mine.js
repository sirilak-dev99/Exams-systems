(function () {
    'use strict';

    var root = document.getElementById('myCourses');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var userId = root.dataset.user;
    var scopeAll = root.dataset.scope === 'all';
    var statusLabels = { open: 'เปิดสอน', completed: 'สิ้นสุดภาค', closed: 'ปิดแล้ว', archived: 'จัดเก็บแล้ว' };
    var statusClass = { open: 'published', completed: 'live', closed: 'archived' };
    var roleLabels = { coordinator: 'ผู้ประสานงานรายวิชา', teacher: 'ผู้สอน', assistant: 'ผู้ช่วยสอน' };
    var icons = {
        eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M22 20a7 7 0 0 0-4-6.3"/>',
        gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
        more: '<circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/>'
    };
    var PAGE_SIZE = 10;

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

    function svg(name) {
        var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        s.setAttribute('width', '20');
        s.setAttribute('height', '20');
        s.setAttribute('viewBox', '0 0 24 24');
        s.setAttribute('fill', 'none');
        s.setAttribute('stroke', 'currentColor');
        s.setAttribute('stroke-width', '2');
        s.setAttribute('stroke-linecap', 'round');
        s.setAttribute('stroke-linejoin', 'round');
        s.setAttribute('aria-hidden', 'true');
        s.innerHTML = icons[name];
        return s;
    }

    function emptyRow(text, kind) {
        var body = $('cmRows');
        body.textContent = '';
        var li = el('li', 'home-card home-card--none');
        var box = el('div', 'home-card__text');
        box.appendChild(el('b', 'home-card__title', text));
        if (kind === 'error') {
            li.classList.add('is-error');
        }
        li.appendChild(box);
        body.appendChild(li);
    }

    // ---------- สถานะ ----------
    var rows = [];
    var page = 1;
    var showProgram = Api.can('program.manage');
    var filters = { program: $('cmProgram'), year: $('cmYear'), term: $('cmTerm'), section: $('cmSection') };

    // ---------- โหลดข้อมูล ----------
    Promise.all([
        Api.get('/course-offerings'),
        showProgram ? Api.get('/programs') : Promise.resolve({ ok: false }),
        scopeAll ? Promise.resolve({ ok: false }) : Api.get('/me/teaching-sections')
    ]).then(function (r) {
        if (!r[0].ok) {
            emptyRow(r[0].error.message, 'error');
            return;
        }
        var programs = r[1].ok ? r[1].data.programs || [] : [];
        var offerings = r[0].data.course_offerings || [];
        var mineSec = r[2].ok ? {} : null;
        if (mineSec) {
            var mineOff = {};
            (r[2].data.sections || []).forEach(function (s) {
                mineSec[s.id_sections] = true;
                mineOff[s.id_course_offerings] = true;
            });
            offerings = offerings.filter(function (o) { return mineOff[o.id_course_offerings]; });
        }
        var versionProgram = {};
        return Promise.all(programs.map(function (p) {
            return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (v) {
                (v.ok ? v.data.versions || [] : []).forEach(function (ver) { versionProgram[ver.id_program_versions] = p; });
            });
        })).then(function () {
            return Promise.all(offerings.map(function (o) {
                return Api.get('/course-offerings/' + encodeURIComponent(o.id_course_offerings) + '/sections').then(function (s) {
                    var sections = s.ok ? s.data.sections || [] : [];
                    return Promise.all(sections.map(function (sec) {
                        return Promise.all([
                            Api.get('/sections/' + encodeURIComponent(sec.id_sections) + '/staff'),
                            Api.get('/sections/' + encodeURIComponent(sec.id_sections) + '/members')
                        ]).then(function (x) {
                            sec.staff = x[0].ok ? x[0].data.staff || [] : [];
                            sec.members = (x[1].ok ? x[1].data.members || [] : []).filter(function (m) { return m.enrollment_status === 'enrolled' && !m.dropped_at; });
                            return sec;
                        });
                    })).then(function (secs) {
                        var mine = scopeAll ? secs : secs.filter(function (sec) {
                            return mineSec ? mineSec[sec.id_sections] : sec.staff.some(function (st) { return String(st.user_id) === userId; });
                        });
                        if (!mine.length && !scopeAll) {
                            return null;
                        }
                        var own = mine.length ? mine[0].staff.filter(function (st) { return String(st.user_id) === userId; })[0] : null;
                        var program = versionProgram[o.program_versions_id];
                        return {
                            offering: o,
                            sections: mine,
                            program: program ? program.name : '',
                            programCode: program ? program.code : '',
                            students: mine.reduce(function (n, sec) { return n + sec.members.length; }, 0),
                            role: own ? own.staff_role : ''
                        };
                    });
                });
            }));
        }).then(function (list) {
            rows = list.filter(Boolean).sort(function (a, b) {
                var ka = a.offering.academic_year * 10 + a.offering.term_no;
                var kb = b.offering.academic_year * 10 + b.offering.term_no;
                return kb - ka || String(a.offering.course_code).localeCompare(String(b.offering.course_code));
            });
            fillFilters();
            renderKpis();
            render();
        });
    });

    // ---------- ตัวเลขบนแบนเนอร์ ----------
    function renderKpis() {
        var open = rows.filter(function (r) { return r.offering.status === 'open'; });
        $('cmKpiOpen').textContent = open.length + ' วิชา';
        var codes = {};
        rows.forEach(function (r) { codes[r.offering.courses_id] = true; });
        $('cmKpiCourses').textContent = Object.keys(codes).length + ' วิชา';
        $('cmKpiSections').textContent = open.reduce(function (n, r) { return n + r.sections.length; }, 0) + ' กลุ่ม';
        $('cmKpiStudents').textContent = open.reduce(function (n, r) { return n + r.students; }, 0) + ' คน';
    }

    // ---------- ตัวกรอง ----------
    function fillFilters() {
        var programs = {};
        var years = {};
        var terms = {};
        var sections = {};
        rows.forEach(function (r) {
            if (r.program) {
                programs[r.program] = true;
            }
            years[r.offering.academic_year] = true;
            terms[r.offering.term_no] = true;
            r.sections.forEach(function (s) { sections[s.section_no] = true; });
        });
        Object.keys(programs).sort().forEach(function (p) { filters.program.appendChild(option(p, p)); });
        Object.keys(years).sort().reverse().forEach(function (y) { filters.year.appendChild(option(y, y)); });
        Object.keys(terms).sort().forEach(function (t) { filters.term.appendChild(option(t, 'ภาค ' + t)); });
        Object.keys(sections).sort().forEach(function (s) { filters.section.appendChild(option(s, 'กลุ่ม ' + s)); });
        $('cmProgramWrap').hidden = !showProgram;
    }

    function matches(r) {
        var term = $('cmSearch').value.trim().toLowerCase();
        var o = r.offering;
        return (!filters.program.value || r.program === filters.program.value)
            && (!filters.year.value || String(o.academic_year) === filters.year.value)
            && (!filters.term.value || String(o.term_no) === filters.term.value)
            && (!filters.section.value || r.sections.some(function (s) { return s.section_no === filters.section.value; }))
            && (term === '' || (o.course_code + ' ' + o.course_name).toLowerCase().indexOf(term) !== -1);
    }

    Object.keys(filters).forEach(function (k) {
        filters[k].addEventListener('change', function () {
            page = 1;
            render();
        });
    });
    $('cmSearch').addEventListener('input', function () {
        page = 1;
        render();
    });
    $('cmReset').addEventListener('click', function () {
        Object.keys(filters).forEach(function (k) { filters[k].value = ''; });
        $('cmSearch').value = '';
        page = 1;
        render();
        $('cmSearch').focus();
    });

    // ---------- ตาราง ----------
    function actionLink(name, label, href) {
        var a = el('a', 'qb-act');
        a.href = href;
        a.setAttribute('aria-label', label);
        a.title = label.split(' ')[0];
        a.appendChild(svg(name));
        return a;
    }

    function actionButton(name, label, attrs) {
        var b = el('button', 'qb-act');
        b.type = 'button';
        b.setAttribute('aria-label', label);
        Object.keys(attrs).forEach(function (k) { b.setAttribute(k, attrs[k]); });
        b.appendChild(svg(name));
        return b;
    }

    function render() {
        var list = rows.filter(matches);
        $('cmTotal').textContent = rows.length + ' รายการ';
        var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        page = Math.min(page, pages);
        renderPager(pages);
        if (!list.length) {
            emptyRow(rows.length ? 'ไม่พบรายวิชาตามตัวกรอง' : (scopeAll ? 'ยังไม่มีรายวิชาที่เปิดสอน' : 'ยังไม่มีรายวิชาที่ท่านเป็นผู้สอน'));
            $('cmCount').textContent = '';
            return;
        }
        var start = (page - 1) * PAGE_SIZE;
        var shown = list.slice(start, start + PAGE_SIZE);
        var body = $('cmRows');
        body.textContent = '';
        shown.forEach(function (r) {
            var o = r.offering;
            var label = o.course_code + ' ' + o.course_name;
            var detailUrl = Api.url('/courses?offering=' + encodeURIComponent(o.id_course_offerings));
            var li = el('li', 'home-card cm-card' + (o.status === 'open' ? '' : ' is-past'));
            var icon = el('span', 'home-card__icon cm-card__code', o.course_code);
            icon.setAttribute('aria-hidden', 'true');
            li.appendChild(icon);
            var text = el('div', 'home-card__text');
            var chips = el('div', 'cm-card__chips');
            chips.appendChild(el('span', 'home-chip home-chip--' + (o.status === 'open' ? 'live' : 'soon'), statusLabels[o.status] || o.status));
            if (r.role) {
                chips.appendChild(el('span', 'home-chip cm-card__role', roleLabels[r.role] || r.role));
            }
            if (showProgram && r.program) {
                chips.appendChild(el('span', 'home-chip cm-card__role', r.programCode || r.program));
            }
            text.appendChild(chips);
            var title = el('a', 'home-card__title', label);
            title.href = detailUrl;
            text.appendChild(title);
            text.appendChild(el('span', 'home-card__sub', [
                'ภาค ' + o.term_no + '/' + o.academic_year,
                r.sections.length ? 'กลุ่ม ' + r.sections.map(function (x) { return x.section_no; }).join(', ') : '',
                'นิสิต ' + r.students + ' คน'
            ].filter(Boolean).join(' · ')));
            li.appendChild(text);

            var actions = el('div', 'cm-card__actions');
            var go = el('a', 'btn btn--primary btn--sm', 'เปิดรายวิชา');
            go.href = detailUrl;
            go.setAttribute('aria-label', 'เปิดรายวิชา ' + label);
            actions.appendChild(go);
            actions.appendChild(actionLink('users', 'รายชื่อนิสิต ' + label, Api.url('/courses?offering=' + encodeURIComponent(o.id_course_offerings) + '#students')));
            if (r.role) {
                actions.appendChild(actionLink('gear', 'จัดการเนื้อหารายวิชา ' + label, Api.url('/courses?edit=' + encodeURIComponent(o.id_course_offerings))));
            }
            actions.appendChild(actionButton('more', 'เมนูเพิ่มเติม ' + label, { 'data-more': o.id_course_offerings, 'aria-haspopup': 'menu', 'aria-expanded': 'false' }));
            li.appendChild(actions);
            body.appendChild(li);
        });
        $('cmCount').textContent = 'แสดง ' + (start + 1) + ' – ' + (start + shown.length) + ' จาก ' + list.length + ' รายการ';
    }

    function renderPager(pages) {
        var nav = $('cmPager');
        nav.textContent = '';
        function btn(label, target, opts) {
            var b = el('button', 'pager__btn' + (opts.current ? ' is-current' : ''), label);
            b.type = 'button';
            b.disabled = !!opts.disabled;
            b.setAttribute('aria-label', opts.aria);
            if (opts.current) {
                b.setAttribute('aria-current', 'page');
            }
            b.addEventListener('click', function () {
                page = target;
                render();
            });
            nav.appendChild(b);
        }
        btn('‹', page - 1, { disabled: page <= 1, aria: 'หน้าก่อนหน้า' });
        for (var i = 1; i <= pages; i++) {
            btn(String(i), i, { current: i === page, aria: 'หน้า ' + i });
        }
        btn('›', page + 1, { disabled: page >= pages, aria: 'หน้าถัดไป' });
    }

    function findRow(id) {
        return rows.filter(function (r) { return String(r.offering.id_course_offerings) === String(id); })[0];
    }

    // ---------- เมนูเพิ่มเติม ----------
    var menu = $('cmMenu');
    var menuTrigger = null;
    var menuRow = null;

    function exportStudents(r) {
        var o = r.offering;
        var lines = [['รหัสนิสิต', 'ชื่อ-สกุล', 'อีเมล', 'กลุ่มเรียน']];
        r.sections.forEach(function (s) {
            s.members.forEach(function (m) { lines.push([m.student_code || '', m.display_name, m.email || '', s.section_no]); });
        });
        var csv = lines.map(function (row) {
            return row.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(',');
        }).join('\r\n');
        var blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'students_' + o.course_code + '_' + o.term_no + '-' + o.academic_year + '.csv';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }

    menu.addEventListener('click', function (e) {
        var item = e.target.closest('[data-go="export"]');
        if (!item || !menuRow) {
            return;
        }
        e.preventDefault();
        exportStudents(menuRow);
        closeMenu(true);
    });

    function closeMenu(focusBack) {
        menu.hidden = true;
        if (menuTrigger) {
            menuTrigger.setAttribute('aria-expanded', 'false');
            if (focusBack) {
                menuTrigger.focus();
            }
        }
    }

    function openMenu(trigger, r) {
        menuTrigger = trigger;
        trigger.setAttribute('aria-expanded', 'true');
        var o = r.offering;
        menu.querySelector('[data-go="bank"]').href = Api.url('/questions?course=' + encodeURIComponent(o.courses_id));
        menu.querySelector('[data-go="exams"]').href = Api.url('/exams?course=' + encodeURIComponent(o.courses_id));
        menu.querySelector('[data-go="contents"]').href = Api.url('/courses?offering=' + encodeURIComponent(o.id_course_offerings) + '#contents');
        menuRow = r;
        var create = menu.querySelector('[data-go="create"]');
        create.href = Api.url('/exams/create?offering=' + encodeURIComponent(o.id_course_offerings));
        create.hidden = o.status !== 'open' || !Api.can('exam.manage');
        menu.hidden = false;
        var rect = trigger.getBoundingClientRect();
        var top = rect.bottom + window.scrollY + 6;
        if (rect.bottom + menu.offsetHeight + 12 > window.innerHeight) {
            top = rect.top + window.scrollY - menu.offsetHeight - 6;
        }
        menu.style.top = top + 'px';
        menu.style.left = Math.max(8, rect.right + window.scrollX - menu.offsetWidth) + 'px';
        menu.querySelector('a:not([hidden])').focus();
    }

    document.addEventListener('click', function (e) {
        if (!menu.hidden && !menu.contains(e.target) && !e.target.closest('[data-more]')) {
            closeMenu(false);
        }
    });

    menu.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
            return;
        }
        e.preventDefault();
        var items = Array.prototype.filter.call(menu.querySelectorAll('a'), function (a) { return !a.hidden; });
        var i = items.indexOf(document.activeElement);
        items[e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length].focus();
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !menu.hidden) {
            closeMenu(true);
        }
    });

    $('cmRows').addEventListener('click', function (e) {
        var more = e.target.closest('[data-more]');
        if (more) {
            var same = !menu.hidden && menuTrigger === more;
            closeMenu(false);
            if (!same) {
                openMenu(more, findRow(more.dataset.more));
            }
        }
    });
})();
