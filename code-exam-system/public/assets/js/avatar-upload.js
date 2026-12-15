(function () {
    'use strict';

    var pick = document.getElementById('avatarPick');
    var file = document.getElementById('avatarFile');
    if (!window.Api || !pick || !file) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var MAX_BYTES = 2 * 1024 * 1024;
    var TYPES = ['image/jpeg', 'image/png', 'image/webp'];
    var label = pick.querySelector('span');
    var labelText = label.textContent;
    var errBox = document.getElementById('avatarError');
    var busy = false;

    // ---------- ตัวช่วย ----------
    function showError(text) {
        errBox.textContent = text || '';
        errBox.hidden = !text;
    }

    function setBusy(on) {
        busy = on;
        pick.disabled = on;
        pick.setAttribute('aria-busy', on ? 'true' : 'false');
        label.textContent = on ? 'กำลังอัปโหลด…' : labelText;
    }

    // ---------- เลือกไฟล์ ----------
    pick.addEventListener('click', function () {
        if (!busy) {
            file.click();
        }
    });

    file.addEventListener('change', function () {
        var f = file.files && file.files[0];
        file.value = '';
        if (!f) {
            return;
        }
        showError('');
        if (TYPES.indexOf(f.type) === -1) {
            showError('รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP');
            pick.focus();
            return;
        }
        if (f.size > MAX_BYTES) {
            showError('ไฟล์ต้องมีขนาดไม่เกิน 2 MB');
            pick.focus();
            return;
        }
        var fd = new FormData();
        fd.append('avatar', f);
        setBusy(true);
        Api.upload('/me/avatar', fd, { quiet: true }).then(function (res) {
            setBusy(false);
            pick.focus();
            if (!res.ok) {
                showError(res.error && res.error.message ? res.error.message : 'อัปโหลดรูปไม่สำเร็จ ลองอีกครั้ง');
                return;
            }
            document.dispatchEvent(new CustomEvent('avatar:changed', { detail: { url: res.data.avatar_url || '' } }));
            UI.toast('เปลี่ยนรูปโปรไฟล์แล้ว');
        });
    });
})();
