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
        statusFilter.addEventListener('change', function () {
            var want = statusFilter.value;
            var shown = 0;
            programRows.forEach(function (tr) {
                tr.hidden = want !== '' && tr.dataset.status !== want;
                if (!tr.hidden) {
                    shown++;
                }
            });
            $('programEmpty').hidden = shown > 0;
            $('programCount').textContent = shown === programRows.length
                ? 'ทั้งหมด ' + programRows.length + ' หลักสูตร'
                : 'แสดง ' + shown + ' จาก ' + programRows.length + ' หลักสูตร';
        });
    }

    // ---------- เพิ่มหลักสูตร ----------
    var programModal = $('programModal');
    var programForm  = $('programForm');
    var programError = $('programFormError');

    var created = null;

    function goToCreated() {
        window.location.href = Api.url('/programs?program=' + created.programId);
    }

    function startMode() {
        var picked = programForm.querySelector('input[name="start"]:checked');
        return picked ? picked.value : 'empty';
    }

    function lockProgramInfo(locked) {
        $('pName').readOnly = locked;
        $('pCode').readOnly = locked;
        $('pStatus').disabled = locked;
        $('pVersionNo').readOnly = locked;
        $('pDuration').readOnly = locked;
    }

    document.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-program-new]');
        if (btn && programModal) {
            programForm.reset();
            clearForm(programForm, programError);
            lockProgramInfo(false);
            $('pCopyFields').hidden = true;
            loadSourceVersions();
            showModal(programModal, btn, $('pName'));
        }
    });

    // ---------- ฉบับต้นทาง ----------
    function loadSourceVersions() {
        var programSel = $('pSrcProgram');
        var versionSel = $('pSrcVersion');
        var hint       = $('pSrcVersionHint');
        var id         = programSel.value;

        setFieldError(versionSel, '');
        versionSel.textContent = '';
        versionSel.disabled = true;
        hint.textContent = '';
        if (!id) {
            versionSel.appendChild(option('', 'เลือกหลักสูตรก่อน'));
            return;
        }
        versionSel.appendChild(option('', 'กำลังโหลด…'));

        Api.get('/programs/' + encodeURIComponent(id) + '/versions').then(function (res) {
            if (programSel.value !== id) {
                return;
            }
            versionSel.textContent = '';
            if (!res.ok) {
                versionSel.appendChild(option('', 'โหลดฉบับไม่สำเร็จ'));
                setFieldError(versionSel, res.error.message);
                return;
            }
            var list = (res.data.versions || []).slice().sort(function (a, b) { return b.version_no - a.version_no; });
            if (!list.length) {
                versionSel.appendChild(option('', 'ยังไม่มีฉบับ'));
                hint.textContent = 'หลักสูตรนี้ยังไม่มีฉบับให้คัดลอก';
                return;
            }
            list.forEach(function (v) {
                versionSel.appendChild(option(v.id_program_versions, 'ฉบับที่ ' + v.version_no + ' · ' + (statusLabels[v.status] || v.status)));
            });
            var active = list.filter(function (v) { return v.status === 'active'; })[0] || list[0];
            versionSel.value = String(active.id_program_versions);
            versionSel.disabled = false;
            countSourceCourses();
        });
    }

    function countSourceCourses() {
        var versionSel = $('pSrcVersion');
        var hint       = $('pSrcVersionHint');
        var id         = versionSel.value;
        hint.textContent = '';
        if (!id) {
            return;
        }
        Api.get('/program-versions/' + encodeURIComponent(id) + '/courses').then(function (res) {
            if (versionSel.value !== id || !res.ok) {
                return;
            }
            var n = (res.data.courses || []).length;
            hint.textContent = n ? 'จะคัดลอก ' + n + ' รายวิชา' : 'ฉบับนี้ยังไม่มีรายวิชา';
        });
    }

    if (programForm) {
        programForm.addEventListener('change', function (e) {
            if (e.target.name === 'start') {
                $('pCopyFields').hidden = startMode() !== 'copy';
            } else if (e.target.id === 'pSrcProgram') {
                setFieldError(e.target, '');
                loadSourceVersions();
            } else if (e.target.id === 'pSrcVersion') {
                setFieldError(e.target, '');
                countSourceCourses();
            }
        });
    }

    // ---------- บันทึก ----------
    function copyCourses(sourceVersionId) {
        return Api.get('/program-versions/' + encodeURIComponent(sourceVersionId) + '/courses').then(function (res) {
            if (!res.ok) {
                return { failed: -1, message: res.error.message };
            }
            var items  = res.data.courses || [];
            var failed = 0;
            var chain  = Promise.resolve();
            items.forEach(function (c) {
                chain = chain.then(function () {
                    return Api.post('/program-versions/' + encodeURIComponent(created.versionId) + '/courses', {
                        courses_id: c.courses_id,
                        semester_no: c.semester_no,
                        year_level: c.year_level
                    }).then(function (r) {
                        if (!r.ok && r.error.code !== 'DUPLICATE_BINDING') {
                            failed++;
                        }
                    });
                });
            });
            return chain.then(function () { return { failed: failed, total: items.length }; });
        });
    }

    if (programForm) {
        programForm.addEventListener('submit', function (e) {
            e.preventDefault();
            clearForm(programForm, programError);

            var values = {
                code: $('pCode').value.trim().toUpperCase(),
                name: $('pName').value.trim(),
                status: $('pStatus').value,
                duration_years: Number($('pDuration').value)
            };
            var versionNo = Number($('pVersionNo').value);
            var copy      = startMode() === 'copy';
            var sourceId  = $('pSrcVersion').value;
            var invalid   = [];

            if (values.name === '') {
                setFieldError($('pName'), 'กรุณากรอกชื่อหลักสูตร');
                invalid.push($('pName'));
            }
            if (values.code === '') {
                setFieldError($('pCode'), 'กรุณากรอกรหัสหลักสูตร');
                invalid.push($('pCode'));
            }
            if (!Number.isInteger(versionNo) || versionNo < 1) {
                setFieldError($('pVersionNo'), 'ฉบับที่ต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป');
                invalid.push($('pVersionNo'));
            }
            if (!Number.isInteger(values.duration_years) || values.duration_years < 1 || values.duration_years > 8) {
                setFieldError($('pDuration'), 'ระยะเวลาหลักสูตรต้องอยู่ระหว่าง 1 ถึง 8 ปี');
                invalid.push($('pDuration'));
            }
            if (copy && !$('pSrcProgram').value) {
                setFieldError($('pSrcProgram'), 'กรุณาเลือกหลักสูตรต้นทาง');
                invalid.push($('pSrcProgram'));
            } else if (copy && !sourceId) {
                setFieldError($('pSrcVersion'), 'กรุณาเลือกฉบับที่จะคัดลอก');
                invalid.push($('pSrcVersion'));
            }
            if (invalid.length) {
                invalid[0].focus();
                return;
            }

            var btn = programForm.querySelector('button[type="submit"]');
            setBusy(btn, true);

            var step = created ? Promise.resolve({ ok: true }) : Api.post('/programs', values).then(function (res) {
                if (res.ok) {
                    created = { programId: res.data.program.id_programs, versionId: null };
                    lockProgramInfo(true);
                }
                return res;
            });

            step.then(function (res) {
                if (!res.ok || created.versionId) {
                    return res;
                }
                return Api.post('/programs/' + encodeURIComponent(created.programId) + '/versions', {
                    version_no: versionNo,
                    status: values.status
                }).then(function (r) {
                    if (r.ok) {
                        created.versionId = r.data.id_program_versions;
                    }
                    return r;
                });
            }).then(function (res) {
                if (!res.ok) {
                    setBusy(btn, false);
                    if (res.error.code === 'DUPLICATE_CODE') {
                        setFieldError($('pCode'), res.error.message);
                        $('pCode').focus();
                    } else if (created) {
                        setAlert(programError, 'สร้างหลักสูตรแล้ว แต่สร้างฉบับไม่สำเร็จ: ' + res.error.message + ' · กดบันทึกอีกครั้งเพื่อลองต่อ');
                    } else {
                        setAlert(programError, res.error.message);
                    }
                    return;
                }
                if (!copy) {
                    goToCreated();
                    return;
                }
                return copyCourses(sourceId).then(function (result) {
                    if (result.failed === 0) {
                        goToCreated();
                        return;
                    }
                    setBusy(btn, false);
                    setAlert(programError, result.failed < 0
                        ? 'สร้างหลักสูตรแล้ว แต่โหลดรายวิชาต้นทางไม่สำเร็จ: ' + result.message + ' · กดบันทึกอีกครั้งเพื่อลองต่อ'
                        : 'สร้างหลักสูตรแล้ว แต่คัดลอกไม่สำเร็จ ' + result.failed + ' จาก ' + result.total + ' รายวิชา · กดบันทึกอีกครั้งเพื่อลองต่อ');
                });
            });
        });
    }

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
        if (values.code === '') {
            setFieldError($('sCode'), 'กรุณากรอกรหัสหลักสูตร');
        }
        var badYears = !Number.isInteger(values.duration_years) || values.duration_years < 1 || values.duration_years > 8;
        if (badYears) {
            setFieldError($('sDuration'), 'ระยะเวลาหลักสูตรต้องอยู่ระหว่าง 1 ถึง 8 ปี');
        }
        if (values.name === '' || values.code === '' || badYears) {
            (values.name === '' ? $('sName') : values.code === '' ? $('sCode') : $('sDuration')).focus();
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
            ul.appendChild(li);
        });

        var del = $('programDeleteBtn');
        del.disabled = versions.length > 0;
        $('deleteHint').textContent = versions.length
            ? 'ลบไม่ได้ เพราะมี ' + versions.length + ' ฉบับแล้ว · ถ้าเลิกใช้ ให้เปลี่ยนสถานะเป็น "ปิดใช้งาน" หรือ "จัดเก็บแล้ว"'
            : 'ยังไม่มีฉบับหลักสูตร จึงลบได้ · ลบแล้วกู้คืนไม่ได้';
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
    function groupOf(b) {
        var c = courseById[b.courses_id] || {};
        return { id: c.course_groups_id ? String(c.course_groups_id) : '0', name: c.course_group_name || 'ไม่ระบุกลุ่ม' };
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
        return Object.keys(map).map(function (k) { return map[k]; })
            .sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'th'); });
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
        if (groupParam === '' || groupParam === 'all') {
            return bindings;
        }
        return bindings.filter(function (b) { return groupOf(b).id === groupParam; });
    }

    function isGroupMode() {
        return /^[1-9]\d*$/.test(groupParam);
    }

    function groupInfo(id) {
        var g = (groups || []).filter(function (x) { return String(x.id_course_groups) === String(id); })[0];
        var l = groupList().filter(function (x) { return x.id === String(id); })[0];
        return {
            id: String(id),
            name: g ? g.name : (l ? l.name : 'กลุ่มวิชา'),
            total: g ? (+g.courses_count || 0) : (l ? l.items.length : 0),
            here: l ? l.items.length : 0
        };
    }

    function groupCard(id, name, sub, ratio, extra) {
        var a = el('a', 'pg-group' + (extra || ''));
        a.href = groupHref(id);
        a.dataset.group = id;
        var tile = el('span', 'pg-group__icon');
        tile.setAttribute('aria-hidden', 'true');
        tile.appendChild(icon('folder'));
        a.appendChild(tile);
        var body = el('span', 'pg-group__body');
        body.appendChild(el('b', '', name));
        body.appendChild(el('small', '', sub));
        if (ratio !== null) {
            var bar = el('span', 'pg-group__bar');
            bar.setAttribute('aria-hidden', 'true');
            var fill = el('i');
            fill.style.width = Math.round(ratio * 100) + '%';
            bar.appendChild(fill);
            body.appendChild(bar);
        }
        a.appendChild(body);
        a.appendChild(icon('chev'));
        return a;
    }

    function renderGroups() {
        var box = $('groupCards');
        var list = groupList();
        box.textContent = '';
        if (!versions.length) {
            messageBox(box, 'ยังไม่มีฉบับหลักสูตร · เพิ่มฉบับที่แท็บ "ตั้งค่าหลักสูตร" ก่อน');
        }
        list.forEach(function (g) {
            var opened = g.items.filter(function (b) { return offeringByBinding[b.id_program_version_courses]; }).length;
            box.appendChild(groupCard(g.id, g.name, g.items.length + ' รายวิชา' + (selectedTerm ? ' · เปิดสอนแล้ว ' + opened : ''), selectedTerm ? opened / g.items.length : null));
        });
        if (groups) {
            var add = el('button', 'pg-group pg-group--add');
            add.type = 'button';
            var addIcon = el('span', 'pg-group__icon');
            addIcon.setAttribute('aria-hidden', 'true');
            addIcon.appendChild(icon('plus'));
            add.appendChild(addIcon);
            var addBody = el('span', 'pg-group__body');
            addBody.appendChild(el('b', '', 'เพิ่มกลุ่มวิชา'));
            addBody.appendChild(el('small', '', 'สร้างกลุ่มแล้วเข้าไปเพิ่มรายวิชา'));
            add.appendChild(addBody);
            add.addEventListener('click', function () { openGroupNew(add); });
            box.appendChild(add);
        }

        var empty = (groups || []).filter(function (g) { return !(+g.courses_count); })
            .sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'th'); });
        var ebox = $('emptyGroupCards');
        ebox.textContent = '';
        empty.forEach(function (g) {
            ebox.appendChild(groupCard(String(g.id_course_groups), g.name, 'ยังไม่มีรายวิชา · กดเพื่อเพิ่มรายวิชาแรก', null, ' pg-group--empty'));
        });
        $('emptyGroupWrap').hidden = !empty.length;
    }

    function fillGroupFilter() {
        var select = $('courseGroup');
        select.textContent = '';
        select.appendChild(option('all', 'ทุกกลุ่มวิชา'));
        groupList().forEach(function (g) {
            select.appendChild(option(g.id, g.name + ' (' + g.items.length + ')'));
        });
        select.value = groupParam && select.querySelector('option[value="' + groupParam + '"]') ? groupParam : 'all';
    }

    function applyGroup() {
        var inGroup = groupParam !== '';
        var gm = isGroupMode();
        $('groupView').hidden = inGroup;
        $('courseView').hidden = !inGroup;
        var title = groupParam === 'all' ? 'รายวิชาทั้งหมดในหลักสูตร' : groupInfo(groupParam).name;
        $('programHead').hidden = gm;
        $('groupHead').hidden = !gm;
        $('tabCohorts').hidden = gm;
        $('tabSettings').hidden = gm;
        $('tabGroupSettings').hidden = !gm;
        $('courseTabLabel').textContent = gm ? 'รายวิชาในกลุ่ม' : 'กลุ่มวิชาและรายวิชา';
        var current = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0];
        if (!current || current.hidden) {
            showTab($('tabCourses'));
        }
        $('groupBackBtn').hidden = gm;
        $('groupTitle').hidden = gm;
        $('courseGroup').hidden = gm;
        $('courseAddBtn').textContent = gm ? '+ เพิ่มรายวิชาในกลุ่ม' : '+ เพิ่มรายวิชาในหลักสูตร';
        $('groupHeadTitle').textContent = title;
        if (gm) {
            fillGroupSettings();
        }
        $('groupTitle').querySelector('span').textContent = title;
        $('crumbGroup').hidden = !inGroup;
        $('crumbGroup').querySelector('span').textContent = title;
        if (inGroup) {
            $('crumbProgram').removeAttribute('aria-current');
        } else {
            $('crumbProgram').setAttribute('aria-current', 'page');
        }
        $('crumbProgram').href = groupHref('');
        $('pgStatAllLabel').textContent = groupParam === '' || groupParam === 'all' ? 'รายวิชาในหลักสูตร' : 'รายวิชาในกลุ่มนี้';
        fillGroupFilter();
        renderCourses();
    }

    function setGroup(id) {
        groupParam = id || '';
        window.history.pushState(null, '', groupHref(groupParam));
        applyGroup();
        var focus = isGroupMode() ? $('groupHeadTitle') : (groupParam ? $('groupTitle') : $('groupCards').querySelector('a'));
        if (focus) {
            if (focus.tagName === 'H1' || focus.tagName === 'H2') {
                focus.tabIndex = -1;
            }
            focus.focus();
        }
    }

    panel.addEventListener('click', function (e) {
        var a = e.target.closest('a[data-group]');
        if (!a || e.ctrlKey || e.metaKey || e.shiftKey) {
            return;
        }
        e.preventDefault();
        setGroup(a.dataset.group);
    });

    window.addEventListener('popstate', function () {
        groupParam = new URLSearchParams(window.location.search).get('group') || '';
        applyGroup();
    });

    $('courseGroup').addEventListener('change', function () {
        setGroup(this.value);
    });

    function renderCourses() {
        var year = $('courseYear').value;
        var q = $('courseSearch').value.trim().toLowerCase();
        var scope = scoped();
        renderGroups();
        $('groupAllLink').href = groupHref('all');
        var rows = scope.filter(function (b) {
            if (year !== '' && String(b.year_level || '') !== year) {
                return false;
            }
            return q === '' || (b.course_code + ' ' + b.course_name).toLowerCase().indexOf(q) !== -1;
        });

        var opened = scope.filter(function (b) { return offeringByBinding[b.id_program_version_courses]; }).length;
        $('courseTabCount').textContent = '(' + (isGroupMode() ? scope.length : bindings.length) + ')';
        $('pgStatAll').textContent = scope.length;
        $('pgStatOpen').textContent = selectedTerm ? opened : '—';
        $('pgStatOpenLabel').textContent = selectedTerm ? 'เปิดสอน' + termTitle() : 'เปิดสอนภาคนี้';
        $('pgStatWait').textContent = selectedTerm ? scope.length - opened : '—';
        $('courseCount').textContent = 'แสดง ' + rows.length + ' จาก ' + scope.length + ' รายวิชา';

        var box = $('courseTable');
        $('courseView').querySelector('.pg-filters').hidden = !scope.length && isGroupMode();
        if (!rows.length && !scope.length && isGroupMode()) {
            box.textContent = '';
            var first = el('div', 'empty pg-first');
            first.appendChild(icon('folder'));
            first.appendChild(el('b', '', 'ยังไม่มีรายวิชาในกลุ่มนี้'));
            first.appendChild(el('span', 'muted', 'เพิ่มรายวิชาแรกของกลุ่ม แล้วค่อยเปิดสอนในภาคการศึกษา'));
            var firstBtn = el('button', 'btn btn--primary', '+ เพิ่มรายวิชาแรก');
            firstBtn.type = 'button';
            firstBtn.disabled = !versions.length;
            firstBtn.addEventListener('click', function () { openCourse(firstBtn, null); });
            first.appendChild(firstBtn);
            box.appendChild(first);
            return;
        }
        if (!rows.length) {
            messageBox(box, scope.length ? 'ไม่พบรายวิชาที่ตรงกับเงื่อนไข' : 'ยังไม่มีรายวิชาในกลุ่มนี้');
            return;
        }

        box.textContent = '';
        var table = el('table', 'table qb-table pg-table');
        var head  = el('tr');
        var cols = [['รายวิชา', ''], ['ชั้นปี · ภาค', ''], [termTitle(), ''], ['ผู้ประสานงาน', ''], ['กลุ่มเรียน', 'center'], ['ข้อสอบ', 'num'], ['จัดการ', 'center']];
        if (questionCount === null) {
            cols.splice(5, 1);
        }
        cols.forEach(function (col) {
            var th = el('th', col[1], col[0]);
            th.scope = 'col';
            head.appendChild(th);
        });
        table.appendChild(el('thead')).appendChild(head);

        var body = table.appendChild(el('tbody'));
        rows.forEach(function (b) {
            var course = courseById[b.courses_id] || {};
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
            nameCell.appendChild(el('small', '', b.course_code + (course.course_group_name ? ' · ' + course.course_group_name : '')));
            tr.appendChild(nameCell);
            tr.appendChild(el('td', 'nowrap', yearSemLabel(b)));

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
            renderGroups();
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
            applyGroup();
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
        allCourses.filter(function (c) { return !bound[c.id_courses] && (!isGroupMode() || String(c.course_groups_id) === groupParam); })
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
        fillGroupSelect(binding ? course.course_groups_id : (isGroupMode() ? groupParam : ''));
        $('cGroup').disabled = !binding && isGroupMode();
        if (!binding && isGroupMode()) {
            $('courseModalSub').textContent = 'เพิ่มเข้ากลุ่ม ' + groupInfo(groupParam).name + ' · ' + panel.dataset.name;
        }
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

    // ---------- เพิ่มกลุ่มวิชา ----------
    var groupNewForm = $('groupNewForm');

    function openGroupNew(trigger) {
        groupNewForm.reset();
        clearForm(groupNewForm, $('groupNewFormError'));
        showModal($('groupNewModal'), trigger, $('gNewName'));
    }

    $('groupAddBtn').addEventListener('click', function () { openGroupNew($('groupAddBtn')); });

    function sameName(a, b) {
        return String(a || '').trim().replace(/\s+/g, ' ').toLowerCase() === String(b || '').trim().replace(/\s+/g, ' ').toLowerCase();
    }

    groupNewForm.addEventListener('submit', function (e) {
        e.preventDefault();
        clearForm(groupNewForm, $('groupNewFormError'));
        var name = $('gNewName').value.trim().replace(/\s+/g, ' ');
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
                var code = res.error && res.error.code;
                if (code === 'DUPLICATE_GROUP' || code === 'VALIDATION_ERROR') {
                    setFieldError($('gNewName'), res.error.message);
                    $('gNewName').focus();
                } else {
                    setAlert($('groupNewFormError'), (res.error && res.error.message) || 'บันทึกไม่สำเร็จ');
                }
                return;
            }
            hideModal();
            var id = String(res.data.course_group.id_course_groups);
            loadCatalog().then(function () {
                setGroup(id);
                UI.toast('สร้างกลุ่ม "' + name + '" แล้ว · เพิ่มรายวิชาแรกได้เลย');
            });
        });
    });

    // ---------- ตั้งค่ากลุ่มวิชา ----------
    var groupEditForm = $('groupEditForm');
    var usageCache = {};

    function loadUsage(id) {
        if (!usageCache[id]) {
            usageCache[id] = Api.get('/programs').then(function (res) {
                var programs = res.ok ? res.data.programs || [] : [];
                return Promise.all(programs.map(function (p) {
                    return Api.get('/programs/' + encodeURIComponent(p.id_programs) + '/versions').then(function (v) {
                        var list = v.ok ? v.data.versions || [] : [];
                        var ver = list.filter(function (x) { return x.status === 'active'; })[0] || list[0];
                        if (!ver) {
                            return null;
                        }
                        return Api.get('/program-versions/' + encodeURIComponent(ver.id_program_versions) + '/courses').then(function (c) {
                            var n = (c.ok ? c.data.courses || [] : []).filter(function (b) {
                                var course = courseById[b.courses_id];
                                return course && String(course.course_groups_id) === id;
                            }).length;
                            return n ? { program: p, count: n } : null;
                        });
                    });
                }));
            }).then(function (found) { return found.filter(Boolean); });
        }
        return usageCache[id];
    }

    function fillGroupSettings() {
        var info = groupInfo(groupParam);
        if (groupEditForm.dataset.group !== info.id || groupEditForm.dataset.name !== info.name) {
            groupEditForm.dataset.group = info.id;
            groupEditForm.dataset.name = info.name;
            $('gsName').value = info.name;
            clearForm(groupEditForm, $('groupEditFormError'));
        }
        var del = $('groupDeleteBtn');
        del.disabled = info.total > 0;
        $('groupDeleteHint').textContent = info.total > 0
            ? 'ลบไม่ได้ เพราะยังมีรายวิชา ' + info.total + ' วิชาในกลุ่มนี้ (รวมทุกหลักสูตร) · ย้ายรายวิชาไปกลุ่มอื่นก่อน'
            : 'กลุ่มนี้ยังไม่มีรายวิชา จึงลบได้ · ลบแล้วกู้คืนไม่ได้';
        $('groupDeleteError').hidden = true;

        var ul = $('groupUsage');
        loadUsage(info.id).then(function (list) {
            if (groupParam !== info.id) {
                return;
            }
            ul.textContent = '';
            if (!list.length) {
                ul.appendChild(el('li', 'pg-versions__empty', 'ยังไม่อยู่ในหลักสูตรใด · เพิ่มรายวิชาแรกเพื่อผูกกับหลักสูตรนี้'));
            }
            list.forEach(function (u) {
                var here = String(u.program.id_programs) === String(programId);
                var li = el('li', here ? 'is-current' : '');
                var text = el('div', 'pg-versions__text');
                text.appendChild(el('b', '', u.program.code + ' · ' + u.program.name));
                text.appendChild(el('small', '', u.count + ' รายวิชาในกลุ่มนี้'));
                li.appendChild(text);
                if (here) {
                    li.appendChild(el('span', 'pg-versions__here', 'หลักสูตรนี้'));
                }
                ul.appendChild(li);
            });
            $('groupUsageNote').hidden = list.length < 2;
        });
    }

    $('groupEditBtn').addEventListener('click', function () {
        selectTab($('tabGroupSettings'));
        $('tabGroupSettings').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });

    groupEditForm.addEventListener('reset', function (e) {
        e.preventDefault();
        $('gsName').value = groupEditForm.dataset.name || '';
        clearForm(groupEditForm, $('groupEditFormError'));
    });

    groupEditForm.addEventListener('submit', function (e) {
        e.preventDefault();
        clearForm(groupEditForm, $('groupEditFormError'));
        var id = groupEditForm.dataset.group;
        var name = $('gsName').value.trim().replace(/\s+/g, ' ');
        if (!name) {
            setFieldError($('gsName'), 'กรุณากรอกชื่อกลุ่มวิชา');
            $('gsName').focus();
            return;
        }
        if (name === groupEditForm.dataset.name) {
            UI.toast('ชื่อกลุ่มไม่ได้เปลี่ยน');
            return;
        }
        if ((groups || []).some(function (g) { return String(g.id_course_groups) !== id && sameName(g.name, name); })) {
            setFieldError($('gsName'), 'มีกลุ่มวิชาชื่อนี้อยู่แล้ว');
            $('gsName').focus();
            return;
        }
        var btn = groupEditForm.querySelector('button[type="submit"]');
        setBusy(btn, true);
        Api.post('/course-groups/' + encodeURIComponent(id), { name: name }, { quiet: true }).then(function (res) {
            setBusy(btn, false);
            if (!res.ok) {
                var code = res.error && res.error.code;
                if (code === 'DUPLICATE_GROUP' || code === 'VALIDATION_ERROR') {
                    setFieldError($('gsName'), res.error.message);
                    $('gsName').focus();
                } else {
                    setAlert($('groupEditFormError'), (res.error && res.error.message) || 'บันทึกไม่สำเร็จ');
                }
                return;
            }
            UI.toast('เปลี่ยนชื่อกลุ่มเป็น "' + name + '" แล้ว');
            loadCatalog().then(applyGroup);
        });
    });

    $('groupDeleteBtn').addEventListener('click', function () {
        var info = groupInfo(groupParam);
        var btn = $('groupDeleteBtn');
        UI.ask('ลบกลุ่มวิชา "' + info.name + '"?\nลบแล้วกู้คืนไม่ได้').then(function (yes) {
            if (!yes) {
                return;
            }
            setBusy(btn, true);
            Api.remove('/course-groups/' + encodeURIComponent(info.id), { quiet: true }).then(function (res) {
                setBusy(btn, false);
                if (res.ok) {
                    UI.toast('ลบกลุ่มวิชา "' + info.name + '" แล้ว');
                    loadCatalog().then(function () { setGroup(''); });
                    return;
                }
                $('groupDeleteError').textContent = (res.error && res.error.message) || 'ลบไม่สำเร็จ';
                $('groupDeleteError').hidden = false;
            });
        });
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
