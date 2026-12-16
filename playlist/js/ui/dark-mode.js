(() => {
    const key = 'paul-arduino:dark-mode';
    const host = window.frameElement?.matches('.note-editor') ? parent.document : document;
    const root = host.documentElement;

    if (host === document) {
        let dark = true;
        try {
            dark = localStorage.getItem(key) !== 'false';
        } catch {
            // Keep the default when browser storage is disabled.
        }
        root.classList.toggle('dark-mode', dark);
    } else {
        document.documentElement.classList.toggle('dark-mode', root.classList.contains('dark-mode'));
    }

    window.addEventListener('keydown', event => {
        if (!event.metaKey || !event.shiftKey || event.ctrlKey || event.altKey ||
            event.isComposing || event.key.toLowerCase() !== 'k') return;
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;

        const dark = root.classList.toggle('dark-mode');
        const editor = host.querySelector('iframe.note-editor')?.contentDocument;
        editor?.documentElement?.classList.toggle('dark-mode', dark);
        try {
            host.defaultView.localStorage.setItem(key, String(dark));
        } catch {
            // Keep the current theme for this session.
        }
    }, true);
})();
