(function () {
    'use strict';

    // ---------- ค่าคงที่ ----------
    var typeLabels = { multiple_choice: 'ปรนัย', true_false: 'ถูก / ผิด', short_answer: 'ตอบสั้น', essay: 'อัตนัย', matching: 'จับคู่' };
    var bloomLabels = { remember: 'จำ', understand: 'เข้าใจ', apply: 'นำไปใช้', analyze: 'วิเคราะห์', evaluate: 'ประเมินค่า', create: 'สร้างสรรค์' };
    var scoringLabels = { all_or_nothing: 'ตอบถูกครบได้คะแนนเต็ม', partial_credit: 'ได้คะแนนตามสัดส่วนที่ถูก', manual: 'อาจารย์ตรวจเอง', auto: 'ตรวจอัตโนมัติ' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    // ---------- ตัวช่วย ----------
    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) {
            n.className = cls;
        }
        if (text !== undefined && text !== null) {
            n.textContent = text;
        }
        return n;
    }

    function thaiDateTime(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(value || ''));
        if (!m) {
            return '';
        }
        return Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543) + (m[4] ? ' ' + m[4] + ':' + m[5] + ' น.' : '');
    }

    function code(id) {
        return 'Q-' + String(id).padStart(4, '0');
    }

    // ---------- หน้าต่าง ----------
    var dialog = null;

    function build() {
        var wrap = el('div', 'modal');
        wrap.id = 'qverModal';
        wrap.setAttribute('role', 'dialog');
        wrap.setAttribute('aria-modal', 'true');
        wrap.setAttribute('aria-labelledby', 'qverTitle');
        wrap.innerHTML = '<div class="modal__box qver">'
            + '<div class="modal__head"><div class="grow"><h2 id="qverTitle"></h2><p class="muted" id="qverMeta"></p></div>'
            + '<button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button></div>'
            + '<div class="qver__body" id="qverBody"></div>'
            + '<div class="modal__foot"><a class="btn btn--secondary" id="qverRestore" href="#">กู้คืนฉบับนี้</a>'
            + '<button class="btn btn--ghost" type="button" data-modal-close>ปิด</button></div>'
            + '</div>';
        document.body.appendChild(wrap);
        dialog = UI.modal(wrap);
    }

    function field(box, label, value) {
        var row = el('div', 'qver__field');
        row.appendChild(el('span', 'muted', label));
        row.appendChild(el('b', '', value));
        box.appendChild(row);
    }

    // ver = แถวจาก GET /questions/{id}/versions · opts = { questionId, type, latest, trigger }
    function open(ver, opts) {
        opts = opts || {};
        if (!dialog) {
            build();
        }
        var snap = ver.content_snapshot && typeof ver.content_snapshot === 'object' ? ver.content_snapshot.question || {} : {};
        var type = snap.type || opts.type || '';
        var bk = Api.bloomKey(ver.bloom_levels_code || snap.bloom_levels_code);
        var options = (ver.options || []).slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });

        document.getElementById('qverTitle').textContent = 'ฉบับที่ ' + ver.version_no + (opts.latest ? ' (ปัจจุบัน)' : '') + ' · ' + code(opts.questionId || ver.questions_id);
        document.getElementById('qverMeta').textContent = 'บันทึกเมื่อ ' + thaiDateTime(ver.created_at);

        var body = document.getElementById('qverBody');
        body.textContent = '';

        var facts = el('div', 'qver__facts');
        field(facts, 'ชนิด', typeLabels[type] || type || '—');
        field(facts, 'ระดับ Bloom', bloomLabels[bk] || ver.bloom_levels_code || '—');
        if (snap.scoring_logic) {
            field(facts, 'การให้คะแนน', scoringLabels[snap.scoring_logic] || snap.scoring_logic);
        }
        if (type === 'essay' && snap.manual_max_score !== null && snap.manual_max_score !== undefined) {
            field(facts, 'คะแนนเต็ม', String(Number(snap.manual_max_score)));
        }
        body.appendChild(facts);

        body.appendChild(el('h3', 'qver__h', 'โจทย์'));
        body.appendChild(el('p', 'qver__text', snap.text || 'ไม่มีข้อมูลโจทย์ในฉบับนี้'));

        if (options.length) {
            body.appendChild(el('h3', 'qver__h', type === 'short_answer' ? 'คำตอบที่ยอมรับ' : type === 'matching' ? 'คู่ที่ถูกต้อง' : 'ตัวเลือก'));
            var ul = el('ul', 'qv-options qver__options');
            options.forEach(function (o, i) {
                var right = Number(o.is_correct) === 1 && type !== 'short_answer' && type !== 'matching';
                var li = el('li', right ? 'is-correct' : '');
                li.appendChild(el('b', '', (o.label || i + 1) + '.'));
                li.appendChild(el('span', '', o.text));
                if (right) {
                    li.appendChild(el('small', '', '✓ เฉลย'));
                }
                ul.appendChild(li);
            });
            body.appendChild(ul);
        }

        body.appendChild(el('h3', 'qver__h', 'คำอธิบายเฉลย'));
        body.appendChild(el('p', snap.explanation ? 'qver__text' : 'muted', snap.explanation || 'ไม่มีคำอธิบายเฉลย'));

        var restore = document.getElementById('qverRestore');
        var canRestore = !opts.latest && Api.can('question.manage') && opts.questionId;
        restore.hidden = !canRestore;
        if (canRestore) {
            restore.href = Api.url('/questions/create?edit=' + encodeURIComponent(opts.questionId) + '&from=' + encodeURIComponent(ver.id_question_versions));
            restore.title = 'เปิดหน้าแก้ไขพร้อมเนื้อหาของฉบับนี้ · บันทึกแล้วได้ฉบับใหม่';
        }

        dialog.onclose = opts.onclose || null;
        dialog.open(opts.trigger);
    }

    window.QVersion = { open: open };
})();
