(function () {
    'use strict';

    if (!window.Api) {
        return;
    }

    // ---------- ข้อความ ----------
    var kindLabels   = { quiz: 'Quiz เก็บคะแนน', midterm: 'กลางภาค', final: 'ปลายภาค', pre_post: 'Pre/Post-test' };
    var statusLabels = { live: 'กำลังสอบ', ended: 'หมดเวลาสอบ', published: 'เผยแพร่', draft: 'ฉบับร่าง', closed: 'ปิดการสอบ', archived: 'เก็บถาวร' };
    var modeLabels   = { fixed: 'กำหนดข้อสอบเอง', blueprint: 'สุ่มตามสัดส่วน' };
    var showLabels   = { never: 'ไม่แสดงเฉลย', after_submit: 'หลังส่งข้อสอบ', after_close: 'หลังปิดการสอบ', after_announce: 'หลังประกาศผล' };
    var missingLabels = {
        NO_QUESTIONS: 'ยังไม่มีข้อสอบในชุด',
        NO_SECTIONS: 'ยังไม่ได้เลือกกลุ่มเรียน',
        NO_ELIGIBLE_STUDENTS: 'ยังไม่มีนิสิตที่มีสิทธิ์สอบ',
        INVALID_TIME_WINDOW: 'ช่วงเวลาสอบไม่ถูกต้อง',
        INVALID_DURATION: 'เวลาทำข้อสอบไม่ถูกต้อง',
        INVALID_MAX_ATTEMPTS: 'จำนวนครั้งที่สอบได้ไม่ถูกต้อง'
    };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var icons = {
        eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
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

    function parseDate(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(value || '');
        return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }

    function hm(d) {
        return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }

    function thaiDate(d) {
        return d.getDate() + ' ' + months[d.getMonth()] + ' ' + (d.getFullYear() + 543);
    }

    function sameDay(a, b) {
        return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    }

    function whenText(exam) {
        var open = parseDate(exam.open_at);
        var close = parseDate(exam.close_at);
        if (!open) {
            return 'ยังไม่ตั้งเวลา';
        }
        if (sameDay(open, new Date())) {
            return 'วันนี้ ' + hm(open) + (close && sameDay(open, close) ? '–' + hm(close) : '');
        }
        return thaiDate(open) + ' ' + hm(open);
    }

    function toLocalInput(value) {
        var d = parseDate(value);
        if (!d) {
            return '';
        }
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + 'T' + hm(d);
    }

    function toSqlDateTime(value) {
        return value ? value.replace('T', ' ') + ':00' : '';
    }

    function statusOf(exam) {
        if (exam.status === 'published') {
            var now = new Date();
            var open = parseDate(exam.open_at);
            var close = parseDate(exam.close_at);
            if (open && close && now >= open && now <= close) {
                return 'live';
            }
            if (close && now > close) {
                return 'ended';
            }
        }
        return exam.status;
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
            if (!menu.hidden) {
                closeMenu(true);
                return;
            }
            hideModal();
            return;
        }
        if (e.key === 'Tab' && openModalEl) {
            var items = Array.prototype.filter.call(
                openModalEl.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled])'),
                function (n) { return n.offsetParent !== null; }
            );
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

    // ---------- สถานะ ----------
    var exams     = [];
    var papers    = [];
    var parentOf  = {};
    var offerings = {};
    var sections  = {};
    var page      = 1;
    var rowsBox   = $('exRows');
    var filters   = { course: $('exCourse'), term: $('exTerm'), kind: $('exKind'), status: $('exStatus') };
    var search    = $('exSearch');

    function emptyRow(text, kind) {
        rowsBox.textContent = '';
        var tr = el('tr');
        var td = el('td');
        td.colSpan = 7;
        if (kind === 'error') {
            var alert = el('div', 'alert alert--danger');
            alert.setAttribute('role', 'alert');
            alert.appendChild(el('b', '', text));
            td.appendChild(alert);
        } else {
            var empty = el('div', 'empty');
            empty.appendChild(el('b', '', text));
            td.appendChild(empty);
        }
        tr.appendChild(td);
        rowsBox.appendChild(tr);
    }

    // ---------- สรุป ----------
    function renderStats() {
        var count = { all: exams.length, draft: 0, published: 0, closed: 0 };
        exams.forEach(function (e) {
            var s = statusOf(e) === 'live' ? 'published' : e.status;
            count[s] = (count[s] || 0) + 1;
        });
        document.querySelectorAll('[data-stat]').forEach(function (n) {
            n.textContent = (count[n.dataset.stat] || 0).toLocaleString('th-TH');
        });
    }

    // ---------- ตาราง ----------
    function matches(e) {
        var o = offerings[e.course_offerings_id] || {};
        var term = search.value.trim().toLowerCase();
        return (!filters.course.value || String(e.courses_id) === filters.course.value)
            && (!filters.term.value || String(o.academic_terms_id) === filters.term.value)
            && (!filters.kind.value || e.kind === filters.kind.value)
            && (!filters.status.value || statusOf(e) === filters.status.value)
            && (term === '' || String(e.title).toLowerCase().indexOf(term) !== -1);
    }

    function actionButton(name, label, attrs) {
        var b = el('button', 'qb-act');
        b.type = 'button';
        b.setAttribute('aria-label', label);
        Object.keys(attrs || {}).forEach(function (k) { b.setAttribute(k, attrs[k]); });
        b.appendChild(svg(name));
        return b;
    }

    function render() {
        var list = exams.filter(matches);
        var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        page = Math.min(page, pages);
        renderPager(pages);

        if (!list.length) {
            emptyRow(exams.length ? 'ไม่พบชุดสอบตามตัวกรอง' : 'ยังไม่มีชุดสอบ กด "สร้างชุดสอบ" เพื่อเริ่มต้น');
            $('exCount').textContent = '';
            return;
        }

        var start = (page - 1) * PAGE_SIZE;
        var shown = list.slice(start, start + PAGE_SIZE);
        rowsBox.textContent = '';
        shown.forEach(function (e) {
            var tr = el('tr');
            var status = statusOf(e);
            var o = offerings[e.course_offerings_id];

            tr.appendChild(el('td', 'exam-title', e.title)).classList.add('ex-title');

            var course = el('td', 'ex-course');
            course.appendChild(el('span', '', o ? o.course_code + ' ' + o.course_name : '—'));
            var secs = sections[e.id_exams];
            if (secs && secs.length) {
                course.appendChild(el('small', '', 'กลุ่ม ' + secs.map(function (s) { return s.section_no; }).join(', ')));
            }
            tr.appendChild(course);

            var kind = el('td');
            kind.appendChild(el('span', 'qb-pill ex-kind--' + e.kind, kindLabels[e.kind] || e.kind));
            tr.appendChild(kind);

            tr.appendChild(el('td', 'ex-when', whenText(e)));
            tr.appendChild(el('td', 'nowrap', e.duration_min + ' นาที'));

            var st = el('td');
            st.appendChild(el('span', 'badge ex-status--' + status, statusLabels[status] || status));
            tr.appendChild(st);

            var actions = el('td', 'qb-actions');
            var viewLink = el('a', 'qb-act');
            viewLink.href = Api.url('/exams?exam=' + encodeURIComponent(e.id_exams));
            viewLink.setAttribute('aria-label', 'ดูรายละเอียด ' + e.title);
            viewLink.title = 'ดูรายละเอียด';
            viewLink.appendChild(svg('eye'));
            actions.appendChild(viewLink);
            var edit = actionButton('pencil', 'แก้ไข ' + e.title, { 'data-edit': e.id_exams });
            edit.disabled = e.status === 'archived';
            edit.title = e.status === 'archived' ? 'ชุดสอบที่เก็บถาวรแล้วแก้ไขไม่ได้' : 'แก้ไข';
            actions.appendChild(edit);
            actions.appendChild(actionButton('more', 'ตัวเลือกเพิ่มเติมของ ' + e.title, { 'data-more': e.id_exams, 'aria-haspopup': 'menu', 'aria-expanded': 'false' }));
            tr.appendChild(actions);

            rowsBox.appendChild(tr);
        });
        $('exCount').textContent = 'แสดง ' + shown.length + ' จาก ' + list.length + ' รายการ';
        loadSections(shown);
    }

    function renderPager(pages) {
        var nav = $('exPager');
        nav.textContent = '';
        function btn(label, target, opts) {
            var b = el('button', 'pager__btn' + (opts.current ? ' is-current' : ''), label);
            b.type = 'button';
            b.disabled = !!opts.disabled;
            if (opts.current) {
                b.setAttribute('aria-current', 'page');
            }
            if (opts.aria) {
                b.setAttribute('aria-label', opts.aria);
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

    function fillFilters() {
        var courses = {};
        var terms = {};
        exams.forEach(function (e) {
            var o = offerings[e.course_offerings_id];
            if (o) {
                courses[o.courses_id] = o.course_code + ' ' + o.course_name;
                terms[o.academic_terms_id] = { label: o.term_no + '/' + o.academic_year, sort: o.academic_year * 10 + o.term_no };
            }
        });
        Object.keys(courses).sort(function (a, b) { return courses[a].localeCompare(courses[b]); })
            .forEach(function (id) { filters.course.appendChild(option(id, courses[id])); });
        Object.keys(terms).sort(function (a, b) { return terms[b].sort - terms[a].sort; })
            .forEach(function (id) { filters.term.appendChild(option(id, terms[id].label)); });
        var courseParam = new URLSearchParams(window.location.search).get('course');
        if (courseParam && filters.course.querySelector('option[value="' + courseParam.replace(/\D/g, '') + '"]')) {
            filters.course.value = courseParam;
            render();
        }
    }

    // ---------- โหลดข้อมูล ----------
    function loadExams() {
        return Api.get('/exams').then(function (res) {
            if (!res.ok) {
                emptyRow(res.error.message, 'error');
                return;
            }
            var all = res.data.exams || [];
            exams = all.filter(function (e) { return e.status !== 'template'; });
            papers = all.filter(function (e) { return e.status === 'template'; });
            $('tabRoundsCount').textContent = exams.length ? '(' + exams.length + ')' : '';
            $('tabPapersCount').textContent = papers.length ? '(' + papers.length + ')' : '';
            renderStats();
            render();
            renderPapers();
        });
    }

    // ---------- กลุ่มเรียนของแถวที่แสดง ----------
    var loadingSections = {};

    function loadSections(shown) {
        var missing = shown.filter(function (e) {
            return !sections[e.id_exams] && !loadingSections[e.id_exams];
        });
        if (!missing.length) {
            return;
        }
        missing.forEach(function (e) { loadingSections[e.id_exams] = true; });
        Promise.all(missing.map(function (e) {
            return Api.get('/exams/' + encodeURIComponent(e.id_exams)).then(function (r) {
                sections[e.id_exams] = r.ok ? (r.data.sections || []) : [];
                parentOf[e.id_exams] = r.ok ? String(r.data.exam.parent_exam_id || '') : '';
                delete loadingSections[e.id_exams];
            });
        })).then(render);
    }

    var offeringSel = $('eOffering');

    Api.get('/course-offerings').then(function (res) {
        var list = res.ok ? (res.data.course_offerings || []) : [];
        list.forEach(function (o) { offerings[o.id_course_offerings] = o; });

        offeringSel.textContent = '';
        if (!res.ok) {
            offeringSel.appendChild(option('', 'โหลดรายวิชาไม่สำเร็จ'));
            setFieldError(offeringSel, res.error.message);
        } else {
            var open = list.filter(function (o) { return o.status === 'open'; });
            offeringSel.appendChild(option('', open.length ? 'เลือกรายวิชา' : 'ยังไม่มีรายวิชาที่เปิดสอนอยู่'));
            open.forEach(function (o) {
                offeringSel.appendChild(option(o.id_course_offerings, o.course_code + ' ' + o.course_name + ' · ' + o.term_no + '/' + o.academic_year));
            });
        }

        return loadExams().then(function () {
            fillFilters();
            if ($('tabPapers').getAttribute('aria-selected') === 'true') {
                loadUsage();
            }
            var editParam = new URLSearchParams(window.location.search).get('edit');
            var target = editParam ? findExam(editParam) : null;
            if (target && target.status === 'draft') {
                window.location.replace(Api.url('/exams/create?edit=' + encodeURIComponent(target.id_exams)));
            }
        });
    });

    Object.keys(filters).forEach(function (k) {
        filters[k].addEventListener('change', function () {
            page = 1;
            render();
        });
    });
    search.addEventListener('input', function () {
        page = 1;
        render();
    });

    // ---------- แท็บ ----------
    var tabs = [$('tabRounds'), $('tabPapers')];

    function selectTab(tab, focus) {
        tabs.forEach(function (t) {
            var on = t === tab;
            t.setAttribute('aria-selected', String(on));
            t.tabIndex = on ? 0 : -1;
        });
        var pane = tab === tabs[1] ? 'papers' : 'rounds';
        document.querySelectorAll('[data-pane]').forEach(function (n) { n.hidden = n.dataset.pane !== pane; });
        var url = new URL(window.location.href);
        if (pane === 'papers') {
            url.searchParams.set('tab', 'papers');
        } else {
            url.searchParams.delete('tab');
        }
        window.history.replaceState(null, '', url);
        if (focus) {
            tab.focus();
        }
        if (pane === 'papers') {
            loadUsage();
        }
    }

    tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { selectTab(t, false); });
        t.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                selectTab(tabs[(i + 1) % tabs.length], true);
            }
        });
    });

    // ---------- ชุดข้อสอบ ----------
    var paperRows = $('exPaperRows');
    var usageLoading = false;

    function roundsOf(paper) {
        return exams.filter(function (e) { return parentOf[e.id_exams] === String(paper.id_exams); });
    }

    function usageReady(paper) {
        return exams.every(function (e) {
            return String(e.courses_id) !== String(paper.courses_id) || Number(e.id_exams) < Number(paper.id_exams) || parentOf[e.id_exams] !== undefined;
        });
    }

    function loadUsage() {
        if (usageLoading || !papers.length) {
            return;
        }
        var need = exams.filter(function (e) {
            return parentOf[e.id_exams] === undefined && papers.some(function (p) {
                return String(p.courses_id) === String(e.courses_id) && Number(e.id_exams) > Number(p.id_exams);
            });
        });
        if (!need.length) {
            renderPapers();
            return;
        }
        usageLoading = true;
        var i = 0;
        function next() {
            var e = need[i++];
            if (!e) {
                return Promise.resolve();
            }
            return Api.get('/exams/' + encodeURIComponent(e.id_exams)).then(function (r) {
                parentOf[e.id_exams] = r.ok ? String(r.data.exam.parent_exam_id || '') : '';
                if (r.ok && !sections[e.id_exams]) {
                    sections[e.id_exams] = r.data.sections || [];
                }
                return next();
            });
        }
        Promise.all([next(), next(), next(), next()]).then(function () {
            usageLoading = false;
            renderPapers();
        });
    }

    function paperEmpty(text) {
        paperRows.textContent = '';
        var tr = el('tr');
        var td = el('td');
        td.colSpan = 6;
        var box = el('div', 'empty');
        box.appendChild(el('b', '', text));
        if (!papers.length) {
            box.appendChild(el('span', '', 'สร้างชุดข้อสอบครั้งเดียว แล้วเปิดสอบซ้ำได้ทุกภาคโดยไม่ต้องจัดข้อใหม่'));
        }
        td.appendChild(box);
        tr.appendChild(td);
        paperRows.appendChild(tr);
    }

    function renderPapers() {
        var term = $('exPaperSearch').value.trim().toLowerCase();
        var list = papers.filter(function (p) {
            var o = offerings[p.course_offerings_id] || {};
            return term === '' || (p.title + ' ' + (o.course_code || '') + ' ' + (o.course_name || '')).toLowerCase().indexOf(term) !== -1;
        });
        if (!list.length) {
            paperEmpty(papers.length ? 'ไม่พบชุดข้อสอบตามคำค้น' : 'ยังไม่มีชุดข้อสอบ');
            return;
        }
        paperRows.textContent = '';
        list.forEach(function (p) {
            var tr = el('tr');
            var o = offerings[p.course_offerings_id];
            var name = el('td', 'ex-title');
            name.appendChild(el('span', 'exam-title', p.title));
            tr.appendChild(name);
            tr.appendChild(el('td', 'ex-course', o ? o.course_code + ' ' + o.course_name : '—'));
            var kind = el('td');
            kind.appendChild(el('span', 'qb-pill ex-kind--' + p.kind, kindLabels[p.kind] || p.kind));
            tr.appendChild(kind);
            var qs = el('td', 'ex-paper__qs');
            qs.appendChild(el('span', '', Number(p.total_questions) + ' ข้อ · ' + Number(p.total_score) + ' คะแนน'));
            qs.appendChild(el('small', '', (modeLabels[p.mode] || p.mode) + ' · ' + p.duration_min + ' นาที'));
            tr.appendChild(qs);
            var used = el('td', 'ex-paper__used');
            if (!usageReady(p)) {
                used.appendChild(el('span', 'muted', 'กำลังนับ…'));
            } else {
                var rounds = roundsOf(p);
                if (!rounds.length) {
                    used.appendChild(el('span', 'muted', 'ยังไม่เคยเปิดสอบ'));
                } else {
                    used.appendChild(el('b', '', rounds.length + ' ครั้ง'));
                    var last = rounds[0];
                    var lo = offerings[last.course_offerings_id];
                    var link = el('a', '', 'ล่าสุด: ' + (lo ? 'ภาค ' + lo.term_no + '/' + lo.academic_year : last.title));
                    link.href = Api.url('/exams?exam=' + encodeURIComponent(last.id_exams));
                    link.title = last.title;
                    used.appendChild(link);
                }
            }
            tr.appendChild(used);
            var actions = el('td', 'qb-actions');
            var open = el('a', 'btn btn--primary btn--sm ex-paper__open', 'เปิดสอบ');
            open.href = Api.url('/exams/create?from=' + encodeURIComponent(p.id_exams));
            open.setAttribute('aria-label', 'เปิดสอบจาก ' + p.title);
            open.classList.toggle('is-disabled', !Number(p.total_questions));
            if (!Number(p.total_questions)) {
                open.removeAttribute('href');
                open.setAttribute('aria-disabled', 'true');
                open.title = 'ยังไม่มีข้อสอบในชุด';
            }
            actions.appendChild(open);
            var edit = actionButton('pencil', 'แก้ไข ' + p.title, { 'data-paper-edit': p.id_exams });
            edit.title = 'แก้ไขชุดข้อสอบ';
            actions.appendChild(edit);
            var del = el('button', 'qb-act qb-act--danger');
            del.type = 'button';
            del.setAttribute('aria-label', 'ลบ ' + p.title);
            del.title = 'ลบชุดข้อสอบ';
            del.dataset.paperDelete = p.id_exams;
            del.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
            actions.appendChild(del);
            tr.appendChild(actions);
            paperRows.appendChild(tr);
        });
    }

    $('exPaperSearch').addEventListener('input', renderPapers);

    paperRows.addEventListener('click', function (e) {
        var edit = e.target.closest('[data-paper-edit]');
        if (edit) {
            window.location.href = Api.url('/exams/create?edit=' + encodeURIComponent(edit.dataset.paperEdit));
            return;
        }
        var del = e.target.closest('[data-paper-delete]');
        if (!del) {
            return;
        }
        var paper = papers.filter(function (p) { return String(p.id_exams) === del.dataset.paperDelete; })[0];
        if (!paper) {
            return;
        }
        var count = usageReady(paper) ? roundsOf(paper).length : 0;
        UI.confirm({
            title: 'ลบชุดข้อสอบ "' + paper.title + '"?',
            text: count ? 'การสอบ ' + count + ' ครั้งที่เปิดจากชุดนี้ยังอยู่ครบ คะแนนและผลสอบไม่หาย · แต่จะเปิดสอบจากชุดนี้อีกไม่ได้' : 'ลบแล้วกู้คืนไม่ได้',
            ok: 'ลบชุดข้อสอบ',
            danger: true
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            Api.post('/exams/' + encodeURIComponent(paper.id_exams), { _method: 'DELETE' }).then(function (res) {
                if (!res.ok) {
                    return;
                }
                UI.toast('ลบชุดข้อสอบ "' + paper.title + '" แล้ว');
                papers = papers.filter(function (x) { return x.id_exams !== paper.id_exams; });
                $('tabPapersCount').textContent = papers.length ? '(' + papers.length + ')' : '';
                renderPapers();
            });
        });
    });

    if (new URLSearchParams(window.location.search).get('tab') === 'papers') {
        selectTab(tabs[1], false);
    }

    // ---------- เมนูเพิ่มเติม ----------
    var menu = $('exMenu');
    var menuExam = null;
    var menuTrigger = null;

    function closeMenu(focusBack) {
        menu.hidden = true;
        if (menuTrigger) {
            menuTrigger.setAttribute('aria-expanded', 'false');
            if (focusBack) {
                menuTrigger.focus();
            }
        }
        menuExam = null;
    }

    function openMenu(trigger, exam) {
        menuExam = exam;
        menuTrigger = trigger;
        trigger.setAttribute('aria-expanded', 'true');
        var pub = menu.querySelector('[data-act="publish"]');
        pub.disabled = exam.status !== 'draft' && exam.status !== 'closed';
        pub.lastChild.textContent = exam.status === 'closed' ? ' เปิดสอบอีกครั้ง' : ' เผยแพร่ชุดสอบ';
        menu.querySelector('[data-act="close"]').disabled = exam.status !== 'published';
        menu.querySelector('[data-act="proctor"]').disabled = exam.status !== 'published';
        menu.querySelector('[data-act="delete"]').disabled = exam.status !== 'draft';
        var note = $('exMenuDeleteNote');
        note.hidden = exam.status === 'draft';
        note.textContent = exam.status === 'published'
            ? 'ลบได้เฉพาะชุดร่าง · ชุดนี้กำลังเปิดสอบ ใช้ "ปิดการสอบ" แทน'
            : 'ลบได้เฉพาะชุดร่าง · ชุดที่เปิดสอบแล้วต้องเก็บไว้เพื่อรักษาคะแนนและผลสอบ';
        menu.hidden = false;
        var r = trigger.getBoundingClientRect();
        var top = r.bottom + window.scrollY + 6;
        var left = r.right + window.scrollX - menu.offsetWidth;
        if (r.bottom + menu.offsetHeight + 12 > window.innerHeight) {
            top = r.top + window.scrollY - menu.offsetHeight - 6;
        }
        menu.style.top = top + 'px';
        menu.style.left = Math.max(8, left) + 'px';
        var first = menu.querySelector('button:not([disabled])');
        if (first) {
            first.focus();
        }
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
        var items = Array.prototype.filter.call(menu.querySelectorAll('button'), function (b) { return !b.disabled; });
        var i = items.indexOf(document.activeElement);
        var next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
        items[next].focus();
    });

    function findExam(id) {
        return exams.filter(function (e) { return String(e.id_exams) === String(id); })[0];
    }

    function isPast(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return !!m && new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) <= new Date();
    }

    rowsBox.addEventListener('click', function (e) {
        var editBtn = e.target.closest('[data-edit]');
        if (editBtn && !editBtn.disabled) {
            window.location.href = Api.url('/exams/create?edit=' + encodeURIComponent(editBtn.dataset.edit));
            return;
        }
        var more = e.target.closest('[data-more]');
        if (more) {
            if (!menu.hidden && menuTrigger === more) {
                closeMenu(false);
            } else {
                closeMenu(false);
                openMenu(more, findExam(more.dataset.more));
            }
        }
    });

    menu.addEventListener('click', function (e) {
        var item = e.target.closest('[data-act]');
        if (!item || item.disabled || !menuExam) {
            return;
        }
        var exam = menuExam;
        var trigger = menuTrigger;
        closeMenu(false);
        var act = item.dataset.act;

        if (act === 'copy') {
            window.location.href = Api.url('/exams/create?copy=' + encodeURIComponent(exam.id_exams));
            return;
        }
        if (act === 'proctor') {
            window.location.href = Api.url('/exams?proctor=' + encodeURIComponent(exam.id_exams));
            return;
        }
        if (act === 'results') {
            window.location.href = Api.url('/exams?report=' + encodeURIComponent(exam.id_exams));
            return;
        }
        if (act === 'publish') {
            if (exam.status === 'closed' && isPast(exam.close_at)) {
                UI.confirm({ title: 'เวลาปิดรับคำตอบผ่านไปแล้ว', text: 'ต้องตั้งวันและเวลาสอบของ "' + exam.title + '" ใหม่ก่อนเปิดสอบอีกครั้ง', ok: 'ไปตั้งเวลาใหม่' }).then(function (yes) {
                    if (yes) {
                        window.location.href = Api.url('/exams/create?edit=' + encodeURIComponent(exam.id_exams) + '&reopen=1');
                    }
                });
                return;
            }
            Api.post('/exams/' + encodeURIComponent(exam.id_exams) + '/publish', {}, { quiet: 'error' }).then(function (res) {
                if (res.ok) {
                    UI.toast('เผยแพร่ "' + exam.title + '" แล้ว');
                    loadExams();
                    return;
                }
                if (res.error.code !== 'PUBLISH_PRECONDITION_FAILED') {
                    UI.toast(res.error.message, 'danger');
                    return;
                }
                Api.get('/exams/' + encodeURIComponent(exam.id_exams) + '/publish-checklist').then(function (c) {
                    var missing = c.ok ? (c.data.checklist.missing || []) : [];
                    UI.toast('ยังเผยแพร่ "' + exam.title + '" ไม่ได้' + (missing.length ? ' · ขาด: ' + missing.map(function (m) { return missingLabels[m] || m; }).join(', ') : ' · ' + res.error.message), 'danger');
                });
            });
            return;
        }
        if (act === 'close') {
            UI.confirm({ title: 'ปิดการสอบ "' + exam.title + '"?', text: 'นิสิตจะเข้าสอบชุดนี้ไม่ได้อีก', ok: 'ปิดการสอบ', danger: true }).then(function (yes) {
                if (!yes) {
                    return;
                }
                Api.post('/exams/' + encodeURIComponent(exam.id_exams) + '/close', {}).then(function (res) {
                    if (res.ok) {
                        loadExams();
                    }
                });
            });
            return;
        }
        if (act === 'delete') {
            UI.confirm({ title: 'ลบชุดสอบ "' + exam.title + '"?', text: 'ลบแล้วกู้คืนไม่ได้', ok: 'ลบชุดสอบ', danger: true }).then(function (yes) {
                if (!yes) {
                    return;
                }
                Api.post('/exams/' + encodeURIComponent(exam.id_exams), { _method: 'DELETE' }).then(function (res) {
                    if (!res.ok) {
                        return;
                    }
                    UI.toast('ลบชุดสอบ "' + exam.title + '" แล้ว');
                    exams = exams.filter(function (x) { return x.id_exams !== exam.id_exams; });
                    renderStats();
                    render();
                });
            });
        }
    });

    // ---------- คัดลอกจากชุดสอบเดิม ----------
    var copyModal = $('exCopyModal');
    var copyForm  = $('exCopyForm');
    var copySel   = $('exCopySource');

    $('examCopyBtn').addEventListener('click', function () {
        copySel.textContent = '';
        copySel.appendChild(option('', exams.length ? 'เลือกชุดสอบ' : 'ยังไม่มีชุดสอบให้คัดลอก'));
        exams.forEach(function (e) {
            var o = offerings[e.course_offerings_id];
            copySel.appendChild(option(e.id_exams, e.title + (o ? ' · ' + o.course_code + ' ' + o.term_no + '/' + o.academic_year : '')));
        });
        setFieldError(copySel, '');
        showModal(copyModal, this, copySel);
    });

    copyForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var exam = findExam(copySel.value);
        if (!exam) {
            setFieldError(copySel, 'กรุณาเลือกชุดสอบ');
            copySel.focus();
            return;
        }
        window.location.href = Api.url('/exams/create?copy=' + encodeURIComponent(exam.id_exams));
    });

    // ---------- สร้างชุดสอบ ----------
    var modal   = $('examModal');
    var form    = $('examForm');
    var alertEl = $('examFormError');
    var parentId = null;
    var editingId = null;
    var pendingSections = null;
    var lockedFields = function () {
        return [offeringSel, $('eTitle'), $('eShuffle')]
            .concat(Array.prototype.slice.call(form.querySelectorAll('input[name="kind"], input[name="mode"]')));
    };

    function resetCreate() {
        editingId = null;
        pendingSections = null;
        lockedFields().forEach(function (n) { n.disabled = false; });
        $('examSubmit').textContent = 'บันทึกชุดสอบ';
        form.reset();
        form.querySelectorAll('[aria-invalid="true"]').forEach(function (n) { setFieldError(n, ''); });
        setAlert(alertEl, '');
        sectionList.textContent = '';
        sectionBox.hidden = true;
        $('eTtlField').hidden = true;
        $('eResumeField').hidden = true;
        parentId = null;
        $('examModalTitle').textContent = 'สร้างชุดสอบ';
        $('examModalSub').textContent = 'บันทึกเป็นฉบับร่างก่อน แล้วค่อยเพิ่มข้อสอบและเผยแพร่ภายหลัง';
    }

    // ---------- แก้ไขฉบับร่าง ----------
    function openEdit(exam, trigger) {
        if (!exam) {
            return;
        }
        resetCreate();
        editingId = exam.id_exams;
        $('examModalTitle').textContent = 'แก้ไขชุดสอบ';
        $('examModalSub').textContent = exam.title + ' · แก้ได้เฉพาะกลุ่มเรียน เวลา และการเข้าสอบ รายวิชา ชื่อ และรูปแบบแก้ไม่ได้หลังสร้าง';
        $('examSubmit').textContent = 'บันทึกการแก้ไข';
        $('examSubmit').disabled = true;
        showModal(modal, trigger, $('eOpen'));

        Api.get('/exams/' + encodeURIComponent(exam.id_exams)).then(function (res) {
            $('examSubmit').disabled = false;
            if (!res.ok) {
                setAlert(alertEl, res.error.message);
                return;
            }
            var x = res.data.exam;
            $('eTitle').value = x.title;
            ['kind', 'mode'].forEach(function (name) {
                var radio = Array.prototype.filter.call(form.querySelectorAll('input[name="' + name + '"]'), function (n) { return n.value === x[name]; })[0];
                if (radio) {
                    radio.checked = true;
                }
            });
            $('eDuration').value = x.duration_min;
            $('eAttempts').value = x.max_attempts;
            $('eGrace').value = x.grace_period_min;
            if (x.show_answer) {
                $('eShowAnswer').value = x.show_answer;
            }
            $('eOpen').value = toLocalInput(x.open_at);
            $('eClose').value = toLocalInput(x.close_at);
            $('eShuffle').checked = Number(x.shuffle_questions) === 1;
            $('eCode').checked = Number(x.require_exam_code) === 1;
            $('eTtl').value = x.access_code_ttl_min || 10;
            $('eResume').checked = Number(x.require_code_on_resume) === 1;
            $('eLocation').checked = Number(x.require_location_consent) === 1;
            $('eTtlField').hidden = !$('eCode').checked;
            $('eResumeField').hidden = !$('eCode').checked;

            if (!offeringSel.querySelector('option[value="' + x.course_offerings_id + '"]')) {
                var o = offerings[x.course_offerings_id];
                offeringSel.appendChild(option(x.course_offerings_id, o ? o.course_code + ' ' + o.course_name + ' · ' + o.term_no + '/' + o.academic_year : 'รายวิชาเดิม'));
            }
            offeringSel.value = String(x.course_offerings_id);
            pendingSections = (res.data.sections || []).map(function (s) { return String(s.sections_id); });
            offeringSel.dispatchEvent(new Event('change'));
            lockedFields().forEach(function (n) { n.disabled = true; });
        });
    }

    function saveEdit(values, btn) {
        var schedule = {
            open_at: values.open_at,
            close_at: values.close_at,
            duration_min: values.duration_min,
            grace_period_min: values.grace_period_min,
            max_attempts: values.max_attempts,
            show_answer: values.show_answer,
            require_exam_code: values.require_exam_code,
            access_code_ttl_min: values.access_code_ttl_min,
            require_code_on_resume: values.require_code_on_resume,
            require_location_consent: values.require_location_consent
        };
        var id = encodeURIComponent(editingId);
        Api.post('/exams/' + id + '/schedule', schedule).then(function (res) {
            if (!res.ok) {
                return res;
            }
            return Api.post('/exams/' + id + '/sections', { section_ids: values.section_ids });
        }).then(function (res) {
            if (res.ok) {
                window.location.href = Api.url('/exams');
                return;
            }
            setBusy(btn, false);
            if (/TIME|WINDOW/.test(res.error.code)) {
                setFieldError($('eClose'), res.error.message);
                $('eClose').focus();
            } else {
                setAlert(alertEl, res.error.message);
                alertEl.scrollIntoView({ block: 'nearest' });
            }
        });
    }

    // ---------- กลุ่มเรียน ----------
    var sectionBox  = $('eSections');
    var sectionList = $('eSectionList');

    offeringSel.addEventListener('change', function () {
        setFieldError(offeringSel, '');
        sectionList.textContent = '';
        sectionBox.hidden = true;
        var id = offeringSel.value;
        if (!id) {
            return;
        }
        Api.get('/course-offerings/' + encodeURIComponent(id) + '/sections').then(function (res) {
            if (offeringSel.value !== id || !res.ok) {
                return;
            }
            (res.data.sections || []).forEach(function (s) {
                var label = el('label', 'choice');
                var input = el('input');
                input.type = 'checkbox';
                input.name = 'section_ids';
                input.value = s.id_sections;
                input.checked = pendingSections ? pendingSections.indexOf(String(s.id_sections)) !== -1 : true;
                label.appendChild(input);
                label.appendChild(el('span', '', 'กลุ่ม ' + s.section_no));
                sectionList.appendChild(label);
            });
            sectionBox.hidden = sectionList.children.length === 0;
        });
    });

    $('eCode').addEventListener('change', function () {
        $('eTtlField').hidden = !this.checked;
        $('eResumeField').hidden = !this.checked;
    });

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        form.querySelectorAll('[aria-invalid="true"]').forEach(function (n) { setFieldError(n, ''); });
        setAlert(alertEl, '');

        var duration = Number($('eDuration').value);
        var attempts = Number($('eAttempts').value);
        var values = {
            course_offerings_id: offeringSel.value,
            parent_exam_id: parentId,
            section_ids: Array.prototype.map.call(sectionList.querySelectorAll('input:checked'), function (n) { return Number(n.value); }),
            title: $('eTitle').value.trim(),
            kind: form.querySelector('input[name="kind"]:checked').value,
            mode: form.querySelector('input[name="mode"]:checked').value,
            duration_min: duration,
            max_attempts: attempts,
            grace_period_min: Math.max(0, Number($('eGrace').value) || 0),
            open_at: toSqlDateTime($('eOpen').value),
            close_at: toSqlDateTime($('eClose').value),
            show_answer: $('eShowAnswer').value,
            status: 'draft',
            shuffle_questions: $('eShuffle').checked ? 1 : 0,
            require_exam_code: $('eCode').checked ? 1 : 0,
            access_code_ttl_min: Math.max(1, Number($('eTtl').value) || 10),
            require_code_on_resume: $('eResume').checked ? 1 : 0,
            require_location_consent: $('eLocation').checked ? 1 : 0
        };

        var invalid = [];
        function fail(input, text) {
            setFieldError(input, text);
            invalid.push(input);
        }
        if (!values.course_offerings_id) {
            fail(offeringSel, 'กรุณาเลือกรายวิชา');
        }
        if (values.title === '') {
            fail($('eTitle'), 'กรุณากรอกชื่อชุดสอบ');
        }
        if (!values.open_at) {
            fail($('eOpen'), 'กรุณาเลือกเวลาเปิดสอบ');
        }
        if (!values.close_at) {
            fail($('eClose'), 'กรุณาเลือกเวลาปิดสอบ');
        } else if (values.open_at && values.close_at <= values.open_at) {
            fail($('eClose'), 'เวลาปิดสอบต้องหลังเวลาเปิดสอบ');
        }
        if (!Number.isInteger(duration) || duration < 1) {
            fail($('eDuration'), 'ต้องเป็นจำนวนเต็มตั้งแต่ 1 นาที');
        }
        if (!Number.isInteger(attempts) || attempts < 1) {
            fail($('eAttempts'), 'ต้องเป็นจำนวนเต็มตั้งแต่ 1 ครั้ง');
        }
        if (invalid.length) {
            invalid[0].focus();
            return;
        }

        var btn = form.querySelector('button[type="submit"]');
        setBusy(btn, true);
        if (editingId) {
            saveEdit(values, btn);
            return;
        }
        Api.post('/exams', values).then(function (res) {
            if (res.ok) {
                window.location.href = Api.url('/exams');
                return;
            }
            setBusy(btn, false);
            if (res.error.code === 'INVALID_TIME_WINDOW') {
                setFieldError($('eClose'), res.error.message);
                $('eClose').focus();
            } else {
                setAlert(alertEl, res.error.message);
                alertEl.scrollIntoView({ block: 'nearest' });
            }
        });
    });
})();
