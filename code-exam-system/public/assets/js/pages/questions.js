(function () {
    'use strict';

    if (!window.Api) {
        return;
    }

    // ---------- ข้อความ ----------
    var typeLabels   = { multiple_choice: 'ปรนัย', true_false: 'ถูก/ผิด', short_answer: 'ตอบสั้น', essay: 'อัตนัย', matching: 'จับคู่' };
    var bloomLabels  = { remember: 'จำ', understand: 'เข้าใจ', apply: 'นำไปใช้', analyze: 'วิเคราะห์', evaluate: 'ประเมินค่า', create: 'สร้างสรรค์' };
    var statusLabels = { draft: 'ฉบับร่าง', published: 'เผยแพร่', archived: 'เก็บถาวร' };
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
        var ns = 'http://www.w3.org/2000/svg';
        var s = document.createElementNS(ns, 'svg');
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

    function code(id) {
        return Api.questionCode(id);
    }

    function bloomKey(value) {
        return Api.bloomKey(value);
    }

    function score(q) {
        if (q.manual_max_score !== null && q.manual_max_score !== undefined && q.manual_max_score !== '') {
            return String(Number(q.manual_max_score));
        }
        return '1';
    }

    function thaiDateTime(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(value || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] + ' น.' : '—';
    }

    function notice(text, kind) {
        var old = document.querySelector('.qb-new-alert');
        if (old) {
            old.remove();
        }
        if (kind !== 'error') {
            UI.toast(text);
            return;
        }
        var box = el('div', 'alert ' + (kind === 'error' ? 'alert--danger' : 'alert--success') + ' qb-new-alert');
        box.setAttribute('role', kind === 'error' ? 'alert' : 'status');
        box.appendChild(el('b', '', text));
        rowsBox.closest('section').insertAdjacentElement('beforebegin', box);
    }

    // ---------- สถานะ ----------
    var questions = [];
    var courses   = {};
    var chapters  = {};
    var scenarios = {};
    var selected  = {};
    var page      = 1;
    var rowsBox   = $('qbRows');
    var filters   = {
        course: $('qbCourse'),
        chapter: $('qbChapter'),
        type: $('qbType'),
        bloom: $('qbBloom'),
        status: $('qbStatus')
    };
    var search = $('qbSearch');

    function emptyRow(text, kind) {
        rowsBox.textContent = '';
        var tr = el('tr');
        var td = el('td');
        td.colSpan = 9;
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

    function findQuestion(id) {
        return questions.filter(function (q) { return String(q.id_questions) === String(id); })[0];
    }

    // ---------- สรุป ----------
    function renderStats() {
        var count = { all: questions.length, draft: 0, published: 0, archived: 0 };
        questions.forEach(function (q) { count[q.status] = (count[q.status] || 0) + 1; });
        document.querySelectorAll('[data-stat]').forEach(function (n) {
            n.textContent = (count[n.dataset.stat] || 0).toLocaleString('th-TH');
        });
        document.querySelectorAll('[data-stat-filter]').forEach(function (b) {
            b.setAttribute('aria-pressed', String(b.dataset.statFilter === filters.status.value));
        });
    }

    document.querySelectorAll('[data-stat-filter]').forEach(function (b) {
        b.addEventListener('click', function () {
            filters.status.value = b.dataset.statFilter;
            page = 1;
            saveFilters();
            renderStats();
            render();
        });
    });

    // ---------- ตาราง ----------
    function matches(q) {
        var term = search.value.trim().toLowerCase();
        return (!filters.course.value || String(q.courses_id) === filters.course.value)
            && (!filters.chapter.value || String(q.chapters_id) === filters.chapter.value)
            && (!filters.type.value || q.type === filters.type.value)
            && (!filters.bloom.value || bloomKey(q.bloom_levels_code) === filters.bloom.value)
            && (!filters.status.value || q.status === filters.status.value)
            && (term === '' || String(q.text || '').toLowerCase().indexOf(term) !== -1 || code(q.id_questions).toLowerCase().indexOf(term) !== -1);
    }

    function actionButton(name, label, attrs) {
        var b = el('button', 'qb-act');
        b.type = 'button';
        b.setAttribute('aria-label', label);
        Object.keys(attrs).forEach(function (k) { b.setAttribute(k, attrs[k]); });
        b.appendChild(svg(name));
        return b;
    }

    function filtersActive() {
        return search.value.trim() !== '' || Object.keys(filters).some(function (k) { return filters[k].value !== ''; });
    }

    function render() {
        $('qbReset').hidden = !filtersActive();
        var list = questions.filter(matches);
        var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        page = Math.min(page, pages);
        renderPager(pages);
        renderBulk();
        if (!list.length) {
            emptyRow(questions.length ? 'ไม่พบข้อสอบตามตัวกรอง' : 'ยังไม่มีข้อสอบในคลัง');
            $('qbFoot').textContent = questions.length ? 'กรองจากทั้งหมด ' + questions.length.toLocaleString('th-TH') + ' ข้อ' : '';
            $('qbAll').checked = false;
            return;
        }

        var scenarioCount = {};
        questions.forEach(function (q) {
            if (q.scenario_id) {
                scenarioCount[q.scenario_id] = (scenarioCount[q.scenario_id] || 0) + 1;
            }
        });

        var shown = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
        rowsBox.textContent = '';
        shown.forEach(function (q) {
            var tr = el('tr');
            tr.dataset.id = q.id_questions;

            var check = el('td', 'qb-table__check');
            var box = el('input');
            box.type = 'checkbox';
            box.value = q.id_questions;
            box.checked = !!selected[q.id_questions];
            box.setAttribute('aria-label', 'เลือก ' + code(q.id_questions));
            var hit = el('label', 'qb-hit');
            hit.appendChild(box);
            check.appendChild(hit);
            tr.appendChild(check);

            tr.appendChild(el('td', 'qb-code nowrap', code(q.id_questions)));

            var text = el('td', 'qb-table__text');
            if (q.scenario_id) {
                var sc = scenarios[q.scenario_id];
                var scCode = sc ? String(sc.title).split(' ')[0] : 'S-' + q.scenario_id;
                text.appendChild(el('span', 'qb-scenario', 'สถานการณ์ ' + scCode + ' · ' + (q.scenario_sort_order || '?') + '/' + scenarioCount[q.scenario_id]));
            }
            text.appendChild(el('span', 'qb-clamp', q.text));
            tr.appendChild(text);

            var where = el('td', 'qb-table__where');
            var course = courses[q.courses_id];
            var chapter = chapters[q.chapters_id];
            where.appendChild(el('b', '', course ? course.code : 'central'));
            where.appendChild(el('small', '', chapter ? Api.chapterLabel(chapter) : (course ? 'ไม่ระบุบท' : 'คลังกลาง · ใช้ได้ทุกวิชา')));
            tr.appendChild(where);

            var type = el('td');
            type.appendChild(el('span', 'qb-pill qb-pill--' + q.type, typeLabels[q.type] || q.type));
            tr.appendChild(type);

            var bloom = el('td');
            var bk = bloomKey(q.bloom_levels_code);
            bloom.appendChild(el('span', 'qb-pill qb-bloom--' + bk, bloomLabels[bk] || q.bloom_levels_code));
            tr.appendChild(bloom);

            tr.appendChild(el('td', 'center', score(q)));

            var status = el('td');
            status.appendChild(el('span', 'badge ex-status--' + q.status, statusLabels[q.status] || q.status));
            tr.appendChild(status);

            var actions = el('td', 'qb-actions');
            var view = el('a', 'qb-act');
            view.href = Api.url('/questions?view=' + encodeURIComponent(q.id_questions));
            view.setAttribute('aria-label', 'ดู ' + code(q.id_questions));
            view.title = 'ดูข้อสอบ';
            view.appendChild(svg('eye'));
            actions.appendChild(view);
            var edit = el('a', 'qb-act');
            edit.href = Api.url('/questions/create?edit=' + encodeURIComponent(q.id_questions));
            edit.setAttribute('aria-label', 'แก้ไข ' + code(q.id_questions));
            edit.title = 'แก้ไข';
            edit.appendChild(svg('pencil'));
            actions.appendChild(edit);
            actions.appendChild(actionButton('more', 'เมนูเพิ่มเติม ' + code(q.id_questions), { 'data-more': q.id_questions, 'aria-haspopup': 'menu', 'aria-expanded': 'false' }));
            tr.appendChild(actions);

            rowsBox.appendChild(tr);
        });
        $('qbAll').checked = shown.every(function (q) { return selected[q.id_questions]; });
        var first = (page - 1) * PAGE_SIZE + 1;
        $('qbFoot').textContent = 'แสดง ' + first + ' – ' + (first + shown.length - 1) + ' จาก ' + list.length.toLocaleString('th-TH') + ' ข้อ'
            + (list.length !== questions.length ? ' · กรองจากทั้งหมด ' + questions.length.toLocaleString('th-TH') + ' ข้อ' : '');
    }

    function renderPager(pages) {
        var nav = $('qbPager');
        nav.textContent = '';
        function btn(label, target, opts) {
            var b = el('button', 'pager__btn' + (opts.current ? ' is-current' : ''), label);
            b.type = 'button';
            b.disabled = !!opts.disabled;
            if (opts.current) {
                b.setAttribute('aria-current', 'page');
            }
            b.setAttribute('aria-label', opts.aria);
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

    // ---------- ตัวกรองรายวิชาและบท ----------
    function fillCourseFilter() {
        var sel = filters.course;
        var keep = sel.value;
        sel.textContent = '';
        sel.appendChild(option('', 'ทั้งหมด'));
        var used = {};
        questions.forEach(function (q) { if (q.courses_id) { used[q.courses_id] = true; } });
        Object.keys(used).map(function (id) { return courses[id]; }).filter(Boolean)
            .sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); })
            .forEach(function (c) { sel.appendChild(option(c.id_courses, c.code + ' ' + c.name)); });
        setIfOption(sel, keep);
    }

    function fillChapterFilter() {
        var sel = filters.chapter;
        var keep = sel.value;
        sel.textContent = '';
        sel.appendChild(option('', 'ทั้งหมด'));
        var courseId = filters.course.value;
        var list = Object.keys(chapters).map(function (id) { return chapters[id]; })
            .filter(function (c) { return String(c.courses_id) === courseId; })
            .sort(function (a, b) { return a.chapters_no - b.chapters_no; });
        list.forEach(function (c) { sel.appendChild(option(c.id_chapters, Api.chapterLabel(c))); });
        sel.disabled = !courseId || list.length === 0;
        setIfOption(sel, keep);
    }

    // ---------- โหลดข้อมูล ----------
    function loadQuestions() {
        return Api.get('/questions').then(function (res) {
            if (!res.ok) {
                emptyRow(res.error.message, 'error');
                return false;
            }
            questions = res.data.questions || [];
            Api.setQuestionList(questions);
            Object.keys(selected).forEach(function (id) {
                if (!findQuestion(id)) {
                    delete selected[id];
                }
            });
            return true;
        });
    }

    function reload() {
        return loadQuestions().then(function (ok) {
            if (ok) {
                fillCourseFilter();
                fillChapterFilter();
                renderStats();
                render();
            }
        });
    }

    Promise.all([loadQuestions(), Api.get('/courses'), Api.get('/question-scenarios')]).then(function (r) {
        if (!r[0]) {
            return;
        }
        (r[1].ok ? r[1].data.courses || [] : []).forEach(function (c) { courses[c.id_courses] = c; });
        (r[2].ok ? r[2].data.scenarios || [] : []).forEach(function (s) { scenarios[s.id_question_scenarios] = s; });

        var courseIds = {};
        questions.forEach(function (q) { if (q.courses_id) { courseIds[q.courses_id] = true; } });
        return Promise.all(Object.keys(courseIds).map(function (id) {
            return Api.get('/courses/' + encodeURIComponent(id) + '/chapters');
        })).then(function (list) {
            list.forEach(function (res) {
                (res.ok ? res.data.chapters || [] : []).forEach(function (c) { chapters[c.id_chapters] = c; });
            });
            fillCourseFilter();
            restoreFilters();
            renderStats();
            render();
            showNewQuestion();
        });
    });

    // ---------- จำตัวกรอง ----------
    var FILTER_KEY = 'qbFilters';

    function saveFilters() {
        var state = { search: search.value };
        Object.keys(filters).forEach(function (k) { state[k] = filters[k].value; });
        try {
            sessionStorage.setItem(FILTER_KEY, JSON.stringify(state));
        } catch (e) {
            return;
        }
    }

    function setIfOption(sel, value) {
        if (value && sel.querySelector('option[value="' + String(value).replace(/"/g, '') + '"]')) {
            sel.value = value;
        }
    }

    function restoreFilters() {
        var courseParam = new URLSearchParams(window.location.search).get('course');
        if (courseParam) {
            ['chapter', 'type', 'bloom', 'status'].forEach(function (k) { filters[k].value = ''; });
            search.value = '';
            setIfOption(filters.course, courseParam);
            fillChapterFilter();
            return;
        }
        var state = null;
        try {
            state = JSON.parse(sessionStorage.getItem(FILTER_KEY) || 'null');
        } catch (e) {
            state = null;
        }
        if (!state) {
            return;
        }
        setIfOption(filters.course, state.course);
        fillChapterFilter();
        ['chapter', 'type', 'bloom', 'status'].forEach(function (k) { setIfOption(filters[k], state[k]); });
        search.value = state.search || '';
    }

    // ---------- ข้อที่เพิ่งเพิ่ม ----------
    function highlight(id, text) {
        var row = rowsBox.querySelector('tr[data-id="' + String(id).replace(/\D/g, '') + '"]');
        notice(row ? text : text + ' แต่ถูกซ่อนตามตัวกรองที่เลือกอยู่');
        if (row) {
            row.classList.add('is-new');
            row.scrollIntoView({ block: 'center' });
        }
    }

    function showToPage(id) {
        var list = questions.filter(matches);
        var index = list.map(function (q) { return String(q.id_questions); }).indexOf(String(id));
        if (index !== -1) {
            page = Math.floor(index / PAGE_SIZE) + 1;
            render();
        }
    }

    function showNewQuestion() {
        var params = new URLSearchParams(window.location.search);
        var id = params.get('new') || params.get('updated');
        if (!id) {
            return;
        }
        var verb = params.get('updated') ? 'บันทึกฉบับใหม่ของข้อ ' : 'บันทึกข้อ ';
        params.delete('new');
        params.delete('updated');
        var rest = params.toString();
        window.history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : ''));
        showToPage(id);
        highlight(id, verb + code(id) + ' แล้ว');
    }

    // ---------- เหตุการณ์ ----------
    filters.course.addEventListener('change', function () {
        fillChapterFilter();
        page = 1;
        saveFilters();
        render();
    });
    ['chapter', 'type', 'bloom', 'status'].forEach(function (k) {
        filters[k].addEventListener('change', function () {
            page = 1;
            saveFilters();
            renderStats();
            render();
        });
    });
    search.addEventListener('input', function () {
        page = 1;
        saveFilters();
        render();
    });

    $('qbReset').addEventListener('click', function () {
        Object.keys(filters).forEach(function (k) { filters[k].value = ''; });
        search.value = '';
        fillChapterFilter();
        page = 1;
        saveFilters();
        renderStats();
        render();
        search.focus();
    });

    // ---------- เลือกหลายข้อ ----------
    function selectedIds() {
        return Object.keys(selected);
    }

    function renderBulk() {
        var n = selectedIds().length;
        $('qbBulk').hidden = n === 0;
        $('qbBulkCount').textContent = 'เลือกแล้ว ' + n.toLocaleString('th-TH') + ' ข้อ';
    }

    $('qbAll').addEventListener('change', function () {
        var on = this.checked;
        rowsBox.querySelectorAll('input[type="checkbox"]').forEach(function (b) {
            b.checked = on;
            if (on) {
                selected[b.value] = true;
            } else {
                delete selected[b.value];
            }
        });
        renderBulk();
    });

    rowsBox.addEventListener('change', function (e) {
        if (e.target.type !== 'checkbox') {
            return;
        }
        if (e.target.checked) {
            selected[e.target.value] = true;
        } else {
            delete selected[e.target.value];
        }
        $('qbAll').checked = Array.prototype.every.call(rowsBox.querySelectorAll('input[type="checkbox"]'), function (b) { return b.checked; });
        renderBulk();
    });

    $('qbBulkClear').addEventListener('click', function () {
        selected = {};
        render();
    });

    function setStatus(ids, status) {
        var failed = [];
        return ids.reduce(function (p, id) {
            return p.then(function () {
                var q = findQuestion(id);
                if (!q || q.status === status) {
                    return null;
                }
                return Api.post('/questions/' + encodeURIComponent(id), { status: status }).then(function (res) {
                    if (!res.ok) {
                        failed.push(code(id) + ': ' + res.error.message);
                    }
                });
            });
        }, Promise.resolve()).then(function () { return failed; });
    }

    document.querySelectorAll('[data-bulk]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var status = btn.dataset.bulk;
            var ids = selectedIds();
            var buttons = $('qbBulk').querySelectorAll('button');
            buttons.forEach(function (b) { b.disabled = true; });
            setStatus(ids, status).then(function (failed) {
                buttons.forEach(function (b) { b.disabled = false; });
                selected = {};
                return reload().then(function () {
                    if (failed.length) {
                        notice('ทำรายการไม่สำเร็จ ' + failed.length + ' ข้อ · ' + failed.join(' · '), 'error');
                    } else {
                        notice(statusLabels[status] + ' ' + ids.length + ' ข้อแล้ว');
                    }
                });
            });
        });
    });

    // ---------- หน้าต่าง ----------
    var openModalEl = null;
    var lastTrigger = null;

    function showModal(modal, trigger) {
        if (openModalEl) {
            openModalEl.classList.remove('is-open');
        }
        openModalEl = modal;
        lastTrigger = trigger || lastTrigger;
        modal.classList.add('is-open');
        document.body.classList.add('modal-open');
        modal.querySelector('.modal__close').focus();
    }

    function hideModal() {
        if (!openModalEl) {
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

    // ---------- ประวัติฉบับ ----------
    var versionModal = $('qbVersionModal');

    function showVersions(q, trigger) {
        var body = $('qbVersionBody');
        var count = $('qbVersionCount');
        $('qbVersionTitle').textContent = 'ประวัติฉบับ';
        $('qbVersionSub').textContent = code(q.id_questions) + ' · ' + (typeLabels[q.type] || q.type || '');
        $('qbVersionEdit').href = Api.url('/questions/create?edit=' + encodeURIComponent(q.id_questions));
        count.hidden = true;
        body.textContent = '';
        body.appendChild(el('p', 'qvh__loading', 'กำลังโหลดประวัติฉบับ…'));
        showModal(versionModal, trigger);

        Api.get('/questions/' + encodeURIComponent(q.id_questions) + '/versions').then(function (res) {
            body.textContent = '';
            if (!res.ok) {
                var alert = el('div', 'alert alert--danger');
                alert.appendChild(el('b', '', res.error.message));
                body.appendChild(alert);
                return;
            }
            var list = (res.data.versions || []).slice().sort(function (a, b) { return b.version_no - a.version_no; });
            if (!list.length) {
                body.appendChild(el('p', 'qvh__loading', 'ยังไม่มีประวัติฉบับ'));
                return;
            }
            count.textContent = list.length + ' ฉบับ';
            count.hidden = false;

            var ol = el('ol', 'qvh__list');
            list.forEach(function (v, i) {
                var latest = i === 0;
                var snap = v.content_snapshot && typeof v.content_snapshot === 'object' ? v.content_snapshot.question || {} : {};
                var li = el('li', 'qvh__item' + (latest ? ' is-latest' : ''));
                li.appendChild(el('span', 'qvh__dot', String(v.version_no)));

                var card = el('div', 'qvh__card');
                var top = el('div', 'qvh__top');
                var title = el('div', 'qvh__title');
                title.appendChild(el('b', '', 'ฉบับที่ ' + v.version_no));
                title.appendChild(el('span', 'badge ' + (latest ? 'ex-status--published' : 'qver__badge--old'), latest ? 'ฉบับปัจจุบัน' : 'ฉบับเก่า'));
                top.appendChild(title);
                top.appendChild(el('span', 'qvh__date', thaiDateTime(v.created_at)));
                card.appendChild(top);

                var text = snap.text || '';
                card.appendChild(el('p', 'qvh__text', text ? (text.length > 120 ? text.slice(0, 120) + '…' : text) : 'ไม่มีข้อมูลโจทย์'));

                var bottom = el('div', 'qvh__bottom');
                var meta = el('div', 'qvh__meta');
                var bk = bloomKey(v.bloom_levels_code);
                var opts = v.options || [];
                var right = opts.filter(function (o) { return Number(o.is_correct) === 1; }).map(function (o) { return opts.indexOf(o) + 1; });
                meta.appendChild(el('span', 'qvh__tag', 'Bloom · ' + (bloomLabels[bk] || v.bloom_levels_code)));
                if (opts.length) {
                    meta.appendChild(el('span', 'qvh__tag', opts.length + ' ตัวเลือก'));
                }
                if (right.length && q.type !== 'matching' && q.type !== 'short_answer') {
                    meta.appendChild(el('span', 'qvh__tag is-right', '✓ ข้อ ' + right.join(', ')));
                }
                bottom.appendChild(meta);

                var acts = el('div', 'qvh__acts');
                var see = el('button', 'btn btn--secondary btn--sm', latest ? 'ดูเนื้อหา' : 'ดู / กู้คืน');
                see.type = 'button';
                see.setAttribute('aria-label', 'ดูเนื้อหาฉบับที่ ' + v.version_no);
                see.addEventListener('click', function () {
                    hideModal();
                    QVersion.open(v, {
                        questionId: q.id_questions,
                        type: q.type,
                        latest: latest,
                        trigger: trigger,
                        onclose: function () { setTimeout(function () { showVersions(q, trigger); }, 0); }
                    });
                });
                acts.appendChild(see);
                if (!latest) {
                    var del = el('button', 'qvh__del', '');
                    del.type = 'button';
                    del.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/></svg>';
                    del.title = 'ลบฉบับนี้';
                    del.setAttribute('aria-label', 'ลบฉบับที่ ' + v.version_no);
                    del.addEventListener('click', deleteVersion.bind(null, q, v, trigger));
                    acts.appendChild(del);
                }
                bottom.appendChild(acts);
                card.appendChild(bottom);
                li.appendChild(card);
                ol.appendChild(li);
            });
            body.appendChild(ol);
        });
    }

    function deleteVersion(q, v, trigger) {
        UI.confirm({
            title: 'ลบฉบับที่ ' + v.version_no + ' ของ ' + code(q.id_questions) + '?',
            text: 'ลบแล้วกู้คืนไม่ได้ · ฉบับล่าสุดและชุดสอบเดิมไม่เปลี่ยน',
            ok: 'ลบฉบับ',
            danger: true
        }).then(function (yes) {
            if (!yes) {
                showVersions(q, trigger);
                return;
            }
            Api.post('/questions/' + encodeURIComponent(q.id_questions) + '/versions/' + encodeURIComponent(v.id_question_versions), { _method: 'DELETE' }).then(function (res) {
                UI.toast(res.ok ? 'ลบฉบับที่ ' + v.version_no + ' แล้ว' : res.error.message, res.ok ? 'success' : 'danger');
                showVersions(q, trigger);
            });
        });
    }

    // ---------- คัดลอก ----------
    function copyQuestion(q) {
        return Api.get('/questions/' + encodeURIComponent(q.id_questions)).then(function (res) {
            if (!res.ok) {
                return Promise.reject(res.error);
            }
            var x = res.data.question;
            return Api.post('/questions', {
                courses_id: x.courses_id,
                chapters_id: x.chapters_id,
                bloom_levels_code: Api.bloomCode(x.bloom_levels_code),
                type: x.type,
                text: x.text,
                explanation: x.explanation || '',
                options: (res.data.options || []).map(function (o) {
                    return { label: o.label, text: o.text, is_correct: Number(o.is_correct), sort_order: o.sort_order };
                }),
                manual_max_score: x.manual_max_score,
                scoring_logic: x.scoring_logic === 'partial_credit' ? 'partial_credit' : 'all_or_nothing',
                shuffle_options: Number(x.shuffle_options),
                student_visible: Number(x.student_visible),
                status: 'draft'
            });
        }).then(function (res) {
            if (!res.ok) {
                return Promise.reject(res.error);
            }
            return res.data.question.id_questions;
        });
    }

    // ---------- เมนูเพิ่มเติม ----------
    var menu = $('qbMenu');
    var menuQuestion = null;
    var menuTrigger = null;

    function closeMenu(focusBack) {
        menu.hidden = true;
        if (menuTrigger) {
            menuTrigger.setAttribute('aria-expanded', 'false');
            if (focusBack) {
                menuTrigger.focus();
            }
        }
        menuQuestion = null;
    }

    function openMenu(trigger, q) {
        menuQuestion = q;
        menuTrigger = trigger;
        trigger.setAttribute('aria-expanded', 'true');
        $('qbMenuStatus').textContent = q.status === 'published' ? 'เก็บถาวร' : 'เผยแพร่';
        menu.hidden = false;
        var r = trigger.getBoundingClientRect();
        var top = r.bottom + window.scrollY + 6;
        if (r.bottom + menu.offsetHeight + 12 > window.innerHeight) {
            top = r.top + window.scrollY - menu.offsetHeight - 6;
        }
        menu.style.top = top + 'px';
        menu.style.left = Math.max(8, r.right + window.scrollX - menu.offsetWidth) + 'px';
        menu.querySelector('button').focus();
    }

    document.addEventListener('click', function (e) {
        if (!menu.hidden && !menu.contains(e.target) && !e.target.closest('[data-more]')) {
            closeMenu(false);
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') {
            return;
        }
        if (!menu.hidden) {
            closeMenu(true);
        } else {
            hideModal();
        }
    });

    menu.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
            return;
        }
        e.preventDefault();
        var items = Array.prototype.slice.call(menu.querySelectorAll('button:not([disabled])'));
        var i = items.indexOf(document.activeElement);
        items[e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length].focus();
    });

    rowsBox.addEventListener('click', function (e) {
        var more = e.target.closest('[data-more]');
        if (more) {
            var same = !menu.hidden && menuTrigger === more;
            closeMenu(false);
            if (!same) {
                openMenu(more, findQuestion(more.dataset.more));
            }
        }
    });

    menu.addEventListener('click', function (e) {
        var item = e.target.closest('[data-act]');
        if (!item || !menuQuestion) {
            return;
        }
        var q = menuQuestion;
        var trigger = menuTrigger;
        var act = item.dataset.act;
        closeMenu(false);

        if (act === 'versions') {
            showVersions(q, trigger);
        } else if (act === 'copy') {
            copyQuestion(q).then(function (newId) {
                return reload().then(function () {
                    showToPage(newId);
                    highlight(newId, 'คัดลอก ' + code(q.id_questions) + ' เป็นฉบับร่างใหม่ ' + code(newId) + ' แล้ว');
                });
            }, function (err) {
                notice((err && err.message) || 'คัดลอกไม่สำเร็จ', 'error');
            });
        } else if (act === 'status') {
            var status = q.status === 'published' ? 'archived' : 'published';
            setStatus([q.id_questions], status).then(function (failed) {
                return reload().then(function () {
                    if (failed.length) {
                        notice(failed[0], 'error');
                    } else {
                        highlight(q.id_questions, statusLabels[status] + ' ' + code(q.id_questions) + ' แล้ว');
                    }
                });
            });
        } else if (act === 'delete') {
            UI.ask('ลบข้อสอบ ' + code(q.id_questions) + '?\nข้อสอบที่ใช้ในชุดสอบแล้วจะลบไม่ได้').then(function (yes) {
                if (!yes) {
                    return;
                }
                Api.remove('/questions/' + encodeURIComponent(q.id_questions)).then(function (res) {
                    if (!res.ok) {
                        notice(res.error.message, 'error');
                        return;
                    }
                    delete selected[q.id_questions];
                    questions = questions.filter(function (x) { return x !== q; });
                    renderStats();
                    render();
                    notice('ลบ ' + code(q.id_questions) + ' แล้ว');
                });
            });
        }
    });
})();
