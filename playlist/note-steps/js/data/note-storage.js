// Shared namespace for deferred scripts, including file:// use.
const NoteSteps = {};

NoteSteps.createStorage = function (status) {
    const pageId = new URLSearchParams(location.search).get('page');
    const key = 'paul-arduino:notes:v1:' + pageId;
    let canSave = true;
    let notes = window.frameElement?.lesson?.notes || [];
    const validBlock = block => block && (['text', 'code'].includes(block.type) ? typeof block.text === 'string' : ['image', 'video', 'file'].includes(block.type) && typeof block.url === 'string' && typeof block.alt === 'string');
    try {
        const saved = localStorage.getItem(key);
        if (saved === null && window.frameElement?.startWithStep) {
            notes = [{ title: "", blocks: [] }];
        }
        if (saved !== null) {
            const parsed = JSON.parse(saved);
            if (!Array.isArray(parsed) || !parsed.every(note => note && typeof note.title === 'string' && Array.isArray(note.blocks) && note.blocks.every(validBlock))) throw Error('Invalid notes');
            // Older versions hid line 0 after deleting its text.
            for (const note of parsed) delete note.titleRemoved;
            notes = parsed;
        }
    } catch {
        canSave = false;
        status.textContent = 'Could not read saved notes. Changes will stay in this tab only.';
    }
    function save() {
        if (!canSave) return;
        try { localStorage.setItem(key, JSON.stringify(notes)); status.textContent = 'Saved in this browser.'; }
        catch { status.textContent = 'Saving unavailable. Keep this tab open to retain changes.'; }
    }

    return { notes, save, canSave };
};
