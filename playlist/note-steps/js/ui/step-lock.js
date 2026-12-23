NoteSteps.showLock = function (article, locked) {
    article.classList.toggle('is-locked', locked);
    const button = article.querySelector('.step-lock');
    button.setAttribute('aria-pressed', String(locked));
    button.title = (locked ? 'Unlock' : 'Lock') + ' note-step (Shift+Y)';
    for (const menu of article.querySelectorAll('.add-menu, .media-editor')) {
        menu.inert = locked;
        if (locked) menu.open = false;
    }
};

NoteSteps.initLocks = function (container, storage) {
    function toggle(article) {
        const note = storage.notes[article.dataset.note];
        const locked = !note.locked;
        if (locked) {
            const active = document.activeElement;
            if (active.isContentEditable || active.closest('.add-menu, .media-editor')) {
                article.focus({ preventScroll: true });
            }
            article.dispatchEvent(new CustomEvent('step-locking', { bubbles: true }));
        }
        note.locked = locked;
        NoteSteps.showLock(article, locked);
        storage.save();
    }

    container.addEventListener('click', event => {
        const button = event.target.closest('.step-lock');
        if (button) toggle(button.closest('.note-step'));
    });
    container.addEventListener('keydown', event => {
        if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
            event.key.toLowerCase() !== 'y' || event.target.isContentEditable ||
            event.target.matches('input, textarea, select')) return;
        const article = event.target.closest('.note-step');
        if (!article) return;
        event.preventDefault();
        if (!event.repeat) toggle(article);
    });
};
