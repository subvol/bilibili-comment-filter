// ==UserScript==
// @name         B站评论区关键词屏蔽（可视化设置·桌面版）
// @namespace    https://bilibili.com
// @version      5.1
// @description  深度穿透Shadow DOM（v4.3内核）；可视化面板管理屏蔽词、分词作用域、主题自定义、TXT导入导出
// @author       You
// @match        *://www.bilibili.com/video/*
// @match        *://www.bilibili.com/bangumi/*
// @match        *://t.bilibili.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        unsafeWindow
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // ================= 默认配置 =================
    const DEFAULT_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="white" d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3zm-1.2 13.5-3.3-3.3 1.4-1.4 1.9 1.9 4.3-4.3 1.4 1.4-5.7 5.7z"/></svg>'
    );

    const DEFAULTS = {
        keywords: [{ text: '大肥鱼', scope: 'both' }], // scope: 'content' | 'user' | 'both'
        mode: 'hide',
        theme: { primary: '#fb7299', bg: '#ffffff', text: '#333333' },
        icon: DEFAULT_ICON
    };

    // ================= 配置读写（兼容 v4.3 的字符串数组，自动迁移）=================
    function loadKeywords() {
        let raw = GM_getValue('keywords', null);
        if (typeof raw === 'string') {
            try { raw = JSON.parse(raw); } catch (e) { raw = null; }
        }
        if (!Array.isArray(raw)) return DEFAULTS.keywords.map(k => ({ ...k }));
        return raw.map(k =>
            typeof k === 'string' ? { text: k, scope: 'both' }
                                  : { text: k.text || '', scope: ['content', 'user', 'both'].includes(k.scope) ? k.scope : 'both' }
        );
    }

    const cfg = {
        keywords: loadKeywords(),
        mode: GM_getValue('mode', DEFAULTS.mode),
        theme: GM_getValue('theme', DEFAULTS.theme),
        icon: GM_getValue('icon', DEFAULT_ICON)
    };

    function saveConfig() {
        GM_setValue('keywords', cfg.keywords);
        GM_setValue('mode', cfg.mode);
        GM_setValue('theme', cfg.theme);
        GM_setValue('icon', cfg.icon);
    }

    // ================= 扫描内核（v4.3 原方案，已验证有效）=================

    // 跨 shadow 边界向上找父元素
    function deepParent(el) {
        if (el.parentElement) return el.parentElement;
        const root = el.getRootNode();
        if (root instanceof ShadowRoot) return root.host;
        return null;
    }

    // 从命中元素向上爬，找到评论容器（可跨 shadow 边界）
    function findCommentHost(el) {
        let node = el;
        for (let i = 0; i < 25 && node; i++) {
            const tag = node.tagName;
            if (tag === 'BILI-COMMENT-THREAD-RENDERER' || tag === 'BILI-COMMENT-REPLY-RENDERER') {
                return node;
            }
            node = deepParent(node);
        }
        return null;
    }

    // 深度遍历全部文本节点（含所有 shadow root）
    function deepWalk(root, onText) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode: n => (n.nodeValue && n.nodeValue.trim()) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
        });
        let n;
        while ((n = walker.nextNode())) {
            const p = n.parentElement;
            if (p && p.closest && p.closest('#bw-panel, #bw-fab, script, style')) continue;
            onText(n);
        }
        if (root.querySelectorAll) {
            root.querySelectorAll('*').forEach(el => {
                if (el.shadowRoot) deepWalk(el.shadowRoot, onText);
            });
        }
    }

    // 判断一个文本节点是否处于用户名区域（用于区分作用域）
    function isUsernameNode(textNode) {
        const p = textNode.parentElement;
        if (!p || !p.closest) return false;
        return !!p.closest('#user-name, .user-name, .user-name-wrap');
    }

    // 深度收集所有层级的指定元素（用于统计/重置，比 v4.3 更完善）
    function deepCollect(root, pred, out = []) {
        if (!root || !root.querySelectorAll) return out;
        root.querySelectorAll('*').forEach(el => {
            if (pred(el)) out.push(el);
            if (el.shadowRoot) deepCollect(el.shadowRoot, pred, out);
        });
        return out;
    }

    function applyBlock(host) {
        if (cfg.mode === 'hide') {
            host.style.display = 'none';
        } else {
            host.style.filter = 'blur(6px)';
            host.title = '已屏蔽（点击查看原文）';
            host.addEventListener('click', () => { host.style.filter = 'none'; }, { once: true });
        }
    }

    // ★ 核心：对每个文本节点匹配，命中后向上找到评论容器屏蔽（v4.3 逻辑 + 作用域）
    function rescanAll() {
        if (!cfg.keywords.length) return;
        deepWalk(document.body, (textNode) => {
            const val = textNode.nodeValue;
            if (!val) return;
            for (const k of cfg.keywords) {
                if (!k.text || !val.includes(k.text)) continue;
                // 作用域判断：看命中的这个文本节点本身是不是用户名
                if (k.scope !== 'both') {
                    const isUser = isUsernameNode(textNode);
                    if (k.scope === 'user' && !isUser) continue;
                    if (k.scope === 'content' && isUser) continue;
                }
                const host = findCommentHost(textNode.parentElement);
                if (host && host.dataset.bwBlocked !== '1') {
                    host.dataset.bwBlocked = '1';
                    applyBlock(host);
                }
                break;
            }
        });
    }

    // 重置所有已屏蔽状态并重扫（深度收集，shadow 内的也能清到）
    function applyAndRescan() {
        deepCollect(document.body, el => el.dataset && el.dataset.bwBlocked === '1').forEach(el => {
            el.removeAttribute('data-bw-blocked');
            el.style.display = '';
            el.style.filter = '';
            el.title = '';
        });
        rescanAll();
    }

    let timer = null;
    function scheduleScan() {
        clearTimeout(timer);
        timer = setTimeout(rescanAll, 300);
    }
    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, { childList: true, subtree: true });
    setInterval(rescanAll, 1500); // shadow 内部变化 observer 看不到，定时补扫兜底

    // ================= 主题应用 =================
    const themeStyle = document.createElement('style');
    document.head.appendChild(themeStyle);

    function applyTheme() {
        themeStyle.textContent = `
            :root {
                --bw-primary: ${cfg.theme.primary};
                --bw-bg: ${cfg.theme.bg};
                --bw-text: ${cfg.theme.text};
            }
        `;
        if (/^(data:|https?:)/.test(cfg.icon)) {
            fab.style.backgroundImage = `url("${cfg.icon}")`;
            fab.style.backgroundSize = '55%';
            fab.style.backgroundRepeat = 'no-repeat';
            fab.style.backgroundPosition = 'center';
            fab.textContent = '';
        } else {
            fab.style.backgroundImage = 'none';
            fab.textContent = cfg.icon || '🛡';
        }
    }

    // ================= 界面样式 =================
    const style = document.createElement('style');
    style.textContent = `
        #bw-fab {
            position: fixed; left: 12px; top: 80px; z-index: 999999;
            width: 40px; height: 40px; border-radius: 50%;
            background-color: var(--bw-primary); color: #fff; font-size: 20px;
            display: flex; align-items: center; justify-content: center;
            cursor: pointer; box-shadow: 0 2px 10px rgba(0,0,0,.3);
            user-select: none; transition: transform .15s;
        }
        #bw-fab:hover { transform: scale(1.1); }
        #bw-panel {
            position: fixed; left: 64px; top: 80px; z-index: 1000000;
            width: 320px; background: var(--bw-bg); border-radius: 12px;
            box-shadow: 0 4px 24px rgba(0,0,0,.25);
            font-size: 13px; color: var(--bw-text);
            display: none; flex-direction: column; overflow: hidden;
            font-family: "Microsoft YaHei", sans-serif;
        }
        #bw-panel.open { display: flex; }
        #bw-panel .bw-header {
            background: var(--bw-primary); color: #fff; padding: 10px 14px;
            font-weight: bold; display: flex; justify-content: space-between; align-items: center;
        }
        #bw-panel .bw-close { cursor: pointer; font-size: 16px; opacity: .85; }
        #bw-panel .bw-close:hover { opacity: 1; }
        .bw-tabs { display: flex; border-bottom: 1px solid rgba(128,128,128,.2); }
        .bw-tab {
            flex: 1; text-align: center; padding: 8px 0; cursor: pointer;
            color: var(--bw-text); opacity: .6; font-weight: bold;
        }
        .bw-tab.active { opacity: 1; box-shadow: inset 0 -2px 0 var(--bw-primary); }
        .bw-page { padding: 12px 14px; display: none; }
        .bw-page.active { display: block; }
        .bw-inputrow { display: flex; gap: 6px; margin-bottom: 10px; }
        .bw-inputrow input {
            flex: 1; min-width: 0; padding: 6px 10px;
            border: 1px solid rgba(128,128,128,.4); border-radius: 6px;
            outline: none; font-size: 13px; background: var(--bw-bg); color: var(--bw-text);
        }
        .bw-inputrow input:focus { border-color: var(--bw-primary); }
        .bw-inputrow select, .bw-kw-scope, .bw-optrow select {
            padding: 4px 6px; border-radius: 6px;
            border: 1px solid rgba(128,128,128,.4); outline: none;
            font-size: 12px; background: var(--bw-bg); color: var(--bw-text);
        }
        .bw-inputrow button, .bw-iobtn {
            padding: 6px 12px; background: var(--bw-primary); color: #fff;
            border: none; border-radius: 6px; cursor: pointer; font-size: 13px;
        }
        .bw-list {
            display: flex; flex-direction: column; gap: 6px;
            margin-bottom: 10px; max-height: 200px; overflow-y: auto;
        }
        .bw-row {
            display: flex; align-items: center; gap: 6px;
            background: color-mix(in srgb, var(--bw-primary) 8%, var(--bw-bg));
            border: 1px solid color-mix(in srgb, var(--bw-primary) 30%, var(--bw-bg));
            border-radius: 8px; padding: 5px 8px;
        }
        .bw-row .bw-kw-text { flex: 1; min-width: 0; word-break: break-all; }
        .bw-row .bw-del {
            cursor: pointer; font-weight: bold; opacity: .5;
            font-size: 13px; flex-shrink: 0;
        }
        .bw-row .bw-del:hover { opacity: 1; }
        .bw-empty { color: rgba(128,128,128,.6); font-size: 12px; text-align: center; padding: 6px 0; }
        .bw-io { display: flex; gap: 6px; margin-bottom: 8px; }
        .bw-io .bw-iobtn { flex: 1; font-size: 12px; padding: 6px 0; }
        .bw-iobtn.ghost { background: transparent; color: var(--bw-text); border: 1px solid rgba(128,128,128,.4); }
        .bw-optrow {
            display: flex; justify-content: space-between; align-items: center;
            padding: 6px 0; border-top: 1px solid rgba(128,128,128,.15);
        }
        .bw-tip {
            font-size: 11px; color: rgba(128,128,128,.7);
            margin-top: 4px; line-height: 1.5;
        }
        .bw-colorrow {
            display: flex; justify-content: space-between; align-items: center;
            padding: 7px 0; border-bottom: 1px solid rgba(128,128,128,.12);
        }
        .bw-colorrow input[type=color] {
            width: 44px; height: 26px; border: none; border-radius: 6px;
            cursor: pointer; background: none; padding: 0;
        }
        .bw-iconarea {
            width: 100%; box-sizing: border-box; height: 52px; margin-top: 8px;
            padding: 6px 8px; border: 1px solid rgba(128,128,128,.4);
            border-radius: 6px; font-size: 11px; resize: vertical; outline: none;
            background: var(--bw-bg); color: var(--bw-text); word-break: break-all;
        }
        .bw-theme-btns { display: flex; gap: 6px; margin-top: 8px; }
        .bw-theme-btns button {
            flex: 1; padding: 6px 0; font-size: 12px; border-radius: 6px;
            border: 1px solid var(--bw-primary); cursor: pointer;
            background: var(--bw-primary); color: #fff;
        }
        .bw-theme-btns button.ghost { background: transparent; color: var(--bw-primary); }
    `;
    document.head.appendChild(style);

    // ================= 构建界面 =================
    const fab = document.createElement('div');
    fab.id = 'bw-fab';
    document.body.appendChild(fab);

    const panel = document.createElement('div');
    panel.id = 'bw-panel';
    panel.innerHTML = `
        <div class="bw-header">
            <span>评论关键词屏蔽</span>
            <span class="bw-close">✕</span>
        </div>
        <div class="bw-tabs">
            <div class="bw-tab active" data-page="kw">屏蔽词</div>
            <div class="bw-tab" data-page="theme">主题</div>
        </div>
        <div class="bw-page active" data-page="kw">
            <div class="bw-inputrow">
                <input type="text" placeholder="输入关键词，回车添加" maxlength="30">
                <select class="bw-add-scope">
                    <option value="both">全部</option>
                    <option value="content">仅内容</option>
                    <option value="user">仅用户名</option>
                </select>
                <button>添加</button>
            </div>
            <div class="bw-list"></div>
            <div class="bw-io">
                <button class="bw-iobtn bw-export">导出 TXT</button>
                <button class="bw-iobtn ghost bw-import">导入 TXT</button>
                <input type="file" accept=".txt" class="bw-file" style="display:none">
            </div>
            <div class="bw-optrow">
                <span>屏蔽方式</span>
                <select class="bw-mode">
                    <option value="hide">直接隐藏</option>
                    <option value="blur">模糊显示</option>
                </select>
            </div>
            <div class="bw-tip">
                「全部」= 评论任何位置出现即屏蔽；「仅用户名/仅内容」依赖B站用户名组件结构，
                若不生效请把该词改为「全部」。
            </div>
        </div>
        <div class="bw-page" data-page="theme">
            <div class="bw-colorrow"><span>主色（按钮/强调）</span><input type="color" data-k="primary"></div>
            <div class="bw-colorrow"><span>面板背景</span><input type="color" data-k="bg"></div>
            <div class="bw-colorrow"><span>文字颜色</span><input type="color" data-k="text"></div>
            <div style="margin-top:8px">悬浮按钮图标（粘贴 base64 图片地址，或直接输入 emoji）：</div>
            <textarea class="bw-iconarea" placeholder="data:image/png;base64,iVBORw0... 或 🛡"></textarea>
            <div class="bw-theme-btns">
                <button class="bw-icon-save">应用图标</button>
                <button class="ghost bw-theme-reset">恢复默认</button>
            </div>
            <div class="bw-tip">配色修改实时生效并自动保存；图标支持 data:image 开头的 base64 图片或任意 emoji 文本。</div>
        </div>
    `;
    document.body.appendChild(panel);

    // ---- 元素引用 ----
    const listEl = panel.querySelector('.bw-list');
    const inputEl = panel.querySelector('.bw-inputrow input');
    const addScopeEl = panel.querySelector('.bw-add-scope');
    const modeEl = panel.querySelector('.bw-mode');
    const fileEl = panel.querySelector('.bw-file');
    const iconArea = panel.querySelector('.bw-iconarea');

    // ---- 开关面板 ----
    fab.addEventListener('click', e => {
        e.stopPropagation();
        panel.classList.toggle('open');
    });
    panel.querySelector('.bw-close').addEventListener('click', () => panel.classList.remove('open'));
    document.addEventListener('pointerdown', e => {
        if (!panel.classList.contains('open')) return;
        const path = e.composedPath();
        if (!path.includes(panel) && !path.includes(fab)) panel.classList.remove('open');
    });

    // ---- 标签页切换 ----
    panel.querySelectorAll('.bw-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            panel.querySelectorAll('.bw-tab').forEach(t => t.classList.toggle('active', t === tab));
            panel.querySelectorAll('.bw-page').forEach(p => p.classList.toggle('active', p.dataset.page === tab.dataset.page));
        });
    });

    // ---- 关键词列表 ----
    function renderList() {
        listEl.innerHTML = '';
        if (!cfg.keywords.length) {
            listEl.innerHTML = '<div class="bw-empty">暂无关键词</div>';
            return;
        }
        cfg.keywords.forEach((kw, i) => {
            const row = document.createElement('div');
            row.className = 'bw-row';
            row.innerHTML = `
                <span class="bw-kw-text"></span>
                <select class="bw-kw-scope">
                    <option value="both">全部</option>
                    <option value="content">仅内容</option>
                    <option value="user">仅用户名</option>
                </select>
                <span class="bw-del">✕</span>
            `;
            row.querySelector('.bw-kw-text').textContent = kw.text;
            const sel = row.querySelector('.bw-kw-scope');
            sel.value = kw.scope || 'both';
            sel.addEventListener('change', () => {
                cfg.keywords[i].scope = sel.value;
                saveConfig();
                applyAndRescan();
            });
            row.querySelector('.bw-del').addEventListener('click', () => {
                cfg.keywords.splice(i, 1);
                saveConfig();
                renderList();
                applyAndRescan();
            });
            listEl.appendChild(row);
        });
    }

    function addKeyword() {
        const kw = inputEl.value.trim();
        if (!kw || cfg.keywords.some(k => k.text === kw)) {
            inputEl.value = '';
            return;
        }
        cfg.keywords.push({ text: kw, scope: addScopeEl.value });
        saveConfig();
        inputEl.value = '';
        renderList();
        applyAndRescan();
    }

    panel.querySelector('.bw-inputrow button').addEventListener('click', addKeyword);
    inputEl.addEventListener('keydown', e => { if (e.key === 'Enter') addKeyword(); });
    modeEl.addEventListener('change', () => {
        cfg.mode = modeEl.value;
        saveConfig();
        applyAndRescan();
    });

    // ---- 导出 TXT：每行 "关键词|scope" ----
    panel.querySelector('.bw-export').addEventListener('click', () => {
        const lines = cfg.keywords.map(k => `${k.text}|${k.scope || 'both'}`);
        const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'bili_block_words.txt';
        a.click();
        URL.revokeObjectURL(a.href);
    });

    // ---- 导入 TXT ----
    panel.querySelector('.bw-import').addEventListener('click', () => fileEl.click());
    fileEl.addEventListener('change', () => {
        const file = fileEl.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const lines = reader.result.split(/\r?\n/);
            let added = 0;
            lines.forEach(line => {
                line = line.trim();
                if (!line) return;
                let text = line, scope = 'both';
                if (line.includes('|')) {
                    const parts = line.split('|');
                    text = parts[0].trim();
                    scope = parts[1].trim();
                    if (!['content', 'user', 'both'].includes(scope)) scope = 'both';
                }
                if (text && !cfg.keywords.some(k => k.text === text)) {
                    cfg.keywords.push({ text, scope });
                    added++;
                }
            });
            saveConfig();
            renderList();
            applyAndRescan();
            alert(`导入完成，新增 ${added} 个关键词`);
        };
        reader.readAsText(file, 'utf-8');
        fileEl.value = '';
    });

    // ---- 主题页 ----
    panel.querySelectorAll('.bw-colorrow input[type=color]').forEach(inp => {
        inp.value = cfg.theme[inp.dataset.k];
        inp.addEventListener('input', () => {
            cfg.theme[inp.dataset.k] = inp.value;
            saveConfig();
            applyTheme();
        });
    });
    iconArea.value = cfg.icon;
    panel.querySelector('.bw-icon-save').addEventListener('click', () => {
        const v = iconArea.value.trim();
        cfg.icon = v || DEFAULT_ICON;
        saveConfig();
        applyTheme();
    });
    panel.querySelector('.bw-theme-reset').addEventListener('click', () => {
        cfg.theme = { ...DEFAULTS.theme };
        cfg.icon = DEFAULT_ICON;
        saveConfig();
        panel.querySelectorAll('.bw-colorrow input[type=color]').forEach(inp => {
            inp.value = cfg.theme[inp.dataset.k];
        });
        iconArea.value = cfg.icon;
        applyTheme();
    });

    // ================= 初始化 =================
    modeEl.value = cfg.mode;
    renderList();
    applyTheme();
    rescanAll();

    // ---- 调试命令（控制台输入 bwDebug()）----
    unsafeWindow.bwDebug = function () {
        let sample = '', blocked = 0;
        deepWalk(document.body, n => {
            if (!sample && findCommentHost(n.parentElement)) sample = n.nodeValue.slice(0, 60);
        });
        const hosts = deepCollect(document.body, el => /BILI-COMMENT/.test(el.tagName));
        blocked = deepCollect(document.body, el => el.dataset && el.dataset.bwBlocked === '1').length;
        console.log('[B站评论屏蔽] v5.1（v4.3内核）',
            '| 关键词:', cfg.keywords,
            '| 评论组件数:', hosts.length,
            '| 已屏蔽:', blocked,
            '| 首个评论文本样本:', JSON.stringify(sample));
    };

    console.log('[B站评论屏蔽] v5.1 已启动（v4.3内核+作用域），关键词：', cfg.keywords);
})();
