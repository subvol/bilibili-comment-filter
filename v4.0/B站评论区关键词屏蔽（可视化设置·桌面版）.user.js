// ==UserScript==
// @name         B站评论区关键词屏蔽（可视化设置·桌面版）
// @namespace    https://bilibili.com
// @version      4.0
// @description  左上角按钮管理屏蔽词；基于文本匹配屏蔽评论，不依赖B站页面结构
// @author       You
// @match        *://www.bilibili.com/video/*
// @match        *://www.bilibili.com/bangumi/*
// @match        *://t.bilibili.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // ================= 配置 =================
    const DEFAULTS = {
        keywords: ['大肥鱼'],
        mode: 'hide',        // 'hide' 隐藏 | 'blur' 模糊
        blockUsername: false
    };

    let cfg = {
        keywords: GM_getValue('keywords', DEFAULTS.keywords),
        mode: GM_getValue('mode', DEFAULTS.mode),
        blockUsername: GM_getValue('blockUsername', DEFAULTS.blockUsername)
    };

    function saveConfig() {
        GM_setValue('keywords', cfg.keywords);
        GM_setValue('mode', cfg.mode);
        GM_setValue('blockUsername', cfg.blockUsername);
    }

    // ================= 屏蔽逻辑（文本驱动，不靠类名）=================
    function shouldBlock(text) {
        if (!text) return false;
        return cfg.keywords.some(kw => kw && text.includes(kw));
    }

    // 从命中关键词的文本节点向上找"整条评论"的容器
    function findCommentCard(el) {
        let node = el;
        // 最多向上爬 12 层
        for (let i = 0; i < 12 && node && node !== document.body; i++) {
            const cls = (node.className && node.className.toString) ? node.className.toString() : '';
            // 优先认带 reply/comment 字样的容器
            if (/reply|comment/i.test(cls)) return node;
            node = node.parentElement;
        }
        // 兜底：命中关键词的直接父元素
        return el.parentElement || el;
    }

    function applyBlock(item) {
        if (cfg.mode === 'hide') {
            item.style.display = 'none';
        } else {
            item.style.filter = 'blur(6px)';
            item.title = '已屏蔽（点击查看原文）';
            item.addEventListener('click', () => { item.style.filter = 'none'; }, { once: true });
        }
    }

    // 用 TreeWalker 扫描全部文本节点
    function rescanAll() {
        if (!cfg.keywords.length) return;
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
            acceptNode: (node) => {
                if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
                // 跳过我们自己的面板和 script/style
                const p = node.parentElement;
                if (!p || p.closest('#bw-panel, #bw-fab, script, style')) return NodeFilter.FILTER_REJECT;
                if (!shouldBlock(node.nodeValue)) return NodeFilter.FILTER_REJECT;
                return NodeFilter.FILTER_ACCEPT;
            }
        });

        const hitEls = [];
        let n;
        while ((n = walker.nextNode())) hitEls.push(n.parentElement);

        hitEls.forEach(el => {
            const card = findCommentCard(el);
            if (card && card.dataset.blocked !== '1') {
                card.dataset.blocked = '1';
                applyBlock(card);
            }
        });
    }

    // 节流：DOM 变化频繁，200ms 内只扫一次
    let timer = null;
    function scheduleScan() {
        clearTimeout(timer);
        timer = setTimeout(rescanAll, 200);
    }

    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    // 恢复被屏蔽的评论并重扫（配置变更时用）
    function applyAndRescan() {
        document.querySelectorAll('[data-blocked="1"]').forEach(el => {
            el.removeAttribute('data-blocked');
            el.style.display = '';
            el.style.filter = '';
            el.title = '';
        });
        rescanAll();
    }

    // ================= 图形界面 =================
    const style = document.createElement('style');
    style.textContent = `
        #bw-fab {
            position: fixed; left: 12px; top: 80px; z-index: 999999;
            width: 40px; height: 40px; border-radius: 50%;
            background: #fb7299; color: #fff; font-size: 20px;
            display: flex; align-items: center; justify-content: center;
            cursor: pointer; box-shadow: 0 2px 10px rgba(0,0,0,.3);
            user-select: none; transition: transform .15s;
        }
        #bw-fab:hover { transform: scale(1.1); }

        #bw-panel {
            position: fixed; left: 64px; top: 80px; z-index: 1000000;
            width: 300px; background: #fff; border-radius: 12px;
            box-shadow: 0 4px 24px rgba(0,0,0,.25);
            font-size: 13px; color: #333; display: none;
            flex-direction: column; overflow: hidden;
            font-family: "Microsoft YaHei", sans-serif;
        }
        #bw-panel.open { display: flex; }

        #bw-panel .bw-header {
            background: #fb7299; color: #fff; padding: 10px 14px;
            font-weight: bold; display: flex; justify-content: space-between; align-items: center;
        }
        #bw-panel .bw-close { cursor: pointer; font-size: 16px; opacity: .8; }
        #bw-panel .bw-close:hover { opacity: 1; }
        #bw-panel .bw-body { padding: 12px 14px; }

        .bw-inputrow { display: flex; gap: 6px; margin-bottom: 10px; }
        .bw-inputrow input {
            flex: 1; padding: 6px 10px; border: 1px solid #ddd;
            border-radius: 6px; outline: none; font-size: 13px;
        }
        .bw-inputrow input:focus { border-color: #fb7299; }
        .bw-inputrow button {
            padding: 6px 14px; background: #fb7299; color: #fff;
            border: none; border-radius: 6px; cursor: pointer; font-size: 13px;
        }
        .bw-inputrow button:hover { background: #e85d85; }

        .bw-list { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; min-height: 10px; }
        .bw-tag {
            background: #fff0f5; color: #fb7299; padding: 3px 8px;
            border-radius: 10px; display: flex; align-items: center; gap: 4px;
            font-size: 12px; border: 1px solid #ffd6e4;
        }
        .bw-tag span { cursor: pointer; font-weight: bold; opacity: .6; }
        .bw-tag span:hover { opacity: 1; }
        .bw-empty { color: #aaa; font-size: 12px; }

        .bw-optrow {
            display: flex; justify-content: space-between; align-items: center;
            padding: 6px 0; border-top: 1px solid #f0f0f0;
        }
        .bw-optrow select { padding: 4px 8px; border-radius: 6px; border: 1px solid #ddd; outline: none; }
        .bw-switch {
            position: relative; width: 36px; height: 20px; background: #ccc;
            border-radius: 10px; cursor: pointer; transition: background .2s;
        }
        .bw-switch::after {
            content: ''; position: absolute; top: 2px; left: 2px;
            width: 16px; height: 16px; background: #fff; border-radius: 50%;
            transition: left .2s;
        }
        .bw-switch.on { background: #fb7299; }
        .bw-switch.on::after { left: 18px; }
    `;
    document.head.appendChild(style);

    // 左上角悬浮按钮（始终显示）
    const fab = document.createElement('div');
    fab.id = 'bw-fab';
    fab.textContent = '🛡';
    document.body.appendChild(fab);

    // 设置面板（在按钮右侧展开）
    const panel = document.createElement('div');
    panel.id = 'bw-panel';
    panel.innerHTML = `
        <div class="bw-header">
            <span>评论关键词屏蔽</span>
            <span class="bw-close">✕</span>
        </div>
        <div class="bw-body">
            <div class="bw-inputrow">
                <input type="text" placeholder="输入关键词，回车添加" maxlength="30">
                <button>添加</button>
            </div>
            <div class="bw-list"></div>
            <div class="bw-optrow">
                <span>屏蔽方式</span>
                <select class="bw-mode">
                    <option value="hide">直接隐藏</option>
                    <option value="blur">模糊显示</option>
                </select>
            </div>
            <div class="bw-optrow">
                <span>同时匹配用户名</span>
                <div class="bw-switch bw-username"></div>
            </div>
        </div>
    `;
    document.body.appendChild(panel);

    const listEl = panel.querySelector('.bw-list');
    const inputEl = panel.querySelector('input');
    const modeEl = panel.querySelector('.bw-mode');
    const usernameSwitch = panel.querySelector('.bw-username');

    fab.addEventListener('click', e => {
        e.stopPropagation();
        panel.classList.toggle('open');
    });
    panel.querySelector('.bw-close').addEventListener('click', () => panel.classList.remove('open'));
    document.addEventListener('click', e => {
        if (panel.classList.contains('open') && !panel.contains(e.target) && e.target !== fab) {
            panel.classList.remove('open');
        }
    });

    function renderList() {
        listEl.innerHTML = '';
        if (cfg.keywords.length === 0) {
            listEl.innerHTML = '<div class="bw-empty">暂无关键词</div>';
            return;
        }
        cfg.keywords.forEach((kw, i) => {
            const tag = document.createElement('div');
            tag.className = 'bw-tag';
            tag.textContent = kw;
            const del = document.createElement('span');
            del.textContent = '✕';
            del.addEventListener('click', () => {
                cfg.keywords.splice(i, 1);
                saveConfig();
                renderList();
                applyAndRescan();
            });
            tag.appendChild(del);
            listEl.appendChild(tag);
        });
    }

    function addKeyword() {
        const kw = inputEl.value.trim();
        if (!kw || cfg.keywords.includes(kw)) { inputEl.value = ''; return; }
        cfg.keywords.push(kw);
        saveConfig();
        inputEl.value = '';
        renderList();
        applyAndRescan();
    }

    panel.querySelector('.bw-inputrow button').addEventListener('click', addKeyword);
    inputEl.addEventListener('keydown', e => { if (e.key === 'Enter') addKeyword(); });

    modeEl.addEventListener('change', () => { cfg.mode = modeEl.value; saveConfig(); applyAndRescan(); });
    usernameSwitch.addEventListener('click', () => {
        cfg.blockUsername = !cfg.blockUsername;
        usernameSwitch.classList.toggle('on', cfg.blockUsername);
        saveConfig();
        applyAndRescan();
    });

    modeEl.value = cfg.mode;
    usernameSwitch.classList.toggle('on', cfg.blockUsername);
    renderList();

    // 首扫 + 定时补扫（评论区滚动加载）
    rescanAll();
    setInterval(rescanAll, 2000);

    console.log('[B站评论屏蔽] 已启动，关键词：', cfg.keywords);
})();
