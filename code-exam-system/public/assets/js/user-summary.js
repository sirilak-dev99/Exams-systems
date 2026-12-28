(function () {
    'use strict';

    var box = document.getElementById('userSummary');
    if (!window.Api || !box) {
        return;
    }

    function set(id, n) {
        document.getElementById(id).textContent = n === null ? '—' : n.toLocaleString('th-TH');
    }

    // ---------- นับผู้ใช้ ----------
    function count(active) {
        return Api.get('/api/admin/users?per_page=1&active=' + active).then(function (res) {
            return res.ok ? Number(res.data.total) || 0 : null;
        });
    }

    // ---------- วาดตัวเลข ----------
    function refresh() {
        return Promise.all([Api.get('/api/admin/roles'), count(1), count(0)]).then(function (r) {
            var role = {};
            (r[0].ok ? r[0].data.roles || [] : []).forEach(function (x) {
                role[x.name] = Number(x.user_count) || 0;
            });
            var get = function (name) { return r[0].ok ? role[name] || 0 : null; };
            set('usTeacher', get('teacher'));
            set('usStudent', get('student'));
            set('usStaff', r[0].ok ? get('admin') + get('academic_staff') : null);
            set('usAll', r[1] === null || r[2] === null ? null : r[1] + r[2]);
            set('usOff', r[2]);
        });
    }

    window.UserSummary = { refresh: refresh };
    refresh();
})();
