async function fetchFiles(cname, cid, param, animeName, episodeNumber) {
    try {
        const response = await fetch(`/api/files?cname=${encodeURIComponent(cname)}&cid=${encodeURIComponent(cid)}&param=${encodeURIComponent(param)}`);
        const filteredFiles = await response.json();

        if (filteredFiles && filteredFiles.length > 0) {
            if (typeof displayFiles === 'function') {
                displayFiles(filteredFiles);
            } else {
                console.warn('displayFiles function is not defined. Results:', filteredFiles);
            }
            return filteredFiles;
        }
    } catch (error) {
        console.error('Error fetching files:', error);
    }
}

function extractEpisodeNumber(title) {
    const patterns = [
        /\b(?:ep|episode|ee)?[-\s]*([0-9]+)\b/i,
        /(\d{1,4})\b/i,
        /\b(\d+)\s*[-\s]*\b/i,
    ];

    for (const pattern of patterns) {
        const match = title.replace(/[^\w\s]/g, '').match(pattern);
        if (match) {
            return parseInt(match[1], 10);
        }
    }

    return null;
}

function filterFilesByNumber(files, number) {
    const normalizedNumber = number.toString().padStart(2, '0');
    const regex = new RegExp(`(?:ep|episode)?\\s*[-\\.\\s]*${normalizedNumber}\\b`, 'i');

    return files.filter(file => {
        return regex.test(file.title.replace(/[-.\s]/g, '').toLowerCase());
    });
}
