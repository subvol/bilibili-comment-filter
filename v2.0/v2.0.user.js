// ==UserScript==
// @name         B站评论区关键词屏蔽（可视化设置）
// @namespace    https://bilibili.com
// @version      2.0
// @description  右下角齿轮按钮管理屏蔽词，自动屏蔽B站评论区含关键词的评论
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

    // ================= 配置存取 =================
    const DEFAULTS = {
        keywords: ['大肥鱼'],
        mode: 'hide',        // 'hide' 隐藏 | 'blur' 模糊
        blockUsername: false // 是否同时匹配用户名
    };

    function loadConfig() {
        return {
            keywords: GM_getValue('keywords', DEFAULTS.keywords),
            mode: GM_getValue('mode', DEFAULTS.mode),
            blockUsername: GM_getValue('blockUsername', DEFAULTS.blockUsername)
        };
    }

    function saveConfig(cfg) {
        GM_getValue('keywords', null) === null && GM_setValue('keywords', DEFAULTS.keywords);
        GM_setValue('keywords', cfg.keywords);
        GM_setValue('mode', cfg.mode);
        GM_setValue('blockUsername', cfg.blockUsername);
    }

    let cfg = loadConfig();

    // ================= 屏蔽逻辑 =================
    function shouldBlock(text) {
        if (!text) return false;
        return cfg.keywords.some(kw => kw && text.includes(kw));
    }

    function applyBlock(item) {
        if (cfg.mode === 'hide') {
            item.style.display = 'none';
        } else {
            item.style.filter = 'blur(6px)';
            item.title = '已屏蔽（点击查看原文）';
            item.addEventListener('click', () => {
                item.style.filter = 'none';
            }, { once: true });
        }
    }

    function scanItem(item) {
        if (item.dataset.blocked === '1') return;

        const contentEl = item.querySelector('.reply-content, .content, .comment-content');
        const userEl = item.querySelector('.user-name, .name, .username');

        const hit = shouldBlock(contentEl ? contentEl.textContent : '')
                 || (cfg.blockUsername && shouldBlock(userEl ? userEl.textContent : ''));

        if (hit) {
            item.dataset.blocked = '1';
            applyBlock(item);
        }
    }

    function rescanAll(root = document.body) {
        root.querySelectorAll('.reply-item, .comment-item, .sub-reply-item').forEach(scanItem);
    }

    const observer = new MutationObserver(mutations => {
        for (const m of mutations) {
            m.addedNodes.forEach(node => {
                if (node instanceof HTMLElement) rescanAll(node);
            });
        }
    });

    observer.observe(document.body, { childList: true, subtree: true });
    rescanAll();

    // ================= 图形界面 =================
    const style = document.createElement('style');
    style.textContent = `
        #bw-fab {
            position: fixed; right: 20px; bottom: 100px; z-index: 999999;
            width: 40px; height: 40px; border-radius: 50%;
            background: #fb7299; color: #fff; font-size: 20px;
            display: flex; align-items: center; justify-content: center;
            cursor: pointer; box-shadow: 0 2px 10px rgba(0,0,0,.3);
            user-select: none; transition: transform .15s;
        }
        #bw-fab:hover { transform: scale(1.1); }

        #bw-panel {
            position: fixed; right: 20px; bottom: 150px; z-index: 999999;
            width: 300px; background: #fff; border-radius: 12px;
            box-shadow: 0 4px 24px rgba(0,0,0,.2);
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
        .bw-optrow select {
            padding: 4px 8px; border-radius: 6px; border: 1px solid #ddd; outline: none;
        }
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

    // 悬浮按钮
    const fab = document.createElement('div');
    fab.id = 'bw-fab';
    fab.textContent = '🛡';
    document.body.appendChild(fab);

    // 设置面板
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

    // 面板开关
    fab.addEventListener('click', () => panel.classList.toggle('open'));
    panel.querySelector('.bw-close').addEventListener('click', () => panel.classList.remove('open'));

    // 渲染关键词列表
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
                saveConfig(cfg);
                renderList();
                applyAndRescan();
            });
            tag.appendChild(del);
            listEl.appendChild(tag);
        });
    }

    // 添加关键词
    function addKeyword() {
        const kw = inputEl.value.trim();
        if (!kw) return;
        if (cfg.keywords.includes(kw)) {
            inputEl.value = '';
            return;
        }
        cfg.keywords.push(kw);
        saveConfig(cfg);
        inputEl.value = '';
        renderList();
        applyAndRescan();
    }

    panel.querySelector('.bw-inputrow button').addEventListener('click', addKeyword);
    inputEl.addEventListener('keydown', e => {
        if (e.key === 'Enter') addKeyword();
    });

    // 屏蔽方式切换
    modeEl.addEventListener('change', () => {
        cfg.mode = modeEl.value;
        saveConfig(cfg);
        applyAndRescan();
    });

    // 用户名匹配开关
    usernameSwitch.addEventListener('click', () => {
        cfg.blockUsername = !cfg.blockUsername;
        usernameSwitch.classList.toggle('on', cfg.blockUsername);
        saveConfig(cfg);
        applyAndRescan();
    });

    // 配置变更后：恢复所有已处理评论，重新扫描
    function applyAndRescan() {
        document.querySelectorAll('[data-blocked="1"]').forEach(el => {
            el.removeAttribute('data-blocked');
            el.style.display = '';
            el.style.filter = '';
            el.title = '';
        });
        document.querySelectorAll('.reply-item, .comment-item, .sub-reply-item')
            .forEach(el => delete el.dataset.blocked);
        rescanAll();
    }

    // 初始化 UI 状态
    modeEl.value = cfg.mode;
    usernameSwitch.classList.toggle('on', cfg.blockUsername);
    renderList();

    console.log('[B站评论屏蔽] 已启动，关键词：', cfg.keywords);
})();
