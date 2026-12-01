(function () {
    'use strict';

    if (!window.Api || !document.getElementById('loginPane')) {
        return;
    }

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    var panes = ['loginPane', 'forgotPane', 'resetPane'];

    function show(id) {
        panes.forEach(function (p) { $(p).hidden = p !== id; });
        var first = $(id).querySelector('h2');
        if (first) {
            first.setAttribute('tabindex', '-1');
            first.focus();
        }
    }

    function setAlert(box, text) {
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function setFieldError(input, text) {
        var err = $(input.id + 'Error');
        err.textContent = text || '';
        err.hidden = !text;
        input.setAttribute('aria-invalid', text ? 'true' : 'false');
    }

    function busy(btn, on) {
        btn.disabled = on;
        btn.setAttribute('aria-busy', on ? 'true' : 'false');
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-auth-show]'), function (b) {
        b.addEventListener('click', function () {
            if (b.dataset.authShow === 'forgotPane') {
                $('forgotId').value = ($('identifier') || {}).value || '';
            }
            show(b.dataset.authShow);
        });
    });

    // ---------- ลืมรหัสผ่าน ----------
    $('forgotForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var input = $('forgotId');
        var btn = this.querySelector('button[type="submit"]');
        setAlert($('forgotError'), '');
        setFieldError(input, '');
        var id = input.value.trim();
        if (!id) {
            setFieldError(input, 'กรุณากรอกอีเมลหรือรหัสนิสิต');
            input.focus();
            return;
        }
        busy(btn, true);
        Api.post('/forgot-password', { identifier: id }).then(function (res) {
            busy(btn, false);
            if (!res.ok) {
                setAlert($('forgotError'), res.error.message);
                return;
            }
            $('forgotForm').hidden = true;
            $('forgotDone').hidden = false;
            $('forgotDone').focus();
        });
    });

    // ---------- ตั้งรหัสผ่านใหม่ ----------
    var token = new URLSearchParams(window.location.search).get('reset');
    if (token) {
        show('resetPane');
        if (window.history.replaceState) {
            window.history.replaceState(null, '', window.location.pathname);
        }
    }

    $('resetForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var p1 = $('resetPass');
        var p2 = $('resetPass2');
        var btn = this.querySelector('button[type="submit"]');
        setAlert($('resetError'), '');
        setFieldError(p1, '');
        setFieldError(p2, '');
        if (p1.value.length < 6) {
            setFieldError(p1, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
            p1.focus();
            return;
        }
        if (p1.value !== p2.value) {
            setFieldError(p2, 'รหัสผ่านทั้งสองช่องไม่ตรงกัน');
            p2.focus();
            return;
        }
        busy(btn, true);
        Api.post('/reset-password', { token: token, new_password: p1.value }).then(function (res) {
            busy(btn, false);
            if (!res.ok) {
                setAlert($('resetError'), res.error.message + ' · ขอลิงก์ใหม่ได้ที่ "ลืมรหัสผ่าน"');
                return;
            }
            token = null;
            $('resetForm').hidden = true;
            $('resetDone').hidden = false;
            $('resetDone').focus();
        });
    });
})();
