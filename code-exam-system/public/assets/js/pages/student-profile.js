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

    load();
})();
