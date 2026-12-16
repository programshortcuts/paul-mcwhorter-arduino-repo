import { isEditMode } from './sidebar-edit-mode.js';

export function initSidebarReorder(movePages, confirmPageDelete) {
    const list = document.querySelector('#sideBarList');
    const links = link => [...link.closest('ul').querySelectorAll(':scope > li > a')];
    let anchor, end, drag, marker;
    let modifierTap = false;

    function clear() {
        list.querySelectorAll('.range-selected').forEach(link => link.classList.remove('range-selected'));
        anchor = end = null;
        modifierTap = false;
    }

    function select(first, last) {
        clear();
        anchor = first;
        end = last;
        const items = links(first);
        const a = items.indexOf(first);
        const b = items.indexOf(last);
        items.slice(Math.min(a, b), Math.max(a, b) + 1)
            .forEach(link => link.classList.add('range-selected'));
        end.focus();
    }

    function group(link) {
        const items = links(link);
        if (!link.classList.contains('range-selected')) {
            clear();
            return [link];
        }
        return items.filter(item => item.classList.contains('range-selected'));
    }

    // Destination is the insertion index after removing the moving rows.
    function move(rows, destination, focused) {
        const items = links(focused);
        const start = items.indexOf(rows[0]);
        if (destination === start || destination < 0 || destination + rows.length > items.length) return;
        const backward = anchor === rows.at(-1);
        const selected = rows[0].classList.contains('range-selected');
        movePages(start, rows.length, destination, focused.dataset.pageId);
        if (selected) {
            const current = [...list.querySelectorAll('a')].find(link => link.dataset.pageId === focused.dataset.pageId);
            const moved = links(current).slice(destination, destination + rows.length);
            if (backward) moved.reverse();
            select(moved[0], moved.at(-1));
        }
    }

    list.addEventListener('keydown', event => {
        const link = event.target.closest('a');
        if (!link || event.defaultPrevented || event.altKey || event.isComposing) return;
        const command = event.metaKey || event.ctrlKey;
        const modifier = ['Meta', 'Control', 'Shift'].includes(event.key);
        modifierTap = modifier && command && event.shiftKey && !!anchor;
        if (!command && ['Delete', 'Backspace'].includes(event.key)) {
            event.preventDefault();
            if (!event.repeat) confirmPageDelete(group(link), link);
            return;
        }
        if (event.shiftKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
            if (!command && !isEditMode()) return;
            event.preventDefault();
            const direction = event.key === 'ArrowUp' ? -1 : 1;
            const items = links(link);
            if (command) {
                if (link !== end) select(link, link);
                else select(anchor, items[items.indexOf(end) + direction] || end);
            } else {
                const rows = group(link);
                move(rows, items.indexOf(rows[0]) + direction, link);
            }
        } else if (!modifier && anchor) {
            if (event.key === 'Escape') event.preventDefault();
            clear();
        }
    });
    list.addEventListener('keyup', event => {
        if (modifierTap && ['Meta', 'Control', 'Shift'].includes(event.key)) clear();
    });
    list.addEventListener('focusin', event => {
        if (!event.target.classList.contains('range-selected')) clear();
    });
    list.addEventListener('focusout', event => {
        if (!list.contains(event.relatedTarget)) clear();
    });
    list.addEventListener('click', clear);

    function clearMarker() {
        marker?.classList.remove('drop-before', 'drop-after');
        marker = null;
    }

    function finish() {
        clearMarker();
        drag?.rows.forEach(link => link.classList.remove('moving-page'));
        drag = null;
    }

    list.addEventListener('dragstart', event => {
        const link = event.target.closest('a');
        if (!isEditMode() || !link) return;
        const rows = group(link);
        drag = { rows, focused: end || link };
        event.dataTransfer.clearData();
        event.dataTransfer.setData('application/x-sidebar-page', link.dataset.pageId);
        event.dataTransfer.effectAllowed = 'move';
        rows.forEach(row => row.classList.add('moving-page'));
    });

    function destination(y) {
        const remaining = links(drag.focused).filter(link => !drag.rows.includes(link));
        const index = remaining.findIndex(link => {
            const rect = link.getBoundingClientRect();
            return y < rect.top + rect.height / 2;
        });
        clearMarker();
        marker = (remaining[index] || remaining.at(-1))?.parentElement;
        marker?.classList.add(index < 0 ? 'drop-after' : 'drop-before');
        return index < 0 ? remaining.length : index;
    }

    list.addEventListener('dragover', event => {
        if (!drag) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        destination(event.clientY);
    });
    list.addEventListener('dragleave', event => {
        if (!list.contains(event.relatedTarget)) clearMarker();
    });
    list.addEventListener('drop', event => {
        if (!drag) return;
        event.preventDefault();
        const { rows, focused } = drag;
        const index = destination(event.clientY);
        finish();
        move(rows, index, focused);
    });
    list.addEventListener('dragend', finish);
    return () => {
        finish();
        clear();
    };
}
