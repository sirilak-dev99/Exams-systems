(function () {
    'use strict';

    var box = document.getElementById('userSummary');
    if (!window.Api || !box) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var PAGE = 200;

    function $(id) {
        return document.getElementById(id);
    }

    function set(id, text, warn) {
        var n = $(id);
        n.textContent = text;
        n.classList.toggle('is-warn', !!warn);
    }

    // ---------- นับผู้ใช้ ----------
    function countUsers(active, offset, n) {
        return Api.get('/api/admin/users?active=' + active + '&limit=' + PAGE + '&offset=' + offset).then(function (res) {
            if (!res.ok) {
                return null;
            }
            var got = (res.data.users || []).length;
            return got === PAGE && offset < 5000 ? countUsers(active, offset + PAGE, n + got) : n + got;
        });
    }

    // ---------- วาดการ์ด ----------
    function refresh() {
        return Promise.all([Api.get('/api/admin/roles'), countUsers(1, 0, 0), countUsers(0, 0, 0)]).then(function (r) {
            var role = {};
            (r[0].ok ? r[0].data.roles || [] : []).forEach(function (x) {
                role[x.name] = { users: Number(x.user_count || 0), perms: (x.permissions || []).length };
            });
            var get = function (name) { return role[name] || { users: 0, perms: 0 }; };
            set('usTeacher', get('teacher').users + ' คน');
            set('usTeacherSub', get('teacher').perms + ' สิทธิ์ · ออกข้อสอบและตรวจ');
            set('usStudent', get('student').users + ' คน');
            set('usStudentSub', get('student').perms + ' สิทธิ์ · เข้าสอบและดูผลสอบ');
            set('usStaff', (get('admin').users + get('academic_staff').users) + ' คน');
            set('usStaffSub', 'ผู้ดูแลระบบ ' + get('admin').users + ' · เจ้าหน้าที่วิชาการ ' + get('academic_staff').users);
            if (r[1] === null || r[2] === null) {
                set('usAll', '—');
                set('usAllSub', 'นับจำนวนไม่สำเร็จ', true);
                return;
            }
            set('usAll', (r[1] + r[2]) + ' คน');
            set('usAllSub', 'ใช้งานอยู่ ' + r[1] + ' · ปิดใช้งาน ' + r[2], r[2] > 0);
        });
    }

    window.UserSummary = { refresh: refresh };
    refresh();
})();
