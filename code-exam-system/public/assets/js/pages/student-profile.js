(function () {
    'use strict';

    if (!window.Stu || !window.VueKit) {
        return;
    }
    var S = window.Stu;

    // ---------- ข้อมูลการศึกษา (Vue) ----------
    VueKit.mount('#spEdu', {
        name: 'student-profile',
        data: function () {
            return {
                state: 'loading',
                error: null,
                edu: null,
                statusLabels: { studying: 'กำลังศึกษา', suspended: 'พักการศึกษา', resigned: 'ลาออก', graduated: 'สำเร็จการศึกษา', dismissed: 'พ้นสภาพ' }
            };
        },
        computed: {
            program: function () {
                var e = this.edu;
                return [e.program_code, e.program_name].filter(Boolean).join(' · ') + (e.program_version_no ? ' (ฉบับที่ ' + e.program_version_no + ')' : '');
            },
            statusTone: function () {
                return this.edu.status === 'studying' ? 'done' : this.edu.status === 'graduated' ? 'open' : 'missed';
            }
        },
        methods: {
            load: function () {
                var self = this;
                this.state = 'loading';
                S.load('/me/profile').then(function (r) {
                    self.error = r.error || null;
                    self.edu = r.data.enrollment || null;
                    self.state = r.state === 'error' ? 'error' : 'ready';
                });
            }
        },
        mounted: function () {
            this.load();
        }
    });
})();
