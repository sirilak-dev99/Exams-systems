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
    var canPromote = Api.can('user.manage');
    var loaded = false;
    var cohorts = [];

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
        fetchAll(0, []).then(function (r) {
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
    function render() {
        if (!cohorts.length) {
            message('ยังไม่มีนิสิตลงทะเบียนในหลักสูตรนี้');
            return;
        }
        var box = $('cohRows');
        box.textContent = '';
        cohorts.forEach(function (c, i) {
            var level = mainLevel(c);
            var n = count(c, 'studying');
            var card = el('article', 'coh-card' + (n ? '' : ' coh-card--done'));

            var head = el('div', 'coh-card__head');
            head.appendChild(el('h3', '', 'รุ่น ' + c.year));
            head.appendChild(el('span', 'coh-card__level', level ? 'ปี ' + level : 'จบแล้ว'));
            card.appendChild(head);

            var big = el('p', 'coh-card__count');
            big.appendChild(el('b', '', String(n)));
            big.appendChild(document.createTextNode(' คนกำลังศึกษา'));
            card.appendChild(big);

            var rest = Object.keys(statusLabels).filter(function (st) { return st !== 'studying' && count(c, st); })
                .map(function (st) { return statusLabels[st] + ' ' + count(c, st); });
            card.appendChild(el('p', 'coh-card__meta', 'หลักสูตรฉบับ ' + c.versionNo + (rest.length ? ' · ' + rest.join(' · ') : '')));

            var others = Object.keys(c.levels).filter(function (l) { return Number(l) !== level; });
            if (others.length) {
                card.appendChild(el('p', 'coh-card__warn', 'มีนิสิตอยู่ชั้นปีอื่น: ' + others.map(function (l) { return 'ปี ' + l + ' (' + c.levels[l] + ' คน)'; }).join(', ')));
            }

            var foot = el('div', 'coh-card__foot');
            var view = el('button', 'btn btn--secondary btn--sm', 'ดูรายชื่อ (' + c.students.length + ')');
            view.type = 'button';
            view.setAttribute('aria-expanded', 'false');
            view.setAttribute('aria-controls', 'cohList' + i);
            foot.appendChild(view);
            if (canPromote && level && level < 8) {
                var up = el('a', 'btn btn--primary btn--sm', 'เลื่อนเป็นปี ' + (level + 1));
                up.href = Api.url('/admin/students?promote=' + encodeURIComponent(c.versionId) + '&from=' + level);
                up.setAttribute('aria-label', 'เลื่อนนิสิตรุ่น ' + c.year + ' จากปี ' + level + ' เป็นปี ' + (level + 1));
                foot.appendChild(up);
            }
            card.appendChild(foot);

            var list = memberList(c, level);
            list.id = 'cohList' + i;
            list.hidden = true;
            card.appendChild(list);
            view.addEventListener('click', function () {
                list.hidden = !list.hidden;
                view.setAttribute('aria-expanded', list.hidden ? 'false' : 'true');
                view.textContent = (list.hidden ? 'ดูรายชื่อ (' : 'ซ่อนรายชื่อ (') + c.students.length + ')';
            });
            box.appendChild(card);
        });
    }

    function memberList(c, level) {
        var ul = el('ul', 'coh-members');
        c.students.slice().sort(function (a, b) { return String(a.student_code).localeCompare(String(b.student_code)); }).forEach(function (s) {
            var li = el('li');
            li.appendChild(el('span', 'cat-code', s.student_code || '—'));
            li.appendChild(el('span', 'coh-members__name', s.display_name));
            var e = s.enrollment;
            if (e.status !== 'studying') {
                li.appendChild(el('span', 'badge ex-status--' + (statusClass[e.status] || 'draft'), statusLabels[e.status] || e.status));
            } else if (Number(e.current_year_level) !== level) {
                li.appendChild(el('span', 'badge ex-status--draft', 'ปี ' + e.current_year_level));
            }
            ul.appendChild(li);
        });
        return ul;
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
