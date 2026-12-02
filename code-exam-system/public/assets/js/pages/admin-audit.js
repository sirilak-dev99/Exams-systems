(function () {
    'use strict';

    if (!window.Api || !window.VueKit) {
        return;
    }

    // ---------- ข้อความ ----------
    var LIMIT = 200;
    var PAGE_SIZE = 10;
    var tableLabels = {
        exams: 'ชุดสอบ', questions: 'ข้อสอบ', question_versions: 'ข้อสอบ', attempts: 'การสอบ', attempt_answers: 'คะแนน',
        users: 'ผู้ใช้', user_roles: 'สิทธิ์ผู้ใช้', courses: 'รายวิชา', course_offerings: 'การเปิดสอน', sections: 'กลุ่มเรียน',
        exam_access_codes: 'การคุมสอบ', exam_eligibilities: 'สิทธิ์สอบ', grading_assignments: 'การตรวจ', programs: 'หลักสูตร'
    };
    var actionLabels = {
        EXPORT_EXAM_SCORES: 'ส่งออกผลสอบรายบุคคล',
        EXPORT_SUBJECTIVE_ANSWERS: 'ส่งออกคำตอบข้อเขียน',
        CREATE: 'สร้าง', UPDATE: 'แก้ไข', DELETE: 'ลบ', LOGIN: 'เข้าสู่ระบบ', LOGOUT: 'ออกจากระบบ'
    };
    var fieldLabels = { format: 'รูปแบบ', exported_row: 'จำนวนแถว', sections_id: 'กลุ่มเรียน', status: 'สถานะ', score: 'คะแนน' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    // ---------- ตัวช่วย ----------
    function when(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] : '—';
    }

    function parse(v) {
        if (v && typeof v === 'object') {
            return v;
        }
        try {
            var o = JSON.parse(v || 'null');
            return o && typeof o === 'object' ? o : null;
        } catch (e) {
            return null;
        }
    }

    function show(v) {
        if (v === null || v === undefined || v === '') {
            return '–';
        }
        return typeof v === 'object' ? JSON.stringify(v) : String(v);
    }

    function changes(l) {
        var a = parse(l.old_values) || {};
        var b = parse(l.new_values) || {};
        var keys = Object.keys(b).concat(Object.keys(a).filter(function (k) { return !(k in b); }));
        keys = keys.filter(function (k) { return (k in a && a[k] !== null) || (b[k] !== null && b[k] !== undefined && b[k] !== ''); });
        if (!keys.length) {
            return '–';
        }
        return keys.slice(0, 4).map(function (k) {
            var label = fieldLabels[k] || k;
            return k in a ? label + ': ' + show(a[k]) + ' → ' + show(b[k]) : label + ': ' + show(b[k]);
        }).join(' · ') + (keys.length > 4 ? ' · …' : '');
    }

    function typeOf(l) {
        return l.entity_table || 'other';
    }

    function typeLabel(t) {
        return tableLabels[t] || (t === 'other' ? 'อื่น ๆ' : t);
    }

    function actionText(l) {
        var base = actionLabels[l.action] || String(l.action || '').replace(/_/g, ' ').toLowerCase();
        return base + (l.entity_id ? ' · ' + typeLabel(typeOf(l)) + ' #' + l.entity_id : '');
    }

    // ---------- บันทึกการใช้งาน (Vue) ----------
    VueKit.mount('#adminAudit', {
        name: 'admin-audit',
        data: function () {
            return { loading: true, error: '', logs: [], limit: LIMIT, page: 1, f: { from: '', to: '', type: '', term: '' } };
        },
        computed: {
            types: function () {
                var seen = {};
                this.logs.forEach(function (l) { seen[typeOf(l)] = true; });
                return Object.keys(seen).sort();
            },
            filtered: function () {
                var f = this.f;
                var term = f.term.trim().toLowerCase();
                return this.logs.filter(function (l) {
                    var day = String(l.created_at || '').slice(0, 10);
                    return (!f.from || day >= f.from) && (!f.to || day <= f.to)
                        && (!f.type || typeOf(l) === f.type)
                        && (!term || (String(l.actor_name || '') + ' ' + String(l.actor_email || '')).toLowerCase().indexOf(term) !== -1);
                });
            },
            pages: function () {
                return Math.max(1, Math.ceil(this.filtered.length / PAGE_SIZE));
            },
            current: function () {
                return Math.min(this.page, this.pages);
            },
            start: function () {
                return (this.current - 1) * PAGE_SIZE;
            },
            shown: function () {
                return this.filtered.slice(this.start, this.start + PAGE_SIZE);
            }
        },
        watch: {
            f: { deep: true, handler: function () { this.page = 1; } }
        },
        methods: {
            when: when,
            typeOf: typeOf,
            typeLabel: typeLabel,
            actionText: actionText,
            changes: changes,

            // ---------- ส่งออก ----------
            exportCsv: function () {
                var esc = function (v) { return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"'; };
                var rows = [['เวลา', 'ผู้ทำ', 'อีเมล', 'ประเภท', 'รายการ', 'ค่าเดิม → ค่าใหม่', 'เหตุผล', 'IP']].concat(this.filtered.map(function (l) {
                    return [l.created_at, l.actor_name || 'ระบบ', l.actor_email || '', typeLabel(typeOf(l)), actionText(l), changes(l), l.reason || '', l.ip_address || ''];
                }));
                var csv = '﻿' + rows.map(function (r) { return r.map(esc).join(','); }).join('\r\n');
                var a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
                a.download = 'audit-logs-' + new Date().toISOString().slice(0, 10) + '.csv';
                document.body.appendChild(a);
                a.click();
                a.remove();
            }
        },
        mounted: function () {
            var self = this;
            Api.get('/audit-logs?limit=' + LIMIT).then(function (res) {
                self.loading = false;
                if (!res.ok) {
                    self.error = res.error.message;
                    return;
                }
                self.logs = res.data.logs || [];
            });
        }
    });
})();
