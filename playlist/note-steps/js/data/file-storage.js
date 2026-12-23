// Keep file bytes out of localStorage, especially for large videos.
NoteSteps.fileStore = function(mode, operation) {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('paul-arduino-note-files', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('files');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction('files', mode);
            const result = operation(tx.objectStore('files'));
            tx.oncomplete = () => resolve(result.result);
            tx.onabort = () => reject(tx.error);
            db.close();
        };
    });
};
