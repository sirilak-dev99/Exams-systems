(function () {
    'use strict';

    var panel = document.getElementById('programPanel');
    var pane = document.getElementById('paneCohorts');
    var tab = document.getElementById('tabCohorts');
    if (!window.Api || !panel || !pane || !tab) {
        return;
    }

    // ---------- ข้อความ ----------
    var PAGE = 200;
    var programId = String(panel.dataset.id);
    var statusLabels = { studying: 'กำลังศึกษา', suspended: 'พักการศึกษา', graduated: 'สำเร็จการศึกษา', resigned: 'ลาออก', dismissed: 'พ้นสภาพ' };
    var statusClass = { studying: 'published', suspended: 'draft', graduated: 'live', resigned: 'archived', dismissed: 'archived' };
    var canPromote = Api.can('user.manage') && Api.isAdmin();
    var FINAL_YEAR = Number(panel.dataset.years) || 4;
    var MAX_YEARS = 8;
    var loaded = false;
    var cohorts = [];
    var curYear = null;

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function el(tag, className, text) {
        var n = document.createElement(tag);
        if (className) {
            n.className = className;
        }
        if (text !== undefined && text !== null) {
            n.textContent = text;
        }
        return n;
    }

    function setAlert(msg) {
        $('cohError').querySelector('b').textContent = msg || '';
        $('cohError').hidden = !msg;
    }

    function message(text) {
        var box = $('cohRows');
        box.textContent = '';
        var e = el('div', 'empty');
        e.appendChild(el('b', '', text));
        box.appendChild(e);
    }

    // ---------- โหลดนิสิตทุกหน้า ----------
    function fetchAll(offset, acc) {
        return Api.get('/api/admin/students?limit=' + PAGE + '&offset=' + offset).then(function (res) {
            if (!res.ok) {
                return { error: res };
            }
            var list = res.data.students || [];
            acc = acc.concat(list);
            return list.length === PAGE ? fetchAll(offset + PAGE, acc) : { students: acc };
        });
    }

    function load() {
        loaded = true;
        message('กำลังโหลดรุ่นนิสิต…');
        Promise.all([fetchAll(0, []), Api.get('/academic-terms', { quiet: true })]).then(function (both) {
            var r = both[0];
            var terms = both[1].ok ? both[1].data.academic_terms || [] : [];
            var active = terms.filter(function (t) { return t.status === 'active'; })[0];
            if (!active && terms.length) {
                active = terms.slice().sort(function (a, b) { return b.academic_year - a.academic_year || b.term_no - a.term_no; })[0];
            }
            curYear = active ? Number(active.academic_year) : null;
            if (r.error) {
                message(r.error.status === 403 ? 'บัญชีนี้ไม่มีสิทธิ์ดูรายชื่อนิสิต' : 'โหลดรายชื่อนิสิตไม่สำเร็จ');
                if (r.error.status !== 403) {
                    setAlert(r.error.error.message);
                }
                return;
            }
            setAlert('');
            group(r.students);
            render();
        });
    }

    // ---------- จัดกลุ่มตามปีที่เข้า + ฉบับหลักสูตร ----------
    function group(students) {
        var map = {};
        students.forEach(function (s) {
            var e = s.enrollment;
            if (!e || String(e.id_programs) !== programId) {
                return;
            }
            var key = e.admission_year + '|' + e.program_versions_id;
            if (!map[key]) {
                map[key] = { year: Number(e.admission_year), versionId: e.program_versions_id, versionNo: e.version_no, students: [], levels: {} };
            }
            map[key].students.push(s);
            if (e.status === 'studying') {
                map[key].levels[e.current_year_level] = (map[key].levels[e.current_year_level] || 0) + 1;
            }
        });
        cohorts = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.year - a.year || b.versionNo - a.versionNo; });
    }

    function count(c, st) {
        return c.students.filter(function (s) { return s.enrollment.status === st; }).length;
    }

    function yearsIn(admission) {
        return curYear ? curYear - Number(admission) + 1 : null;
    }

    function finalists(c) {
        return c.students.filter(function (s) {
            return s.enrollment.status === 'studying' && Number(s.enrollment.current_year_level) >= FINAL_YEAR;
        });
    }

    function mainLevel(c) {
        var best = null;
        Object.keys(c.levels).forEach(function (l) {
            if (best === null || c.levels[l] > c.levels[best]) {
                best = l;
            }
        });
        return best === null ? null : Number(best);
    }

    // ---------- วาดการ์ดรุ่น ----------
    function icon(name) {
        var src = $('cohIcons') && $('cohIcons').content.querySelector('[data-i="' + name + '"] svg');
        return src ? src.cloneNode(true) : document.createTextNode('');
    }

    function render() {
        if (!cohorts.length) {
            message('ยังไม่มีนิสิตลงทะเบียนในหลักสูตรนี้');
            return;
        }
        var box = $('cohRows');
        box.textContent = '';
        cohorts.forEach(function (c) {
            var level = mainLevel(c);
            var n = count(c, 'studying');
            var total = c.students.length;
            var card = el('article', 'coh-tile' + (n ? '' : ' coh-tile--done'));

            var head = el('div', 'coh-tile__head');
            var tile = el('span', 'coh-tile__icon');
            tile.setAttribute('aria-hidden', 'true');
            tile.appendChild(icon('users'));
            head.appendChild(tile);
            var title = el('div', 'coh-tile__title');
            title.appendChild(el('h3', '', 'รุ่น ' + c.year));
            title.appendChild(el('small', '', 'หลักสูตรฉบับที่ ' + c.versionNo));
            head.appendChild(title);
            head.appendChild(el('span', 'coh-tile__level', level ? 'ปี ' + level : 'จบแล้ว'));
            card.appendChild(head);

            var nums = el('p', 'coh-tile__nums');
            nums.appendChild(el('b', '', String(total)));
            nums.appendChild(document.createTextNode(' คน · กำลังศึกษา ' + n));
            card.appendChild(nums);

            var bar = el('span', 'pg-group__bar');
            bar.setAttribute('aria-hidden', 'true');
            var fill = el('i');
            fill.style.width = (total ? Math.round(n / total * 100) : 0) + '%';
            bar.appendChild(fill);
            card.appendChild(bar);

            var rest = Object.keys(statusLabels).filter(function (st) { return st !== 'studying' && count(c, st); })
                .map(function (st) { return statusLabels[st] + ' ' + count(c, st); });
            if (rest.length) {
                card.appendChild(el('p', 'coh-tile__meta', rest.join(' · ')));
            }

            var yrs = yearsIn(c.year);
            if (n && yrs !== null && yrs > FINAL_YEAR) {
                var over = el('p', 'coh-card__warn' + (yrs >= MAX_YEARS ? ' coh-card__warn--max' : ''));
                over.textContent = yrs > MAX_YEARS
                    ? 'เรียนมาปีที่ ' + yrs + ' เกินระยะเวลาสูงสุด ' + MAX_YEARS + ' ปี · ตรวจสอบสถานะนิสิตที่ยังกำลังศึกษา'
                    : yrs === MAX_YEARS
                        ? 'ปีการศึกษานี้เป็นปีสุดท้าย (ครบ ' + MAX_YEARS + ' ปี) · ถ้ายังไม่จบจะพ้นสภาพ'
                        : 'เรียนเกิน ' + FINAL_YEAR + ' ปี (ปีที่ ' + yrs + ') · เรียนต่อได้อีก ' + (MAX_YEARS - yrs) + ' ปี';
                card.appendChild(over);
            }

            var others = Object.keys(c.levels).filter(function (l) { return Number(l) !== level; });
            if (others.length) {
                card.appendChild(el('p', 'coh-card__warn', 'มีนิสิตอยู่ชั้นปีอื่น: ' + others.map(function (l) { return 'ปี ' + l + ' (' + c.levels[l] + ' คน)'; }).join(', ')));
            }

            var foot = el('div', 'coh-tile__foot');
            var view = el('button', 'btn btn--secondary btn--sm', 'ดูรายชื่อ');
            view.type = 'button';
            view.setAttribute('aria-haspopup', 'dialog');
            view.setAttribute('aria-label', 'ดูรายชื่อนิสิตรุ่น ' + c.year + ' ' + total + ' คน');
            view.addEventListener('click', function () { openMembers(view, c, level); });
            foot.appendChild(view);
            var fin = finalists(c).length;
            if (canPromote && fin) {
                var grad = el('a', 'btn btn--primary btn--sm', 'บันทึกจบการศึกษา');
                grad.href = gradUrl(c);
                grad.setAttribute('aria-label', 'บันทึกจบการศึกษานิสิตรุ่น ' + c.year + ' ชั้นปี ' + FINAL_YEAR + ' (' + fin + ' คน) ที่หน้าจัดการนิสิต');
                foot.appendChild(grad);
            }
            if (canPromote && level && level < FINAL_YEAR) {
                var up = el('a', 'btn btn--ghost btn--sm', 'เลื่อนเป็นปี ' + (level + 1));
                up.href = Api.url('/admin/students?promote=' + encodeURIComponent(c.versionId) + '&from=' + level + '&admission=' + encodeURIComponent(c.year));
                up.setAttribute('aria-label', 'เลื่อนนิสิตรุ่น ' + c.year + ' จากปี ' + level + ' เป็นปี ' + (level + 1));
                foot.appendChild(up);
            }
            card.appendChild(foot);
            box.appendChild(card);
        });
    }

    // ---------- ป๊อปอัปรายชื่อ ----------
    var dialog = $('cohModal') ? UI.modal($('cohModal')) : null;
    var shown = null;

    function norm(v) {
        return String(v || '').toLowerCase();
    }

    function renderMembers() {
        var q = norm($('cohSearch').value.trim());
        var st = $('cohStatus').value;
        var all = shown.c.students.slice().sort(function (a, b) { return String(a.student_code).localeCompare(String(b.student_code)); });
        var rows = all.filter(function (s) {
            return (!st || s.enrollment.status === st)
                && (!q || norm(s.student_code + ' ' + s.display_name).indexOf(q) !== -1);
        });
        var body = $('cohMembers');
        body.textContent = '';
        rows.forEach(function (s) {
            var e = s.enrollment;
            var tr = el('tr');
            var code = el('td', 'nowrap');
            code.appendChild(el('span', 'cat-code', s.student_code || '—'));
            tr.appendChild(code);
            tr.appendChild(el('td', '', s.display_name));
            var lv = el('td', 'center nowrap', e.status === 'studying' ? 'ปี ' + e.current_year_level : '—');
            if (e.status === 'studying' && Number(e.current_year_level) !== shown.level) {
                lv.className += ' coh-modal__odd';
            }
            var yrs = yearsIn(e.admission_year);
            if (e.status === 'studying' && yrs !== null && yrs > Number(e.current_year_level)) {
                lv.appendChild(el('small', 'coh-modal__years', 'เรียนปีที่ ' + yrs));
            }
            tr.appendChild(lv);
            var stCell = el('td');
            stCell.appendChild(el('span', 'badge ex-status--' + (statusClass[e.status] || 'draft'), statusLabels[e.status] || e.status));
            tr.appendChild(stCell);
            body.appendChild(tr);
        });
        if (!rows.length) {
            var tr0 = el('tr');
            var td0 = el('td', '', st && !q ? 'ไม่มีนิสิตสถานะ' + statusLabels[st] + 'ในรุ่นนี้' : 'ไม่พบนิสิตที่ตรงกับเงื่อนไข');
            td0.colSpan = 4;
            tr0.appendChild(td0);
            body.appendChild(tr0);
        }
        $('cohCount').textContent = 'แสดง ' + rows.length + ' จาก ' + all.length + ' คน';
    }

    function openMembers(trigger, c, level) {
        shown = { c: c, level: level };
        $('cohModalTitle').textContent = 'รายชื่อนิสิตรุ่น ' + c.year;
        $('cohModalSub').textContent = panel.dataset.name + ' · ฉบับที่ ' + c.versionNo + (level ? ' · ส่วนใหญ่อยู่ปี ' + level : '') + ' · ' + c.students.length + ' คน';
        var sel = $('cohStatus');
        sel.textContent = '';
        var o0 = el('option', '', 'ทุกสถานะ');
        o0.value = '';
        sel.appendChild(o0);
        Object.keys(statusLabels).forEach(function (st) {
            var o = el('option', '', statusLabels[st] + ' (' + count(c, st) + ')');
            o.value = st;
            sel.appendChild(o);
        });
        $('cohSearch').value = '';
        $('cohGraduate').hidden = !(canPromote && finalists(c).length);
        $('cohGraduate').href = gradUrl(c);
        var up = $('cohPromote');
        up.hidden = !(canPromote && level && level < 8);
        if (!up.hidden) {
            up.textContent = (level >= FINAL_YEAR ? 'ยังไม่จบ · ' : '') + 'เลื่อนเป็นปี ' + (level + 1);
            up.className = 'btn ' + (level >= FINAL_YEAR ? 'btn--secondary' : 'btn--primary');
            up.href = Api.url('/admin/students?promote=' + encodeURIComponent(c.versionId) + '&from=' + level + '&admission=' + encodeURIComponent(c.year));
        }
        renderMembers();
        dialog.open(trigger, $('cohSearch'));
    }

    function gradUrl(c) {
        var lv = mainLevel(c);
        return Api.url('/admin/students?promote=' + encodeURIComponent(c.versionId) + '&from=' + (lv && lv >= FINAL_YEAR ? lv : FINAL_YEAR) + '&to=graduate&admission=' + encodeURIComponent(c.year));
    }

    if (dialog) {
        $('cohSearch').addEventListener('input', renderMembers);
        $('cohStatus').addEventListener('change', renderMembers);
    }

    // ---------- โหลดเมื่อเปิดแท็บครั้งแรก ----------
    function check() {
        if (!loaded && !pane.hidden) {
            load();
        }
    }
    new MutationObserver(check).observe(pane, { attributes: true, attributeFilter: ['hidden'] });
    check();
})();
