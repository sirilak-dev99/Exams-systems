(function () {
    'use strict';

    // ---------- popup ตัวอย่าง ----------
    var dialogs = {};
    ['sgModalSm', 'sgModalMd', 'sgModalLg'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) {
            dialogs[id] = UI.modal(el);
        }
    });

    document.addEventListener('click', function (e) {
        var open = e.target.closest('[data-sg-open]');
        if (open && dialogs[open.dataset.sgOpen]) {
            dialogs[open.dataset.sgOpen].open(open);
            return;
        }
        var confirmBtn = e.target.closest('[data-sg-confirm]');
        if (confirmBtn) {
            var danger = confirmBtn.dataset.sgConfirm === 'danger';
            UI.confirm({
                title: danger ? 'ลบชุดสอบนี้?' : 'เผยแพร่ชุดสอบนี้?',
                text: danger ? 'ลบแล้วกู้คืนไม่ได้' : 'นิสิตที่มีสิทธิ์จะเห็นชุดสอบตามเวลาที่ตั้งไว้',
                ok: danger ? 'ลบ' : 'เผยแพร่',
                danger: danger
            });
            return;
        }
        if (e.target.closest('[data-sg-prompt]')) {
            UI.prompt({ title: 'ตั้งชื่อกลุ่มวิชา', label: 'ชื่อกลุ่ม', required: true });
            return;
        }
        if (e.target.closest('[data-sg-toast]')) {
            UI.toast('บันทึกแล้ว');
        }
    });
})();
