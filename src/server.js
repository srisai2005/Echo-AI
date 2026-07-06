const express = require('express');
const path = require('path');
const cors = require('cors');
const https = require('https');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const speechKey = process.env.AZURE_SPEECH_KEY || process.env.SPEECH_KEY;
const speechRegion = process.env.AZURE_SPEECH_REGION || process.env.SPEECH_REGION;
const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
  process.env.ALLOWED_ORIGIN
].filter(Boolean);

app.use(express.json());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin) || /^https?:\/\/localhost(?::\d+)?$/.test(origin) || /https:\/\/.*\.vercel\.app$/.test(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error('Origin not allowed by CORS'));
  },
  credentials: true
}));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');
  next();
});

app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/get-speech-token', (req, res) => {
  if (!speechKey || !speechRegion) {
    return res.status(500).json({ error: 'Speech service is not configured on the server.' });
  }

  const options = {
    hostname: `${speechRegion}.api.cognitive.microsoft.com`,
    path: '/sts/v1.0/issuetoken',
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': speechKey,
      'Content-Length': 0,
      'User-Agent': 'EchoAI/2.0'
    }
  };

  const tokenRequest = https.request(options, (tokenResponse) => {
    let data = '';
    tokenResponse.on('data', (chunk) => {
      data += chunk;
    });
    tokenResponse.on('end', () => {
      if (tokenResponse.statusCode !== 200) {
        return res.status(502).json({ error: 'Azure Speech token exchange failed.' });
      }
      res.json({ token: data, region: speechRegion });
    });
  });

  tokenRequest.on('error', () => {
    res.status(502).json({ error: 'Unable to reach Azure Speech service.' });
  });

  tokenRequest.end();
});

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api') && req.path !== '/health') {
    return res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
  }
  next();
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.info(`[EchoAI] listening on port ${PORT}`);
  });
}

module.exports = app;
