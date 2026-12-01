
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import YTMusic from 'ytmusic-api';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 3000);
const ytmusic = new YTMusic();

let ready = false;
let initError = null;

app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));

app.use('/api/', rateLimit({
  windowMs: 60_000,
  limit: 90,
  standardHeaders: 'draft-7',
  legacyHeaders: false
}));

app.use(express.static(
  path.join(__dirname, 'public'),
  { extensions: ['html'] }
));

const initPromise = ytmusic.initialize()
  .then(() => {
    ready = true;
    console.log('YouTube Music client ready');
  })
  .catch((err) => {
    initError = err;
    console.error('YTMusic initialization failed:', err.message);
  });

app.get('/api/health', (_req, res) => {
  res.json({
    ok: ready,
    service: 'Zertic Music API',
    provider: 'ytmusic-api',
    error: ready ? null : (initError?.message || 'Initializing')
  });
});

app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 120);

  if (q.length < 2) {
    return res.status(400).json({
      error: 'Masukkan minimal 2 karakter.'
    });
  }

  try {
    await initPromise;

    if (!ready) {
      return res.status(503).json({
        error: 'Layanan YouTube Music belum siap. Coba lagi.'
      });
    }

    const results = await ytmusic.searchSongs(q, {
      limit: 25
    });

    const items = (Array.isArray(results) ? results : [])
      .map((s) => ({
        videoId: s.videoId || null,
        title: s.title || 'Tanpa judul',
        artists: (s.artists || [])
          .map(a => a.name)
          .filter(Boolean),
        album: s.album?.name || null,
        duration: s.duration || null,
        thumbnails: (s.thumbnails || [])
          .map(t => ({
            url: t.url,
            width: t.width,
            height: t.height
          }))
      }))
      .filter(s => s.videoId);

    res.set(
      'Cache-Control',
      'public, max-age=60, stale-while-revalidate=120'
    );

    res.json({ items });

  } catch (err) {
    console.error('Search failed:', err);

    res.status(502).json({
      error: 'Pencarian YouTube Music gagal. Coba lagi nanti.'
    });
  }
});

app.get('*', (_req, res) => {
  res.sendFile(
    path.join(__dirname, 'public', 'index.html')
  );
});

app.listen(port, () => {
  console.log(`Zertic Music listening on :${port}`);
});
                   
