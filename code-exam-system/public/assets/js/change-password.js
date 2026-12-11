(function () {
    'use strict';

    var form = document.getElementById('cpForm');
    if (!window.Api || !form) {
        return;
    }

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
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

    // ---------- ส่งฟอร์ม ----------
    form.addEventListener('submit', function (e) {
        e.preventDefault();
        var cur = $('cpCurrent');
        var p1 = $('cpNew');
        var p2 = $('cpNew2');
        var btn = form.querySelector('button[type="submit"]');
        setAlert($('cpError'), '');
        $('cpDone').hidden = true;
        [cur, p1, p2].forEach(function (x) { setFieldError(x, ''); });
        var bad = null;
        if (!cur.value) {
            setFieldError(cur, 'กรุณากรอกรหัสผ่านปัจจุบัน');
            bad = bad || cur;
        }
        if (p1.value.length < 6) {
            setFieldError(p1, 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร');
            bad = bad || p1;
        } else if (p1.value === cur.value) {
            setFieldError(p1, 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม');
            bad = bad || p1;
        }
        if (p1.value !== p2.value) {
            setFieldError(p2, 'รหัสผ่านทั้งสองช่องไม่ตรงกัน');
            bad = bad || p2;
        }
        if (bad) {
            bad.focus();
            return;
        }
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        Api.post('/me/password', { current_password: cur.value, new_password: p1.value }, { quiet: true }).then(function (res) {
            btn.disabled = false;
            btn.setAttribute('aria-busy', 'false');
            if (!res.ok) {
                if (res.error.code === 'INVALID_CURRENT_PASSWORD') {
                    setFieldError(cur, res.error.message);
                    cur.focus();
                } else if (res.error.code === 'SAME_PASSWORD') {
                    setFieldError(p1, res.error.message);
                    p1.focus();
                } else {
                    setAlert($('cpError'), res.error.message);
                }
                return;
            }
            form.reset();
            $('cpDone').hidden = false;
            $('cpDone').focus();
        });
    });
})();
