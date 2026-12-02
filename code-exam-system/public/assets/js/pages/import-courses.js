(function () {
    'use strict';

    var root = document.getElementById('importCourses');
    if (!window.Api || !window.VueKit || !root || !root.querySelector('.iq-steps')) {
        return;
    }

    // ---------- ตัวช่วย ----------
    function num(n) {
        return Number(n || 0).toLocaleString('th-TH');
    }

    var stateBadge = {
        ready: ['badge badge--draft', 'พร้อมนำเข้า'],
        done: ['badge badge--active', 'นำเข้าแล้ว'],
        skip: ['badge badge--draft', 'ข้าม'],
        bad: ['badge badge--closed', 'ข้อมูลไม่ถูกต้อง']
    };

    // ---------- นำเข้ารายวิชา (Vue) ----------
    VueKit.mount(root, {
        name: 'import-courses',
        data: function () {
            return {
                step: 1,
                groups: [],
                groupId: '',
                file: null,
                fileName: '',
                checking: false,
                saving: false,
                error: '',
                preview: null,
                rows: [],
                done: null,
                hint: '',
                stateBadge: stateBadge
            };
        },
        computed: {
            good: function () {
                return this.preview ? Number(this.preview.valid_count || 0) : 0;
            },
            reviewSub: function () {
                var d = this.preview;
                if (!d) {
                    return '';
                }
                var extra = [];
                if (d.skipped_count) {
                    extra.push('ข้าม ' + num(d.skipped_count));
                }
                if (d.error_count) {
                    extra.push('มีปัญหา ' + num(d.error_count) + ' (จะไม่นำเข้า)');
                }
                return this.fileName + ' · ' + num(d.total_rows) + ' แถว · พร้อมนำเข้า ' + num(this.good) + (extra.length ? ' · ' + extra.join(' · ') : '');
            }
        },
        methods: {
            num: num,
            groupLabel: function (row) {
                if (row.course_groups_id) {
                    var g = this.groups.filter(function (x) { return String(x.id_course_groups) === String(row.course_groups_id); })[0];
                    return g ? g.name : 'กลุ่ม #' + row.course_groups_id;
                }
                return row.new_group_name ? row.new_group_name + ' (สร้างใหม่)' : '—';
            },
            rowsFrom: function (data, done) {
                var self = this;
                var rows = [];
                (done ? data.inserted || [] : data.preview_valid || []).forEach(function (r) {
                    rows.push({ line: r.row_no, code: r.code, name: r.name, group: self.groupLabel(r), state: done ? 'done' : 'ready', msgs: [] });
                });
                (data.skipped || []).forEach(function (r) {
                    rows.push({ line: r.row_no, code: r.code, name: '', group: '', state: 'skip', msgs: [r.reason] });
                });
                (data.errors || []).forEach(function (r) {
                    rows.push({ line: r.row_no, code: r.code, name: '', group: '', state: 'bad', msgs: r.reasons || [] });
                });
                return rows.sort(function (a, b) { return a.line - b.line; });
            },
            showError: function (text) {
                var self = this;
                this.error = text;
                this.$nextTick(function () {
                    if (text && self.$refs.error) {
                        self.$refs.error.scrollIntoView({ block: 'nearest' });
                    }
                });
            },
            send: function (dryRun) {
                var fd = new FormData();
                fd.append('file', this.file);
                fd.append('dry_run', dryRun ? '1' : '0');
                if (this.groupId) {
                    fd.append('course_groups_id', this.groupId);
                }
                return Api.upload('/api/import/courses', fd);
            },

            // ---------- ขั้นที่ 1 ----------
            pick: function (f) {
                var self = this;
                this.showError('');
                if (!/\.(xlsx|csv)$/i.test(f.name)) {
                    this.showError('รองรับเฉพาะไฟล์ .xlsx หรือ .csv (ถ้าเป็น .xls ให้บันทึกเป็น .xlsx ก่อน)');
                    return;
                }
                if (f.size > 5 * 1024 * 1024) {
                    this.showError('ไฟล์ต้องมีขนาดไม่เกิน 5 MB');
                    return;
                }
                this.file = f;
                this.fileName = f.name;
                this.checking = true;
                this.send(true).then(function (res) {
                    self.checking = false;
                    if (!res.ok) {
                        self.showError(res.error.message);
                        return;
                    }
                    self.preview = res.data;
                    self.rows = self.rowsFrom(res.data, false);
                    self.done = null;
                    self.hint = self.good ? 'กลุ่มวิชาที่มีคำว่า "สร้างใหม่" จะถูกเพิ่มเข้าระบบพร้อมกัน' : 'แก้ไขไฟล์แล้วเลือกไฟล์ใหม่';
                    self.step = 2;
                    self.$nextTick(function () { self.$refs.review.scrollIntoView({ block: 'start' }); });
                });
            },
            back: function () {
                var self = this;
                this.step = 1;
                this.file = null;
                this.preview = null;
                this.done = null;
                this.$nextTick(function () { self.$refs.drop.focus(); });
            },

            // ---------- นำเข้า ----------
            save: function () {
                var self = this;
                if (!this.file) {
                    return;
                }
                this.showError('');
                this.saving = true;
                this.hint = 'กำลังนำเข้า…';
                this.send(false).then(function (res) {
                    self.saving = false;
                    if (!res.ok) {
                        self.hint = '';
                        self.showError(res.error.message);
                        return;
                    }
                    var d = res.data;
                    self.rows = self.rowsFrom(d, true);
                    var parts = [];
                    if (d.skipped_count) {
                        parts.push('ข้าม ' + num(d.skipped_count) + ' วิชา');
                    }
                    if (d.error_count) {
                        parts.push('ข้อมูลไม่ถูกต้อง ' + num(d.error_count) + ' แถว');
                    }
                    self.done = {
                        count: Number(d.inserted_count || 0),
                        title: d.inserted_count ? 'นำเข้าเรียบร้อย ' + num(d.inserted_count) + ' วิชา' : 'ไม่มีรายวิชาที่นำเข้าได้',
                        text: parts.length ? ' · ' + parts.join(' · ') : ''
                    };
                    self.hint = parts.length ? 'แถวที่มีปัญหาแสดงเหตุผลในคอลัมน์ "ผล"' : '';
                    self.file = null;
                    self.$nextTick(function () { self.$refs.done.focus(); });
                    if (d.inserted_count) {
                        UI.toast('นำเข้ารายวิชา ' + d.inserted_count + ' วิชาเรียบร้อย', 'success');
                    }
                });
            }
        },
        mounted: function () {
            var self = this;
            Api.get('/course-groups').then(function (res) {
                self.groups = res.ok ? res.data.course_groups || [] : [];
            });
        }
    });
})();
