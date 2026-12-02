(function () {
    'use strict';

    if (!window.Stu || !window.VueKit) {
        return;
    }
    var S = window.Stu;

    function closeTime(x) {
        return S.parseSql(x.close_at) || 0;
    }

    // ---------- หน้าแรกนิสิต (Vue) ----------
    VueKit.mount('#shApp', {
        name: 'student-home',
        data: function () {
            return {
                labels: S.examLabels,
                exams: { state: 'loading', error: null, open: [], soon: [] },
                results: null,
                notice: null
            };
        },
        methods: {
            // ---------- การสอบ ----------
            loadExams: function () {
                var e = this.exams;
                e.state = 'loading';
                S.load('/me/exams').then(function (r) {
                    if (r.state === 'error') {
                        e.error = r.error;
                        e.state = 'error';
                        return;
                    }
                    var now = S.serverNow(r.data);
                    var all = (r.data.exams || []).map(function (x) {
                        var st = S.examState(x, now);
                        var close = S.parseSql(x.close_at);
                        var open = S.parseSql(x.open_at);
                        return Object.assign({}, x, {
                            _state: st,
                            _action: st === 'in_progress' ? 'ทำข้อสอบต่อ' : 'เข้าสอบ',
                            _due: close ? 'ปิดรับคำตอบ ' + S.hm(close) + ' น. · เหลืออีก ' + S.untilText(close - now) : '',
                            _open: open,
                            _day: open ? String(open.getDate()) : '—',
                            _month: open ? S.dateText(open, { year: false }).replace(/^\d+ /, '') : '',
                            _when: (open ? S.hm(open) + ' น. · ' : '') + 'อีก ' + S.untilText(open - now)
                        });
                    });
                    e.open = all.filter(function (x) { return x._state === 'in_progress' || x._state === 'open'; })
                        .sort(function (a, b) {
                            return (a._state === 'in_progress' ? -1 : 0) - (b._state === 'in_progress' ? -1 : 0) || closeTime(a) - closeTime(b);
                        });
                    e.soon = all.filter(function (x) { return x._state === 'upcoming'; })
                        .sort(function (a, b) { return (a._open || 0) - (b._open || 0); })
                        .slice(0, 4);
                    e.state = 'ready';
                });
            },

            // ---------- ผลสอบ ----------
            loadResults: function () {
                var self = this;
                S.load('/me/results').then(function (r) {
                    var list = r.state === 'ok' ? r.data.results || [] : [];
                    self.results = list.slice(0, 3).map(function (x) {
                        var visible = !!x.score_visible && x.total_score !== null && x.total_score !== undefined;
                        return Object.assign({}, x, {
                            _visible: visible,
                            _score: visible ? S.num(x.total_score) + '/' + S.num(x.max_score) : 'รอประกาศผล',
                            _meta: [x.course_code, 'ส่ง ' + S.dateText(x.submitted_at, { year: false })].filter(Boolean).join(' · ')
                        });
                    });
                });
            },

            // ---------- ประกาศ ----------
            loadNotice: function () {
                var self = this;
                S.load('/announcements').then(function (r) {
                    var list = r.state === 'ok' ? (r.data.announcements || []).slice() : [];
                    if (!list.length) {
                        return;
                    }
                    list.sort(function (a, b) { return (S.parseSql(b.created_at) || 0) - (S.parseSql(a.created_at) || 0); });
                    var a = list[0];
                    self.notice = {
                        title: a.title,
                        href: Api.url('/student/news#news-' + encodeURIComponent(a.id_announcements)),
                        date: S.dateText(a.created_at, { day: true }) + (list.length > 1 ? ' · มีประกาศอีก ' + (list.length - 1) + ' เรื่อง' : '')
                    };
                });
            }
        },
        mounted: function () {
            this.loadExams();
            this.loadResults();
            this.loadNotice();
        }
    });
})();
