(function () {
    'use strict';

    if (!window.Api) {
        return;
    }

    // ---------- ข้อความ ----------
    var statusLabels = { active: 'ใช้งาน', inactive: 'ปิดใช้งาน', archived: 'จัดเก็บแล้ว' };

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

    function thaiDate(value) {
        if (!value) {
            return '—';
        }
        var d = new Date(value + 'T00:00:00');
        return isNaN(d) ? value : d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    function setBusy(btn, busy) {
        btn.disabled = busy;
        if (busy) {
            btn.setAttribute('aria-busy', 'true');
        } else {
            btn.removeAttribute('aria-busy');
        }
    }

    function setFieldError(input, message) {
        var box = $(input.id + 'Error');
        input.setAttribute('aria-invalid', message ? 'true' : 'false');
        if (box) {
            box.textContent = message || '';
            box.hidden = !message;
        }
    }

    function setAlert(box, message) {
        box.querySelector('b').textContent = message || '';
        box.hidden = !message;
    }

    function clearForm(form, alertBox) {
        form.querySelectorAll('[aria-invalid]').forEach(function (input) {
            setFieldError(input, '');
        });
        setAlert(alertBox, '');
    }

    function messageBox(container, text, kind) {
        container.textContent = '';
        if (kind === 'error') {
            var alert = el('div', 'alert alert--danger');
            alert.setAttribute('role', 'alert');
            alert.appendChild(el('b', '', text));
            container.appendChild(alert);
        } else {
            var empty = el('div', 'empty');
            empty.appendChild(el('b', '', text));
            container.appendChild(empty);
        }
    }

    function option(value, label) {
        var o = el('option', '', label);
        o.value = value;
        return o;
    }

    // ---------- หน้าต่าง ----------
    var openModal = null;
    var lastTrigger = null;

    function showModal(modal, trigger, focusTarget) {
        openModal = modal;
        lastTrigger = trigger;
        modal.classList.add('is-open');
        document.body.classList.add('modal-open');
        (focusTarget || modal.querySelector('input, select, button')).focus();
    }

    function hideModal() {
        if (!openModal || openModal.querySelector('[aria-busy="true"]')) {
            return;
        }
        var closed = openModal;
        openModal.classList.remove('is-open');
        document.body.classList.remove('modal-open');
        openModal = null;
        if (closed === programModal && created) {
            goToCreated();
            return;
        }
        if (lastTrigger) {
            lastTrigger.focus();
        }
    }

    document.addEventListener('keydown', function (e) {
        if (!openModal) {
            return;
        }
        if (e.key === 'Escape') {
            hideModal();
            return;
        }
        if (e.key === 'Tab') {
            var items = Array.prototype.filter.call(
                openModal.querySelectorAll('button:not([disabled]), input:not([type="hidden"]), select'),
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

    document.addEventListener('click', function (e) {
        if (e.target.closest('[data-modal-close]') || (openModal && e.target === openModal)) {
            hideModal();
        }
    });

    // ---------- กรองตามสถานะ ----------
    var statusFilter = $('pStatusFilter');
    if (statusFilter) {
        var programRows = Array.prototype.slice.call($('programRows').querySelectorAll('tr[data-status]'));
        var programSearch = $('pSearch');
        var applyPrograms = function () {
            var want = statusFilter.value;
            var term = programSearch ? programSearch.value.trim().toLowerCase() : '';
            var shown = 0;
            programRows.forEach(function (tr) {
                tr.hidden = (want !== '' && tr.dataset.status !== want)
                    || (term !== '' && tr.textContent.toLowerCase().indexOf(term) === -1);
                if (!tr.hidden) {
                    shown++;
                }
            });
            $('programEmpty').hidden = shown > 0;
            $('programCount').textContent = shown === programRows.length
                ? 'ทั้งหมด ' + programRows.length + ' หลักสูตร'
                : 'แสดง ' + shown + ' จาก ' + programRows.length + ' หลักสูตร';
        };
        statusFilter.addEventListener('change', applyPrograms);
        if (programSearch) {
            programSearch.addEventListener('input', applyPrograms);
        }
    }

    // ---------- เพิ่มหลักสูตร ----------
    document.addEventListener('click', function (e) {
        if (e.target.closest('[data-program-new]')) {
            window.location.href = Api.url('/programs?new=1');
        }
    });

    // ---------- รายการหลักสูตร ----------
    document.querySelectorAll('[data-program-row]').forEach(function (row) {
        var verCell = row.querySelector('[data-cell="version"]');
        var numCell = row.querySelector('[data-cell="courses"]');
        if (verCell.textContent !== '…') {
            return;
        }
        Api.get('/programs/' + encodeURIComponent(row.dataset.programRow) + '/versions').then(function (res) {
            var list = res.ok ? res.data.versions || [] : [];
            var v = list.filter(function (x) { return x.status === 'active'; })[0] || list[0];
            if (!v) {
                verCell.textContent = '—';
                numCell.textContent = '—';
                return;
            }
            verCell.textContent = 'ฉบับที่ ' + v.version_no;
            Api.get('/program-versions/' + encodeURIComponent(v.id_program_versions) + '/courses').then(function (r) {
                numCell.textContent = r.ok ? (r.data.courses || []).length + ' วิชา' : '—';
            });
        });
    });

    // ---------- หลักสูตรที่เลือก ----------
    var panel = $('programPanel');
    if (!panel) {
        return;
    }
    var programId = panel.dataset.id;

    // ---------- แท็บ ----------
    var tabs = Array.prototype.slice.call(panel.querySelectorAll('[role="tab"]'));

    function showTab(tab) {
        tabs.forEach(function (t) {
            var on = t === tab;
            t.setAttribute('aria-selected', on ? 'true' : 'false');
            t.tabIndex = on ? 0 : -1;
            $(t.getAttribute('aria-controls')).hidden = !on;
        });
        moveInk(false);
    }

    function selectTab(tab) {
        var prev = currentTab();
        if (prev !== tab) {
            showTab(tab);
            var pane = $(tab.getAttribute('aria-controls'));
            pane.classList.remove('cv-enter-next', 'cv-enter-prev');
            void pane.offsetWidth;
            pane.classList.add(tabs.indexOf(tab) > tabs.indexOf(prev) ? 'cv-enter-next' : 'cv-enter-prev');
            moveInk(true, prev);
            tabList.scrollTo({ left: tab.offsetLeft - (tabList.clientWidth - tab.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
        }
        tab.focus({ preventScroll: true });
    }

    // ---------- เส้นใต้แท็บ ----------
    var tabList = panel.querySelector('.pg-tabs__list');
    var smooth = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var ink = el('span', 'cv-tabs__ink is-instant');
    ink.setAttribute('aria-hidden', 'true');
    tabList.insertBefore(ink, tabList.firstChild);

    function currentTab() {
        return tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0];
    }

    function placeInk(tab) {
        ink.style.width = tab.offsetWidth + 'px';
        ink.style.transform = 'translateX(' + tab.offsetLeft + 'px)';
    }

    function moveInk(animate, from) {
        var tab = currentTab();
        if (!tab || !tab.offsetWidth) {
            return;
        }
        ink.classList.add('is-instant');
        placeInk(animate && from && from.offsetWidth ? from : tab);
        ink.classList.add('is-ready');
        void ink.offsetWidth;
        ink.classList.remove('is-instant');
        placeInk(tab);
    }

    if (window.ResizeObserver) {
        var inkSizes = new ResizeObserver(function () { moveInk(false); });
        tabs.forEach(function (t) { inkSizes.observe(t); });
    }
    window.addEventListener('resize', function () { moveInk(false); });
    panel.addEventListener('animationend', function (e) {
        if (e.target.getAttribute('role') === 'tabpanel') {
            e.target.classList.remove('cv-enter-next', 'cv-enter-prev');
        }
    });

    var wantTab = { cohorts: 'tabCohorts', settings: 'tabSettings' }[new URLSearchParams(window.location.search).get('tab')];
    if (wantTab) {
        showTab($(wantTab));
    } else {
        moveInk(false);
    }

    $('programEditBtn').addEventListener('click', function () {
        selectTab($('tabSettings'));
        $('tabSettings').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });

    tabs.forEach(function (tab) {
        tab.addEventListener('click', function () { selectTab(tab); });
        tab.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                var shown = tabs.filter(function (t) { return !t.hidden; });
                var i = shown.indexOf(tab);
                selectTab(shown[(i + (e.key === 'ArrowRight' ? 1 : shown.length - 1)) % shown.length]);
            }
        });
    });

    // ---------- ตั้งค่าหลักสูตร ----------
    var settingsForm  = $('settingsForm');
    var settingsError = $('settingsFormError');

    settingsForm.addEventListener('submit', function (e) {
        e.preventDefault();
        clearForm(settingsForm, settingsError);
        var values = {
            code: $('sCode').value.trim().toUpperCase(),
            name: $('sName').value.trim(),
            status: $('sStatus').value,
            duration_years: Number($('sDuration').value)
        };
        if (values.name === '') {
            setFieldError($('sName'), 'กรุณากรอกชื่อหลักสูตร');
        }
        var badYears = !Number.isInteger(values.duration_years) || values.duration_years < 1 || values.duration_years > 8;
        if (badYears) {
            setFieldError($('sDuration'), 'ระยะเวลาหลักสูตรต้องอยู่ระหว่าง 1 ถึง 8 ปี');
        }
        if (values.name === '' || badYears) {
            (values.name === '' ? $('sName') : $('sDuration')).focus();
            return;
        }

        var btn = settingsForm.querySelector('button[type="submit"]');
        setBusy(btn, true);
        Api.post('/programs/' + encodeURIComponent(programId), values).then(function (res) {
            if (res.ok) {
                window.location.reload();
                return;
            }
            setBusy(btn, false);
            if (res.error.code === 'DUPLICATE_CODE') {
                setFieldError($('sCode'), res.error.message);
                $('sCode').focus();
            } else {
                setAlert(settingsError, res.error.message);
            }
        });
    });

    // ---------- ฉบับหลักสูตร ----------
    var versionForm  = $('versionForm');
    var versionError = $('versionFormError');
    var versions = [];

    function renderSettingsVersions() {
        var ul = $('settingsVersions');
        ul.textContent = '';
        var current = $('sVersion').value;
        if (!versions.length) {
            ul.appendChild(el('li', 'pg-versions__empty', 'ยังไม่มีฉบับหลักสูตร · กด "+ เพิ่มฉบับ" เพื่อเริ่ม'));
        }
        versions.slice().sort(function (a, b) { return b.version_no - a.version_no; }).forEach(function (v) {
            var li = el('li', String(v.id_program_versions) === current ? 'is-current' : '');
            var text = el('div', 'pg-versions__text');
            text.appendChild(el('b', '', 'ฉบับที่ ' + v.version_no));
            var range = !v.effective_from && !v.effective_to ? 'ยังไม่ระบุช่วงเวลาที่ใช้' : (!v.effective_to ? 'ใช้ตั้งแต่ ' + thaiDate(v.effective_from) : thaiDate(v.effective_from) + ' – ' + thaiDate(v.effective_to));
            text.appendChild(el('small', '', range));
            li.appendChild(text);
            if (String(v.id_program_versions) === current) {
                li.appendChild(el('span', 'pg-versions__here', 'แสดงอยู่'));
            }
            li.appendChild(el('span', 'badge badge--' + v.status, statusLabels[v.status] || v.status));
            li.appendChild(docRow(v));
            ul.appendChild(li);
        });

        var del = $('programDeleteBtn');
        del.disabled = versions.length > 0;
        $('deleteHint').textContent = versions.length
            ? 'ลบไม่ได้ เพราะมี ' + versions.length + ' ฉบับแล้ว · ถ้าเลิกใช้ ให้เปลี่ยนสถานะเป็น "ปิดใช้งาน" หรือ "จัดเก็บแล้ว"'
            : 'ยังไม่มีฉบับหลักสูตร จึงลบได้ · ลบแล้วกู้คืนไม่ได้';
    }

    // ---------- ไฟล์เล่มหลักสูตร ----------
    var docTarget = null;

    function docPath(v) {
        return '/program-versions/' + encodeURIComponent(v.id_program_versions) + '/document';
    }

    function docRow(v) {
        var row = el('div', 'pg-doc');
        var pick = el('button', 'btn btn--secondary btn--sm', v.document_file_path ? 'เปลี่ยนไฟล์' : 'แนบไฟล์');
        pick.type = 'button';
        pick.dataset.docPick = v.id_program_versions;
        pick.setAttribute('aria-label', pick.textContent + 'เล่มหลักสูตร ฉบับที่ ' + v.version_no);
        row.appendChild(icon('file'));
        if (!v.document_file_path) {
            row.appendChild(el('span', 'pg-doc__none', 'ยังไม่มีไฟล์เล่มหลักสูตร'));
            row.appendChild(pick);
            return row;
        }
        var text = el('div', 'pg-doc__text');
        var link = el('a', '', v.document_file_name || 'เล่มหลักสูตร');
        link.href = Api.url(docPath(v));
        link.target = '_blank';
        link.rel = 'noopener';
        link.title = 'เปิดในแท็บใหม่';
        text.appendChild(link);
        text.appendChild(el('small', '', 'แนบเมื่อ ' + thaiDate(String(v.document_uploaded_at || '').slice(0, 10))));
        row.appendChild(text);
        row.appendChild(pick);
        var del = iconAct('button', 'trash', 'ลบไฟล์เล่มหลักสูตร ฉบับที่ ' + v.version_no);
        del.classList.add('qb-act--danger');
        del.dataset.docDel = v.id_program_versions;
        row.appendChild(del);
        return row;
    }

    function versionById(id) {
        return versions.filter(function (v) { return String(v.id_program_versions) === String(id); })[0];
    }

    $('settingsVersions').addEventListener('click', function (e) {
        var pick = e.target.closest('[data-doc-pick]');
        var del = e.target.closest('[data-doc-del]');
        if (pick) {
            docTarget = { v: versionById(pick.dataset.docPick), btn: pick };
            $('versionDoc').click();
            return;
        }
        if (!del) {
            return;
        }
        var v = versionById(del.dataset.docDel);
        UI.confirm({
            title: 'ลบไฟล์เล่มหลักสูตร?',
            text: 'ฉบับที่ ' + v.version_no + ' · ' + v.document_file_name + ' · ลบแล้วกู้คืนไม่ได้ ข้อมูลหลักสูตรไม่เปลี่ยน',
            ok: 'ลบไฟล์',
            danger: true
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            del.disabled = true;
            Api.remove(docPath(v), { quiet: true }).then(function (res) {
                docDone(res, 'ลบไฟล์เล่มหลักสูตรแล้ว', del);
            });
        });
    });

    $('versionDoc').addEventListener('change', function () {
        var file = this.files[0];
        var target = docTarget;
        this.value = '';
        if (!file || !target) {
            return;
        }
        var bad = UI.documentError(file);
        if (bad) {
            UI.toast(bad, 'danger');
            return;
        }
        var ask = target.v.document_file_path ? UI.confirm({
            title: 'เปลี่ยนไฟล์เล่มหลักสูตร?',
            text: 'ไฟล์เดิม "' + target.v.document_file_name + '" จะถูกแทนที่ด้วย "' + file.name + '" และกู้คืนไม่ได้',
            ok: 'เปลี่ยนไฟล์'
        }) : Promise.resolve(true);
        ask.then(function (yes) {
            if (!yes) {
                return;
            }
            var body = new FormData();
            body.append('document', file);
            target.btn.textContent = 'กำลังอัปโหลด…';
            setBusy(target.btn, true);
            Api.upload(docPath(target.v), body, { quiet: true }).then(function (res) {
                setBusy(target.btn, false);
                docDone(res, 'แนบไฟล์เล่มหลักสูตรแล้ว', target.btn);
            });
        });
    });

    function docDone(res, text, btn) {
        UI.toast(res.ok ? text : res.error.message, res.ok ? 'success' : 'danger');
        btn.disabled = false;
        if (btn.dataset.docPick && !res.ok) {
            btn.textContent = versionById(btn.dataset.docPick).document_file_path ? 'เปลี่ยนไฟล์' : 'แนบไฟล์';
        }
        if (res.ok) {
            var id = btn.dataset.docPick || btn.dataset.docDel;
            loadVersions($('sVersion').value).then(function () {
                var again = $('settingsVersions').querySelector('[data-doc-pick="' + id + '"]');
                if (again) {
                    again.focus();
                }
            });
        }
    }

    function renderVersions() {
        var list = $('versionList');
        if (!versions.length) {
            messageBox(list, 'ยังไม่มีฉบับหลักสูตร');
            return;
        }
        list.textContent = '';
        var table = el('table', 'table');
        var head  = el('tr');
        ['ฉบับที่', 'เริ่มใช้', 'สิ้นสุด', 'สถานะ'].forEach(function (label) {
            var th = el('th', '', label);
            th.scope = 'col';
            head.appendChild(th);
        });
        table.appendChild(el('thead')).appendChild(head);
        var body = table.appendChild(el('tbody'));
        versions.forEach(function (v) {
            var tr = el('tr');
            tr.appendChild(el('td', 'nowrap', 'ฉบับที่ ' + v.version_no));
            tr.appendChild(el('td', 'nowrap', thaiDate(v.effective_from)));
            tr.appendChild(el('td', 'nowrap', thaiDate(v.effective_to)));
            var td = el('td');
            td.appendChild(el('span', 'badge badge--' + v.status, statusLabels[v.status] || v.status));
            tr.appendChild(td);
            body.appendChild(tr);
        });
        list.appendChild(el('div', 'table-wrap')).appendChild(table);
    }

    function currentVersion() {
        var id = $('sVersion').value;
        return versions.filter(function (v) { return String(v.id_program_versions) === id; })[0] || null;
    }

    function showProgramSub() {
        var v = currentVersion();
        $('programSub').textContent = v ? 'ฉบับที่ ' + v.version_no : 'ยังไม่มีฉบับหลักสูตร';
        $('programDoc').hidden = !(v && v.document_file_path);
        if (v && v.document_file_path) {
            $('programDoc').href = Api.url(docPath(v));
            $('programDoc').title = v.document_file_name;
        }
    }

    function fillVersionSelect(keepId) {
        var select = $('sVersion');
        var current = versions.filter(function (v) { return String(v.id_program_versions) === String(keepId); })[0]
            || versions.filter(function (v) { return v.status === 'active'; })[0]
            || versions[0];
        select.textContent = '';
        if (!versions.length) {
            select.appendChild(option('', 'ยังไม่มีฉบับ'));
        }
        versions.forEach(function (v) {
            var o = option(v.id_program_versions, 'ฉบับที่ ' + v.version_no + ' · ' + (statusLabels[v.status] || v.status));
            o.defaultSelected = v === current;
            select.appendChild(o);
        });
        select.disabled = !versions.length;
        if (current) {
            select.value = current.id_program_versions;
        }
        showProgramSub();
    }

    function rememberVersion() {
        var v = currentVersion();
        var params = new URLSearchParams(window.location.search);
        if (v) {
            params.set('version', v.id_program_versions);
        } else {
            params.delete('version');
        }
        window.history.replaceState(null, '', window.location.pathname + '?' + params.toString());
    }

    function loadVersions(keepId) {
        return Api.get('/programs/' + encodeURIComponent(programId) + '/versions').then(function (res) {
            if (!res.ok) {
                messageBox($('courseTable'), res.error.message, 'error');
                return false;
            }
            versions = res.data.versions || [];
            renderVersions();
            fillVersionSelect(keepId);
            renderSettingsVersions();
            $('vNo').value = versions.reduce(function (max, v) {
                return Math.max(max, parseInt(v.version_no, 10) || 0);
            }, 0) + 1;
            return true;
        });
    }

    $('versionAddBtn').addEventListener('click', function () {
        var next = $('vNo').value;
        versionForm.reset();
        clearForm(versionForm, versionError);
        $('vNo').value = next;
        showModal($('versionModal'), $('versionAddBtn'), $('vNo'));
    });

    versionForm.addEventListener('submit', function (e) {
        e.preventDefault();
        clearForm(versionForm, versionError);
        var values = {
            version_no: parseInt($('vNo').value, 10),
            status: $('vStatus').value,
            effective_from: $('vFrom').value,
            effective_to: $('vTo').value
        };
        if (!(values.version_no >= 1)) {
            setFieldError($('vNo'), 'กรุณาระบุฉบับที่เป็นตัวเลขตั้งแต่ 1 ขึ้นไป');
            $('vNo').focus();
            return;
        }
        if (values.effective_from && values.effective_to && values.effective_to < values.effective_from) {
            setFieldError($('vTo'), 'วันสิ้นสุดต้องไม่ก่อนวันเริ่มใช้');
            $('vTo').focus();
            return;
        }

        var btn = versionForm.querySelector('button[type="submit"]');
        setBusy(btn, true);
        Api.post('/programs/' + encodeURIComponent(programId) + '/versions', values).then(function (res) {
            setBusy(btn, false);
            if (res.ok) {
                hideModal();
                loadVersions(res.data.id_program_versions).then(function () {
                    rememberVersion();
                    loadCourses();
                });
                return;
            }
            if (res.error.code === 'DUPLICATE_VERSION') {
                setFieldError($('vNo'), 'ฉบับที่ ' + values.version_no + ' มีอยู่แล้วในหลักสูตรนี้');
                $('vNo').focus();
            } else if (res.error.code === 'INVALID_DATE_RANGE') {
                setFieldError($('vTo'), 'วันสิ้นสุดต้องไม่ก่อนวันเริ่มใช้');
                $('vTo').focus();
            } else {
                setAlert(versionError, res.error.message);
            }
        });
    });

    // ---------- รายวิชา ----------
    var allCourses = [];
    var courseById = {};
    var groups = null;
    var bindings = [];
    var questionCount = null;
    var offeringByBinding = {};
    var selectedTerm = null;
    var groupParam = new URLSearchParams(window.location.search).get('group') || '';
    if (!/^[1-9]\d*$/.test(groupParam)) {
        groupParam = '';
    }

    function loadCatalog() {
        return Promise.all([
            Api.get('/courses'),
            Api.can('course.manage') ? Api.get('/course-groups') : Promise.resolve({ ok: false }),
            Api.can('question.manage') ? Api.get('/questions') : Promise.resolve({ ok: false })
        ]).then(function (r) {
            allCourses = r[0].ok ? (r[0].data.courses || []) : [];
            courseById = {};
            allCourses.forEach(function (c) { courseById[c.id_courses] = c; });
            groups = r[1].ok ? (r[1].data.course_groups || []) : null;
            questionCount = null;
            if (r[2].ok) {
                questionCount = {};
                (r[2].data.questions || []).forEach(function (q) {
                    questionCount[q.courses_id] = (questionCount[q.courses_id] || 0) + 1;
                });
            }
        });
    }

    // ---------- ภาคการศึกษา ----------
    var offeringLabels = { open: 'เปิดสอน', completed: 'สิ้นสุดภาค', closed: 'ปิดแล้ว', archived: 'จัดเก็บแล้ว' };
    var termStatusLabels = { active: 'ภาคปัจจุบัน', upcoming: 'ภาคถัดไป', inactive: 'สิ้นสุดแล้ว', archived: 'สิ้นสุดแล้ว' };
    var termOrder = { active: 0, upcoming: 1, inactive: 2, archived: 2 };

    function loadOfferings() {
        offeringByBinding = {};
        if (!selectedTerm) {
            return Promise.resolve();
        }
        return Api.get('/course-offerings?academic_terms_id=' + encodeURIComponent(selectedTerm)).then(function (res) {
            (res.ok ? (res.data.course_offerings || []) : []).forEach(function (o) {
                offeringByBinding[o.program_version_courses_id] = o;
            });
        });
    }

    function syncTermLinks() {
        var params = new URLSearchParams(window.location.search);
        if (selectedTerm) {
            params.set('term', selectedTerm);
        }
        window.history.replaceState(null, '', window.location.pathname + '?' + params.toString());
    }

    function selectTerm(id) {
        selectedTerm = id;
        $('termSelect').value = String(id);
        syncTermLinks();
    }

    function loadTerms() {
        var select = $('termSelect');
        return Api.get('/academic-terms').then(function (res) {
            select.textContent = '';
            var terms = res.ok ? (res.data.academic_terms || []) : [];
            if (!terms.length) {
                select.appendChild(option('', res.ok ? 'ยังไม่มีภาคการศึกษา' : res.error.message));
                select.disabled = true;
                return;
            }
            terms.sort(function (a, b) {
                return (termOrder[a.status] - termOrder[b.status])
                    || (b.academic_year - a.academic_year)
                    || (b.term_no - a.term_no);
            });
            terms.forEach(function (t) {
                var o = option(t.id_academic_terms, t.term_no + '/' + t.academic_year + ' · ' + (termStatusLabels[t.status] || t.status));
                o.dataset.short = t.term_no + '/' + t.academic_year;
                select.appendChild(o);
            });
            var wanted = select.dataset.term;
            var initial = terms.filter(function (t) { return String(t.id_academic_terms) === wanted; })[0]
                || terms.filter(function (t) { return t.status === 'active'; })[0]
                || terms[0];
            selectTerm(initial.id_academic_terms);
        });
    }

    $('termSelect').addEventListener('change', function () {
        selectTerm(this.value);
        loadOfferings().then(renderCourses);
    });

    function termShort() {
        var o = $('termSelect').selectedOptions[0];
        return o && o.dataset.short ? o.dataset.short : '';
    }

    function icon(name) {
        var src = $('pgIcons') && $('pgIcons').content.querySelector('[data-i="' + name + '"] svg');
        return src ? src.cloneNode(true) : document.createTextNode('');
    }

    function iconAct(tag, name, label) {
        var n = el(tag, 'qb-act');
        if (tag === 'button') {
            n.type = 'button';
        }
        n.title = label;
        n.setAttribute('aria-label', label);
        n.appendChild(icon(name));
        return n;
    }

    function termTitle() {
        return termShort() ? 'ภาค ' + termShort() : 'ภาคที่เลือก';
    }

    function openOffering(btn, b) {
        var termText = termShort();
        UI.ask('สอน ' + b.course_code + ' ' + b.course_name + ' ในภาค ' + termText + '?\nระบบจะสร้างรายวิชาที่เปิดสอนในภาคนี้ แล้วพาไปเพิ่มกลุ่มเรียนและผู้สอนต่อ', 'เปิดสอนภาคนี้').then(function (yes) {
            if (!yes) {
                return;
            }
            setBusy(btn, true);
            Api.post('/course-offerings', {
                program_version_courses_id: Number(b.id_program_version_courses),
                academic_terms_id: Number(selectedTerm),
                pass_percent: null,
                status: 'open'
            }).then(function (res) {
                if (!res.ok) {
                    setBusy(btn, false);
                    return;
                }
                var o = res.data.course_offering || {};
                UI.flash('เปิดสอน ' + b.course_code + ' ภาค ' + termText + ' แล้ว · ต่อไปเพิ่มกลุ่มเรียนและผู้สอน');
                window.location.href = Api.url('/course-offerings?offering=' + encodeURIComponent(o.id_course_offerings));
            });
        });
    }

    function yearSemLabel(b) {
        var parts = [];
        if (b.year_level) {
            parts.push('ปี ' + b.year_level);
        }
        if (b.semester_no) {
            parts.push('ภาค ' + b.semester_no);
        }
        return parts.length ? parts.join(' · ') : '—';
    }

    // ---------- กลุ่มวิชา ----------
    var groupBy = 'year';

    function groupOf(b) {
        var c = courseById[b.courses_id] || {};
        return { id: c.course_groups_id ? String(c.course_groups_id) : '0', name: c.course_group_name || 'ไม่ระบุกลุ่ม' };
    }

    function byName(a, b) {
        return String(a.name).localeCompare(String(b.name), 'th');
    }

    function groupList() {
        var map = {};
        bindings.forEach(function (b) {
            var g = groupOf(b);
            if (!map[g.id]) {
                map[g.id] = { id: g.id, name: g.name, items: [] };
            }
            map[g.id].items.push(b);
        });
        return Object.keys(map).map(function (k) { return map[k]; }).sort(byName);
    }

    function groupTone(id) {
        var ids = (groups ? groups.map(function (g) { return String(g.id_course_groups); }) : groupList().map(function (g) { return g.id; }))
            .sort(function (a, b) { return a - b; });
        var i = ids.indexOf(String(id));
        return 'pg-tone--' + ((i < 0 ? Number(id) || 0 : i) % 6);
    }

    function groupTag(g) {
        return el('span', 'pg-gtag ' + groupTone(g.id), g.name);
    }

    function groupDot(id) {
        var dot = el('span', 'pg-gchip__dot ' + groupTone(id));
        dot.setAttribute('aria-hidden', 'true');
        return dot;
    }

    function groupHref(id) {
        var params = new URLSearchParams(window.location.search);
        params.delete('tab');
        if (id) {
            params.set('group', id);
        } else {
            params.delete('group');
        }
        var qs = params.toString();
        return window.location.pathname + (qs ? '?' + qs : '');
    }

    function scoped() {
        return groupParam ? bindings.filter(function (b) { return groupOf(b).id === groupParam; }) : bindings;
    }

    function renderGroupChips() {
        var box = $('groupChips');
        var list = groupList();
        box.textContent = '';
        box.hidden = !list.length;
        [{ id: '', name: 'ทุกกลุ่มวิชา', items: bindings }].concat(list).forEach(function (g) {
            var on = groupParam === g.id;
            var b = el('button', 'pg-gchip' + (on ? ' is-on' : ''));
            b.type = 'button';
            b.dataset.group = g.id;
            b.setAttribute('aria-pressed', String(on));
            if (g.id) {
                b.appendChild(groupDot(g.id));
            }
            b.appendChild(el('span', '', g.name));
            b.appendChild(el('b', 'pg-gchip__n', String(g.items.length)));
            box.appendChild(b);
        });
    }

    function setGroup(id) {
        groupParam = id || '';
        window.history.replaceState(null, '', groupHref(groupParam));
        renderCourses();
        var on = $('groupChips').querySelector('[aria-pressed="true"]');
        if (on) {
            on.focus();
        }
    }

    $('groupChips').addEventListener('click', function (e) {
        var b = e.target.closest('[data-group]');
        if (b) {
            setGroup(b.dataset.group);
        }
    });

    document.querySelectorAll('[data-by]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            groupBy = btn.dataset.by;
            document.querySelectorAll('[data-by]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === btn)); });
            renderCourses();
        });
    });

    function sortRows(rows) {
        var yr = function (b) { return (b.year_level || 99) * 10 + (b.semester_no || 9); };
        return rows.slice().sort(function (a, b) {
            var g = groupBy === 'group' ? byName(groupOf(a), groupOf(b)) : 0;
            return g || yr(a) - yr(b) || String(a.course_code).localeCompare(String(b.course_code));
        });
    }

    function sectionOf(b) {
        if (groupBy === 'group') {
            var g = groupOf(b);
            return { key: 'g' + g.id, label: g.name, dot: g.id };
        }
        if (!b.year_level) {
            return { key: 'y0', label: 'ยังไม่ระบุชั้นปี', dot: '' };
        }
        return { key: 'y' + b.year_level + '-' + (b.semester_no || 0), label: 'ชั้นปีที่ ' + b.year_level + (b.semester_no ? ' · ภาคการศึกษาที่ ' + b.semester_no : ''), dot: '' };
    }

    function renderCourses() {
        if (groupParam && !groupList().some(function (g) { return g.id === groupParam; })) {
            groupParam = '';
        }
        renderGroupChips();
        var year = $('courseYear').value;
        var q = $('courseSearch').value.trim().toLowerCase();
        var rows = sortRows(scoped().filter(function (b) {
            if (year !== '' && String(b.year_level || '') !== year) {
                return false;
            }
            return q === '' || (b.course_code + ' ' + b.course_name + ' ' + groupOf(b).name).toLowerCase().indexOf(q) !== -1;
        }));

        var opened = bindings.filter(function (b) { return offeringByBinding[b.id_program_version_courses]; }).length;
        $('courseTabCount').textContent = '(' + bindings.length + ')';
        $('pgStatAll').textContent = bindings.length;
        $('pgStatOpen').textContent = selectedTerm ? opened : '—';
        $('pgStatOpenLabel').textContent = selectedTerm ? 'เปิดสอน' + termTitle() : 'เปิดสอนภาคนี้';
        $('pgStatWait').textContent = selectedTerm ? bindings.length - opened : '—';
        $('courseCount').textContent = 'แสดง ' + rows.length + ' จาก ' + bindings.length + ' รายวิชา';

        var box = $('courseTable');
        document.querySelector('.pg-filters').hidden = !bindings.length;
        if (!bindings.length) {
            box.textContent = '';
            var first = el('div', 'empty pg-first');
            first.appendChild(icon('folder'));
            first.appendChild(el('b', '', 'ยังไม่มีรายวิชาในหลักสูตรนี้'));
            first.appendChild(el('span', 'muted', 'เพิ่มรายวิชาพร้อมชั้นปีและภาคที่เรียน แล้วค่อยเปิดสอนในภาคการศึกษา'));
            var firstBtn = el('button', 'btn btn--primary', '+ เพิ่มรายวิชาแรก');
            firstBtn.type = 'button';
            firstBtn.disabled = !versions.length;
            firstBtn.addEventListener('click', function () { openCourse(firstBtn, null); });
            first.appendChild(firstBtn);
            box.appendChild(first);
            return;
        }
        if (!rows.length) {
            messageBox(box, 'ไม่พบรายวิชาที่ตรงกับเงื่อนไข');
            return;
        }

        box.textContent = '';
        var table = el('table', 'table qb-table pg-table');
        var head  = el('tr');
        var cols = [['รายวิชา', ''], [termTitle(), ''], ['ผู้ประสานงาน', ''], ['กลุ่มเรียน', 'center'], ['ข้อสอบ', 'num'], ['จัดการ', 'center']];
        if (groupBy === 'group') {
            cols.splice(1, 0, ['ชั้นปี · ภาค', '']);
        }
        if (questionCount === null) {
            cols = cols.filter(function (col) { return col[0] !== 'ข้อสอบ'; });
        }
        cols.forEach(function (col) {
            var th = el('th', col[1], col[0]);
            th.scope = 'col';
            head.appendChild(th);
        });
        table.appendChild(el('thead')).appendChild(head);

        var counts = {};
        rows.forEach(function (b) {
            var k = sectionOf(b).key;
            counts[k] = (counts[k] || 0) + 1;
        });
        var body = table.appendChild(el('tbody'));
        var lastKey = null;
        rows.forEach(function (b) {
            var course = courseById[b.courses_id] || {};
            var sec = sectionOf(b);
            if (sec.key !== lastKey) {
                lastKey = sec.key;
                var str = el('tr', 'pg-table__sec');
                var sth = el('th');
                sth.colSpan = cols.length;
                sth.scope = 'colgroup';
                if (sec.dot) {
                    sth.appendChild(groupDot(sec.dot));
                }
                sth.appendChild(el('span', '', sec.label));
                sth.appendChild(el('small', '', counts[sec.key] + ' รายวิชา'));
                str.appendChild(sth);
                body.appendChild(str);
            }
            var offering = offeringByBinding[b.id_program_version_courses] || null;
            var tr = el('tr');

            var nameCell = el('td', 'course-cell');
            if (offering) {
                var nameLink = el('a', 'course-cell__link', b.course_name);
                nameLink.href = Api.url('/courses?offering=' + encodeURIComponent(offering.id_course_offerings));
                nameCell.appendChild(nameLink);
            } else {
                nameCell.appendChild(el('b', '', b.course_name));
            }
            var meta = el('small', 'pg-cmeta', b.course_code);
            if (groupBy === 'year') {
                meta.appendChild(groupTag(groupOf(b)));
            }
            nameCell.appendChild(meta);
            tr.appendChild(nameCell);
            if (groupBy === 'group') {
                tr.appendChild(el('td', 'nowrap', yearSemLabel(b)));
            }

            var stateCell = el('td', 'nowrap');
            if (offering) {
                stateCell.appendChild(el('span', 'badge badge--offering-' + offering.status, offeringLabels[offering.status] || offering.status));
            } else if (selectedTerm && Api.can('course.manage')) {
                var openBtn = el('button', 'btn btn--secondary btn--sm pg-open', '+ เปิดสอนภาคนี้');
                openBtn.type = 'button';
                openBtn.setAttribute('aria-label', 'เปิดสอน ' + b.course_name + ' ในภาคที่เลือก');
                openBtn.addEventListener('click', function () { openOffering(openBtn, b); });
                stateCell.appendChild(openBtn);
            } else {
                stateCell.appendChild(el('span', 'muted', 'ยังไม่เปิดสอน'));
            }
            tr.appendChild(stateCell);

            var coordCell = el('td', '', offering ? 'กำลังโหลด…' : '—');
            if (offering) {
                coordCell.dataset.offering = offering.id_course_offerings;
            }
            tr.appendChild(coordCell);
            tr.appendChild(el('td', 'center', offering ? String(offering.sections_count) : '—'));
            if (questionCount !== null) {
                tr.appendChild(el('td', 'num nowrap', (questionCount[b.courses_id] || 0) + ' ข้อ'));
            }

            var actions = el('td', 'qb-actions');
            if (offering) {
                var view = iconAct('a', 'eye', 'ดูรายวิชา ' + b.course_name);
                view.href = Api.url('/courses?offering=' + encodeURIComponent(offering.id_course_offerings));
                var groupsLink = iconAct('a', 'users', 'กลุ่มเรียนและผู้สอนของ ' + b.course_name);
                groupsLink.href = Api.url('/course-offerings?offering=' + encodeURIComponent(offering.id_course_offerings));
                actions.appendChild(view);
                actions.appendChild(groupsLink);
            }
            var edit = iconAct('button', 'pencil', 'แก้ไขข้อมูลรายวิชา ' + b.course_name);
            edit.addEventListener('click', function () { openCourse(edit, b); });
            actions.appendChild(edit);
            tr.appendChild(actions);

            body.appendChild(tr);
        });
        box.appendChild(el('div', 'table-wrap')).appendChild(table);
        fillCoordinators();
    }

    // ---------- ผู้ประสานงาน ----------
    var coordinatorCache = {};

    function loadCoordinator(offeringId) {
        if (!coordinatorCache[offeringId]) {
            coordinatorCache[offeringId] = Api.get('/course-offerings/' + encodeURIComponent(offeringId) + '/sections').then(function (res) {
                var sections = res.ok ? (res.data.sections || []) : [];
                return Promise.all(sections.map(function (s) {
                    return Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/staff');
                }));
            }).then(function (results) {
                var staff = [];
                results.forEach(function (r) {
                    if (r.ok) {
                        staff = staff.concat(r.data.staff || []);
                    }
                });
                var pick = staff.filter(function (s) { return s.staff_role === 'coordinator'; })[0]
                    || staff.filter(function (s) { return s.staff_role === 'teacher'; })[0];
                return pick ? pick.display_name : '—';
            });
        }
        return coordinatorCache[offeringId];
    }

    function fillCoordinators() {
        $('courseTable').querySelectorAll('td[data-offering]').forEach(function (td) {
            loadCoordinator(td.dataset.offering).then(function (name) {
                td.textContent = name;
            });
        });
    }

    function fillYearFilter() {
        var select = $('courseYear');
        var keep = select.value;
        var years = {};
        bindings.forEach(function (b) {
            if (b.year_level) {
                years[b.year_level] = true;
            }
        });
        select.textContent = '';
        select.appendChild(option('', 'ทุกชั้นปี'));
        Object.keys(years).sort(function (a, b) { return a - b; }).forEach(function (y) {
            select.appendChild(option(y, 'ปี ' + y));
        });
        select.value = years[keep] ? keep : '';
    }

    function setAddEnabled(on) {
        document.querySelectorAll('[data-course-add]').forEach(function (b) { b.disabled = !on; });
    }

    function loadCourses() {
        var pvId = $('sVersion').value;
        var box = $('courseTable');
        if (!versions.length || !pvId) {
            bindings = [];
            setAddEnabled(false);
            renderGroupChips();
            $('courseTabCount').textContent = '(0)';
            $('courseCount').textContent = '';
            messageBox(box, 'ยังไม่มีฉบับหลักสูตร · เพิ่มฉบับที่แท็บ "ตั้งค่าหลักสูตร" ก่อน จึงจะเพิ่มรายวิชาได้');
            return Promise.resolve();
        }
        box.textContent = '';
        box.appendChild(el('p', 'muted', 'กำลังโหลด…'));
        return Api.get('/program-versions/' + encodeURIComponent(pvId) + '/courses').then(function (res) {
            if (!res.ok) {
                messageBox(box, res.error.message, 'error');
                return;
            }
            bindings = res.data.courses || [];
            setAddEnabled(true);
            fillYearFilter();
            renderCourses();
        });
    }

    $('sVersion').addEventListener('change', function () {
        renderSettingsVersions();
        showProgramSub();
        rememberVersion();
        loadCourses();
    });

    settingsForm.addEventListener('reset', function () {
        clearForm(settingsForm, settingsError);
    });
    $('courseYear').addEventListener('change', renderCourses);
    $('courseSearch').addEventListener('input', renderCourses);

    // ---------- ฟอร์มรายวิชา ----------
    var courseModal = $('courseModal');
    var courseForm  = $('courseForm');
    var courseError = $('courseFormError');
    var cf = courseForm.elements;

    function currentMode() {
        var checked = courseForm.querySelector('input[name="mode"]:checked');
        return checked ? checked.value : 'new';
    }

    function applyMode() {
        var editing = cf.binding_id.value !== '';
        var mode = editing ? 'new' : currentMode();
        $('courseModeGroup').hidden = editing || !groups;
        $('courseExistingField').hidden = mode !== 'existing';
        $('courseNewFields').hidden = mode === 'existing';
        $('courseGroupField').hidden = mode === 'existing';
        $('courseInfoHead').hidden = mode === 'existing';
        $('courseRemoveBtn').hidden = !editing;
    }

    $('courseRemoveBtn').addEventListener('click', function () {
        var b = bindings.filter(function (x) { return String(x.id_program_version_courses) === cf.binding_id.value; })[0];
        if (!b) {
            return;
        }
        UI.ask('นำ "' + b.course_code + ' ' + b.course_name + '" ออกจากฉบับหลักสูตรนี้?\nรายวิชายังอยู่ในระบบ').then(function (yes) {
            if (!yes) {
                return;
            }
            var btn = $('courseRemoveBtn');
            setBusy(btn, true);
            Api.remove('/program-version-courses/' + encodeURIComponent(b.id_program_version_courses)).then(function (res) {
                setBusy(btn, false);
                if (res.ok) {
                    hideModal();
                    loadCourses();
                    return;
                }
                setAlert(courseError, res.error.message);
            });
        });
    });

    courseForm.addEventListener('change', function (e) {
        if (e.target.name === 'mode') {
            applyMode();
        }
    });

    function fillGroupSelect(selected) {
        var select = $('cGroup');
        select.textContent = '';
        select.appendChild(option('', 'เลือกกลุ่มวิชา'));
        (groups || []).forEach(function (g) {
            select.appendChild(option(g.id_course_groups, g.name));
        });
        select.value = selected || '';
    }

    function fillExistingSelect() {
        var bound = {};
        bindings.forEach(function (b) { bound[b.courses_id] = true; });
        var select = $('cExisting');
        select.textContent = '';
        select.appendChild(option('', 'เลือกรายวิชา'));
        allCourses.filter(function (c) { return !bound[c.id_courses]; })
            .sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); })
            .forEach(function (c) { select.appendChild(option(c.id_courses, c.code + ' ' + c.name)); });
    }

    function openCourse(trigger, binding) {
        courseForm.reset();
        clearForm(courseForm, courseError);
        var version = currentVersion();
        $('courseModalSub').textContent = binding
            ? binding.course_code + ' ' + binding.course_name + ' · ' + panel.dataset.name
            : 'เพิ่มเข้าหลักสูตร ' + panel.dataset.name + (version ? ' · ฉบับที่ ' + version.version_no : '');
        cf.binding_id.value = binding ? binding.id_program_version_courses : '';
        cf.course_id.value  = binding ? binding.courses_id : '';
        $('courseModalTitle').textContent = binding ? 'แก้ไขข้อมูลรายวิชา' : 'เพิ่มรายวิชา';

        var course = binding ? (courseById[binding.courses_id] || {}) : {};
        fillGroupSelect(binding ? course.course_groups_id : groupParam);
        fillExistingSelect();
        if (!groups && !binding) {
            courseForm.querySelector('input[name="mode"][value="existing"]').checked = true;
        }
        $('cCode').value = binding ? binding.course_code : '';
        $('cName').value = binding ? binding.course_name : '';
        $('cYear').value = binding && binding.year_level ? binding.year_level : '';
        $('cSemester').value = binding && binding.semester_no ? binding.semester_no : '';
        applyMode();
        showModal(courseModal, trigger, currentMode() === 'existing' && !binding ? $('cExisting') : $('cCode'));
    }

    document.querySelectorAll('[data-course-add]').forEach(function (btn) {
        btn.addEventListener('click', function () { openCourse(btn, null); });
    });

    function bindingValues() {
        return {
            year_level: $('cYear').value === '' ? null : parseInt($('cYear').value, 10),
            semester_no: $('cSemester').value === '' ? null : parseInt($('cSemester').value, 10)
        };
    }

    function showCourseError(res) {
        var code = res.error.code;
        if (code === 'DUPLICATE_COURSE_CODE') {
            setFieldError($('cCode'), res.error.message);
            $('cCode').focus();
        } else if (code === 'DUPLICATE_BINDING') {
            setFieldError($('cExisting'), res.error.message);
            $('cExisting').focus();
        } else if (code === 'GROUP_NOT_FOUND') {
            setFieldError($('cGroup'), res.error.message);
            $('cGroup').focus();
        } else {
            setAlert(courseError, res.error.message);
        }
    }

    function validateCourseFields() {
        var ok = true;
        [['cCode', 'กรุณากรอกรหัสวิชา'], ['cName', 'กรุณากรอกชื่อวิชา'], ['cGroup', 'กรุณาเลือกกลุ่มวิชา']].forEach(function (f) {
            var input = $(f[0]);
            if (input.value.trim() === '') {
                setFieldError(input, f[1]);
                if (ok) {
                    input.focus();
                }
                ok = false;
            }
        });
        return ok;
    }

    courseForm.addEventListener('submit', function (e) {
        e.preventDefault();
        clearForm(courseForm, courseError);

        var pvId = $('sVersion').value;
        var bindingId = cf.binding_id.value;
        var mode = bindingId ? 'edit' : currentMode();
        var courseValues = {
            code: $('cCode').value.trim().toUpperCase(),
            name: $('cName').value.trim(),
            course_groups_id: $('cGroup').value === '' ? null : parseInt($('cGroup').value, 10)
        };

        if (mode === 'existing' && $('cExisting').value === '') {
            setFieldError($('cExisting'), 'กรุณาเลือกรายวิชา');
            $('cExisting').focus();
            return;
        }
        if (mode !== 'existing' && !validateCourseFields()) {
            return;
        }

        var btn = courseForm.querySelector('button[type="submit"]');
        setBusy(btn, true);

        var done = function (res) {
            setBusy(btn, false);
            if (res.ok) {
                hideModal();
                loadCatalog().then(loadCourses);
                return;
            }
            showCourseError(res);
        };

        if (mode === 'edit') {
            Api.post('/courses/' + encodeURIComponent(cf.course_id.value), courseValues).then(function (res) {
                if (!res.ok) {
                    return done(res);
                }
                Api.post('/program-version-courses/' + encodeURIComponent(bindingId), bindingValues()).then(done);
            });
        } else if (mode === 'existing') {
            var payload = bindingValues();
            payload.courses_id = parseInt($('cExisting').value, 10);
            Api.post('/program-versions/' + encodeURIComponent(pvId) + '/courses', payload).then(done);
        } else {
            Api.post('/courses', courseValues).then(function (res) {
                if (!res.ok) {
                    return done(res);
                }
                var payload = bindingValues();
                payload.courses_id = res.data.course.id_courses;
                Api.post('/program-versions/' + encodeURIComponent(pvId) + '/courses', payload).then(function (bind) {
                    if (!bind.ok) {
                        bind.error.message = 'สร้างรายวิชาแล้ว แต่ยังผูกกับหลักสูตรไม่ได้ · ' + bind.error.message;
                    }
                    done(bind);
                });
            });
        }
    });

    // ---------- จัดการกลุ่มวิชา ----------
    var groupModal = $('groupManageModal');
    var groupNewForm = $('groupNewForm');
    var groupEditing = '';

    function cleanName(v) {
        return String(v || '').trim().replace(/\s+/g, ' ');
    }

    function sameName(a, b) {
        return cleanName(a).toLowerCase() === cleanName(b).toLowerCase();
    }

    function findGroup(id) {
        return (groups || []).filter(function (x) { return String(x.id_course_groups) === String(id); })[0] || null;
    }

    function renderGroupList() {
        var ul = $('groupList');
        ul.textContent = '';
        var list = (groups || []).slice().sort(byName);
        if (!list.length) {
            ul.appendChild(el('li', 'pg-glist__empty', 'ยังไม่มีกลุ่มวิชา · เพิ่มกลุ่มแรกด้านบน'));
        }
        list.forEach(function (g) {
            var id = String(g.id_course_groups);
            var n = +g.courses_count || 0;
            var li = el('li', 'pg-glist__item');
            li.appendChild(groupDot(id));
            var acts = el('span', 'pg-glist__acts');
            if (groupEditing === id) {
                var input = el('input', 'input');
                input.id = 'gEditName';
                input.maxLength = 100;
                input.value = g.name;
                input.setAttribute('aria-label', 'ชื่อใหม่ของกลุ่ม ' + g.name);
                li.appendChild(input);
                var cancel = el('button', 'btn btn--ghost btn--sm', 'ยกเลิก');
                cancel.type = 'button';
                cancel.dataset.gCancel = id;
                var save = el('button', 'btn btn--primary btn--sm', 'บันทึก');
                save.type = 'button';
                save.dataset.gSave = id;
                acts.appendChild(cancel);
                acts.appendChild(save);
            } else {
                var text = el('span', 'pg-glist__text');
                text.appendChild(el('b', '', g.name));
                text.appendChild(el('small', '', n ? n + ' รายวิชา (รวมทุกหลักสูตร)' : 'ยังไม่มีรายวิชา'));
                li.appendChild(text);
                var edit = el('button', 'btn btn--ghost btn--sm', 'แก้ชื่อ');
                edit.type = 'button';
                edit.dataset.gEdit = id;
                edit.setAttribute('aria-label', 'แก้ชื่อกลุ่ม ' + g.name);
                var del = el('button', 'btn btn--ghost btn--sm pg-glist__del', 'ลบ');
                del.type = 'button';
                del.dataset.gDel = id;
                del.disabled = n > 0;
                del.setAttribute('aria-label', n ? 'ลบกลุ่ม ' + g.name + ' ไม่ได้ เพราะยังมีรายวิชา' : 'ลบกลุ่ม ' + g.name);
                acts.appendChild(edit);
                acts.appendChild(del);
            }
            li.appendChild(acts);
            ul.appendChild(li);
        });
    }

    function refreshGroups(message) {
        return loadCatalog().then(function () {
            renderGroupList();
            renderCourses();
            if (message) {
                UI.toast(message);
            }
        });
    }

    function groupFail(res) {
        setAlert($('groupManageError'), (res.error && res.error.message) || 'บันทึกไม่สำเร็จ');
    }

    function focusEdit(id) {
        var b = $('groupList').querySelector('[data-g-edit="' + id + '"]');
        if (b) {
            b.focus();
        }
    }

    if ($('groupManageBtn')) {
        $('groupManageBtn').addEventListener('click', function () {
            groupEditing = '';
            groupNewForm.reset();
            clearForm(groupNewForm, $('groupManageError'));
            renderGroupList();
            showModal(groupModal, $('groupManageBtn'), $('gNewName'));
        });
    }

    groupNewForm.addEventListener('submit', function (e) {
        e.preventDefault();
        clearForm(groupNewForm, $('groupManageError'));
        var name = cleanName($('gNewName').value);
        if (!name) {
            setFieldError($('gNewName'), 'กรุณากรอกชื่อกลุ่มวิชา');
            $('gNewName').focus();
            return;
        }
        if ((groups || []).some(function (g) { return sameName(g.name, name); })) {
            setFieldError($('gNewName'), 'มีกลุ่มวิชาชื่อนี้อยู่แล้ว');
            $('gNewName').focus();
            return;
        }
        var btn = groupNewForm.querySelector('button[type="submit"]');
        setBusy(btn, true);
        Api.post('/course-groups', { name: name }, { quiet: true }).then(function (res) {
            setBusy(btn, false);
            if (!res.ok) {
                if (res.error && (res.error.code === 'DUPLICATE_GROUP' || res.error.code === 'VALIDATION_ERROR')) {
                    setFieldError($('gNewName'), res.error.message);
                    $('gNewName').focus();
                } else {
                    groupFail(res);
                }
                return;
            }
            $('gNewName').value = '';
            refreshGroups('เพิ่มกลุ่ม "' + name + '" แล้ว').then(function () { $('gNewName').focus(); });
        });
    });

    function cancelEdit() {
        var id = groupEditing;
        groupEditing = '';
        renderGroupList();
        focusEdit(id);
    }

    function saveGroupName(id) {
        var input = $('gEditName');
        var g = findGroup(id);
        var name = cleanName(input.value);
        $('groupManageError').hidden = true;
        if (!name) {
            setAlert($('groupManageError'), 'กรุณากรอกชื่อกลุ่มวิชา');
            input.focus();
            return;
        }
        if (g && name === g.name) {
            cancelEdit();
            return;
        }
        if ((groups || []).some(function (x) { return String(x.id_course_groups) !== id && sameName(x.name, name); })) {
            setAlert($('groupManageError'), 'มีกลุ่มวิชาชื่อนี้อยู่แล้ว');
            input.focus();
            return;
        }
        var btn = $('groupList').querySelector('[data-g-save="' + id + '"]');
        setBusy(btn, true);
        Api.post('/course-groups/' + encodeURIComponent(id), { name: name }, { quiet: true }).then(function (res) {
            setBusy(btn, false);
            if (!res.ok) {
                groupFail(res);
                input.focus();
                return;
            }
            groupEditing = '';
            refreshGroups('เปลี่ยนชื่อกลุ่มเป็น "' + name + '" แล้ว').then(function () { focusEdit(id); });
        });
    }

    function deleteGroup(id) {
        var g = findGroup(id);
        var name = g ? g.name : '';
        UI.ask('ลบกลุ่มวิชา "' + name + '"?\nลบแล้วกู้คืนไม่ได้', 'ลบกลุ่ม').then(function (yes) {
            if (!yes) {
                return;
            }
            Api.remove('/course-groups/' + encodeURIComponent(id), { quiet: true }).then(function (res) {
                if (!res.ok) {
                    groupFail(res);
                    return;
                }
                refreshGroups('ลบกลุ่มวิชา "' + name + '" แล้ว').then(function () { $('gNewName').focus(); });
            });
        });
    }

    $('groupList').addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) {
            return;
        }
        if (b.dataset.gEdit) {
            groupEditing = b.dataset.gEdit;
            $('groupManageError').hidden = true;
            renderGroupList();
            $('gEditName').focus();
            $('gEditName').select();
        } else if (b.dataset.gCancel) {
            cancelEdit();
        } else if (b.dataset.gSave) {
            saveGroupName(b.dataset.gSave);
        } else if (b.dataset.gDel) {
            deleteGroup(b.dataset.gDel);
        }
    });

    $('groupList').addEventListener('keydown', function (e) {
        if (e.target.id !== 'gEditName') {
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            saveGroupName(groupEditing);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            cancelEdit();
        }
    });

    // ---------- ลบหลักสูตร ----------
    $('programDeleteBtn').addEventListener('click', function () {
        var btn = $('programDeleteBtn');
        var box = $('deleteError');
        box.hidden = true;
        UI.ask('ลบหลักสูตร "' + panel.dataset.name + '"?\nลบแล้วกู้คืนไม่ได้').then(function (yes) {
            if (!yes) {
                return;
            }
            setBusy(btn, true);
            Api.remove('/programs/' + encodeURIComponent(programId)).then(function (res) {
                if (res.ok) {
                    window.location.href = Api.url('/programs');
                    return;
                }
                setBusy(btn, false);
                box.textContent = res.error.code === 'PROGRAM_IN_USE'
                    ? 'ลบไม่ได้เพราะหลักสูตรนี้มีฉบับหลักสูตรแล้ว · ให้เปลี่ยนสถานะเป็น "ปิดใช้งาน" หรือ "จัดเก็บแล้ว" แทน'
                    : res.error.message;
                box.hidden = false;
            });
        });
    });

    // ---------- เริ่มต้น ----------
    Promise.all([
        loadVersions(new URLSearchParams(window.location.search).get('version')),
        loadCatalog(),
        loadTerms().then(loadOfferings)
    ]).then(function (r) {
        if (r[0]) {
            loadCourses();
        }
    });
})();
