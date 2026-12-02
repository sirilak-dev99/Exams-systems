(function () {
    'use strict';

    var root = document.getElementById('authApp');
    if (!window.Api || !window.VueKit || !root) {
        return;
    }

    var token = new URLSearchParams(window.location.search).get('reset');
    if (token && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
    }

    // ---------- เข้าสู่ระบบ / ลืมรหัสผ่าน / ตั้งรหัสใหม่ (Vue) ----------
    VueKit.mount(root, {
        name: 'auth',
        data: function () {
            return {
                pane: token ? 'reset' : 'login',
                token: token,
                serverError: root.dataset.error || '',
                identifier: root.dataset.identifier || '',
                forgot: { id: '', error: '', alert: '', busy: false, done: false },
                reset: { p1: '', p2: '', e1: '', e2: '', alert: '', busy: false, done: false }
            };
        },
        methods: {
            show: function (pane) {
                var self = this;
                this.pane = pane;
                this.$nextTick(function () {
                    var head = self.$refs[pane + 'Head'];
                    if (head) {
                        head.focus();
                    }
                });
            },
            showForgot: function () {
                this.forgot.id = this.identifier;
                this.show('forgot');
            },

            // ---------- ลืมรหัสผ่าน ----------
            submitForgot: function () {
                var self = this;
                var f = this.forgot;
                f.alert = '';
                f.error = '';
                var id = f.id.trim();
                if (!id) {
                    f.error = 'กรุณากรอกอีเมลหรือรหัสนิสิต';
                    this.$refs.forgotId.focus();
                    return;
                }
                f.busy = true;
                Api.post('/forgot-password', { identifier: id }).then(function (res) {
                    f.busy = false;
                    if (!res.ok) {
                        f.alert = res.error.message;
                        return;
                    }
                    f.done = true;
                    self.$nextTick(function () { self.$refs.forgotDone.focus(); });
                });
            },

            // ---------- ตั้งรหัสผ่านใหม่ ----------
            submitReset: function () {
                var self = this;
                var r = this.reset;
                r.alert = '';
                r.e1 = '';
                r.e2 = '';
                if (r.p1.length < 6) {
                    r.e1 = 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร';
                    this.$refs.resetPass.focus();
                    return;
                }
                if (r.p1 !== r.p2) {
                    r.e2 = 'รหัสผ่านทั้งสองช่องไม่ตรงกัน';
                    this.$refs.resetPass2.focus();
                    return;
                }
                r.busy = true;
                Api.post('/reset-password', { token: this.token, new_password: r.p1 }).then(function (res) {
                    r.busy = false;
                    if (!res.ok) {
                        r.alert = res.error.message + ' · ขอลิงก์ใหม่ได้ที่ "ลืมรหัสผ่าน"';
                        return;
                    }
                    self.token = null;
                    r.done = true;
                    self.$nextTick(function () { self.$refs.resetDone.focus(); });
                });
            }
        }
    });
})();
