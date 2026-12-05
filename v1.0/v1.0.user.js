// ==UserScript==
// @name         B站评论区关键词屏蔽
// @namespace    https://bilibili.com
// @version      1.0
// @description  自动屏蔽B站评论区含指定关键词的评论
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

    // ===== 屏蔽关键词列表（可自行增删）=====
    const DEFAULT_KEYWORDS = ['大肥鱼', '关键词2', '关键词3'];

    // 屏蔽方式：'hide' = 直接隐藏，'blur' = 模糊显示
    const BLOCK_MODE = 'hide';

    // ===== 从存储读取用户自定义关键词 =====
    let keywords = GM_getValue('keywords', null);
    if (keywords === null) {
        keywords = DEFAULT_KEYWORDS;
        GM_setValue('keywords', keywords);
    }

    // 是否同时匹配用户名（false = 只匹配评论内容）
    const BLOCK_USERNAME = false;

    function shouldBlock(text) {
        if (!text) return false;
        return keywords.some(kw => kw && text.includes(kw));
    }

    function handleComment(node) {
        if (!(node instanceof HTMLElement)) return;
        // 避免重复处理
        if (node.dataset.blockChecked === '1') return;
        node.dataset.blockChecked = '1';

        // B站评论区常见结构：评论内容元素
        const contentEls = node.querySelectorAll('.reply-item, .comment-item, .sub-reply-item');

        contentEls.forEach(item => {
            if (item.dataset.blocked === '1') return;

            const contentEl = item.querySelector('.reply-content, .content, .comment-content');
            const userEl = item.querySelector('.user-name, .name, .username');

            const contentText = contentEl ? contentEl.textContent : '';
            const userName = userEl ? userEl.textContent : '';

            const hit = shouldBlock(contentText) || (BLOCK_USERNAME && shouldBlock(userName));

            if (hit) {
                item.dataset.blocked = '1';
                if (BLOCK_MODE === 'hide') {
                    item.style.display = 'none';
                } else {
                    item.style.filter = 'blur(6px)';
                    item.title = '已屏蔽含关键词的评论（点击查看）';
                    item.addEventListener('click', () => {
                        item.style.filter = 'none';
                    }, { once: true });
                }
            }
        });
    }

    // 使用 MutationObserver 监听动态加载的评论
    const observer = new MutationObserver(mutations => {
        for (const mutation of mutations) {
            mutation.addedNodes.forEach(node => handleComment(node));
        }
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    // 首次扫描
    handleComment(document.body);

    console.log('[B站评论屏蔽] 已启动，当前关键词：', keywords);

    // ===== 控制台命令：动态修改关键词 =====
    // 在控制台输入 setKeywords(['xx','yy']) 即可更新
    unsafeWindow.setKeywords = function (newKeywords) {
        keywords = newKeywords;
        GM_setValue('keywords', newKeywords);
        console.log('[B站评论屏蔽] 关键词已更新：', newKeywords);
        location.reload();
    };
})();
