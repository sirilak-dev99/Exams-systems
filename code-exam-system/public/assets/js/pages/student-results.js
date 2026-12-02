(function () {
    'use strict';

    if (!window.Stu || !window.VueKit) {
        return;
    }
    var S = window.Stu;

    // ---------- ข้อความ ----------
    var typeLabels = { multiple_choice: 'ปรนัย', true_false: 'ถูก / ผิด', short_answer: 'เติมคำตอบสั้น', matching: 'จับคู่', essay: 'อัตนัย' };
    var showLabels = {
        never: 'ชุดสอบนี้ไม่แสดงคะแนนและเฉลย',
        after_submit: 'แสดงผลทันทีหลังส่ง',
        after_close: 'แสดงผลหลังปิดการสอบ',
        after_announce: 'แสดงผลเมื่ออาจารย์ประกาศผล'
    };

    function has(v) {
        return v !== null && v !== undefined;
    }

    // ---------- ผลรายการ ----------
    function decorateResult(x) {
        var shown = !!x.score_visible && has(x.total_score);
        var pct = has(x.percent) ? Number(x.percent) : (Number(x.max_score) ? Number(x.total_score) / Number(x.max_score) * 100 : 0);
        return Object.assign({}, x, {
            _shown: shown,
            _pct: pct,
            _pass: shown && has(x.pass_percent) ? pct >= Number(x.pass_percent) : null
        });
    }

    // ---------- ผลรายข้อ ----------
    function decorateItem(it) {
        var state = !has(it.earned) ? 'wait' : Number(it.is_correct) === 1 || Number(it.earned) >= Number(it.score) ? 'ok' : Number(it.earned) > 0 ? 'part' : 'no';
        var chosen = (it.selected_option_ids || []).map(Number);
        var choice = (it.type === 'multiple_choice' || it.type === 'true_false') && (it.options || []).length > 0;
        var right = (it.options || []).filter(function (o) { return Number(o.is_correct) === 1 || it.type === 'matching'; });
        return Object.assign({}, it, {
            _state: state,
            _choice: choice,
            _chosen: chosen,
            _right: !choice && right.length && it.type !== 'essay' ? right.map(function (o) { return o.text; }).join(it.type === 'matching' ? '\n' : ' / ') : '',
            options: (it.options || []).map(function (o) {
                var mine = chosen.indexOf(Number(o.id_question_options)) !== -1;
                var ok = Number(o.is_correct) === 1;
                return Object.assign({}, o, {
                    _cls: (mine ? 'is-mine ' : '') + (ok ? 'is-right' : mine ? 'is-wrong' : ''),
                    _note: mine || ok ? (mine && ok ? 'คำตอบของคุณ · ถูก' : mine ? 'คำตอบของคุณ' : 'คำตอบที่ถูก') : ''
                });
            })
        });
    }

    var attempt = new URLSearchParams(window.location.search).get('attempt');

    // ---------- ผลการสอบ (Vue) ----------
    VueKit.mount('#studentResults', {
        name: 'student-results',
        data: function () {
            return {
                attemptId: attempt && /^\d+$/.test(attempt) ? attempt : null,
                state: 'loading',
                error: null,
                results: [],
                head: null,
                items: null,
                typeLabels: typeLabels,
                showLabels: showLabels,
                kindLabels: S.kindLabels
            };
        },
        computed: {
            average: function () {
                var visible = this.results.filter(function (x) { return x.score_visible && has(x.percent); });
                return visible.length ? S.num(visible.reduce(function (s, x) { return s + Number(x.percent); }, 0) / visible.length) + '%' : '—';
            }
        },
        methods: {
            num: S.num,
            when: function (v) {
                return S.dateText(v, { day: true, time: true });
            },
            loadList: function () {
                var self = this;
                this.state = 'loading';
                Promise.all([S.load('/me/results'), S.load('/me/courses')]).then(function (all) {
                    var r = all[0];
                    var pass = {};
                    (all[1].state === 'ok' ? all[1].data.courses || [] : []).forEach(function (c) {
                        if (has(c.pass_percent) && (pass[c.courses_id] === undefined || c.term_status === 'active')) {
                            pass[c.courses_id] = Number(c.pass_percent);
                        }
                    });
                    if (r.state === 'error') {
                        self.error = r.error;
                        self.state = 'error';
                        return;
                    }
                    self.results = (r.data.results || []).map(function (x) {
                        if (!has(x.pass_percent) && pass[x.courses_id] !== undefined) {
                            x = Object.assign({}, x, { pass_percent: pass[x.courses_id] });
                        }
                        return decorateResult(x);
                    });
                    self.state = 'ready';
                });
            },
            loadDetail: function () {
                var self = this;
                this.state = 'loading';
                S.load('/me/results/' + encodeURIComponent(this.attemptId)).then(function (r) {
                    if (r.state === 'error') {
                        self.error = r.error;
                        self.state = 'error';
                        return;
                    }
                    self.state = 'ready';
                    if (r.state === 'unavailable' || !r.data.items) {
                        self.items = null;
                        return;
                    }
                    self.head = r.data.result || {};
                    self.items = r.data.items.map(decorateItem);
                    document.title = (self.head.exam_title || 'ผลรายข้อ') + ' · ' + document.title.split('·').slice(1).join('·').trim();
                });
            }
        },
        mounted: function () {
            if (this.attemptId) {
                this.loadDetail();
            } else {
                this.loadList();
            }
        }
    });
})();
