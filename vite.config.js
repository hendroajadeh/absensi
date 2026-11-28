import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import https from 'https'
import http from 'http'
import { URL } from 'url'

function resolveDownloadUrl(rawUrl) {
  let url = rawUrl.trim();
  const sheetsMatch = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (sheetsMatch) {
    return {
      type: 'sheets',
      id: sheetsMatch[1],
      downloadUrl: `https://docs.google.com/spreadsheets/d/${sheetsMatch[1]}/export?format=xlsx`,
      suggestedName: 'GoogleSheets_Database.xlsx'
    };
  }
  const driveFileMatch = url.match(/\/file\/d\/([a-zA-Z0-9-_]+)/) || url.match(/[?&]id=([a-zA-Z0-9-_]+)/);
  if (driveFileMatch && (url.includes('drive.google.com') || url.includes('docs.google.com'))) {
    return {
      type: 'drive',
      id: driveFileMatch[1],
      downloadUrl: `https://drive.google.com/uc?export=download&id=${driveFileMatch[1]}`,
      suggestedName: 'GoogleDrive_Database.xlsx'
    };
  }
  if (url.includes('dropbox.com')) {
    return {
      type: 'dropbox',
      downloadUrl: url.replace('dl=0', 'dl=1'),
      suggestedName: 'Dropbox_Database.xlsx'
    };
  }
  return {
    type: 'direct',
    downloadUrl: url,
    suggestedName: 'Cloud_Database.xlsx'
  };
}

function fetchRemoteBuffer(targetUrl, maxRedirects = 6, cookie = '') {
  return new Promise((resolve, reject) => {
    if (maxRedirects <= 0) return reject(new Error('Terlalu banyak pengalihan (redirect) dari server.'));
    
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch (e) {
      return reject(new Error('Format URL tidak valid: ' + targetUrl));
    }
    
    const client = parsed.protocol === 'https:' ? https : http;
    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,*/*;q=0.8',
    };
    if (cookie) headers['Cookie'] = cookie;

    const req = client.get(parsed, { headers }, (res) => {
      const setCookies = res.headers['set-cookie'];
      let newCookie = cookie;
      if (setCookies) {
        const cookieParts = setCookies.map(c => c.split(';')[0]);
        newCookie = cookieParts.join('; ');
      }

      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const redirectUrl = new URL(res.headers.location, targetUrl).toString();
        return resolve(fetchRemoteBuffer(redirectUrl, maxRedirects - 1, newCookie));
      }
      
      if (res.statusCode !== 200) {
        return reject(new Error(`Server sumber merespon dengan status HTTP ${res.statusCode}. Pastikan link telah disetel ke "Siapa saja yang memiliki link".`));
      }
      
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        const textSample = buffer.slice(0, 1500).toString('utf-8');
        if (textSample.includes('export=download') && textSample.includes('confirm=')) {
          const confirmMatch = textSample.match(/confirm=([a-zA-Z0-9_-]+)/);
          if (confirmMatch) {
            const confirmUrl = new URL(targetUrl);
            confirmUrl.searchParams.set('confirm', confirmMatch[1]);
            return resolve(fetchRemoteBuffer(confirmUrl.toString(), maxRedirects - 1, newCookie));
          }
        }

        let filename = '';
        const cd = res.headers['content-disposition'];
        if (cd) {
          const match = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
          if (match) filename = decodeURIComponent(match[1]);
        }

        resolve({
          buffer,
          contentType: res.headers['content-type'] || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          filename,
        });
      });
    });
    
    req.on('error', (err) => reject(new Error('Gagal menghubungi Google Drive: ' + err.message)));
  });
}

function driveProxyPlugin() {
  const handler = async (req, res, next) => {
    const parsedUrl = new URL(req.url, 'http://localhost');
    if (parsedUrl.pathname === '/api/fetch-drive') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', '*');
      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        return res.end();
      }

      const rawUrl = parsedUrl.searchParams.get('url');
      if (!rawUrl) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ error: 'Parameter "url" wajib disertakan.' }));
      }

      try {
        const resolved = resolveDownloadUrl(rawUrl);
        const result = await fetchRemoteBuffer(resolved.downloadUrl);

        const isZipOrXls = (result.buffer.length > 4 &&
          ((result.buffer[0] === 0x50 && result.buffer[1] === 0x4B) ||
           (result.buffer[0] === 0xD0 && result.buffer[1] === 0xCF)));

        if (!isZipOrXls && result.contentType.includes('text/html')) {
          res.statusCode = 403;
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify({
            error: 'File Google Drive / Sheets tidak dapat diakses. Pastikan izin berbagi disetel ke "Siapa saja yang memiliki link" (Anyone with the link).'
          }));
        }

        const outName = result.filename || resolved.suggestedName;
        res.setHeader('Content-Type', result.contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${outName}"`);
        res.setHeader('X-Filename', encodeURIComponent(outName));
        res.statusCode = 200;
        return res.end(result.buffer);
      } catch (err) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ error: err.message || 'Gagal mengunduh file dari Drive.' }));
      }
    }
    next();
  };

  return {
    name: 'drive-fetch-proxy',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    }
  };
}

export default defineConfig({
  plugins: [react(), driveProxyPlugin()],
  server: {
    port: 3000,
    host: true,
    allowedHosts: true
  }
})
