(function () {
    'use strict';

    var panel = document.getElementById('schedPanel');
    if (!window.Api || !panel) {
        return;
    }

    // ---------- ค่าพื้นฐาน ----------
    var offeringId = panel.dataset.offering;
    var dayNames = ['', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์'];
    var typeLabels = { lecture: 'บรรยาย', lab: 'ปฏิบัติ', exam: 'สอบ', makeup: 'ชดเชย' };
    var box = $('schedList');
    var form = $('schedForm');
    var dialog = UI.modal($('schedModal'));
    var rows = [];
    var sections = [];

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

    function hhmm(t) {
        return String(t).slice(0, 5);
    }

    function whenText(x) {
        return 'วัน' + dayNames[x.day_of_week] + ' ' + hhmm(x.start_time) + '–' + hhmm(x.end_time) + ' น.';
    }

    function setError(id, text) {
        var out = $(id + 'Error');
        out.textContent = text || '';
        out.hidden = !text;
        $(id).setAttribute('aria-invalid', text ? 'true' : 'false');
    }

    function setAlert(text) {
        $('schedFormError').querySelector('b').textContent = text || '';
        $('schedFormError').hidden = !text;
    }

    function radio(name, value) {
        var list = form.querySelectorAll('input[name="' + name + '"]');
        if (value !== undefined) {
            Array.prototype.forEach.call(list, function (n) { n.checked = n.value === String(value); });
        }
        var on = form.querySelector('input[name="' + name + '"]:checked');
        return on ? on.value : '';
    }

    // ---------- โหลดข้อมูล ----------
    function loadSections() {
        return Api.get('/course-offerings/' + encodeURIComponent(offeringId) + '/sections').then(function (res) {
            if (res.ok) {
                sections = res.data.sections || [];
            }
            return res;
        });
    }

    function load() {
        return Promise.all([Api.get('/api/schedules?offering_id=' + encodeURIComponent(offeringId)), loadSections()]).then(function (r) {
            var bad = r.filter(function (x) { return !x.ok; })[0];
            if (bad) {
                UI.loadFailed(box, bad, { retry: load });
                return;
            }
            rows = r[0].data.schedules || [];
            render();
        });
    }

    // ---------- รายการคาบเรียน ----------
    function actBtn(kind, x) {
        var b = el('button', 'qb-act' + (kind === 'trash' ? ' qb-act--danger' : ''));
        b.type = 'button';
        b.dataset[kind === 'trash' ? 'schedDel' : 'schedEdit'] = x.id_class_schedules;
        var label = (kind === 'trash' ? 'ลบคาบเรียน ' : 'แก้ไขคาบเรียน ') + whenText(x);
        b.title = kind === 'trash' ? 'ลบ' : 'แก้ไข';
        b.setAttribute('aria-label', label);
        b.appendChild($('schedIcons').content.querySelector('[data-i="' + kind + '"]').firstElementChild.cloneNode(true));
        return b;
    }

    function render() {
        box.textContent = '';
        $('schedCount').textContent = rows.length ? rows.length + ' คาบต่อสัปดาห์' : '';
        if (!rows.length) {
            var none = el('div', 'empty empty--sm');
            none.appendChild(el('b', '', 'ยังไม่มีคาบเรียน'));
            none.appendChild(el('span', '', sections.length ? 'กด "เพิ่มคาบเรียน" เพื่อกำหนดวัน เวลา และห้อง' : 'เพิ่มกลุ่มเรียนก่อน แล้วจึงกำหนดเวลาเรียนได้'));
            box.appendChild(none);
            return;
        }
        var list = el('ul', 'sched-rows');
        rows.slice().sort(function (a, b) {
            return String(a.section_no).localeCompare(String(b.section_no)) || a.day_of_week - b.day_of_week || String(a.start_time).localeCompare(String(b.start_time));
        }).forEach(function (x) {
            var li = el('li', 'sched-row');
            li.appendChild(el('span', 'sched-row__sec', 'กลุ่ม ' + x.section_no));
            var when = el('div', 'sched-row__when');
            when.appendChild(el('b', '', 'วัน' + dayNames[x.day_of_week]));
            when.appendChild(el('span', '', hhmm(x.start_time) + '–' + hhmm(x.end_time) + ' น.'));
            li.appendChild(when);
            var where = el('div', 'sched-row__where');
            where.appendChild(el('span', '', [x.room ? 'ห้อง ' + x.room : '', x.building ? 'อาคาร ' + x.building : ''].filter(Boolean).join(' · ') || 'ยังไม่ระบุห้อง'));
            if (x.note) {
                where.appendChild(el('small', '', x.note));
            }
            li.appendChild(where);
            li.appendChild(el('span', 'sched-type sched-type--' + x.schedule_type, typeLabels[x.schedule_type] || x.schedule_type));
            var acts = el('div', 'sched-row__acts');
            acts.appendChild(actBtn('pencil', x));
            acts.appendChild(actBtn('trash', x));
            li.appendChild(acts);
            list.appendChild(li);
        });
        box.appendChild(list);
    }

    // ---------- เปิดฟอร์ม ----------
    function openForm(x, btn) {
        btn.disabled = true;
        loadSections().then(function (res) {
            btn.disabled = false;
            if (!res.ok) {
                UI.toast(res.error.message, 'danger');
                return;
            }
            if (!sections.length) {
                UI.toast('เพิ่มกลุ่มเรียนก่อน แล้วจึงกำหนดเวลาเรียนได้', 'warning');
                return;
            }
            form.reset();
            setAlert('');
            ['schedSection', 'schedStart', 'schedEnd'].forEach(function (id) { setError(id, ''); });
            $('schedDayError').hidden = true;
            form.dataset.id = x ? x.id_class_schedules : '';
            $('schedModalTitle').textContent = x ? 'แก้ไขคาบเรียน' : 'เพิ่มคาบเรียน';
            $('schedSave').textContent = x ? 'บันทึก' : 'เพิ่มคาบเรียน';
            var sel = $('schedSection');
            sel.textContent = '';
            if (!x && sections.length > 1) {
                sel.appendChild(new Option('เลือกกลุ่มเรียน', ''));
            }
            sections.forEach(function (s) { sel.appendChild(new Option('กลุ่ม ' + s.section_no, s.id_sections)); });
            sel.disabled = !!x;
            if (x) {
                sel.value = x.sections_id;
                $('schedStart').value = hhmm(x.start_time);
                $('schedEnd').value = hhmm(x.end_time);
                $('schedRoom').value = x.room || '';
                $('schedBuilding').value = x.building || '';
                $('schedNote').value = x.note || '';
            }
            radio('day', x ? x.day_of_week : '');
            radio('stype', x ? x.schedule_type : 'lecture');
            dialog.open(btn, x || sections.length === 1 ? form.querySelector('input[name="day"]') : sel);
        });
    }

    $('schedAdd').addEventListener('click', function () { openForm(null, this); });

    // ---------- คาบที่ชนกัน ----------
    function clashText(body) {
        return Api.get('/api/schedules').then(function (res) {
            var hit = (res.ok ? res.data.schedules || [] : []).filter(function (x) {
                return String(x.id_class_schedules) !== form.dataset.id && Number(x.day_of_week) === body.day_of_week
                    && hhmm(x.start_time) < body.end_time && hhmm(x.end_time) > body.start_time
                    && (Number(x.sections_id) === body.sections_id || (body.room && String(x.room || '').toLowerCase() === body.room.toLowerCase()));
            })[0];
            if (!hit) {
                return 'เวลานี้ชนกับคาบเรียนอื่น ลองเปลี่ยนวัน เวลา หรือห้อง';
            }
            return (Number(hit.sections_id) === body.sections_id ? 'กลุ่มนี้มีเรียนอยู่แล้ว: ' : 'ห้อง ' + hit.room + ' มีคนใช้แล้ว: ')
                + hit.course_code + ' กลุ่ม ' + hit.section_no + ' ' + whenText(hit);
        });
    }

    // ---------- บันทึก ----------
    form.addEventListener('submit', function (e) {
        e.preventDefault();
        var btn = $('schedSave');
        if (btn.disabled) {
            return;
        }
        var id = form.dataset.id;
        var body = {
            course_offerings_id: Number(offeringId),
            sections_id: Number($('schedSection').value),
            day_of_week: Number(radio('day')),
            start_time: $('schedStart').value,
            end_time: $('schedEnd').value,
            schedule_type: radio('stype'),
            room: $('schedRoom').value.trim(),
            building: $('schedBuilding').value.trim(),
            note: $('schedNote').value.trim()
        };
        var bad = null;
        var check = function (field, text, focus) {
            setError(field, text);
            if (text && !bad) {
                bad = focus || $(field);
            }
        };
        setAlert('');
        check('schedSection', body.sections_id ? '' : 'กรุณาเลือกกลุ่มเรียน');
        check('schedDay', body.day_of_week ? '' : 'กรุณาเลือกวันเรียน', form.querySelector('input[name="day"]'));
        check('schedStart', body.start_time ? '' : 'กรุณาระบุเวลาเริ่ม');
        check('schedEnd', !body.end_time ? 'กรุณาระบุเวลาสิ้นสุด' : body.start_time && body.end_time <= body.start_time ? 'ต้องหลังเวลาเริ่ม' : '');
        if (bad) {
            bad.focus();
            return;
        }
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        Api.post(id ? '/api/schedules/' + encodeURIComponent(id) : '/api/schedules', body, { quiet: true }).then(function (res) {
            return res.ok || res.error.code !== 'SCHEDULE_CONFLICT' ? { res: res, text: res.ok ? '' : res.error.message }
                : clashText(body).then(function (text) { return { res: res, text: text }; });
        }).then(function (out) {
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            if (!out.res.ok) {
                setAlert(out.text);
                $('schedFormError').scrollIntoView({ block: 'nearest' });
                return;
            }
            dialog.close();
            UI.toast(id ? 'บันทึกคาบเรียนแล้ว' : 'เพิ่มคาบเรียนแล้ว', 'success');
            load();
        });
    });

    // ---------- แก้ไขและลบ ----------
    box.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-sched-edit], [data-sched-del]');
        if (!btn) {
            return;
        }
        var id = btn.dataset.schedEdit || btn.dataset.schedDel;
        var x = rows.filter(function (r) { return String(r.id_class_schedules) === id; })[0];
        if (btn.dataset.schedEdit) {
            openForm(x, btn);
            return;
        }
        UI.confirm({
            title: 'ลบคาบเรียนนี้?',
            text: 'กลุ่ม ' + x.section_no + ' · ' + whenText(x) + ' · คาบนี้จะหายจากตารางเรียนของนิสิตในกลุ่ม',
            ok: 'ลบคาบเรียน',
            danger: true
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            Api.remove('/api/schedules/' + encodeURIComponent(id), { quiet: true }).then(function (res) {
                btn.disabled = false;
                UI.toast(res.ok ? 'ลบคาบเรียนแล้ว' : res.error.message, res.ok ? 'success' : 'danger');
                if (res.ok) {
                    load();
                }
            });
        });
    });

    load();
})();
