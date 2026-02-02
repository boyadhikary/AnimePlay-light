const http = require('http');
const fs = require('fs');
const path = require('path');
const https = require('https');

const PORT = 3000;
const BASE_DIR = path.resolve(__dirname);
const TMDB_API_KEY = "3b0fa3c43dea59ff255ee83f04849655";

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.eot': 'application/vnd.ms-fontobject',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon'
};

async function fetchJson(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url, `http://${req.headers.host}`);
    const url = urlObj.pathname;
    console.log(`[${new Date().toISOString()}] ${req.method} ${url}`);

    // API: Fetch Anime Details and Posters
    if (url === '/api/anime/details') {
      const title = urlObj.searchParams.get('title');
      if (!title) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Title is required' }));
        return;
      }

      try {
        // 1. Fetch from AniList
        const aniListQuery = `
          query ($search: String) {
            Media (search: $search, type: ANIME) {
              id
              title {
                romaji
                english
                native
              }
              description
              coverImage {
                extraLarge
                large
              }
              bannerImage
              genres
              averageScore
              status
              episodes
              season
              seasonYear
            }
          }
        `;

        const aniListData = await fetchJson('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: aniListQuery, variables: { search: title } })
        });

        const anime = aniListData?.data?.Media;

        // 2. Fetch from TMDB for better posters/backdrops
        let tmdbData = null;
        try {
          const tmdbSearch = await fetchJson(`https://api.themoviedb.org/3/search/multi?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(title)}`);
          if (tmdbSearch.results && tmdbSearch.results.length > 0) {
            tmdbData = tmdbSearch.results[0];
          }
        } catch (e) {
          console.error('TMDB Fetch Error:', e.message);
        }

        const response = {
          anilist: anime || null,
          tmdb: tmdbData ? {
            id: tmdbData.id,
            poster_path: tmdbData.poster_path ? `https://image.tmdb.org/t/p/original${tmdbData.poster_path}` : null,
            backdrop_path: tmdbData.backdrop_path ? `https://image.tmdb.org/t/p/original${tmdbData.backdrop_path}` : null,
            rating: tmdbData.vote_average,
            overview: tmdbData.overview
          } : null
        };

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(response));
      } catch (err) {
        console.error('API Error:', err.message);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Internal Server Error', details: err.message }));
      }
      return;
    }

    // AJAX: Login State
    if (url === '/ajax/login-state') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: true, data: "Logged out" }));
      return;
    }

    // AJAX: Episode List
    if (url.startsWith('/ajax/episode/list/')) {
      const id = url.split('/').pop();
      res.writeHead(200, { 'Content-Type': 'text/html' });
      let html = `<div class="detail-channels"><div class="detail-channel"><div class="ep-list">`;
      for (let i = 1; i <= 12; i++) {
        html += `<a class="ep-item" href="?ep=${i}" data-id="${id}" data-num="${i}">Ep ${i}</a>`;
      }
      html += `</div></div></div>`;
      res.end(html);
      return;
    }

    // AJAX: Movie Count View
    if (url.startsWith('/ajax/movie/count-view/')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: true }));
      return;
    }

    // AJAX: Qtip (Tooltip)
    if (url.startsWith('/ajax/movie/qtip/')) {
      const id = url.split('/').pop();
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`
        <div class="qtip-anime">
          <div class="qtip-title">Anime ID: ${id}</div>
          <div class="qtip-meta">
            <span class="item"><i class="fa fa-star"></i> 8.5</span>
            <span class="item">TV</span>
            <span class="item">24m</span>
          </div>
          <div class="qtip-description">Details for this anime will be loaded once you click on it.</div>
        </div>
      `);
      return;
    }

    // AJAX: Vote Info
    if (url.startsWith('/ajax/vote/info/')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: true, data: { vote_count: 100, score: 8.5 } }));
      return;
    }

    // AJAX: Watch List Info
    if (url.startsWith('/ajax/watch-list/info/')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: true, data: { is_in_list: false } }));
      return;
    }

    // AJAX: Schedule Widget
    if (url === '/ajax/schedule/widget') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<div class="schedule-widget">No schedule available</div>');
      return;
    }

    // API: Fetch Files from Filemoon/Vixcloud/Byse
    if (url === '/api/files') {
      const cname = urlObj.searchParams.get('cname');
      const cid = urlObj.searchParams.get('cid');
      const param = urlObj.searchParams.get('param');
      
      if (!cname || !cid || !param) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'cname, cid, and param are required' }));
        return;
      }

    const keys = {
      'filemoon': '73348ou7gtav3o5av4acr',
      'vixcloud': '73348ou7gtav3o5av4acr',
      'byes': '73348ou7gtav3o5av4acr',
      'byse': '73348ou7gtav3o5av4acr'
    };
          
        const cnameLower = cname.toLowerCase();
        const apiKey = keys[cnameLower] || keys['filemoon'];
        const fallbackImage = 'https://via.placeholder.com/250?text=No+Thumbnail';

        try {
          let allFiles = [];
          let page = 1;
          
          while (true) {
            let apiUrl;
            if (cnameLower === 'filemoon' || cnameLower === 'vixcloud' || cnameLower === 'byes' || cnameLower === 'byse') {
              let baseApiUrl;
              if (cnameLower === 'vixcloud') {
                baseApiUrl = 'https://vixcloud.co/api/file/list';
              } else if (cnameLower === 'byes' || cnameLower === 'byse') {
                baseApiUrl = 'https://byse.sx/api/file/list';
              } else {
                baseApiUrl = 'https://filemoonapi.com/api/file/list';
              }
              apiUrl = `${baseApiUrl}?key=${apiKey}&fld_id=${cid}&page=${page}`;
            } else {
              break;
            }

          const data = await fetchJson(apiUrl);
          if (!data.result?.files || data.result.files.length === 0) break;
          allFiles = allFiles.concat(data.result.files);
          page++;
          if (page > 10) break; // Safety break
        }

        if (allFiles.length === 0) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify([]));
          return;
        }

        const extractEpisodeNumber = (title) => {
          const patterns = [
            /\b(?:ep|episode|ee)?[-\s]*([0-9]+)\b/i,
            /(\d{1,4})\b/i,
            /\b(\d+)\s*[-\s]*\b/i,
          ];
          for (const pattern of patterns) {
            const match = title.replace(/[^\w\s]/g, '').match(pattern);
            if (match) return parseInt(match[1], 10);
          }
          return null;
        };

        const filterFilesByNumber = (files, number) => {
          const normalizedNumber = number.toString().padStart(2, '0');
          const regex = new RegExp(`(?:ep|episode)?\\s*[-\\.\\s]*${normalizedNumber}\\b`, 'i');
          return files.filter(file => {
            return regex.test(file.title.replace(/[-.\s]/g, '').toLowerCase());
          });
        };

        const filesWithDetails = allFiles.map(file => {
          const episodeNum = extractEpisodeNumber(file.title);
          return {
            title: file.title || 'No title available',
            embedUrl: file.link || '#',
            thumbnail: file.thumbnail || fallbackImage,
            synopsis: 'No synopsis available',
            episodeNumber: episodeNum,
          };
        });

        const filteredFiles = filterFilesByNumber(filesWithDetails, param);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(filteredFiles));
      } catch (err) {
        console.error('Files API Error:', err.message);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Internal Server Error', details: err.message }));
      }
      return;
    }

    // Handle service worker unregistration to clear previous project cache
    if (url === '/sw.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      res.end(`
        self.addEventListener('install', () => self.skipWaiting());
        self.addEventListener('activate', () => {
          self.registration.unregister();
          self.clients.matchAll().then(clients => {
            clients.forEach(client => client.navigate(client.url));
          });
        });
      `);
      return;
    }

    let filePath;

    if (url === '/' || url === '/home' || url === '/home/') {
      filePath = path.join(BASE_DIR, 'home', 'index.html');
    } else if (url.startsWith('/watch/')) {
      // Check if it's likely an asset request (has extension) or a page request
      const ext = path.extname(url).toLowerCase();
      if (!ext || ext === '.html') {
        filePath = path.join(BASE_DIR, 'Player page', 'index.html');
      } else {
        // It's an asset request under /watch/
        // Strip the '/watch/' prefix and look in Player page directory
        const assetPath = url.replace(/^\/watch\//, '');
        filePath = path.join(BASE_DIR, 'Player page', assetPath);
        
        // If not found in Player page, try other possible locations
        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
           filePath = null; // Let the next block handle it
        }
      }
    } 

    if (!filePath) {
      // Try possible locations for static assets
      const possiblePaths = [
        path.join(BASE_DIR, url),
        path.join(BASE_DIR, 'home', url),
        path.join(BASE_DIR, 'Player page', url)
      ];

    filePath = possiblePaths.find(p => {
      try {
        return fs.existsSync(p) && fs.statSync(p).isFile();
      } catch (e) {
        return false;
      }
    });
  }

  if (!filePath) {
    console.log(`  -> 404 Not Found: ${url}`);
    res.writeHead(404, { 'Content-Type': 'text/html' });
    res.end('<h1>404 - Not Found</h1>');
    return;
  }

  const resolvedPath = path.resolve(filePath);
  
  // Security check (case-insensitive for Windows)
  if (!resolvedPath.toLowerCase().startsWith(BASE_DIR.toLowerCase())) {
    console.log(`  -> 403 Forbidden: ${resolvedPath}`);
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(resolvedPath, (err, content) => {
    if (err) {
      console.error(`  -> 500 Error reading file: ${err.message}`);
      res.writeHead(500);
      res.end('Error reading file');
      return;
    }

    const ext = path.extname(resolvedPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, { 
      'Content-Type': contentType,
      'Cache-Control': 'no-cache'
    });
    res.end(content);
    console.log(`  -> 200 OK: ${resolvedPath} (${contentType})`);
  });
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}/`);
  console.log(`Base Directory: ${BASE_DIR}`);
});
