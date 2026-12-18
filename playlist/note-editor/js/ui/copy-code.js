// Only decorate read-only code. Editing and storage keep the original plain text.
NoteSteps.formatCode = function (pre) {
    const text = pre.textContent;
    const label = pre.parentElement.querySelector('.code-language');
    if (!label) return;
    let language = 'Code';
    if (/^\s*(?:#include\b|void\s+(?:setup|loop)\s*\(|(?:digitalWrite|pinMode|Serial\.)|(?:int|bool|float|const int)\s+\w+)/m.test(text)) language = 'Arduino / C++';
    else if (/^\s*(?:#!.*\b(?:ba|z)?sh\b|\$ |(?:cd|ls|code|git|npm|docker|sudo|echo|mkdir|curl|export|brew|python3)\s)/m.test(text)) language = 'Bash';
    else if (/^\s*[\w.-]+:\s*(?:$|\s)/m.test(text)) language = 'YAML';
    else if (/^\s*(?:const|let|var|function|import)\s|=>/m.test(text)) language = 'JavaScript';
    else if (/^\s*<\/?[a-z][^>]*>/i.test(text)) language = 'HTML';
    label.textContent = language;

    const tokens = /(?<string>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|~?\/[\w./:-]+)|(?<comment>\/\/[^\n]*|#[^\n]*)|(?<key>[\w.-]+(?=:(?:\s|$)))|(?<keyword>\b(?:void|int|bool|float|const|let|var|if|else|for|while|return|function|true|false|HIGH|LOW|OUTPUT|INPUT|\d+)\b)/g;
    const fragment = document.createDocumentFragment();
    // Keep literal newlines between inline rows so copying and editing preserve the source.
    text.split('\n').forEach((line, index) => {
        if (index) fragment.append('\n');
        const row = document.createElement('span');
        row.className = 'code-line';
        row.tabIndex = -1;
        row.dataset.line = index + 1;
        let offset = 0;
        for (const match of line.matchAll(tokens)) {
            if (match.index > offset) row.append(line.slice(offset, match.index));
            const span = document.createElement('span');
            span.className = 'syntax-' + Object.keys(match.groups).find(name => match.groups[name] !== undefined);
            span.textContent = match[0];
            row.append(span);
            offset = match.index + match[0].length;
        }
        if (offset < line.length) row.append(line.slice(offset));
        fragment.append(row);
    });
    pre.replaceChildren(fragment);
};

NoteSteps.initCopyCode = function (pre) {
    pre.className = 'copy-code';
    pre.tabIndex = 0;
    pre.spellcheck = false;
    const card = pre.parentElement;
    const label = document.createElement('span');
    label.className = 'code-language';
    const button = document.createElement('button');
    button.type = 'button';
    button.title = 'Copy code (⌘ + C)';
    button.setAttribute('aria-label', 'Copy code');
    button.innerHTML = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <g><rect x="3" y="7" width="14" height="14" rx="3"/><path d="M7 7V6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-1"/></g>
        <path class="copy-check" d="m4 12 5 5L20 6"/>
    </svg>`;
    const status = document.createElement('span');
    status.className = 'copy-status';
    status.setAttribute('role', 'status');
    pre.after(label, status, button);

    let timer;
    function feedback(message, success = false) {
        clearTimeout(timer);
        status.textContent = message;
        card.classList.toggle('copied', success);
        if (success && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            button.querySelector('svg').animate([
                { transform: 'scale(.65)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }
            ], { duration: 320, easing: 'ease-out' });
        }
        timer = setTimeout(() => {
            card.classList.remove('copied');
            status.textContent = '';
        }, 1600);
    }

    async function copyBlock() {
        const text = pre.innerText;
        if (!text.trim()) return feedback('Empty');
        try {
            await navigator.clipboard.writeText(text);
            feedback('Copied!', true);
        } catch {
            pre.focus();
            window.getSelection().selectAllChildren(pre);
            feedback('Press ⌘ C');
        }
    }

    button.addEventListener('click', copyBlock);
    card.addEventListener('keydown', event => {
        if (event.defaultPrevented || event.isComposing || event.shiftKey || event.altKey ||
            !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'c') return;
        // Let the browser copy an existing selection, including partial lines.
        if (!window.getSelection().isCollapsed) return;
        event.preventDefault();
        if (!event.repeat) copyBlock();
    });
    card.addEventListener('copy', event => {
        if (event.defaultPrevented) return;
        if (window.getSelection().isCollapsed) {
            if (!event.clipboardData || !pre.innerText.trim()) return;
            event.clipboardData.setData('text/plain', pre.innerText);
            event.preventDefault();
        }
        feedback('Copied!', true);
    });
};
