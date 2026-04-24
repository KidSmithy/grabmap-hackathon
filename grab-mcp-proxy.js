const { spawn } = require('child_process');
const https = require('https');
const http = require('http');

// Simple stdio-to-SSE MCP proxy for Grab Maps
const url = 'https://maps.grab.com/api/v1/mcp';
const token = 'bm_1776996544_NN1SA26khhfft5IWTZ899jjFikDoeqKs';

function log(msg) {
  process.stderr.write(`[proxy] ${msg}\n`);
}

async function start() {
  log(`Connecting to ${url}...`);

  // 1. Establish SSE connection
  const options = {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'text/event-stream'
    }
  };

  const req = https.get(url, options, (res) => {
    log(`SSE Status: ${res.statusCode}`);
    
    let postUrl = '';
    
    res.on('data', (chunk) => {
      const lines = chunk.toString().split('\n');
      for (const line of lines) {
        if (line.startsWith('event: endpoint')) {
          // Next line should be data
        } else if (line.startsWith('data: ')) {
          const data = line.substring(6);
          if (data.startsWith('http')) {
            postUrl = data.trim();
            log(`Found POST endpoint: ${postUrl}`);
          } else {
            // Forward message from SSE to stdout
            process.stdout.write(data + '\n');
          }
        }
      }
    });

    // 2. Listen to stdin and forward to POST endpoint
    process.stdin.on('data', (chunk) => {
      if (!postUrl) {
        log('Waiting for POST endpoint...');
        return;
      }

      const postData = chunk.toString();
      const pUrl = new URL(postUrl);
      const postOptions = {
        hostname: pUrl.hostname,
        port: pUrl.port,
        path: pUrl.pathname + pUrl.search,
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        }
      };

      const postReq = https.request(postOptions, (postRes) => {
        // We don't necessarily need to do anything with the response
        // because the SSE stream will provide the actual result.
      });

      postReq.on('error', (e) => log(`POST Error: ${e.message}`));
      postReq.write(postData);
      postReq.end();
    });
  });

  req.on('error', (e) => {
    log(`SSE Error: ${e.message}`);
    process.exit(1);
  });
}

start();
