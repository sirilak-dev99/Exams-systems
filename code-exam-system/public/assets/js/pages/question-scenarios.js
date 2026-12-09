(function () {
    'use strict';

    var root = document.getElementById('scenarioPage');
    if (!window.Api || !root || !document.getElementById('scList')) {
        return;
    }

    // ---------- ข้อความ ----------
    var statusLabels = { draft: 'ฉบับร่าง', published: 'เผยแพร่', archived: 'เก็บถาวร' };
    var statusClass = { draft: 'draft', published: 'published', archived: 'archived' };
    var typeLabels = { multiple_choice: 'ปรนัย', true_false: 'ถูก/ผิด', short_answer: 'ตอบสั้น', essay: 'อัตนัย', matching: 'จับคู่' };

    // ---------- ตัวช่วย ----------
    function $(id) {
        return document.getElementById(id);
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined && text !== null) {
            node.textContent = text;
        }
        return node;
    }

    function option(value, label) {
        var o = el('option', '', label);
        o.value = value;
        return o;
    }

    function setError(text) {
        var box = $('scError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function qCode(id) {
        return Api.questionCode(id);
    }

    function short(text, n) {
        var s = String(text || '').replace(/\s+/g, ' ').trim();
        return s.length > n ? s.slice(0, n) + '…' : s;
    }

    // ---------- สถานะ ----------
    var scenarios = [];
    var questions = [];
    var courses = {};
    var editingId = null;

    // ---------- โหลดข้อมูล ----------
    function load() {
        return Promise.all([Api.get('/question-scenarios'), Api.get('/questions'), Api.get('/courses')]).then(function (r) {
            if (!r[0].ok) {
                setError(r[0].error.message);
                $('scCount').textContent = '';
                return;
            }
            scenarios = r[0].data.scenarios || [];
            questions = r[1].ok ? r[1].data.questions || [] : [];
            courses = {};
            (r[2].ok ? r[2].data.courses || [] : []).forEach(function (c) { courses[c.id_courses] = c; });
            fillCourses();
            render();
        });
    }

    function fillCourses() {
        var sel = $('scCourse');
        var keep = sel.value;
        while (sel.options.length > 1) {
            sel.remove(1);
        }
        var ids = {};
        scenarios.forEach(function (s) {
            if (s.courses_id) {
                ids[s.courses_id] = true;
            }
        });
        Object.keys(ids).forEach(function (id) {
            var c = courses[id];
            sel.appendChild(option(id, c ? c.code + ' ' + c.name : 'รายวิชา #' + id));
        });
        sel.value = keep;
    }

    function membersOf(s) {
        return questions.filter(function (q) { return String(q.scenario_id) === String(s.id_question_scenarios); })
            .sort(function (a, b) { return (a.scenario_sort_order || 0) - (b.scenario_sort_order || 0); });
    }

    function matches(s) {
        var c = $('scCourse').value;
        var st = $('scStatus').value;
        var q = $('scSearch').value.trim().toLowerCase();
        return (!c || String(s.courses_id) === c)
            && (!st || s.status === st)
            && (!q || (String(s.title) + ' ' + String(s.content)).toLowerCase().indexOf(q) !== -1);
    }

    // ---------- แสดงผล ----------
    function render() {
        var list = $('scList');
        list.textContent = '';
        var shown = scenarios.filter(matches);
        $('scCount').textContent = 'พบ ' + shown.length + ' จาก ' + scenarios.length + ' สถานการณ์';
        if (!shown.length) {
            var empty = el('div', 'card empty');
            empty.appendChild(el('b', '', scenarios.length ? 'ไม่พบสถานการณ์ตามตัวกรอง' : 'ยังไม่มีสถานการณ์'));
            empty.appendChild(el('span', 'muted', 'สร้างสถานการณ์ได้ที่หน้าเพิ่มข้อสอบ เลือก "สร้างกลุ่มสถานการณ์ใหม่"'));
            list.appendChild(empty);
            return;
        }
        shown.forEach(function (s) { list.appendChild(card(s)); });
    }

    function card(s) {
        var members = membersOf(s);
        var box = el('article', 'ed-panel sc-card');
        box.id = 'scenario-' + s.id_question_scenarios;

        var head = el('div', 'sc-card__head');
        var titles = el('div', 'sc-card__titles');
        titles.appendChild(el('h2', '', s.title));
        var c = courses[s.courses_id];
        var meta = el('p', 'muted');
        meta.textContent = [c ? c.code + ' ' + c.name : 'ทุกรายวิชา', members.length + ' ข้อในกลุ่ม'].join(' · ');
        titles.appendChild(meta);
        head.appendChild(titles);
        head.appendChild(el('span', 'badge ex-status--' + (statusClass[s.status] || 'archived'), statusLabels[s.status] || s.status));
        box.appendChild(head);

        if (String(editingId) === String(s.id_question_scenarios)) {
            box.appendChild(editForm(s));
        } else {
            box.appendChild(el('p', 'sc-card__content', s.content));
        }

        var ul = el('ol', 'sc-members');
        members.forEach(function (q) {
            var li = el('li');
            var a = el('a', 'sc-members__link');
            a.href = Api.url('/questions?view=' + encodeURIComponent(q.id_questions));
            a.appendChild(el('b', 'sc-members__code', qCode(q.id_questions)));
            a.appendChild(el('span', '', short(q.text, 90)));
            li.appendChild(a);
            li.appendChild(el('span', 'qb-pill', typeLabels[q.type] || q.type));
            var out = el('button', 'btn btn--ghost btn--sm', 'นำออกจากกลุ่ม');
            out.type = 'button';
            out.setAttribute('aria-label', 'นำ ' + qCode(q.id_questions) + ' ออกจากสถานการณ์ ' + s.title);
            out.addEventListener('click', function () { detach(q, s, out); });
            li.appendChild(out);
            ul.appendChild(li);
        });
        if (!members.length) {
            ul.appendChild(el('li', 'muted sc-members__empty', 'ยังไม่มีข้อในกลุ่มนี้'));
        }
        box.appendChild(ul);

        if (String(editingId) !== String(s.id_question_scenarios)) {
            var actions = el('div', 'sc-card__actions');
            var add = el('a', 'btn btn--secondary btn--sm', '+ เพิ่มข้อในกลุ่มนี้');
            add.href = Api.url('/questions/create?course=' + encodeURIComponent(s.courses_id || '') + '&scenario=' + encodeURIComponent(s.id_question_scenarios));
            if (s.status !== 'archived') {
                actions.appendChild(add);
            }
            var edit = el('button', 'btn btn--secondary btn--sm', 'แก้ไขโจทย์');
            edit.type = 'button';
            edit.addEventListener('click', function () {
                editingId = s.id_question_scenarios;
                render();
                var f = $('scenario-' + s.id_question_scenarios).querySelector('input[name="title"]');
                if (f) {
                    f.focus();
                }
            });
            actions.appendChild(edit);
            var del = el('button', 'btn btn--ghost btn--sm sc-del', 'ลบสถานการณ์');
            del.type = 'button';
            del.disabled = members.length > 0;
            del.title = members.length ? 'นำข้อออกจากกลุ่มให้หมดก่อนจึงลบได้' : 'ลบสถานการณ์';
            del.addEventListener('click', function () { remove(s, del); });
            actions.appendChild(del);
            box.appendChild(actions);
        }
        return box;
    }

    // ---------- แก้ไข ----------
    function editForm(s) {
        var frag = $('scEditTpl').content.cloneNode(true);
        var form = frag.querySelector('form');
        var uid = 'sc' + s.id_question_scenarios;
        ['title', 'content', 'status'].forEach(function (name) {
            var input = form.elements[name];
            input.id = uid + name;
            form.querySelector('[data-for="' + name + '"]').setAttribute('for', input.id);
        });
        form.elements.title.value = s.title || '';
        form.elements.content.value = s.content || '';
        form.elements.status.value = s.status || 'draft';
        var err = form.querySelector('[data-error]');
        form.querySelector('[data-cancel]').addEventListener('click', function () {
            editingId = null;
            render();
        });
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var title = form.elements.title.value.trim();
            var content = form.elements.content.value.trim();
            err.hidden = true;
            if (!title || !content) {
                err.textContent = 'กรุณากรอกชื่อและโจทย์สถานการณ์';
                err.hidden = false;
                (title ? form.elements.content : form.elements.title).focus();
                return;
            }
            var btn = form.querySelector('button[type="submit"]');
            btn.disabled = true;
            Api.post('/question-scenarios/' + encodeURIComponent(s.id_question_scenarios), {
                title: title,
                content: content,
                status: form.elements.status.value
            }).then(function (res) {
                btn.disabled = false;
                if (!res.ok) {
                    err.textContent = res.error.message;
                    err.hidden = false;
                    return;
                }
                var fresh = res.data.scenario || {};
                Object.keys(fresh).forEach(function (k) { s[k] = fresh[k]; });
                editingId = null;
                UI.toast('บันทึกสถานการณ์แล้ว');
                render();
            });
        });
        return form;
    }

    // ---------- นำข้อออก ----------
    function detach(q, s, btn) {
        UI.confirm({
            title: 'นำ ' + qCode(q.id_questions) + ' ออกจากกลุ่ม?',
            text: 'ข้อนี้จะกลายเป็นข้อเดี่ยว · สถานการณ์ "' + s.title + '" ยังอยู่',
            ok: 'นำออก'
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            Api.post('/questions/' + encodeURIComponent(q.id_questions) + '/scenario', { scenario_id: null }).then(function (res) {
                if (!res.ok) {
                    btn.disabled = false;
                    setError(res.error.message);
                    return;
                }
                setError('');
                q.scenario_id = null;
                q.scenario_sort_order = null;
                UI.toast('นำ ' + qCode(q.id_questions) + ' ออกจากกลุ่มแล้ว');
                render();
            });
        });
    }

    // ---------- ลบ ----------
    function remove(s, btn) {
        UI.confirm({
            title: 'ลบสถานการณ์นี้?',
            text: '"' + s.title + '" จะถูกลบออกจากคลัง',
            ok: 'ลบสถานการณ์',
            danger: true
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            Api.remove('/question-scenarios/' + encodeURIComponent(s.id_question_scenarios)).then(function (res) {
                if (!res.ok) {
                    btn.disabled = false;
                    setError(res.error.message);
                    return;
                }
                setError('');
                scenarios = scenarios.filter(function (x) { return x !== s; });
                UI.toast('ลบสถานการณ์แล้ว');
                fillCourses();
                render();
            });
        });
    }

    // ---------- ตัวกรอง ----------
    ['scCourse', 'scStatus'].forEach(function (id) { $(id).addEventListener('change', render); });
    $('scSearch').addEventListener('input', render);

    // ---------- เริ่มต้น ----------
    Api.loadQuestionCodes().then(load);
})();
