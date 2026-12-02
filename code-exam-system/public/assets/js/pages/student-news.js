(function () {
    'use strict';

    if (!window.Stu || !window.VueKit) {
        return;
    }
    var S = window.Stu;
    var NEW_DAYS = 7;

    // ---------- ข่าวประชาสัมพันธ์ (Vue) ----------
    VueKit.mount('#snApp', {
        name: 'student-news',
        data: function () {
            return {
                state: 'loading',
                error: null,
                items: [],
                open: {},
                target: null,
                months: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
            };
        },
        methods: {
            load: function () {
                var self = this;
                this.state = 'loading';
                S.load('/announcements').then(function (r) {
                    if (r.state === 'error') {
                        self.error = r.error;
                        self.state = 'error';
                        return;
                    }
                    var now = new Date();
                    self.items = (r.data.announcements || []).map(function (a) {
                        var d = S.parseSql(a.created_at);
                        var content = String(a.content || '');
                        return Object.assign({}, a, {
                            d: d,
                            content: content,
                            isNew: !!d && now - d < NEW_DAYS * 86400000,
                            by: [a.created_by_name, S.dateText(a.created_at, { day: true })].filter(Boolean).join(' · '),
                            long: content.length > 160 || content.indexOf('\n') !== -1,
                            files: (a.attachments || []).filter(function (f) { return f.file_url; }).map(function (f) {
                                return Object.assign({}, f, { href: /^https?:\/\//.test(f.file_url) ? f.file_url : Api.url(f.file_url) });
                            })
                        });
                    }).sort(function (a, b) { return (b.d || 0) - (a.d || 0); });
                    self.state = 'ready';
                    self.$nextTick(self.openFromHash);
                });
            },
            openFromHash: function () {
                var m = /^#news-(\d+)$/.exec(window.location.hash);
                var el = m && document.getElementById('news-' + m[1]);
                if (!el) {
                    return;
                }
                this.target = m[1];
                this.open[m[1]] = true;
                el.scrollIntoView({ block: 'start' });
            }
        },
        mounted: function () {
            this.load();
        }
    });
})();
