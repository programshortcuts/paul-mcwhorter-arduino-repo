(() => {
    if (window.frameElement) {
        // Allow keyboard navigation before media finishes loading.
        window.frameElement.dispatchEvent(new Event('letter-nav-ready'));
        const lesson = window.frameElement.lesson;
        const title = window.frameElement.title || lesson?.heading;
        if (lesson) document.body.classList.add('static-lesson');
        document.title = title;
        document.querySelector('.lesson-page h2').textContent = title;
        const targets = new Map([
            ['n', '#playlistNav'],
            ['t', '#tutorialLink'],
            ['h', '[data-nav-target="homepageLink"]']
        ]);
        document.addEventListener('keydown', event => {
            if (event.defaultPrevented || event.isComposing || event.metaKey || event.altKey ||
                event.ctrlKey || event.shiftKey || event.target.isContentEditable ||
                event.target.matches('input, textarea, select') || document.querySelector('dialog[open]')) return;
            const key = event.key.toLowerCase();
            if (key !== 's' && !targets.has(key)) return;
            event.preventDefault();
            if (event.repeat) return;
            if (key === 's') window.frameElement.cycleSidebar();
            else parent.document.querySelector(targets.get(key)).focus();
        });
    }

    const container = document.querySelector('#steps');
    const template = document.querySelector('#note-template');
    const storage = NoteSteps.createStorage(document.querySelector('#save-status'));
    const history = NoteSteps.createHistory(container, storage);
    const zoom = NoteSteps.createZoom(container, storage, history);
    const importer = NoteSteps.createImporter(container, storage, history);
    const media = NoteSteps.createMedia(zoom, storage.save, (...args) => addFiles(...args));
    const renderer = NoteSteps.createRenderer(container, template, media);
    const addFiles = importer.bindImports(renderer.renderBlock);

    NoteSteps.initLocks(container, storage);
    NoteSteps.initEditor(container, storage, renderer, history);
    NoteSteps.initTextHistory(container);
    const moveBlock = NoteSteps.createBlockMover(storage, history, zoom);
    const navigationItems = NoteSteps.initKeyboardNav(zoom, moveBlock);
    NoteSteps.initDeleteControls(container, history, zoom, navigationItems, moveBlock);
    NoteSteps.initMediaDrag(container, storage, history, zoom, renderer);
    storage.notes.forEach(renderer.renderNote);
})();
