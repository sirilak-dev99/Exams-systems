(function () {
    'use strict';

    // ---------- ค่าพื้นฐาน ----------
    function meta(name) {
        var el = document.querySelector('meta[name="' + name + '"]');
        return el ? el.getAttribute('content') || '' : '';
    }

    var baseUrl = meta('app-url').replace(/\/+$/, '');
    var permissions = meta('permissions').split(/\s+/).filter(Boolean);

    // ---------- ข้อความ error ----------
    var statusMessages = {
        401: 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง',
        403: 'บัญชีของคุณไม่มีสิทธิ์ทำรายการนี้',
        404: 'ไม่พบข้อมูลที่ต้องการ',
        409: 'ข้อมูลซ้ำกับที่มีอยู่ในระบบ',
        419: 'หน้านี้หมดอายุ กรุณารีเฟรชแล้วลองใหม่',
        422: 'กรุณากรอกข้อมูลให้ครบถ้วนและถูกต้อง'
    };

    function makeError(status, code, message, details) {
        return {
            code: code || 'HTTP_' + status,
            message: message || statusMessages[status] || 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง',
            details: details || null
        };
    }

    var unauthorized = null;

    // ---------- ส่งคำขอ ----------
    function request(method, path, body) {
        var headers = {
            'Accept': 'application/json',
            'X-Requested-With': 'XMLHttpRequest'
        };
        var options = { method: method, headers: headers, credentials: 'same-origin' };

        if (body instanceof FormData) {
            body.append('_csrf', meta('csrf-token'));
            options.body = body;
        } else if (body !== undefined && method !== 'GET') {
            var payload = Object.assign({}, body, { _csrf: meta('csrf-token') });
            headers['Content-Type'] = 'application/json; charset=utf-8';
            options.body = JSON.stringify(payload);
        }

        return fetch(baseUrl + path, options)
            .then(function (res) {
                return res.text().then(function (text) {
                    var json = null;
                    try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }

                    if (res.status === 401 && path !== '/login') {
                        if (unauthorized) {
                            unauthorized();
                        } else {
                            window.location.href = baseUrl + '/login';
                        }
                    }

                    if (json && typeof json === 'object' && 'data' in json) {
                        var err = json.error
                            ? makeError(res.status, json.error.code, json.error.message, json.error.details)
                            : (res.ok ? null : makeError(res.status));
                        return { ok: res.ok && !err, status: res.status, data: json.data, error: err };
                    }

                    return {
                        ok: false,
                        status: res.status,
                        data: null,
                        error: makeError(res.status, res.ok ? 'INVALID_RESPONSE' : null, res.ok ? 'รูปแบบข้อมูลจากเซิร์ฟเวอร์ไม่ถูกต้อง' : null)
                    };
                });
            })
            .catch(function () {
                return { ok: false, status: 0, data: null, error: makeError(0, 'NETWORK_ERROR', 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต') };
            });
    }

    // ---------- ใช้งาน ----------
    window.Api = {
        url: function (path) { return baseUrl + path; },
        can: function (code) { return permissions.indexOf(code) !== -1; },
        get: function (path) { return request('GET', path); },
        post: function (path, body) { return request('POST', path, body || {}); },
        upload: function (path, formData) { return request('POST', path, formData); },
        remove: function (path) { return request('POST', path + '/delete', {}); },
        onUnauthorized: function (fn) { unauthorized = fn; }
    };

    // ---------- แจ้งเตือนชั่วคราว ----------
    var toastZone = null;

    function zone() {
        if (!toastZone) {
            toastZone = document.createElement('div');
            toastZone.className = 'toast-zone';
            toastZone.setAttribute('role', 'status');
            toastZone.setAttribute('aria-live', 'polite');
            document.body.appendChild(toastZone);
        }
        return toastZone;
    }

    if (document.body) {
        zone();
    } else {
        document.addEventListener('DOMContentLoaded', zone);
    }

    var toastIcons = {
        success: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
        danger: '<path d="M12 7v6"/><path d="M12 17h.01"/>',
        info: '<path d="M12 11v6"/><path d="M12 7h.01"/>'
    };

    window.UI = {
        toast: function (text, kind) {
            var box = zone();
            var type = toastIcons[kind] ? kind : 'success';
            var ms = Math.min(9000, 4000 + String(text).length * 45);
            var item = document.createElement('div');
            item.className = 'toast toast--' + type;
            item.innerHTML = '<span class="toast__icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' + toastIcons[type] + '</svg></span>'
                + '<p class="toast__text"></p>'
                + '<button class="toast__close" type="button" aria-label="ปิดการแจ้งเตือน">✕</button>'
                + '<span class="toast__timer" aria-hidden="true"></span>';
            item.querySelector('.toast__text').textContent = text;
            item.querySelector('.toast__timer').style.animationDuration = ms + 'ms';
            var hide = function () {
                if (item.classList.contains('is-leaving')) {
                    return;
                }
                item.classList.add('is-leaving');
                setTimeout(function () { item.remove(); }, 220);
            };
            item.querySelector('.toast__timer').addEventListener('animationend', hide);
            item.querySelector('.toast__close').addEventListener('click', hide);
            Array.prototype.forEach.call(box.querySelectorAll('.toast__text'), function (old) {
                if (old.textContent === String(text)) {
                    old.parentNode.remove();
                }
            });
            while (box.children.length >= 3) {
                box.firstChild.remove();
            }
            box.appendChild(item);
        },
        modal: modal,
        confirm: confirmBox
    };

    // ---------- หน้าต่าง ----------
    var modalStack = [];

    function focusables(box) {
        return Array.prototype.filter.call(box.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'), function (n) {
            return !n.disabled && n.offsetParent !== null;
        });
    }

    function modal(el) {
        var api = {
            el: el,
            open: function (trigger, focusEl) {
                api.trigger = trigger || document.activeElement;
                el.classList.add('is-open');
                document.body.classList.add('modal-open');
                if (modalStack.indexOf(api) === -1) {
                    modalStack.push(api);
                }
                var f = focusEl || el.querySelector('[autofocus]') || focusables(el)[0];
                if (f) {
                    f.focus();
                }
            },
            close: function () {
                if (el.querySelector('[aria-busy="true"]')) {
                    return;
                }
                el.classList.remove('is-open');
                modalStack = modalStack.filter(function (m) { return m !== api; });
                if (!modalStack.length) {
                    document.body.classList.remove('modal-open');
                }
                if (api.onclose) {
                    api.onclose();
                }
                if (api.trigger && document.contains(api.trigger)) {
                    api.trigger.focus();
                }
            }
        };
        el.addEventListener('click', function (e) {
            if (e.target === el || e.target.closest('[data-modal-close]')) {
                api.close();
            }
        });
        return api;
    }

    document.addEventListener('keydown', function (e) {
        var top = modalStack[modalStack.length - 1];
        if (!top) {
            return;
        }
        if (e.key === 'Escape') {
            top.close();
            return;
        }
        if (e.key === 'Tab') {
            var items = focusables(top.el);
            if (!items.length) {
                return;
            }
            if (e.shiftKey && document.activeElement === items[0]) {
                e.preventDefault();
                items[items.length - 1].focus();
            } else if (!e.shiftKey && document.activeElement === items[items.length - 1]) {
                e.preventDefault();
                items[0].focus();
            }
        }
    });

    // ---------- ยืนยัน ----------
    var confirmApi = null;

    function confirmBox(opts) {
        if (!confirmApi) {
            var wrap = document.createElement('div');
            wrap.className = 'modal';
            wrap.setAttribute('role', 'alertdialog');
            wrap.setAttribute('aria-modal', 'true');
            wrap.setAttribute('aria-labelledby', 'uiConfirmTitle');
            wrap.setAttribute('aria-describedby', 'uiConfirmText');
            wrap.innerHTML = '<div class="modal__box modal__box--sm ui-confirm">'
                + '<span class="ui-confirm__icon" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8v5"/><path d="M12 16.5h.01"/><circle cx="12" cy="12" r="9"/></svg></span>'
                + '<h2 id="uiConfirmTitle"></h2><p id="uiConfirmText"></p>'
                + '<div class="modal__foot"><button class="btn btn--ghost" type="button" data-modal-close></button><button class="btn" type="button" data-ok></button></div></div>';
            document.body.appendChild(wrap);
            confirmApi = modal(wrap);
        }
        var el = confirmApi.el;
        var o = opts || {};
        el.querySelector('h2').textContent = o.title || 'ยืนยันการทำรายการ';
        el.querySelector('p').textContent = o.text || '';
        el.querySelector('[data-modal-close]').textContent = o.cancel || 'ยกเลิก';
        var ok = el.querySelector('[data-ok]');
        ok.textContent = o.ok || 'ยืนยัน';
        ok.className = 'btn ' + (o.danger ? 'btn--danger' : 'btn--primary');
        el.querySelector('.ui-confirm').classList.toggle('is-danger', !!o.danger);
        return new Promise(function (resolve) {
            var done = false;
            var finish = function (v) {
                if (done) {
                    return;
                }
                done = true;
                ok.removeEventListener('click', onOk);
                resolve(v);
            };
            var onOk = function () {
                confirmApi.onclose = null;
                confirmApi.close();
                finish(true);
            };
            ok.addEventListener('click', onOk);
            confirmApi.onclose = function () { finish(false); };
            confirmApi.open(null, ok);
        });
    }

    // ---------- ออกจากระบบ ----------
    document.addEventListener('submit', function (e) {
        var form = e.target.closest('form[data-logout]');
        if (!form) {
            return;
        }
        e.preventDefault();
        var btn = form.querySelector('button[type="submit"]');
        if (btn) {
            btn.disabled = true;
            btn.setAttribute('aria-busy', 'true');
        }
        request('POST', '/logout', {}).then(function (res) {
            if (res.ok || res.status === 401) {
                window.location.replace(baseUrl + '/login');
                return;
            }
            if (btn) {
                btn.disabled = false;
                btn.removeAttribute('aria-busy');
            }
            window.alert('ออกจากระบบไม่สำเร็จ: ' + res.error.message);
        });
    });
})();
