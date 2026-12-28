(function () {
    'use strict';

    var root = document.getElementById('adminSettings');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    // ---------- สถานะ ----------
    var settings = [];
    var inputs = {};
    var saving = false;

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function el(tag, className, text) {
        var n = document.createElement(tag);
        if (className) {
            n.className = className;
        }
        if (text !== undefined && text !== null) {
            n.textContent = text;
        }
        return n;
    }

    function fmtNum(v) {
        var n = Number(v);
        return isFinite(n) ? String(n) : String(v);
    }

    function dayTime(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(v || '');
        if (!m) {
            return '';
        }
        return +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) + ' ' + m[4] + ':' + m[5] + ' น.';
    }

    function unitOf(s) {
        var m = /\(([^)]+)\)\s*$/.exec(s.label || '');
        if (m) {
            return m[1];
        }
        if (/attempts|threshold/.test(s.key)) {
            return 'ครั้ง';
        }
        if (/percent/.test(s.key)) {
            return '%';
        }
        if (/_min$/.test(s.key)) {
            return 'นาที';
        }
        return /_mb$/.test(s.key) ? 'MB' : '';
    }

    function nameOf(s) {
        return (s.label || s.key).replace(/\s*\([^)]+\)\s*$/, '');
    }

    function withUnit(v, unit) {
        return fmtNum(v) + (unit ? (unit === '%' ? '' : ' ') + unit : '');
    }

    function groupIcon(g) {
        var tpl = $('asIcons');
        var src = tpl.content.querySelector('[data-g="' + g + '"]') || tpl.content.querySelector('[data-g="default"]');
        return src.firstElementChild.cloneNode(true);
    }

    function current(s) {
        var box = inputs[s.key];
        return box ? box.input.value.trim() : '';
    }

    function isDirty(s) {
        var v = current(s);
        return v === '' || Number(v) !== Number(s.value);
    }

    function dirtyList() {
        return settings.filter(isDirty);
    }

    function setFieldError(key, text) {
        var box = inputs[key];
        if (!box) {
            return;
        }
        box.error.textContent = text || '';
        box.error.hidden = !text;
        if (text) {
            box.input.setAttribute('aria-invalid', 'true');
        } else {
            box.input.removeAttribute('aria-invalid');
        }
    }

    function localCheck(s) {
        var v = current(s);
        if (v === '') {
            return 'กรุณากรอกค่า';
        }
        var n = Number(v);
        if (!isFinite(n)) {
            return 'กรุณากรอกเป็นตัวเลข';
        }
        if (s.type === 'int' && Math.floor(n) !== n) {
            return 'กรุณากรอกเป็นจำนวนเต็ม';
        }
        if (s.min !== null && s.min !== undefined && n < Number(s.min) || s.max !== null && s.max !== undefined && n > Number(s.max)) {
            return 'กรอกได้ระหว่าง ' + fmtNum(s.min) + '–' + fmtNum(s.max);
        }
        return '';
    }

    // ---------- สรุป ----------
    function renderSummary() {
        var custom = settings.filter(function (x) { return Number(x.value) !== Number(x.default_value); });
        $('stAll').textContent = settings.length + ' รายการ';
        $('stCustom').textContent = custom.length + ' รายการ';
        $('stCustom').title = custom.map(nameOf).join(', ');
        var idle = settings.filter(function (x) { return x.key === 'idle_timeout_min'; })[0];
        if (idle) {
            $('stIdle').textContent = fmtNum(idle.value) + ' นาที';
        }
        var last = settings.filter(function (x) { return x.updated_by_name && x.updated_at; }).sort(function (a, b) {
            return a.updated_at < b.updated_at ? 1 : -1;
        })[0];
        $('stLast').textContent = last ? dayTime(last.updated_at).replace(/ \d{2}:\d{2} น\.$/, '') : 'ยังไม่มี';
        $('stLast').title = last ? nameOf(last) + ' โดย ' + last.updated_by_name : '';
    }

    // ---------- แถบบันทึก ----------
    function syncBar() {
        var n = dirtyList().length;
        $('asDirty').textContent = 'แก้ไข ' + n + ' รายการ';
        $('asSubmit').disabled = saving;
        $('asUndo').disabled = saving;
        $('asSave').hidden = !n;
        settings.forEach(function (s) {
            var box = inputs[s.key];
            if (box) {
                box.row.classList.toggle('is-changed', isDirty(s));
                box.reset.hidden = Number(current(s)) === Number(s.default_value);
                var dirty = isDirty(s);
                var custom = Number(s.value) !== Number(s.default_value);
                box.state.textContent = dirty ? 'ยังไม่บันทึก' : 'ปรับจากค่าเริ่มต้น';
                box.state.className = 'st-state' + (dirty ? ' st-state--dirty' : '');
                box.state.hidden = !dirty && !custom;
            }
        });
    }

    // ---------- วาดรายการ ----------
    function render() {
        var holder = $('asGroups');
        holder.textContent = '';
        inputs = {};
        var groups = [];
        var byKey = {};
        settings.forEach(function (s) {
            var g = s.group || 'other';
            if (!byKey[g]) {
                byKey[g] = { key: g, label: s.group_label || 'อื่น ๆ', items: [] };
                groups.push(byKey[g]);
            }
            byKey[g].items.push(s);
        });
        if (!groups.length) {
            var card = el('div', 'home-sec cat-sheet');
            var e = el('div', 'empty empty--sm');
            e.appendChild(el('b', '', 'ยังไม่มีค่าที่ปรับได้'));
            card.appendChild(e);
            holder.appendChild(card);
            return;
        }
        groups.forEach(function (g) {
            var sec = el('section', 'home-sec cat-sheet');
            var head = el('div', 'home-sec__head');
            var h = el('h2');
            h.id = 'asG-' + g.key;
            var ico = el('span', 'home-sec__icon');
            ico.setAttribute('aria-hidden', 'true');
            ico.appendChild(groupIcon(g.key));
            h.appendChild(ico);
            h.appendChild(document.createTextNode(g.label));
            head.appendChild(h);
            head.appendChild(el('span', 'ad-range', g.items.length + ' รายการ'));
            sec.setAttribute('aria-labelledby', h.id);
            sec.appendChild(head);
            g.items.forEach(function (s) {
                sec.appendChild(row(s));
            });
            holder.appendChild(sec);
        });
        renderSummary();
        syncBar();
    }

    function row(s) {
        var id = 'as-' + s.key;
        var unit = unitOf(s);
        var r = el('div', 'st-row');
        var info = el('div', 'st-row__info');
        var top = el('div', 'st-row__top');
        var lab = el('label', '', nameOf(s));
        lab.htmlFor = id;
        top.appendChild(lab);
        var state = el('span', 'st-state');
        top.appendChild(state);
        info.appendChild(top);
        if (s.description) {
            info.appendChild(el('p', 'st-row__desc', s.description.replace(/\s*\((นาที|%|MB)\)\s*/g, '')));
        }
        var facts = ['ค่าเริ่มต้น ' + withUnit(s.default_value, unit)];
        if (s.min !== null && s.min !== undefined && s.max !== null && s.max !== undefined) {
            facts.push('กรอกได้ ' + fmtNum(s.min) + '–' + withUnit(s.max, unit));
        }
        var meta = el('p', 'st-row__meta', facts.join(' · '));
        meta.id = id + '-meta';
        info.appendChild(meta);
        if (s.updated_by_name) {
            info.appendChild(el('p', 'st-row__meta', 'แก้ล่าสุด ' + (s.updated_at ? dayTime(s.updated_at) + ' ' : '') + 'โดย ' + s.updated_by_name));
        }
        r.appendChild(info);

        var ctl = el('div', 'st-row__ctl');
        var wrap = el('div', 'st-input');
        var input = el('input', 'input');
        input.type = 'number';
        input.id = id;
        input.name = s.key;
        input.inputMode = s.type === 'int' ? 'numeric' : 'decimal';
        input.step = s.type === 'int' ? '1' : 'any';
        if (s.min !== null && s.min !== undefined) {
            input.min = String(s.min);
        }
        if (s.max !== null && s.max !== undefined) {
            input.max = String(s.max);
        }
        input.value = fmtNum(s.value);
        input.setAttribute('aria-describedby', meta.id + ' ' + id + '-err');
        input.addEventListener('input', function () {
            setFieldError(s.key, '');
            syncBar();
        });
        input.addEventListener('blur', function () {
            if (isDirty(s)) {
                setFieldError(s.key, localCheck(s));
            }
        });
        wrap.appendChild(input);
        if (unit) {
            var u = el('span', 'st-input__unit', unit);
            u.setAttribute('aria-hidden', 'true');
            wrap.appendChild(u);
        }
        ctl.appendChild(wrap);
        var reset = el('button', 'link-btn st-row__reset', 'ใช้ค่าเริ่มต้น (' + withUnit(s.default_value, unit) + ')');
        reset.type = 'button';
        reset.setAttribute('aria-label', 'ใช้ค่าเริ่มต้นของ ' + nameOf(s));
        reset.addEventListener('click', function () {
            input.value = fmtNum(s.default_value);
            setFieldError(s.key, '');
            syncBar();
            input.focus();
        });
        ctl.appendChild(reset);
        var err = el('span', 'field__error');
        err.id = id + '-err';
        err.hidden = true;
        ctl.appendChild(err);
        r.appendChild(ctl);
        inputs[s.key] = { row: r, input: input, error: err, reset: reset, state: state };
        return r;
    }

    // ---------- โหลด ----------
    function load() {
        Api.get('/api/admin/settings').then(function (res) {
            if (!res.ok) {
                var holder = $('asGroups');
                holder.textContent = '';
                var card = el('div', 'home-sec cat-sheet');
                var e = el('div', 'empty empty--sm');
                e.appendChild(el('b', '', 'โหลดการตั้งค่าไม่สำเร็จ'));
                e.appendChild(el('span', '', res.error && res.error.message ? res.error.message : 'ลองรีเฟรชหน้าอีกครั้ง'));
                card.appendChild(e);
                holder.appendChild(card);
                return;
            }
            settings = res.data.settings || [];
            render();
        });
    }

    // ---------- บันทึก ----------
    $('asForm').addEventListener('submit', function (e) {
        e.preventDefault();
        if (saving) {
            return;
        }
        $('asError').hidden = true;
        var changed = dirtyList();
        if (!changed.length) {
            return;
        }
        var firstBad = null;
        changed.forEach(function (s) {
            var msg = localCheck(s);
            setFieldError(s.key, msg);
            if (msg && !firstBad) {
                firstBad = inputs[s.key].input;
            }
        });
        if (firstBad) {
            firstBad.focus();
            return;
        }
        var body = { settings: {}, reason: $('asReason').value.trim() };
        changed.forEach(function (s) {
            body.settings[s.key] = Number(current(s));
        });
        saving = true;
        $('asSubmit').textContent = 'กำลังบันทึก…';
        syncBar();
        Api.post('/api/admin/settings', body, { quiet: true }).then(function (res) {
            saving = false;
            $('asSubmit').textContent = 'บันทึกการตั้งค่า';
            if (!res.ok) {
                var errs = res.error && res.error.errors || {};
                var focusEl = null;
                Object.keys(errs).forEach(function (k) {
                    if (inputs[k]) {
                        setFieldError(k, errs[k]);
                        focusEl = focusEl || inputs[k].input;
                    }
                });
                $('asErrorText').textContent = res.error && res.error.message ? res.error.message : 'ลองอีกครั้ง';
                $('asError').hidden = false;
                syncBar();
                (focusEl || $('asError')).focus();
                return;
            }
            settings = res.data.settings || settings;
            $('asReason').value = '';
            render();
            UI.toast('บันทึกการตั้งค่า ' + changed.length + ' รายการแล้ว');
        });
    });

    $('asUndo').addEventListener('click', function () {
        settings.forEach(function (s) {
            if (inputs[s.key]) {
                inputs[s.key].input.value = fmtNum(s.value);
                setFieldError(s.key, '');
            }
        });
        $('asError').hidden = true;
        syncBar();
    });

    window.addEventListener('beforeunload', function (e) {
        if (!saving && dirtyList().length) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    load();
})();
