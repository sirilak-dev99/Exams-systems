(function () {
    'use strict';

    if (!window.Vue) {
        return;
    }

    // ---------- ไอคอน (ชุดเดียวกับ ui_icon ใน helpers.php) ----------
    var icons = {
        'home': '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
        'brand': '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M12 9v5M9.5 11.5h5"/>',
        'book': '<path d="M2 4h7a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h8z"/>',
        'bank': '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
        'clip': '<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 2h6v4H9z"/><path d="m9 14 2 2 4-4"/>',
        'chart': '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
        'school': '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
        'folder': '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
        'calendar': '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
        'layers': '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
        'users': '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M22 20a7 7 0 0 0-4-6.3"/>',
        'user': '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
        'logout': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
        'news': '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
        'file': '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
        'file-plus': '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15h6"/>',
        'bolt': '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
        'arrow': '<path d="M5 12h14M13 6l6 6-6 6"/>',
        'chev': '<path d="m9 6 6 6-6 6"/>',
        'bell': '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>',
        'inbox': '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>',
        'search': '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
        'shield': '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
        'log': '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h2M8 17h2M12 13h4M12 17h4"/>',
        'gear': '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
        'play': '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>',
        'list': '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
        'tag': '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
        'upload': '<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1 0 8"/><path d="M12 12v9M9 15l3-3 3 3"/>',
        'check': '<path d="m5 12 5 5 9-10"/>',
        'pencil': '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
        'copy': '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
        'lock': '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
        'eye': '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        'more': '<circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/>',
        'refresh': '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
        'link': '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
        'trash': '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
        'archive': '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>'
    };

    function svg(name, size) {
        var s = size || 22;
        return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (icons[name] || '') + '</svg>';
    }

    // ---------- คอมโพเนนต์กลาง ----------
    var UiIcon = {
        props: { name: String, size: { type: [Number, String], default: 22 } },
        computed: {
            html: function () { return svg(this.name, Number(this.size)); }
        },
        template: '<span class="ui-ic stu-ic" aria-hidden="true" v-html="html"></span>'
    };

    var StateLoading = {
        props: { rows: { type: [Number, String], default: 3 } },
        template: '<div class="state-loading" aria-busy="true"><div v-for="i in Number(rows)" :key="i" class="stu-skeleton"></div></div>'
    };

    var StateEmpty = {
        props: { icon: { type: String, default: 'inbox' }, title: String, text: String, small: Boolean, href: String, linkText: String },
        template: '<div class="empty" :class="{ \'empty--sm\': small }">'
            + '<ui-icon :name="icon" :size="small ? 32 : 40"></ui-icon>'
            + '<b>{{ title }}</b><span v-if="text">{{ text }}</span>'
            + '<a v-if="href" class="btn btn--secondary btn--sm stu-empty__btn" :href="$url(href)">{{ linkText }}</a>'
            + '<slot></slot></div>'
    };

    var StateError = {
        props: { error: Object, retry: { type: Boolean, default: true } },
        emits: ['retry'],
        template: '<div class="alert alert--danger stu-error" role="alert">'
            + '<div><b>โหลดข้อมูลไม่สำเร็จ</b><span>{{ (error && error.message) || \'ลองใหม่อีกครั้ง\' }}</span></div>'
            + '<button v-if="retry" class="btn btn--secondary btn--sm" type="button" @click="$emit(\'retry\')">ลองใหม่</button></div>'
    };

    var FileDrop = {
        props: { inputId: String, accept: String, busy: Boolean },
        emits: ['pick'],
        data: function () {
            return { over: false };
        },
        methods: {
            focus: function () {
                this.$refs.input.focus();
            },
            onChange: function (e) {
                if (e.target.files.length) {
                    this.$emit('pick', e.target.files[0]);
                }
                e.target.value = '';
            },
            onDrop: function (e) {
                this.over = false;
                if (e.dataTransfer && e.dataTransfer.files.length) {
                    this.$emit('pick', e.dataTransfer.files[0]);
                }
            }
        },
        template: '<label class="iq-drop" :class="{ \'is-over\': over, \'is-busy\': busy }" :for="inputId"'
            + ' @dragenter.prevent="over = true" @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="onDrop">'
            + '<slot></slot><input ref="input" type="file" :id="inputId" :accept="accept" class="sr-only" @change="onChange"></label>'
    };

    var CountDown = {
        props: { ms: { type: Number, default: 0 } },
        watch: {
            ms: function () {
                this.draw();
            }
        },
        methods: {
            draw: function () {
                if (window.UI && UI.countdown) {
                    UI.countdown(this.$el, this.ms);
                }
            }
        },
        mounted: function () {
            this.draw();
        },
        template: '<div class="cd"></div>'
    };

    var PopMenu = {
        data: function () {
            return { open: false, top: 0, left: 0 };
        },
        methods: {
            items: function () {
                return Array.prototype.slice.call(this.$refs.menu.querySelectorAll('a, button:not(:disabled)'));
            },
            toggle: function (trigger) {
                var same = this.open && this.trigger === trigger;
                this.close(false);
                if (same) {
                    return;
                }
                var self = this;
                this.trigger = trigger;
                trigger.setAttribute('aria-expanded', 'true');
                this.open = true;
                this.$nextTick(function () {
                    var menu = self.$refs.menu;
                    var rect = trigger.getBoundingClientRect();
                    var top = rect.bottom + window.scrollY + 6;
                    if (rect.bottom + menu.offsetHeight + 12 > window.innerHeight) {
                        top = rect.top + window.scrollY - menu.offsetHeight - 6;
                    }
                    self.top = top;
                    self.left = Math.max(8, rect.right + window.scrollX - menu.offsetWidth);
                    var first = self.items()[0];
                    if (first) {
                        first.focus();
                    }
                });
            },
            close: function (focusBack) {
                if (!this.open) {
                    return;
                }
                this.open = false;
                if (this.trigger) {
                    this.trigger.setAttribute('aria-expanded', 'false');
                    if (focusBack) {
                        this.trigger.focus();
                    }
                }
            },
            onKey: function (e) {
                if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
                    return;
                }
                e.preventDefault();
                var list = this.items();
                var i = list.indexOf(document.activeElement);
                list[e.key === 'ArrowDown' ? (i + 1) % list.length : (i - 1 + list.length) % list.length].focus();
            }
        },
        mounted: function () {
            var self = this;
            this.onDocClick = function (e) {
                if (self.open && !self.$refs.menu.contains(e.target) && !(self.trigger && self.trigger.contains(e.target))) {
                    self.close(false);
                }
            };
            this.onDocKey = function (e) {
                if (e.key === 'Escape' && self.open) {
                    self.close(true);
                }
            };
            document.addEventListener('click', this.onDocClick);
            document.addEventListener('keydown', this.onDocKey);
        },
        unmounted: function () {
            document.removeEventListener('click', this.onDocClick);
            document.removeEventListener('keydown', this.onDocKey);
        },
        template: '<teleport to="body"><div class="ex-menu" role="menu" ref="menu" v-show="open" :style="{ top: top + \'px\', left: left + \'px\' }" @keydown="onKey" @click="$event.target.closest(\'a, button\') && close(false)"><slot></slot></div></teleport>'
    };

    // ---------- คอมโพเนนต์จากไฟล์อื่น ----------
    var extra = {};

    function register(name, def) {
        extra[name] = def;
    }

    // ---------- สร้างแอปของแต่ละหน้า ----------
    function mount(target, options) {
        var root = typeof target === 'string' ? document.querySelector(target) : target;
        if (!root) {
            return null;
        }
        var app = Vue.createApp(options);
        app.component('ui-icon', UiIcon);
        app.component('state-loading', StateLoading);
        app.component('state-empty', StateEmpty);
        app.component('state-error', StateError);
        app.component('file-drop', FileDrop);
        app.component('pop-menu', PopMenu);
        app.component('count-down', CountDown);
        Object.keys(extra).forEach(function (name) { app.component(name, extra[name]); });
        app.config.globalProperties.$url = function (path) { return window.Api ? Api.url(path) : path; };
        app.config.globalProperties.$can = function (code) { return window.Api ? Api.can(code) : false; };
        app.config.globalProperties.$stu = window.Stu || null;
        root.setAttribute('data-vue', options.name || 'app');
        return app.mount(root);
    }

    window.VueKit = { icons: icons, svg: svg, mount: mount, register: register };
})();
