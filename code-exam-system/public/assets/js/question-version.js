(function () {
    'use strict';

    // ---------- ค่าคงที่ ----------
    var typeLabels = { multiple_choice: 'ปรนัย', true_false: 'ถูก / ผิด', short_answer: 'ตอบสั้น', essay: 'อัตนัย', matching: 'จับคู่' };
    var bloomLabels = { remember: 'จำ', understand: 'เข้าใจ', apply: 'นำไปใช้', analyze: 'วิเคราะห์', evaluate: 'ประเมินค่า', create: 'สร้างสรรค์' };
    var scoringLabels = { all_or_nothing: 'ต้องถูกครบทุกตัวและไม่เลือกผิด', partial_credit: 'ได้ตามจำนวนตัวที่ถูก หักตัวที่เลือกผิด', exact_match: 'ต้องตอบตรงทุกตัวเลือก', manual: 'อาจารย์ตรวจเอง', auto: 'ตรวจอัตโนมัติ' };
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
        return Api.questionCode(id);
    }

    // ---------- หน้าต่าง ----------
    var dialog = null;

    var icons = {
        doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6"/><path d="M9 17h4"/>',
        restore: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
        bulb: '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'
    };

    function svg(name, size) {
        return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
    }

    function build() {
        var wrap = el('div', 'modal');
        wrap.id = 'qverModal';
        wrap.setAttribute('role', 'dialog');
        wrap.setAttribute('aria-modal', 'true');
        wrap.setAttribute('aria-labelledby', 'qverTitle');
        wrap.innerHTML = '<div class="modal__box modal__box--lg qver">'
            + '<div class="qver__head">'
            + '<span class="qver__icon">' + svg('doc', 26) + '</span>'
            + '<div class="grow"><div class="qver__titlerow"><h2 id="qverTitle"></h2><span class="badge" id="qverBadge"></span></div>'
            + '<p class="qver__meta" id="qverMeta"></p></div>'
            + '<button class="modal__close" type="button" data-modal-close aria-label="ปิด">✕</button></div>'
            + '<div class="qver__body" id="qverBody"></div>'
            + '<div class="qver__foot"><p class="qver__hint" id="qverHint"></p>'
            + '<button class="btn btn--ghost" type="button" data-modal-close>ปิด</button>'
            + '<a class="btn btn--primary" id="qverRestore" href="#">' + svg('restore', 18) + ' กู้คืนฉบับนี้</a></div>'
            + '</div>';
        document.body.appendChild(wrap);
        dialog = UI.modal(wrap);
    }

    function chip(box, label, value) {
        var c = el('span', 'qver__chip');
        c.appendChild(el('span', '', label));
        c.appendChild(el('b', '', value));
        box.appendChild(c);
    }

    function section(body, title) {
        var s = el('section', 'qver__sec');
        s.appendChild(el('h3', 'qver__h', title));
        body.appendChild(s);
        return s;
    }

    // ver = แถวจาก GET /questions/{id}/versions · opts = { questionId, type, latest, trigger, onclose }
    function open(ver, opts) {
        opts = opts || {};
        if (!dialog) {
            build();
        }
        var snap = ver.content_snapshot && typeof ver.content_snapshot === 'object' ? ver.content_snapshot.question || {} : {};
        var type = snap.type || opts.type || '';
        var bk = Api.bloomKey(ver.bloom_levels_code || snap.bloom_levels_code);
        var options = (ver.options || []).slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });

        document.getElementById('qverTitle').textContent = 'ฉบับที่ ' + ver.version_no;
        var badge = document.getElementById('qverBadge');
        badge.textContent = opts.latest ? 'ฉบับปัจจุบัน' : 'ฉบับเก่า';
        badge.className = 'badge ' + (opts.latest ? 'ex-status--published' : 'qver__badge--old');
        document.getElementById('qverMeta').textContent = code(opts.questionId || ver.questions_id) + ' · บันทึกเมื่อ ' + thaiDateTime(ver.created_at);

        var body = document.getElementById('qverBody');
        body.textContent = '';

        var facts = el('div', 'qver__chips');
        chip(facts, 'ชนิด', typeLabels[type] || type || '—');
        chip(facts, 'Bloom', bloomLabels[bk] || ver.bloom_levels_code || '—');
        if (snap.scoring_logic) {
            chip(facts, 'คะแนน', type === 'essay' ? scoringLabels.manual : scoringLabels[snap.scoring_logic] || snap.scoring_logic);
        }
        if (type === 'essay' && snap.manual_max_score !== null && snap.manual_max_score !== undefined) {
            chip(facts, 'คะแนนเต็ม', String(Number(snap.manual_max_score)));
        }
        body.appendChild(facts);

        var qs = section(body, 'โจทย์');
        qs.appendChild(el('p', 'qver__question', snap.text || 'ไม่มีข้อมูลโจทย์ในฉบับนี้'));

        if (options.length) {
            var os = section(body, type === 'short_answer' ? 'คำตอบที่ยอมรับ' : type === 'matching' ? 'คู่ที่ถูกต้อง' : 'ตัวเลือก');
            var ul = el('ul', 'qver__options');
            options.forEach(function (o, i) {
                var right = Number(o.is_correct) === 1 && type !== 'short_answer' && type !== 'matching';
                var li = el('li', right ? 'is-correct' : '');
                li.appendChild(el('span', 'qver__no', String(o.label || i + 1)));
                li.appendChild(el('span', 'qver__opt', o.text));
                if (right) {
                    li.appendChild(el('span', 'qver__right', '✓ เฉลย'));
                }
                ul.appendChild(li);
            });
            os.appendChild(ul);
        }

        var es = section(body, 'คำอธิบายเฉลย');
        var note = el('div', 'qver__explain' + (snap.explanation ? '' : ' is-empty'));
        note.innerHTML = svg('bulb', 20);
        note.appendChild(el('p', '', snap.explanation || 'ไม่มีคำอธิบายเฉลย'));
        es.appendChild(note);

        var restore = document.getElementById('qverRestore');
        var canRestore = !opts.latest && Api.can('question.manage') && opts.questionId;
        restore.hidden = !canRestore;
        document.getElementById('qverHint').textContent = canRestore
            ? 'กู้คืนแล้วจะเปิดหน้าแก้ไข · บันทึกเป็นฉบับใหม่ ประวัติเดิมไม่หาย'
            : opts.latest ? 'ชุดสอบใหม่ใช้ฉบับนี้' : '';
        if (canRestore) {
            restore.href = Api.url('/questions/create?edit=' + encodeURIComponent(opts.questionId) + '&from=' + encodeURIComponent(ver.id_question_versions));
        }

        dialog.onclose = opts.onclose || null;
        dialog.open(opts.trigger);
    }

    window.QVersion = { open: open };
})();
