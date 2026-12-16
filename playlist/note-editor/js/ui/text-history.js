// Each editable field keeps its own history even when links are rebuilt on blur.
NoteSteps.initTextHistory = function (container) {
    const histories = new WeakMap();
    function snapshot(field) {
        const selection = window.getSelection();
        const text = field.innerText;
        if (!selection.rangeCount || !field.contains(selection.anchorNode)) {
            return { text, start: text.length, end: text.length };
        }
        const range = selection.getRangeAt(0).cloneRange();
        const selected = range.toString().length;
        range.setStart(field, 0);
        const end = range.toString().length;
        return { text, start: end - selected, end };
    }

    function remember(event) {
        const field = event.target;
        if (!field.isContentEditable || !field.matches('[data-field]') || event.defaultPrevented) return;
        if (!histories.has(field)) histories.set(field, { undo: [], redo: [] });
        const state = histories.get(field);
        state.before = snapshot(field);
        state.paste = event.type === 'paste' || event.inputType === 'insertFromPaste';
    }

    // Some clipboard paths emit paste and input without beforeinput.
    container.addEventListener('paste', remember);
    container.addEventListener('beforeinput', remember);

    container.addEventListener('input', event => {
        const state = histories.get(event.target);
        if (!state?.before) return;
        const before = state.before;
        state.before = null;
        const after = snapshot(event.target);
        if (before.text === after.text) return;
        // Group consecutive typing. A paste always gets its own undo step.
        const typing = !state.paste && event.inputType === 'insertText' &&
            event.data?.length === 1 && !event.isComposing;
        const continuous = typing && state.last && before.start === before.end &&
            state.last.end === before.start && state.last.text === before.text &&
            event.timeStamp - state.time < 1000;
        if (!continuous) {
            state.undo.push(before);
            if (state.undo.length > 100) state.undo.shift();
        }
        state.last = typing ? after : null;
        state.time = event.timeStamp;
        state.redo.length = 0;
    });

    container.addEventListener('focusout', event => {
        const state = histories.get(event.target);
        if (state) state.last = state.before = null;
    });

    container.addEventListener('keydown', event => {
        const field = event.target;
        if (!field.isContentEditable || !field.matches('[data-field]') || event.isComposing ||
            event.altKey || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z') return;
        event.preventDefault();
        const state = histories.get(field);
        if (!state) return;
        const target = (event.shiftKey ? state.redo : state.undo).pop();
        if (!target) return;
        (event.shiftKey ? state.undo : state.redo).push(snapshot(field));
        state.last = state.before = null;
        const node = document.createTextNode(target.text);
        field.replaceChildren(node);
        window.getSelection().setBaseAndExtent(node, target.start, node, target.end);
        field.dispatchEvent(new InputEvent('input', {
            bubbles: true, inputType: event.shiftKey ? 'historyRedo' : 'historyUndo'
        }));
    });
};
