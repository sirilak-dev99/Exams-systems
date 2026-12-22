(function () {
    'use strict';

    var box = document.getElementById('spEdu');
    if (!window.Stu || !box) {
        return;
    }
    var S = window.Stu;
    var el = S.el;

    // ---------- ข้อความ ----------
    var statusLabels = { studying: 'กำลังศึกษา', suspended: 'พักการศึกษา', resigned: 'ลาออก', graduated: 'สำเร็จการศึกษา', dismissed: 'พ้นสภาพ' };

    // ---------- โหลดข้อมูล ----------
    function load() {
        S.loading(box, 2);
        S.load('/me/profile').then(function (r) {
            S.done(box);
            if (r.state === 'error') {
                S.failed(box, r.error, load);
                return;
            }
            var e = r.data.enrollment;
            if (!e) {
                S.empty(box, { small: true, icon: 'school', title: 'ยังไม่มีข้อมูลการศึกษา', text: 'หากข้อมูลหลักสูตรหรือชั้นปีไม่ถูกต้อง ติดต่องานทะเบียนของคณะ' });
                return;
            }
            box.textContent = '';
            var dl = el('dl', 'sp-facts');
            [
                ['หลักสูตร', [e.program_code, e.program_name].filter(Boolean).join(' · ') || '—', e.version_no ? 'หลักสูตรฉบับ ' + e.version_no : '', 'sp-facts__wide'],
                ['ชั้นปี', e.current_year_level ? 'ปี ' + e.current_year_level : '—', '', ''],
                ['ปีที่เข้าศึกษา', e.admission_year ? String(e.admission_year) : '—', '', ''],
                ['สถานะ', statusLabels[e.status] || e.status || '—', '', '']
            ].forEach(function (f) {
                var item = el('div', f[3]);
                item.appendChild(el('dt', '', f[0]));
                var dd = el('dd', '', f[1]);
                if (f[0] === 'สถานะ') {
                    dd.textContent = '';
                    dd.appendChild(el('span', 'stu-pill stu-pill--' + (e.status === 'studying' ? 'done' : e.status === 'graduated' ? 'open' : 'missed'), f[1]));
                }
                item.appendChild(dd);
                if (f[2]) {
                    item.appendChild(el('small', '', f[2]));
                }
                dl.appendChild(item);
            });
            box.appendChild(dl);
        });
    }

    // ---------- ความคืบหน้าตามแผนการเรียน ----------
    var prog = document.getElementById('spProg');
    var courseState = {
        passed: ['done', 'ผ่าน'],
        failed: ['missed', 'ไม่ผ่าน ต้องลงซ้ำ'],
        in_progress: ['in_progress', 'กำลังเรียน'],
        not_taken: ['upcoming', 'ยังไม่ได้ลงเรียน']
    };
    var attemptResult = { passed: 'ผ่าน', failed: 'ไม่ผ่าน', pending: 'รอผล' };

    function progressTable(list) {
        var wrap = el('div', 'table-wrap');
        var table = el('table', 'table qb-table');
        var thead = el('thead');
        var hr = el('tr');
        ['รายวิชา', 'ภาค', 'สถานะ', 'การลงเรียน'].forEach(function (h) {
            var th = el('th', '', h);
            th.scope = 'col';
            hr.appendChild(th);
        });
        thead.appendChild(hr);
        table.appendChild(thead);
        var tbody = el('tbody');
        list.forEach(function (c) {
            var tr = el('tr');
            var name = el('td');
            name.appendChild(el('b', 'block', [c.code, c.name].filter(Boolean).join(' ')));
            name.appendChild(el('small', 'muted', c.is_required ? 'วิชาบังคับ' : 'วิชาเลือก'));
            tr.appendChild(name);
            tr.appendChild(el('td', 'nowrap', c.semester_no ? 'ภาค ' + c.semester_no : '—'));
            var st = el('td');
            var cs = courseState[c.overall_status] || ['upcoming', c.overall_status || '—'];
            st.appendChild(el('span', 'stu-pill stu-pill--' + cs[0], cs[1]));
            if (c.is_retaken) {
                st.appendChild(el('small', 'block muted', 'ลงเรียนซ้ำ'));
            }
            tr.appendChild(st);
            var at = el('td');
            (c.attempts || []).forEach(function (a) {
                at.appendChild(el('small', 'block', 'ครั้งที่ ' + a.attempt_no + ' · ภาค ' + (a.term_label || '—') + ' · ' + (attemptResult[a.result] || a.result)));
            });
            if (!(c.attempts || []).length) {
                at.textContent = '—';
            }
            tr.appendChild(at);
            tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        wrap.appendChild(table);
        return wrap;
    }

    function loadProgress() {
        if (!prog) {
            return;
        }
        S.loading(prog, 3);
        S.load('/me/progress').then(function (r) {
            S.done(prog);
            if (r.state === 'error') {
                S.failed(prog, r.error, loadProgress);
                return;
            }
            var p = r.data || {};
            if (r.state === 'unavailable' || !p.courses) {
                S.empty(prog, { small: true, icon: 'school', title: 'ยังไม่มีแผนการเรียน', text: 'ระบบจะแสดงเมื่อคุณลงทะเบียนหลักสูตรที่กำลังศึกษาแล้ว' });
                return;
            }
            if (!p.courses.length) {
                S.empty(prog, { small: true, icon: 'school', title: 'หลักสูตรยังไม่ได้กำหนดรายวิชาในแผนการเรียน', text: 'ติดต่องานวิชาการของคณะหากคิดว่าไม่ถูกต้อง' });
                return;
            }
            prog.textContent = '';
            var sum = p.summary || {};
            var dl = el('dl', 'sp-facts');
            [
                ['วิชาบังคับผ่านแล้ว', (sum.required_passed || 0) + ' / ' + (sum.required_total || 0)],
                ['ไม่ผ่าน ต้องลงซ้ำ', String(sum.failed_pending || 0)],
                ['ยังไม่ได้ลงเรียน', String(sum.not_taken || 0)]
            ].forEach(function (f) {
                var item = el('div');
                item.appendChild(el('dt', '', f[0]));
                item.appendChild(el('dd', '', f[1]));
                dl.appendChild(item);
            });
            prog.appendChild(dl);
            var years = {};
            p.courses.forEach(function (c) {
                var y = c.year_level ? String(c.year_level) : '';
                (years[y] = years[y] || []).push(c);
            });
            Object.keys(years).sort(function (a, b) {
                return (Number(a) || 99) - (Number(b) || 99);
            }).forEach(function (y) {
                prog.appendChild(el('h3', 'sp-prog__year', y ? 'ชั้นปีที่ ' + y : 'ไม่ระบุชั้นปี'));
                prog.appendChild(progressTable(years[y]));
            });
        });
    }

    load();
    loadProgress();
})();
