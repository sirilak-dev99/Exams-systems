(function () {
    'use strict';

    var root = document.getElementById('importQuestions');
    if (!window.Api || !window.VueKit || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var bloom = JSON.parse(root.dataset.bloom || '{}');
    var typeLabels = { multiple_choice: 'เลือกตอบ', true_false: 'ถูกผิด', short_answer: 'ตอบสั้น', essay: 'เขียนตอบ', matching: 'จับคู่', ordering: 'ไม่รองรับ' };
    var KEY = 'iqLast';

    function remember(value) {
        try {
            if (value) {
                localStorage.setItem(KEY, JSON.stringify(value));
            }
            return JSON.parse(localStorage.getItem(KEY) || 'null');
        } catch (e) {
            return null;
        }
    }

    // ---------- นำเข้าข้อสอบ (Vue) ----------
    VueKit.mount(root, {
        name: 'import-questions',
        data: function () {
            return {
                bloom: bloom,
                typeLabels: typeLabels,
                step: 1,
                sample: 0,
                courses: null,
                courseId: '',
                courseError: '',
                remembered: false,
                chapters: null,
                chaptersLoading: false,
                chapterId: '',
                reading: '',
                error: '',
                preview: null,
                saving: false,
                result: null
            };
        },
        computed: {
            chapterPlaceholder: function () {
                if (!this.courseId) {
                    return 'เลือกวิชาก่อน';
                }
                if (this.chaptersLoading) {
                    return 'กำลังโหลด…';
                }
                return this.chapters && this.chapters.length ? 'ไม่ระบุบท' : 'รายวิชานี้ยังไม่มีบท';
            },
            okRows: function () {
                return this.preview ? this.preview.rows.filter(function (r) { return !r.errors.length; }) : [];
            },
            badCount: function () {
                return this.preview ? this.preview.rows.length - this.okRows.length : 0;
            },
            doneText: function () {
                var self = this;
                var c = (this.chapters || []).filter(function (x) { return String(x.id_chapters) === self.chapterId; })[0];
                var chapter = c ? 'บทที่ ' + c.chapters_no + ' ' + c.name : '';
                var r = this.result;
                return 'เพิ่มข้อสอบ ' + r.created + ' ข้อ' + (chapter ? ' เข้า' + chapter : '') + ' แล้ว' + (r.status === 'published' ? ' และเผยแพร่แล้ว' : ' เป็นฉบับร่าง');
            }
        },
        methods: {
            showError: function (text) {
                var self = this;
                this.error = text;
                this.$nextTick(function () {
                    if (text && self.$refs.error) {
                        self.$refs.error.scrollIntoView({ block: 'nearest' });
                    }
                });
            },

            // ---------- รายวิชาและบท ----------
            loadChapters: function (keep) {
                var self = this;
                var id = this.courseId;
                this.chapters = null;
                this.chapterId = '';
                if (!id) {
                    return;
                }
                this.chaptersLoading = true;
                Api.get('/courses/' + encodeURIComponent(id) + '/chapters').then(function (res) {
                    if (self.courseId !== id) {
                        return;
                    }
                    self.chaptersLoading = false;
                    self.chapters = (res.ok ? res.data.chapters || [] : [])
                        .filter(function (c) { return !c.status || c.status === 'active'; })
                        .sort(function (a, b) { return a.chapters_no - b.chapters_no; });
                    if (keep && self.chapters.some(function (c) { return String(c.id_chapters) === String(keep); })) {
                        self.chapterId = String(keep);
                    }
                });
            },
            courseChanged: function () {
                this.remembered = false;
                this.courseError = '';
                this.loadChapters('');
            },

            // ---------- ตัวอย่าง ----------
            flipSample: function () {
                var self = this;
                this.sample = 1 - this.sample;
                this.$nextTick(function () { self.$refs['tab' + self.sample].focus(); });
            },
            downloadTemplate: function () {
                var rows = [
                    ['ชนิด', 'หัวข้อ', 'ระดับ', 'โจทย์', 'ก', 'ข', 'ค', 'ง', 'เฉลย', 'คำอธิบาย', 'คะแนน'],
                    ['เลือกตอบ', '1.2', 'เข้าใจ', 'พิมพ์โจทย์ที่นี่', 'ตัวเลือก ก', 'ตัวเลือก ข', 'ตัวเลือก ค', 'ตัวเลือก ง', 'ค', '', ''],
                    ['หลายคำตอบ', '', '', 'พิมพ์โจทย์ที่นี่', 'ตัวเลือก ก', 'ตัวเลือก ข', 'ตัวเลือก ค', 'ตัวเลือก ง', 'ก,ค', '', ''],
                    ['ถูกผิด', '', '', 'พิมพ์ข้อความให้ตัดสิน', '', '', '', '', 'ถูก', '', ''],
                    ['ตอบสั้น', '', '', 'พิมพ์โจทย์เติมคำ', '', '', '', '', '20 | ยี่สิบ', '', ''],
                    ['เขียนตอบ', '', '', 'พิมพ์โจทย์ให้เขียนตอบ', '', '', '', '', '', 'แนวคำตอบ', '5']
                ];
                var csv = rows.map(function (r) {
                    return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(',');
                }).join('\r\n');
                var a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
                a.download = 'แบบฟอร์มนำเข้าข้อสอบ.csv';
                document.body.appendChild(a);
                a.click();
                setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
            },

            // ---------- เลือกไฟล์ ----------
            upload: function (file) {
                var self = this;
                this.showError('');
                if (!this.courseId) {
                    this.courseError = 'กรุณาเลือกวิชาก่อน';
                    this.$refs.course.focus();
                    return;
                }
                if (!/\.(docx|xlsx|csv)$/i.test(file.name)) {
                    this.showError('รองรับเฉพาะไฟล์ .docx .xlsx หรือ .csv');
                    return;
                }
                if (file.size > 10 * 1024 * 1024) {
                    this.showError('ไฟล์ต้องมีขนาดไม่เกิน 10 MB');
                    return;
                }
                remember({ course: this.courseId, chapter: this.chapterId });
                var fd = new FormData();
                fd.append('courses_id', this.courseId);
                fd.append('chapters_id', this.chapterId);
                fd.append('file', file);
                this.reading = file.name;
                Api.upload('/questions/import', fd).then(function (res) {
                    self.reading = '';
                    if (!res.ok) {
                        self.showError(res.error.message);
                        return;
                    }
                    self.preview = res.data;
                    self.step = 2;
                    self.$nextTick(function () { self.$refs.review.scrollIntoView({ block: 'start' }); });
                });
            },
            reset: function () {
                var self = this;
                this.preview = null;
                this.result = null;
                this.step = 1;
                this.showError('');
                this.$nextTick(function () { self.$refs.drop.focus(); });
            },

            // ---------- บันทึก ----------
            save: function (status) {
                var self = this;
                var rows = this.okRows;
                this.saving = true;
                this.showError('');
                Api.post('/questions/import', {
                    courses_id: this.courseId,
                    chapters_id: this.chapterId || null,
                    status: status,
                    rows: rows
                }).then(function (res) {
                    self.saving = false;
                    if (!res.ok) {
                        var detail = res.error.details && res.error.details.length
                            ? ' · ' + res.error.details.map(function (d) { return 'ข้อ ' + d.no + ': ' + d.errors.join(', '); }).join(' · ')
                            : '';
                        self.showError(res.error.message + detail);
                        return;
                    }
                    self.result = { created: res.data.created, status: res.data.status, skipped: self.preview.rows.length - rows.length };
                    self.step = 3;
                    self.$nextTick(function () { self.$refs.done.focus(); });
                });
            }
        },
        mounted: function () {
            var self = this;
            Api.get('/courses').then(function (res) {
                self.courses = (res.ok ? res.data.courses || [] : []).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
                var param = new URLSearchParams(window.location.search).get('course');
                var last = remember();
                var pick = param || (last && last.course);
                if (pick && self.courses.some(function (c) { return String(c.id_courses) === String(pick); })) {
                    self.courseId = String(pick);
                    self.remembered = !param && !!last;
                    self.loadChapters(last && String(last.course) === String(pick) ? last.chapter : '');
                }
            });
        }
    });
})();
