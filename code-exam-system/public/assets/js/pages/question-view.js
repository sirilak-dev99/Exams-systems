(function () {
    'use strict';

    var root = document.getElementById('questionView');
    if (!window.Api || !root) {
        return;
    }

    // ---------- ข้อความ ----------
    var qid = root.dataset.question;
    var typeLabels = { multiple_choice: 'ปรนัย', true_false: 'ถูก / ผิด', short_answer: 'ตอบสั้น', essay: 'อัตนัย', matching: 'จับคู่' };
    var bloom = { remember: 'จำ', understand: 'เข้าใจ', apply: 'นำไปใช้', analyze: 'วิเคราะห์', evaluate: 'ประเมินค่า', create: 'สร้างสรรค์' };
    var statusLabels = { draft: 'ฉบับร่าง', published: 'เผยแพร่แล้ว', archived: 'เก็บถาวร' };
    var scoringLabels = { all_or_nothing: 'ต้องถูกครบทุกตัวและไม่เลือกผิด', partial_credit: 'ได้ตามจำนวนตัวที่ถูก หักตัวที่เลือกผิด', exact_match: 'ต้องตอบตรงทุกตัวเลือก', manual: 'อาจารย์ตรวจเอง', auto: 'ตรวจอัตโนมัติ' };
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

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

    function setAlert(box, text) {
        box.querySelector('b').textContent = text || '';
        box.hidden = !text;
    }

    function code(id) {
        return Api.questionCode(id);
    }

    function thaiDate(value) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
        return m ? +m[3] + ' ' + months[+m[2] - 1] + ' ' + (+m[1] + 543) : '—';
    }

    function num(v, digits) {
        return v === null || v === undefined || v === '' ? '—' : Number(v).toFixed(digits);
    }

    // ---------- สถานะ ----------
    var detail = null;

    // ---------- โหลดข้อมูล ----------
    function load() {
        if (!/^\d+$/.test(qid) || qid === '0') {
            setAlert($('qvError'), 'ไม่พบข้อสอบที่ต้องการ');
            return Promise.resolve();
        }
        return Promise.all([
            Api.get('/questions/' + encodeURIComponent(qid)),
            Api.get('/questions/' + encodeURIComponent(qid) + '/versions'),
            Api.get('/courses'),
            Api.can('exam.manage') ? Api.get('/exams') : Promise.resolve({ ok: false })
        ]).then(function (r) {
            if (!r[0].ok) {
                UI.loadFailed($('qvError'), r[0], { href: '/questions', label: '← กลับไปคลังข้อสอบ' });
                return;
            }
            detail = r[0].data;
            var q = detail.question;
            var versions = r[1].ok ? r[1].data.versions || [] : [];
            var course = (r[2].ok ? r[2].data.courses || [] : []).filter(function (c) { return String(c.id_courses) === String(q.courses_id); })[0] || null;
            var exams = r[3].ok ? r[3].data.exams || [] : [];
            var cid = q.courses_id ? encodeURIComponent(q.courses_id) : null;
            return Promise.all([
                cid ? Api.get('/courses/' + cid + '/chapters') : Promise.resolve({ ok: false }),
                cid ? Api.get('/courses/' + cid + '/main-concepts') : Promise.resolve({ ok: false }),
                detail.version ? Api.get('/questions/' + encodeURIComponent(qid) + '/versions/' + encodeURIComponent(detail.version.id_question_versions) + '/concepts') : Promise.resolve({ ok: false }),
                q.scenario_id ? Api.get('/question-scenarios/' + encodeURIComponent(q.scenario_id)) : Promise.resolve({ ok: false }),
                loadUsage(exams),
                cid ? Api.get('/courses/' + cid + '/learning-outcomes') : Promise.resolve({ ok: false }),
                detail.version ? Api.get(versionPath() + '/learning-outcomes') : Promise.resolve({ ok: false })
            ]).then(function (x) {
                outcomes.all = x[5].ok ? x[5].data.learning_outcomes || [] : [];
                outcomes.mine = x[6].ok ? x[6].data.learning_outcomes || [] : [];
                var chapter = (x[0].ok ? x[0].data.chapters || [] : []).filter(function (c) { return String(c.id_chapters) === String(q.chapters_id); })[0] || null;
                var mains = x[1].ok ? x[1].data.main_concepts || [] : [];
                return loadSubs(mains).then(function () {
                    render({
                        course: course,
                        chapter: chapter,
                        versions: versions,
                        mains: mains,
                        concepts: x[2].ok ? x[2].data : null,
                        scenario: x[3].ok ? (x[3].data.scenario || x[3].data) : null,
                        usage: x[4]
                    });
                });
            });
        });
    }

    function loadSubs(mains) {
        return Promise.all(mains.map(function (m) {
            return Api.get('/main-concepts/' + encodeURIComponent(m.id_main_concepts) + '/sub-concepts').then(function (r) {
                m.subs = r.ok ? r.data.sub_concepts || [] : [];
            });
        }));
    }

    function loadUsage(exams) {
        return Promise.all(exams.map(function (e) {
            return Api.get('/exams/' + encodeURIComponent(e.id_exams)).then(function (r) {
                var hit = r.ok ? (r.data.questions || []).filter(function (q) { return String(q.questions_id) === qid; })[0] : null;
                if (!hit) {
                    return null;
                }
                var item = { exam: e, eq: hit, stat: null, takers: null };
                if (e.status === 'draft') {
                    return item;
                }
                return Promise.all([
                    Api.get('/exams/' + encodeURIComponent(e.id_exams) + '/statistics'),
                    Api.get('/reports/exams/' + encodeURIComponent(e.id_exams) + '/scores')
                ]).then(function (s) {
                    var items = s[0].ok ? s[0].data.item_statistics || [] : [];
                    item.stat = items.filter(function (it) { return String(it.exam_question_id) === String(hit.id_exam_questions); })[0] || null;
                    item.takers = s[1].ok && s[1].data.summary ? s[1].data.summary.submitted_count : null;
                    return item;
                });
            });
        })).then(function (list) {
            return list.filter(Boolean);
        });
    }

    // ---------- วาดหน้า ----------
    function fact(dl, label, value, node) {
        var item = el('div');
        item.appendChild(el('dt', '', label));
        var dd = el('dd', '', node ? null : (value || '—'));
        if (node) {
            dd.appendChild(node);
        }
        item.appendChild(dd);
        dl.appendChild(item);
    }

    function render(ctx) {
        var q = detail.question;
        var v = detail.version || {};
        var options = detail.options || [];
        var bk = Api.bloomKey(q.bloom_levels_code);
        document.title = code(q.id_questions) + ' · ' + document.title.split('·').slice(1).join('·').trim();
        $('qvBody').hidden = false;
        $('qvCrumb').textContent = code(q.id_questions);
        $('qvTitle').textContent = 'ข้อสอบ ' + code(q.id_questions);
        $('qvStatus').className = 'badge ex-status--' + q.status;
        $('qvStatus').textContent = statusLabels[q.status] || q.status;
        $('qvMeta').textContent = [ctx.course ? ctx.course.code + ' ' + ctx.course.name : 'คลังกลาง',
            ctx.chapter ? Api.chapterLabel(ctx.chapter) : null,
            typeLabels[q.type] || q.type,
            v.version_no ? 'ฉบับที่ ' + v.version_no : null].filter(Boolean).join(' · ');
        $('qvEdit').href = Api.url('/questions/create?edit=' + encodeURIComponent(q.id_questions));
        var toggle = $('qvToggle');
        var archive = q.status === 'published';
        toggle.className = 'btn ' + (archive ? 'btn--danger-outline' : 'btn--primary');
        toggle.textContent = archive ? 'เก็บถาวร' : 'เผยแพร่';
        toggle.dataset.status = archive ? 'archived' : 'published';

        var sc = $('qvScenario');
        sc.textContent = ctx.scenario && ctx.scenario.content ? ctx.scenario.content : '';
        sc.hidden = !sc.textContent;
        $('qvStem').textContent = q.text;
        var media = Api.mediaUrl(q.image);
        $('qvMedia').hidden = !media;
        if (media) {
            $('qvMediaImg').src = media;
        } else {
            $('qvMediaImg').removeAttribute('src');
        }
        var list = $('qvOptions');
        list.textContent = '';
        var correct = [];
        var pairs = q.type === 'matching' ? options.map(function (o) {
            var t = String(o.text || '');
            var at = t.indexOf('=');
            return at > 0 ? { label: o.label, left: t.slice(0, at).trim(), right: t.slice(at + 1).trim() } : null;
        }) : [];
        var isPairs = pairs.length && pairs.every(Boolean);
        list.classList.toggle('qv-options--pairs', !!isPairs);
        if (isPairs) {
            var head = el('li', 'qv-pair qv-pair--head');
            head.setAttribute('aria-hidden', 'true');
            head.appendChild(el('span', '', ''));
            head.appendChild(el('span', '', 'คอลัมน์ซ้าย'));
            head.appendChild(el('span', '', ''));
            head.appendChild(el('span', '', 'คู่ที่ถูกต้อง'));
            list.appendChild(head);
            pairs.forEach(function (p) {
                var li = el('li', 'qv-pair');
                li.appendChild(el('b', '', p.label + '.'));
                li.appendChild(el('span', '', p.left));
                li.appendChild(el('span', 'qv-pair__arrow', '→'));
                li.appendChild(el('span', 'qv-pair__right', p.right));
                li.setAttribute('aria-label', p.left + ' คู่กับ ' + p.right);
                list.appendChild(li);
            });
        }
        (isPairs ? [] : options).forEach(function (o) {
            var right = Number(o.is_correct) === 1 && q.type !== 'matching' && q.type !== 'short_answer';
            if (Number(o.is_correct) === 1) {
                correct.push(o.label + '. ' + o.text);
            }
            var li = el('li', right ? 'is-correct' : '');
            li.appendChild(el('b', '', o.label + '.'));
            li.appendChild(el('span', '', o.text));
            if (right) {
                li.appendChild(el('small', '', '✓ เฉลย'));
            }
            list.appendChild(li);
        });
        if (!options.length) {
            list.appendChild(el('li', 'qv-answerbox', q.type === 'essay' ? '[นิสิตพิมพ์คำตอบในช่องข้อความ · อาจารย์ตรวจเอง]' : '[ช่องพิมพ์คำตอบ]'));
        }

        var answer = $('qvAnswer');
        answer.textContent = '';
        answer.appendChild(el('b', '', q.type === 'essay' ? 'แนวคำตอบ: ' : q.type === 'short_answer' ? 'คำตอบที่ยอมรับ: ' : q.type === 'matching' ? 'คู่ที่ถูก: ' : 'คำตอบที่ถูก: '));
        answer.appendChild(document.createTextNode(q.type === 'essay' ? 'ดูคำอธิบายด้านล่าง' : isPairs ? 'ตามคู่ในตารางด้านบน · นิสิตจะเห็นคอลัมน์ขวาแบบสลับลำดับ' : (correct.join(' · ') || '—')));
        $('qvExplain').textContent = q.explanation || 'ยังไม่มีคำอธิบายเฉลย';
        $('qvVisible').textContent = 'ให้นิสิตเห็นข้อนี้และคำอธิบาย: ' + (Number(q.student_visible) === 1 ? 'เปิด · นิสิตเห็นเมื่อถึงเวลาแสดงเฉลยที่ตั้งในชุดสอบ' : 'ปิด');

        var dl = $('qvFacts');
        dl.textContent = '';
        var nRight = options.filter(function (o) { return Number(o.is_correct) === 1; }).length;
        fact(dl, 'รายวิชา', ctx.course ? ctx.course.code + ' ' + ctx.course.name : 'คลังกลาง');
        fact(dl, 'ชนิด', (typeLabels[q.type] || q.type) + (q.type === 'multiple_choice' ? ' · ถูก ' + nRight + ' ข้อ' : ''));
        fact(dl, 'บท', ctx.chapter ? Api.chapterLabel(ctx.chapter) : 'ไม่ระบุบท');
        fact(dl, 'การให้คะแนน', (q.type === 'essay' ? scoringLabels.manual : scoringLabels[q.scoring_logic] || q.scoring_logic) + (q.manual_max_score ? ' · เต็ม ' + Number(q.manual_max_score) : ''));
        fact(dl, 'ระดับ Bloom', null, el('span', 'qb-pill qb-bloom--' + bk, bloom[bk] || q.bloom_levels_code));
        fact(dl, 'สลับตัวเลือก', Number(q.shuffle_options) === 1 ? 'สลับให้แต่ละคน' : 'ไม่สลับ');

        var tags = $('qvConcepts');
        tags.textContent = '';
        var mainIds = ctx.concepts ? (ctx.concepts.main_concept_ids || []).map(String) : [];
        var subIds = ctx.concepts ? (ctx.concepts.sub_concept_ids || []).map(String) : [];
        ctx.mains.forEach(function (m) {
            if (mainIds.indexOf(String(m.id_main_concepts)) !== -1) {
                tags.appendChild(el('span', 'qv-tag', m.code + ' ' + m.name));
            }
            m.subs.forEach(function (s) {
                if (subIds.indexOf(String(s.id_sub_concepts)) !== -1) {
                    tags.appendChild(el('span', 'qv-tag', s.code + ' ' + s.name));
                }
            });
        });
        if (!tags.children.length) {
            tags.appendChild(el('span', 'muted', 'ยังไม่ได้ผูกแนวคิด'));
        }

        renderOutcomes();
        renderVersions(ctx.versions, v, ctx.usage);
        renderUsage(ctx.usage);
    }

    // ---------- ผลการเรียนรู้ ----------
    var outcomes = { all: [], mine: [] };
    var loModal = $('qvLoModal') ? UI.modal($('qvLoModal')) : null;

    function versionPath() {
        return '/questions/' + encodeURIComponent(qid) + '/versions/' + encodeURIComponent(detail.version.id_question_versions);
    }

    function renderOutcomes() {
        var tags = $('qvOutcomes');
        tags.textContent = '';
        outcomes.mine.forEach(function (lo) {
            var t = el('span', 'qv-tag', lo.code);
            t.title = lo.description;
            tags.appendChild(t);
        });
        if (!outcomes.mine.length) {
            tags.appendChild(el('span', 'muted', outcomes.all.length ? 'ยังไม่ได้ผูกผลการเรียนรู้' : 'รายวิชานี้ยังไม่มีผลการเรียนรู้'));
        }
        if ($('qvLoEdit')) {
            $('qvLoEdit').hidden = !detail.version || !outcomes.all.length;
        }
    }

    if ($('qvLoEdit') && loModal) {
        $('qvLoEdit').addEventListener('click', function () {
            var have = outcomes.mine.map(function (lo) { return String(lo.id_learning_outcomes); });
            var list = $('qvLoList');
            list.textContent = '';
            setAlert($('qvLoError'), '');
            outcomes.all.forEach(function (lo) {
                var label = el('label', 'check');
                var box = el('input');
                box.type = 'checkbox';
                box.value = lo.id_learning_outcomes;
                box.checked = have.indexOf(String(lo.id_learning_outcomes)) !== -1;
                var text = el('span', '', lo.code);
                text.appendChild(el('small', '', lo.description));
                label.appendChild(box);
                label.appendChild(text);
                list.appendChild(label);
            });
            loModal.open(this);
        });

        $('qvLoForm').addEventListener('submit', function (e) {
            e.preventDefault();
            var ids = Array.prototype.map.call($('qvLoList').querySelectorAll('input:checked'), function (b) { return Number(b.value); });
            var btn = $('qvLoSave');
            btn.disabled = true;
            btn.setAttribute('aria-busy', 'true');
            Api.post(versionPath() + '/learning-outcomes', { learning_outcome_ids: ids }).then(function (res) {
                btn.disabled = false;
                btn.removeAttribute('aria-busy');
                if (!res.ok) {
                    setAlert($('qvLoError'), res.error.message);
                    return;
                }
                outcomes.mine = res.data.learning_outcomes || [];
                renderOutcomes();
                loModal.close();
                UI.toast('บันทึกผลการเรียนรู้แล้ว');
            });
        });
    }

    var verState = { versions: [], current: {}, usage: [] };

    function renderVersions(versions, current, usage) {
        verState = { versions: versions, current: current, usage: usage || verState.usage };
        var ul = $('qvVersions');
        ul.textContent = '';
        var canDelete = Api.can('question.manage');
        versions.slice().sort(function (a, b) { return b.version_no - a.version_no; }).forEach(function (ver, i) {
            var old = i > 0 && canDelete;
            var used = verState.usage.some(function (u) { return u.eq && String(u.eq.version_no) === String(ver.version_no); });
            var li = el('li', 'qv-ver');
            var text = el('div', 'qv-ver__text');
            text.appendChild(el('b', '', 'ฉบับที่ ' + ver.version_no + (i === 0 ? ' (ปัจจุบัน)' : '') + (ver.parent_version_id ? ' · แก้ไขจากฉบับก่อน' : ' · สร้างข้อสอบ')));
            text.appendChild(el('span', 'muted', thaiDate(ver.created_at) + (i === 0 ? ' · ชุดสอบใหม่ใช้ฉบับนี้' : used ? ' · มีชุดสอบใช้ฉบับนี้อยู่' : ' · ยังไม่มีชุดสอบใช้')));
            li.appendChild(text);
            var see = el('button', 'btn btn--ghost btn--sm qv-ver__see', 'ดู');
            see.type = 'button';
            see.setAttribute('aria-label', 'ดูเนื้อหาฉบับที่ ' + ver.version_no);
            see.addEventListener('click', function () {
                QVersion.open(ver, { questionId: qid, latest: i === 0, trigger: see });
            });
            li.appendChild(see);
            if (old) {
                var del = el('button', 'ce-x', '✕');
                del.type = 'button';
                del.disabled = used;
                del.title = used ? 'ฉบับที่ชุดสอบใช้อยู่ลบไม่ได้' : 'ลบฉบับนี้';
                del.setAttribute('aria-label', 'ลบฉบับที่ ' + ver.version_no);
                del.addEventListener('click', function () { deleteVersion(ver, del); });
                li.appendChild(del);
            }
            ul.appendChild(li);
        });
        if (!versions.length) {
            ul.appendChild(el('li', 'muted', 'ฉบับที่ ' + (current.version_no || 1)));
        }
    }

    function deleteVersion(ver, btn) {
        UI.confirm({
            title: 'ลบฉบับที่ ' + ver.version_no + '?',
            text: 'ลบแล้วกู้คืนไม่ได้ · ฉบับปัจจุบันและชุดสอบเดิมไม่เปลี่ยน',
            ok: 'ลบฉบับ',
            danger: true
        }).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            Api.post('/questions/' + encodeURIComponent(qid) + '/versions/' + encodeURIComponent(ver.id_question_versions), { _method: 'DELETE' }).then(function (res) {
                if (!res.ok) {
                    btn.disabled = false;
                    setAlert($('qvError'), res.error.message);
                    return;
                }
                setAlert($('qvError'), '');
                UI.toast('ลบฉบับที่ ' + ver.version_no + ' แล้ว');
                Api.get('/questions/' + encodeURIComponent(qid) + '/versions').then(function (r) {
                    var list = r.ok ? r.data.versions || [] : verState.versions.filter(function (x) { return x !== ver; });
                    renderVersions(list, verState.current);
                });
            });
        });
    }

    function usageMetric(label, value, note, mod) {
        var box = el('div', 'qvu-metric' + (mod ? ' is-' + mod : ''));
        box.appendChild(el('span', 'qvu-metric__label', label));
        box.appendChild(el('b', 'qvu-metric__value', value));
        if (note) {
            box.appendChild(el('span', 'qvu-metric__note', note));
        }
        return box;
    }

    function renderUsage(usage) {
        var body = $('qvUsage');
        body.textContent = '';
        var count = $('qvUCount');
        count.hidden = !usage.length;
        count.textContent = usage.length + ' ชุดสอบ';
        if (!usage.length) {
            var li0 = el('li', 'qvu-empty');
            li0.appendChild(el('b', '', Api.can('exam.manage') ? 'ยังไม่เคยใช้ในชุดสอบ' : 'ไม่มีสิทธิ์ดูชุดสอบ'));
            li0.appendChild(el('span', '', 'เมื่อนำข้อนี้ไปใช้ในชุดสอบ ประวัติและสถิติจะแสดงที่นี่'));
            body.appendChild(li0);
        }
        var statusText = { draft: 'ฉบับร่าง', published: 'เผยแพร่', closed: 'ปิดการสอบ', archived: 'เก็บถาวร' };
        var pSum = 0;
        var rSum = 0;
        var nStat = 0;
        usage.forEach(function (u) {
            var s = u.stat;
            var li = el('li', 'qvu-item');
            var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(u.exam.open_at || '');
            var date = el('span', 'qvu-date');
            date.setAttribute('aria-hidden', 'true');
            date.appendChild(el('b', '', m ? String(+m[3]) : '—'));
            date.appendChild(el('span', '', m ? months[+m[2] - 1] + ' ' + String(+m[1] + 543).slice(-2) : ''));
            li.appendChild(date);

            var main = el('div', 'qvu-main');
            var chips = el('div', 'qvu-chips');
            chips.appendChild(el('span', 'qvu-chip qvu-chip--' + (u.exam.status || 'draft'), statusText[u.exam.status] || u.exam.status || '—'));
            chips.appendChild(el('span', 'qvu-chip', 'ฉบับที่ ' + u.eq.version_no));
            main.appendChild(chips);
            var a = el('a', 'qvu-title', u.exam.title);
            a.href = Api.url('/exams?exam=' + encodeURIComponent(u.exam.id_exams));
            main.appendChild(a);
            main.appendChild(el('span', 'qvu-sub', 'วันที่สอบ ' + thaiDate(u.exam.open_at)));
            li.appendChild(main);

            var metrics = el('div', 'qvu-metrics');
            var takers = s ? Number(s.answered_count) : (u.takers !== null ? Number(u.takers) : null);
            metrics.appendChild(usageMetric('ผู้สอบ', takers === null ? '—' : String(takers), 'คน'));
            var pct = s && Number(s.answered_count) ? Math.round(100 * s.correct_count / s.answered_count) : null;
            var correct = usageMetric('ตอบถูก', pct === null ? '—' : pct + '%', '');
            if (pct !== null) {
                var bar = el('span', 'qvu-bar');
                var fill = el('span', 'qvu-bar__fill');
                fill.style.width = pct + '%';
                bar.appendChild(fill);
                correct.appendChild(bar);
            }
            metrics.appendChild(correct);
            var pv = s && s.p_value !== null && s.p_value !== undefined ? Number(s.p_value) : null;
            metrics.appendChild(usageMetric('p', pv === null ? '—' : pv.toFixed(2), pv === null ? 'ยังไม่มีข้อมูล' : pv < 0.2 ? 'ยากมาก' : pv > 0.8 ? 'ง่ายมาก' : 'พอเหมาะ', pv === null ? '' : pv < 0.2 || pv > 0.8 ? 'warn' : 'good'));
            var rv = s && s.r_value !== null && s.r_value !== undefined ? Number(s.r_value) : null;
            metrics.appendChild(usageMetric('r', rv === null ? '—' : rv.toFixed(2), rv === null ? 'ยังไม่มีข้อมูล' : rv < 0.2 ? 'แยกได้น้อย' : 'แยกได้ดี', rv === null ? '' : rv < 0.2 ? 'warn' : 'good'));
            li.appendChild(metrics);
            if (s && s.p_value !== null) {
                pSum += Number(s.p_value);
                rSum += Number(s.r_value || 0);
                nStat++;
            }
            body.appendChild(li);
        });
        $('qvUsed').textContent = usage.length;
        $('qvP').textContent = nStat ? (pSum / nStat).toFixed(2) : '—';
        $('qvR').textContent = nStat ? (rSum / nStat).toFixed(2) : '—';
        var verdict = $('qvVerdict');
        if (!nStat) {
            verdict.className = 'qv-verdict muted';
            verdict.textContent = 'ยังไม่มีสถิติ · ระบบคำนวณอัตโนมัติเมื่อมีนิสิตส่งคำตอบในชุดสอบที่ใช้ข้อนี้';
            return;
        }
        var p = pSum / nStat;
        var r = rSum / nStat;
        var good = p >= 0.2 && p <= 0.8 && r >= 0.2;
        verdict.className = 'qv-verdict ' + (good ? 'is-good' : 'is-warn');
        verdict.textContent = good
            ? 'ข้อสอบดี · ความยากพอเหมาะ แยกคนเก่งกับคนอ่อนได้'
            : (p < 0.2 ? 'ข้อสอบยากเกินไป' : p > 0.8 ? 'ข้อสอบง่ายเกินไป' : 'อำนาจจำแนกต่ำ') + ' · ควรทบทวนข้อนี้';
    }

    // ---------- เผยแพร่ / เก็บถาวร ----------
    $('qvToggle').addEventListener('click', function () {
        var btn = this;
        var status = btn.dataset.status;
        (status === 'archived' ? UI.ask('เก็บถาวรข้อสอบ ' + code(qid) + '?\nข้อนี้จะไม่ถูกสุ่มลงชุดสอบใหม่') : Promise.resolve(true)).then(function (yes) {
            if (!yes) {
                return;
            }
            btn.disabled = true;
            Api.post('/questions/' + encodeURIComponent(qid), { status: status }).then(function (res) {
                btn.disabled = false;
                if (!res.ok) {
                    setAlert($('qvError'), res.error.message);
                    return;
                }
                setAlert($('qvError'), '');
                load().then(function () { UI.toast((status === 'archived' ? 'เก็บถาวร ' : 'เผยแพร่ ') + code(qid) + ' แล้ว'); });
            });
        });
    });

    // ---------- เริ่มต้น ----------
    Api.loadQuestionCodes().then(load);
})();
