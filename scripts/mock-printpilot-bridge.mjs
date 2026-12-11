#!/usr/bin/env node
/**
 * Local mock PrintPilot Desktop Bridge server (127.0.0.1:47891).
 * Use this to test the extension's "Send with PrintPilot" & auto-send workflow
 * before integrating the endpoint into the Windows desktop app.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, resolve } from 'node:path';

const PORT = Number(process.env.PRINTPILOT_PORT || 47891);
const INBOX_DIR = resolve(process.cwd(), '.mock-printpilot-inbox');

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, X-PrintPilot-Source, X-PrintPilot-Client-Version',
  );
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
}

function sendJson(res, status, data) {
  setCorsHeaders(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

const server = createServer(async (req, res) => {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && req.url === '/api/v1/health') {
    sendJson(res, 200, {
      app: 'PrintPilot',
      version: '1.0.0-mock',
      bridgeVersion: '1',
      ready: true,
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/api/v1/compose') {
    try {
      const chunks = [];
      for await (const chunk of req) {
        chunks.push(chunk);
      }
      const rawBody = Buffer.concat(chunks);
      const contentType = req.headers['content-type'] || '';

      // Parse multipart/form-data using the Fetch API Request helper in Node 22+
      const syntheticReq = new Request('http://127.0.0.1/api/v1/compose', {
        method: 'POST',
        headers: { 'content-type': contentType },
        body: rawBody,
      });

      const form = await syntheticReq.formData();
      const file = form.get('file');
      if (!file || typeof file === 'string') {
        sendJson(res, 400, { error: 'Missing PDF file field.' });
        return;
      }

      const bytes = Buffer.from(await file.arrayBuffer());
      if (bytes.subarray(0, 5).toString('ascii') !== '%PDF-') {
        sendJson(res, 400, { error: 'Uploaded file is not a valid PDF.' });
        return;
      }

      mkdirSync(INBOX_DIR, { recursive: true });
      const safeName = basename(file.name || `capture-${Date.now()}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_');
      const outPath = resolve(INBOX_DIR, `${Date.now()}-${safeName}`);
      writeFileSync(outPath, bytes);

      const jobId = `mock-${Date.now()}`;
      console.log('────────────────────────────────────────────────────────');
      console.log(`✓ Received PDF for PrintPilot Send window [${jobId}]`);
      console.log(`  Title     : ${form.get('title') || '(none)'}`);
      console.log(`  Source URL: ${form.get('sourceUrl') || '(none)'}`);
      console.log(`  Paper Size: ${form.get('paperSize') || '(none)'}`);
      console.log(`  Pages     : ${form.get('pageCount') || '?'}`);
      console.log(`  Size      : ${(bytes.length / 1024).toFixed(1)} KB`);
      console.log(`  Saved to  : ${outPath}`);
      console.log('────────────────────────────────────────────────────────');

      sendJson(res, 200, { ok: true, jobId });
    } catch (err) {
      console.error('Mock bridge error:', err);
      sendJson(res, 500, { error: 'Failed to parse multipart PDF upload.' });
    }
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`PrintPilot Mock Bridge listening on http://127.0.0.1:${PORT}`);
  console.log(`Incoming PDFs will be saved to: ${INBOX_DIR}`);
});
