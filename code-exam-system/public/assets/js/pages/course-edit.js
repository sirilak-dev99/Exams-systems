(function () {
    'use strict';

    var root = document.getElementById('courseEdit');
    if (!window.Api || !root || !document.getElementById('ceBody')) {
        return;
    }

    // ---------- ข้อความ ----------
    var offeringId = root.dataset.offering;
    var userId = root.dataset.user;
    var canManage = root.dataset.manage === '1';
    var canContent = canManage;
    var roleLabels = { coordinator: 'ผู้ประสานงานรายวิชา', teacher: 'อาจารย์ผู้สอน', assistant: 'ผู้ช่วยสอน' };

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

    function setAlert(text) {
        var box = $('ceError');
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
        if (text) {
            box.scrollIntoView({ block: 'nearest' });
        }
    }

    var savedTimer = null;

    function saving(state, text) {
        var box = $('ceSaved');
        box.className = 'ce-saved' + (state === 'error' ? ' is-error' : state === 'busy' ? ' is-busy' : '');
        box.textContent = state === 'busy' ? 'กำลังบันทึก…' : state === 'error' ? '✕ บันทึกไม่สำเร็จ' : '✓ ' + (text || 'บันทึกแล้ว');
        clearTimeout(savedTimer);
        if (state === 'ok') {
            savedTimer = setTimeout(function () { box.textContent = '✓ บันทึกอัตโนมัติ'; }, 2500);
        }
    }

    function save(path, body) {
        saving('busy');
        setAlert('');
        var loud = /\/(delete|deactivate)$|\/(chapters|main-concepts|sub-concepts|learning-outcomes|staff)$/.test(path);
        return Api.post(path, body, loud ? {} : { quiet: 'success' }).then(function (res) {
            if (!res.ok) {
                saving('error');
                setAlert(res.error.message);
                return Promise.reject(res.error);
            }
            saving('ok');
            return res;
        });
    }

    function textInput(value, label, className) {
        var input = el('input', 'input ' + (className || ''));
        input.value = value || '';
        input.setAttribute('aria-label', label);
        input.dataset.last = input.value;
        return input;
    }

    function removeButton(label) {
        var b = el('button', 'ce-x', '✕');
        b.type = 'button';
        b.setAttribute('aria-label', label);
        return b;
    }

    // ---------- สถานะ ----------
    var data = {};

    // ---------- โหลดข้อมูล ----------
    function load() {
        return Api.get('/course-offerings').then(function (r) {
            if (!r.ok) {
                setAlert(r.error.message);
                return;
            }
            var all = r.data.course_offerings || [];
            var o = all.filter(function (x) { return String(x.id_course_offerings) === offeringId; })[0];
            if (!o) {
                setAlert('ไม่พบรายวิชาที่เปิดสอนนี้');
                return;
            }
            data.offering = o;
            var cid = encodeURIComponent(o.courses_id);
            return Promise.all([
                Api.get('/courses'),
                Api.get('/courses/' + cid + '/chapters'),
                loadConcepts(cid),
                loadSections(o.id_course_offerings),
                canManage ? loadCandidates(all) : Promise.resolve([]),
                Api.can('question.manage') ? Api.get('/questions') : Promise.resolve({ ok: false }),
                Api.get('/courses/' + cid + '/learning-outcomes')
            ]).then(function (x) {
                data.outcomes = x[6].ok ? x[6].data.learning_outcomes || [] : [];
                data.course = (x[0].ok ? x[0].data.courses || [] : []).filter(function (c) { return String(c.id_courses) === String(o.courses_id); })[0] || null;
                data.chapters = (x[1].ok ? x[1].data.chapters || [] : []).sort(function (a, b) { return a.chapters_no - b.chapters_no; });
                data.concepts = x[2];
                data.sections = x[3];
                data.candidates = x[4];
                canContent = canManage || data.sections.some(function (s) {
                    return s.staff.some(function (p) { return String(p.user_id) === userId; });
                });
                data.qCount = null;
                if (x[5].ok) {
                    data.qCount = {};
                    (x[5].data.questions || []).forEach(function (q) {
                        if (String(q.courses_id) === String(o.courses_id)) {
                            data.qCount[q.chapters_id] = (data.qCount[q.chapters_id] || 0) + 1;
                        }
                    });
                }
                render();
            });
        });
    }

    function loadConcepts(cid) {
        return Api.get('/courses/' + cid + '/main-concepts').then(function (res) {
            var mains = res.ok ? res.data.main_concepts || [] : [];
            return Promise.all(mains.map(function (m) {
                return Api.get('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/sub-concepts').then(function (r) {
                    m.subs = r.ok ? r.data.sub_concepts || [] : [];
                    return m;
                });
            }));
        });
    }

    function loadSections(oid) {
        return Api.get('/course-offerings/' + encodeURIComponent(oid) + '/sections').then(function (res) {
            var list = res.ok ? res.data.sections || [] : [];
            return Promise.all(list.map(function (s) {
                return Promise.all([
                    Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/staff'),
                    Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/members')
                ]).then(function (r) {
                    s.staff = r[0].ok ? r[0].data.staff || [] : [];
                    s.students = (r[1].ok ? r[1].data.members || [] : []).filter(function (m) { return m.enrollment_status === 'enrolled' && !m.dropped_at; }).length;
                    return s;
                });
            }));
        });
    }

    function loadCandidates(offerings) {
        var people = {};
        return Promise.all(offerings.map(function (o) {
            return Api.get('/course-offerings/' + encodeURIComponent(o.id_course_offerings) + '/sections').then(function (res) {
                return Promise.all((res.ok ? res.data.sections || [] : []).map(function (s) {
                    return Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/staff').then(function (r) {
                        (r.ok ? r.data.staff || [] : []).forEach(function (p) { people[p.user_id] = { id: p.user_id, name: p.display_name, email: p.email }; });
                    });
                }));
            });
        })).then(function () {
            return Object.keys(people).map(function (k) { return people[k]; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
        });
    }

    // ---------- วาดหน้า ----------
    function render() {
        var o = data.offering;
        var title = o.course_code + ' ' + o.course_name;
        $('ceBody').hidden = false;
        $('ceCrumbCourse').textContent = title;
        $('ceTitle').textContent = 'แก้ไขรายวิชา ' + title;
        $('ceMeta').textContent = [data.course ? data.course.course_group_name : null, 'ภาคการศึกษา ' + o.term_no + '/' + o.academic_year].filter(Boolean).join(' · ');
        document.title = 'แก้ไข ' + title + ' · ' + document.title.split('·').slice(1).join('·').trim();
        if (!canContent) {
            setAlert('ท่านไม่ได้เป็นผู้สอนของรายวิชานี้ จึงดูได้อย่างเดียว');
        }
        ['ceAddChapter', 'ceAddMain'].forEach(function (id) { $(id).hidden = !canContent; });
        $('ceAddOutcome').hidden = !canManage;
        $('cePass').disabled = !canManage;
        if (!canManage) {
            $('ceLoHint').textContent = 'ใช้ผูกกับข้อสอบที่หน้าข้อสอบ · เพิ่มหรือแก้ไขได้ที่งานวิชาการ';
            $('ceOfHint').textContent = 'เกณฑ์ผ่านและอาจารย์ของแต่ละกลุ่มเรียน · กำหนดโดยงานวิชาการ';
        }
        if (data.qCount === null) {
            $('ceChHint').textContent = 'ข้อสอบทุกข้อต้องอยู่ในบท · บทที่มีข้อสอบผูกอยู่จะลบไม่ได้';
        }
        renderChapters();
        renderConcepts();
        renderOutcomes();
        renderOffering();
        if (window.location.hash === '#ceGroups') {
            $('ceGroups').scrollIntoView({ block: 'start' });
        }
    }

    // ---------- บท ----------
    function renderChapters() {
        var list = $('ceChapters');
        list.textContent = '';
        if (!data.chapters.length) {
            list.appendChild(el('li', 'qf-hint', 'ยังไม่มีบท · กด "+ เพิ่มบท"'));
        }
        data.chapters.forEach(function (c) {
            var li = el('li', 'ce-row');
            li.appendChild(el('b', 'ce-row__label', 'บทที่ ' + c.chapters_no));
            var input = textInput(c.name, 'ชื่อบทที่ ' + c.chapters_no);
            input.maxLength = 150;
            input.readOnly = !canContent;
            input.addEventListener('change', function () {
                var name = input.value.trim();
                if (!name) {
                    input.value = input.dataset.last;
                    return;
                }
                save('/chapters/' + encodeURIComponent(c.id_chapters), { name: name }).then(function () {
                    c.name = name;
                    input.dataset.last = name;
                }, function () { input.value = input.dataset.last; });
            });
            li.appendChild(input);
            var n = data.qCount ? data.qCount[c.id_chapters] || 0 : null;
            li.appendChild(el('span', 'ce-count' + (n === 0 ? ' is-zero' : ''), n === null ? '' : n + ' ข้อ'));
            if (canContent) {
                var x = removeButton('ลบบทที่ ' + c.chapters_no);
                x.disabled = n !== null && n > 0;
                x.title = x.disabled ? 'บทที่มีข้อสอบแล้วลบไม่ได้' : 'ลบบท';
                x.addEventListener('click', function () {
                    UI.confirm({ title: 'ลบบทที่ ' + c.chapters_no + '?', text: c.name, ok: 'ลบ', danger: true }).then(function (yes) {
                        if (!yes) {
                            return;
                        }
                        save('/chapters/' + encodeURIComponent(c.id_chapters), { _method: 'DELETE' }).then(function () {
                            UI.toast('ลบบทที่ ' + c.chapters_no + ' แล้ว');
                            data.chapters = data.chapters.filter(function (y) { return y !== c; });
                            renderChapters();
                        });
                    });
                });
                li.appendChild(x);
            }
            list.appendChild(li);
        });
    }

    $('ceAddChapter').addEventListener('click', function () {
        var next = data.chapters.reduce(function (n, c) { return Math.max(n, Number(c.chapters_no)); }, 0) + 1;
        UI.prompt({ title: 'เพิ่มบทที่ ' + next, label: 'ชื่อบท', maxLength: 150, required: true, ok: 'เพิ่มบท' }).then(function (name) {
            if (!name) {
                return;
            }
            save('/courses/' + encodeURIComponent(data.offering.courses_id) + '/chapters', { chapters_no: next, name: name }).then(function (res) {
                UI.toast('เพิ่มบทที่ ' + next + ' แล้ว');
                data.chapters.push(res.data.chapter || { id_chapters: res.data.id_chapters, chapters_no: next, name: name });
                reloadChapters();
            });
        });
    });

    function reloadChapters() {
        Api.get('/courses/' + encodeURIComponent(data.offering.courses_id) + '/chapters').then(function (r) {
            if (r.ok) {
                data.chapters = (r.data.chapters || []).sort(function (a, b) { return a.chapters_no - b.chapters_no; });
            }
            renderChapters();
        });
    }

    // ---------- แนวคิด ----------
    function nextCode(prefix, list, key) {
        var max = 0;
        list.forEach(function (x) {
            var m = new RegExp('^' + prefix.replace('.', '\\.') + '(\\d+)$').exec(String(x[key]));
            if (m) {
                max = Math.max(max, Number(m[1]));
            }
        });
        return prefix + (max + 1);
    }

    function conceptRow(item, kind, onSave, onRemove) {
        var row = el('div', 'ce-concept ce-concept--' + kind);
        var codeInput = textInput(item.code, 'รหัส' + (kind === 'main' ? 'แนวคิดหลัก' : 'แนวคิดย่อย'), 'ce-code');
        codeInput.maxLength = 20;
        var nameInput = textInput(item.name, 'ชื่อ' + (kind === 'main' ? 'แนวคิดหลัก ' : 'แนวคิดย่อย ') + item.code);
        nameInput.maxLength = 150;
        function commit() {
            var code = codeInput.value.trim();
            var name = nameInput.value.trim();
            if (!code || !name) {
                codeInput.value = codeInput.dataset.last;
                nameInput.value = nameInput.dataset.last;
                return;
            }
            onSave({ code: code, name: name }).then(function () {
                item.code = code;
                item.name = name;
                codeInput.dataset.last = code;
                nameInput.dataset.last = name;
            }, function () {
                codeInput.value = codeInput.dataset.last;
                nameInput.value = nameInput.dataset.last;
            });
        }
        codeInput.addEventListener('change', commit);
        nameInput.addEventListener('change', commit);
        row.appendChild(codeInput);
        row.appendChild(nameInput);
        if (!canContent) {
            codeInput.readOnly = true;
            nameInput.readOnly = true;
            return row;
        }
        var x = removeButton('ลบ ' + item.code + ' ' + item.name);
        x.addEventListener('click', onRemove);
        row.appendChild(x);
        return row;
    }

    function renderConcepts() {
        var box = $('ceConcepts');
        box.textContent = '';
        if (!data.concepts.length) {
            box.appendChild(el('p', 'qf-hint', 'ยังไม่มีแนวคิด · กด "+ เพิ่มแนวคิดหลัก"'));
        }
        data.concepts.forEach(function (m) {
            var key = String(m.id_main_concepts);
            var open = !collapsedConcepts[key];
            var card = el('div', 'ce-main');
            var mainRow = conceptRow(m, 'main', function (v) {
                return save('/main-concepts/' + encodeURIComponent(m.id_main_concepts), v);
            }, function () {
                UI.confirm({ title: 'ลบแนวคิดหลัก ' + m.code + '?', text: m.name, ok: 'ลบ', danger: true }).then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    save('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/delete', {}).then(function () {
                        data.concepts = data.concepts.filter(function (x) { return x !== m; });
                        renderConcepts();
                    });
                });
            });
            var tog = el('button', 'tree-toggle');
            tog.type = 'button';
            tog.setAttribute('aria-expanded', String(open));
            tog.setAttribute('aria-controls', 'ceSubs-' + key);
            tog.setAttribute('aria-label', 'แสดงหรือซ่อนแนวคิดย่อยของ ' + m.code);
            tog.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
            tog.addEventListener('click', function () {
                var next = tog.getAttribute('aria-expanded') !== 'true';
                collapsedConcepts[key] = !next;
                tog.setAttribute('aria-expanded', String(next));
                fold.classList.toggle('is-collapsed', !next);
                updateConceptTools();
            });
            mainRow.insertBefore(tog, mainRow.firstChild);
            card.appendChild(mainRow);
            var fold = el('div', 'tree-fold' + (open ? '' : ' is-collapsed'));
            fold.id = 'ceSubs-' + key;
            var subs = el('div', 'ce-subs');
            m.subs.forEach(function (s) {
                subs.appendChild(conceptRow(s, 'sub', function (v) {
                    return save('/sub-concepts/' + encodeURIComponent(s.id_sub_concepts), v);
                }, function () {
                    UI.confirm({ title: 'ลบแนวคิดย่อย ' + s.code + '?', text: s.name, ok: 'ลบ', danger: true }).then(function (yes) {
                        if (!yes) {
                            return;
                        }
                        save('/sub-concepts/' + encodeURIComponent(s.id_sub_concepts) + '/delete', {}).then(function () {
                            m.subs = m.subs.filter(function (x) { return x !== s; });
                            renderConcepts();
                        });
                    });
                }));
            });
            var add = el('button', 'qf-add ce-add', '+ เพิ่มแนวคิดย่อย');
            add.type = 'button';
            add.setAttribute('aria-label', 'เพิ่มแนวคิดย่อยใน ' + m.code);
            add.addEventListener('click', function () {
                var code = nextCode(m.code + '.', m.subs, 'code');
                UI.prompt({ title: 'เพิ่มแนวคิดย่อย ' + code, label: 'ชื่อแนวคิดย่อย', maxLength: 150, required: true, ok: 'เพิ่ม' }).then(function (name) {
                    if (!name) {
                        return;
                    }
                    save('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/sub-concepts', { code: code, name: name }).then(function (res) {
                        UI.toast('เพิ่มแนวคิดย่อย ' + code + ' แล้ว');
                        m.subs.push(res.data.sub_concept || { id_sub_concepts: res.data.id_sub_concepts, code: code, name: name });
                        collapsedConcepts[key] = false;
                        renderConcepts();
                    });
                });
            });
            if (canContent) {
                subs.appendChild(add);
            }
            fold.appendChild(subs);
            card.appendChild(fold);
            box.appendChild(card);
        });
        updateConceptTools();
    }

    // ---------- ยุบ/ขยายแนวคิด ----------
    var collapsedConcepts = {};

    function updateConceptTools() {
        var anyOpen = data.concepts.some(function (m) { return !collapsedConcepts[String(m.id_main_concepts)]; });
        var anyClosed = data.concepts.some(function (m) { return collapsedConcepts[String(m.id_main_concepts)]; });
        $('ceConceptsOpen').disabled = !anyClosed;
        $('ceConceptsClose').disabled = !anyOpen;
    }

    ['ceConceptsOpen', 'ceConceptsClose'].forEach(function (id) {
        $(id).addEventListener('click', function () {
            var open = id === 'ceConceptsOpen';
            data.concepts.forEach(function (m) {
                var key = String(m.id_main_concepts);
                collapsedConcepts[key] = !open;
                var fold = $('ceSubs-' + key);
                var tog = document.querySelector('[aria-controls="ceSubs-' + key + '"]');
                if (fold) {
                    fold.classList.toggle('is-collapsed', !open);
                }
                if (tog) {
                    tog.setAttribute('aria-expanded', String(open));
                }
            });
            updateConceptTools();
        });
    });

    $('ceAddMain').addEventListener('click', function () {
        var code = nextCode('MC', data.concepts, 'code');
        UI.prompt({ title: 'เพิ่มแนวคิดหลัก ' + code, label: 'ชื่อแนวคิดหลัก', maxLength: 150, required: true, ok: 'เพิ่ม' }).then(function (name) {
            if (!name) {
                return;
            }
            save('/courses/' + encodeURIComponent(data.offering.courses_id) + '/main-concepts', { code: code, name: name }).then(function (res) {
                UI.toast('เพิ่มแนวคิดหลัก ' + code + ' แล้ว');
                var m = res.data.main_concept || { id_main_concepts: res.data.id_main_concepts, code: code, name: name };
                m.subs = [];
                data.concepts.push(m);
                renderConcepts();
            });
        });
    });

    // ---------- ผลการเรียนรู้ ----------
    function sortOutcomes() {
        data.outcomes.sort(function (a, b) { return String(a.code).localeCompare(String(b.code), 'th', { numeric: true }); });
    }

    function renderOutcomes() {
        var list = $('ceOutcomes');
        list.textContent = '';
        sortOutcomes();
        if (!data.outcomes.length) {
            list.appendChild(el('li', 'qf-hint', canManage ? 'ยังไม่มีผลการเรียนรู้ · กด "+ เพิ่มผลการเรียนรู้"' : 'ยังไม่มีผลการเรียนรู้'));
        }
        data.outcomes.forEach(function (lo) {
            var li = el('li', 'ce-row ce-row--lo');
            if (!canManage) {
                li.classList.add('is-view');
                li.appendChild(el('span', 'ce-chip', lo.code));
                li.appendChild(el('span', 'ce-text', lo.description));
                var cnt = Number(lo.mapped_question_versions_count || 0);
                li.appendChild(el('span', 'ce-count' + (cnt === 0 ? ' is-zero' : ''), cnt + ' ข้อ'));
                list.appendChild(li);
                return;
            }
            var codeInput = textInput(lo.code, 'รหัสผลการเรียนรู้', 'ce-code');
            codeInput.maxLength = 20;
            var descInput = textInput(lo.description, 'คำอธิบาย ' + lo.code);
            function commit() {
                var code = codeInput.value.trim().toUpperCase();
                var desc = descInput.value.trim();
                if (!code || !desc) {
                    codeInput.value = codeInput.dataset.last;
                    descInput.value = descInput.dataset.last;
                    return;
                }
                save('/learning-outcomes/' + encodeURIComponent(lo.id_learning_outcomes), { code: code, description: desc }).then(function () {
                    lo.code = code;
                    lo.description = desc;
                    codeInput.value = code;
                    codeInput.dataset.last = code;
                    descInput.dataset.last = desc;
                }, function () {
                    codeInput.value = codeInput.dataset.last;
                    descInput.value = descInput.dataset.last;
                });
            }
            codeInput.addEventListener('change', commit);
            descInput.addEventListener('change', commit);
            li.appendChild(codeInput);
            li.appendChild(descInput);
            var n = Number(lo.mapped_question_versions_count || 0);
            li.appendChild(el('span', 'ce-count' + (n === 0 ? ' is-zero' : ''), n + ' ข้อ'));
            var x = removeButton('ลบ ' + lo.code);
            x.disabled = n > 0;
            x.title = x.disabled ? 'ผูกกับข้อสอบแล้ว ลบไม่ได้' : 'ลบ';
            x.addEventListener('click', function () {
                UI.confirm({ title: 'ลบผลการเรียนรู้ ' + lo.code + '?', text: lo.description, ok: 'ลบ', danger: true }).then(function (yes) {
                    if (!yes) {
                        return;
                    }
                    save('/learning-outcomes/' + encodeURIComponent(lo.id_learning_outcomes) + '/delete', {}).then(function () {
                        data.outcomes = data.outcomes.filter(function (o) { return o !== lo; });
                        renderOutcomes();
                    });
                });
            });
            li.appendChild(x);
            list.appendChild(li);
        });
    }

    $('ceAddOutcome').addEventListener('click', function () {
        var code = nextCode('CLO', data.outcomes, 'code');
        UI.prompt({ title: 'เพิ่มผลการเรียนรู้ ' + code, label: 'คำอธิบาย', maxLength: 500, required: true, ok: 'เพิ่ม' }).then(function (desc) {
            if (!desc) {
                return;
            }
            save('/courses/' + encodeURIComponent(data.offering.courses_id) + '/learning-outcomes', { code: code, description: desc }).then(function (res) {
                UI.toast('เพิ่มผลการเรียนรู้ ' + code + ' แล้ว');
                var lo = res.data.learning_outcome || { id_learning_outcomes: res.data.id_learning_outcomes, code: code, description: desc };
                lo.mapped_question_versions_count = lo.mapped_question_versions_count || 0;
                data.outcomes.push(lo);
                renderOutcomes();
            });
        });
    });

    // ---------- การเปิดสอน ----------
    function renderOffering() {
        var o = data.offering;
        $('ceOfTitle').textContent = 'การเปิดสอนภาค ' + o.term_no + '/' + o.academic_year;
        var pass = $('cePass');
        pass.value = o.pass_percent !== null && o.pass_percent !== undefined ? Number(o.pass_percent) : '';
        pass.dataset.last = pass.value;
        renderGroups();
    }

    $('cePass').addEventListener('change', function () {
        var input = this;
        var v = input.value.trim();
        var errBox = $('cePassError');
        errBox.hidden = true;
        if (v !== '' && !(Number(v) >= 0 && Number(v) <= 100)) {
            errBox.textContent = 'ต้องเป็นตัวเลข 0–100';
            errBox.hidden = false;
            input.value = input.dataset.last;
            return;
        }
        save('/course-offerings/' + encodeURIComponent(data.offering.id_course_offerings), { pass_percent: v === '' ? null : Number(v) }).then(function () {
            data.offering.pass_percent = v === '' ? null : Number(v);
            input.dataset.last = v;
        }, function () { input.value = input.dataset.last; });
    });

    function renderGroups() {
        var box = $('ceGroups');
        box.textContent = '';
        if (!data.sections.length) {
            box.appendChild(el('p', 'qf-hint', 'ยังไม่มีกลุ่มเรียน'));
        }
        data.sections.forEach(function (s) {
            var card = el('div', 'ce-group');
            var head = el('div', 'ce-group__head');
            head.appendChild(el('b', '', 'กลุ่ม ' + s.section_no));
            head.appendChild(el('span', 'muted', ' · นิสิต ' + s.students + ' คน'));
            card.appendChild(head);
            s.staff.forEach(function (p) {
                var row = el('div', 'ce-person');
                row.appendChild(el('span', 'ce-person__name', p.display_name + (String(p.user_id) === userId ? ' (ท่าน)' : '')));
                if (!canManage) {
                    row.appendChild(el('span', 'ce-role ce-role--tag ce-role--' + p.staff_role, roleLabels[p.staff_role] || p.staff_role));
                    card.appendChild(row);
                    return;
                }
                var role = el('select', 'select ce-role ce-role--' + p.staff_role);
                role.setAttribute('aria-label', 'บทบาทของ ' + p.display_name + ' ในกลุ่ม ' + s.section_no);
                Object.keys(roleLabels).forEach(function (k) { role.appendChild(option(k, roleLabels[k])); });
                role.value = p.staff_role;
                role.addEventListener('change', function () {
                    var prev = p.staff_role;
                    save('/section-staff/' + encodeURIComponent(p.id_section_staff), { staff_role: role.value }).then(function () {
                        p.staff_role = role.value;
                        role.className = 'select ce-role ce-role--' + role.value;
                    }, function () { role.value = prev; });
                });
                row.appendChild(role);
                var x = removeButton('นำ ' + p.display_name + ' ออกจากกลุ่ม ' + s.section_no);
                x.addEventListener('click', function () {
                    UI.confirm({ title: 'นำ ' + p.display_name + ' ออกจากกลุ่ม ' + s.section_no + '?', text: 'ข้อสอบและชุดสอบที่เคยสร้างยังอยู่', ok: 'นำออก', danger: true }).then(function (yes) {
                        if (!yes) {
                            return;
                        }
                        save('/section-staff/' + encodeURIComponent(p.id_section_staff) + '/delete', {}).then(function () {
                            s.staff = s.staff.filter(function (q) { return q !== p; });
                            renderGroups();
                        });
                    });
                });
                row.appendChild(x);
                card.appendChild(row);
            });
            if (!canManage) {
                box.appendChild(card);
                return;
            }
            var add = el('select', 'select ce-add-person');
            add.setAttribute('aria-label', 'เพิ่มอาจารย์หรือผู้ช่วยสอนในกลุ่ม ' + s.section_no);
            add.appendChild(option('', '+ เพิ่มอาจารย์/ผู้ช่วยสอนในกลุ่มนี้…'));
            var have = s.staff.map(function (p) { return String(p.user_id); });
            data.candidates.filter(function (c) { return have.indexOf(String(c.id)) === -1; }).forEach(function (c) {
                add.appendChild(option(c.id, c.name + (c.email ? ' · ' + c.email : '')));
            });
            add.disabled = add.options.length === 1;
            add.addEventListener('change', function () {
                if (!add.value) {
                    return;
                }
                save('/sections/' + encodeURIComponent(s.id_sections) + '/staff', { user_id: Number(add.value), staff_role: 'teacher' }).then(function () {
                    return Api.get('/sections/' + encodeURIComponent(s.id_sections) + '/staff').then(function (r) {
                        s.staff = r.ok ? r.data.staff || [] : s.staff;
                        renderGroups();
                    });
                }, function () { add.value = ''; });
            });
            card.appendChild(add);
            box.appendChild(card);
        });
    }

    // ---------- เริ่มต้น ----------
    load();
})();
