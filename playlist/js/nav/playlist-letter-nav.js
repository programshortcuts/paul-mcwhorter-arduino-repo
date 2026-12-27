import { initLetterNav } from '../letter-nav/letter-nav.js';

function lesson() {
    const landing = document.querySelector('.main-landing-page');
    return landing.querySelector('.note-steps')?.contentDocument?.querySelector('.lesson-page') || landing;
}

function numbers(event, digit, matches) {
    const target = event.target;
    if (target.closest('.side-bar')) {
        const button = document.querySelector('#sideBarBtn');
        if (digit && button.getAttribute('aria-expanded') === 'false') button.click();
        const list = target.closest('ul') || document.querySelector('#sideBarList');
        return [list.querySelectorAll(':scope > li > a')[digit - 1]];
    }
    const step = target.closest('.note-step');
    // Keep the editor's full jump/return behavior unless there is text to add.
    if (target.ownerDocument !== document && (event.shiftKey || !matches.length)) return null;
    if (!step || (target === step && digit)) {
        const steps = lesson().querySelectorAll('.note-step');
        return digit ? [steps[Math.min(digit, steps.length) - 1]] : [];
    }
    if (target === step) return [step.querySelector('[data-field="title"]')];
    const code = target.closest('.code-line');
    if (!code) step.classList.remove('is-compact');
    const lines = code ? [null, ...code.parentElement.children] :
        [step.querySelector('[data-field="title"]'), ...step.querySelectorAll('.note-text > p, pre.copy-code')];
    const current = lines.indexOf(code || target.closest('[data-field]'));
    const group = Math.floor(Math.max(0, current) / 10);
    const numbered = lines.filter((line, i) => line && i % 10 === digit);
    if (!numbered.length) return [];
    // Continue by tens through the final line before cycling to text matches.
    const start = digit ? numbered.indexOf(lines[group * 10 + digit]) : 0;
    return [...numbered.slice(Math.max(0, start)), lines.at(-1)];
}

export function initPlaylistLetterNav() {
    initLetterNav({
        frames: 'iframe.note-steps',
        localTargets: '.shortcut-guide[open] .shortcut-category > summary',
        targets: '#sideBarList a, .note-step [data-field="title"], .note-text > p, .code-line, .attachment a',
        shortcuts: {
            s: () => document.querySelector('#sideBarBtn'),
            m: lesson,
            t: () => document.querySelector('#tutorialLink'),
            h: () => document.querySelector('[data-nav-target="homepageLink"]'),
            k: () => document.querySelector('.shortcut-guide > summary')
        },
        numbers,
        passThrough: event => event.shiftKey && event.key.toLowerCase() === 'y' && event.target.closest('.note-step')
    });
}
