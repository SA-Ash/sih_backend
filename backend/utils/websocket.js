const WebSocket = require('ws');

let wss = null;

const initializeWebSocket = (server) => {
  wss = new WebSocket.Server({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    console.log('WebSocket connection established');
    
    ws.on('close', () => {
      console.log('WebSocket connection closed');
    });

    // Send initial connection message
    ws.send(JSON.stringify({
      type: 'connection',
      message: 'Connected to WAF Backend',
      timestamp: new Date().toISOString()
    }));
  });

  console.log('WebSocket server initialized');
};

const broadcast = (data) => {
  if (!wss) return;

  const message = JSON.stringify({
    ...data,
    timestamp: new Date().toISOString()
  });

  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
};

const emitPredictionResult = (requestId, verdict, modelResult) => {
  broadcast({
    type: 'prediction_result',
    request_id: requestId,
    verdict,
    model_result: modelResult
  });
};

const emitModelSwitch = (version) => {
  broadcast({
    type: 'model_switched',
    version
  });
};

module.exports = {
  initializeWebSocket,
  broadcast,
  emitPredictionResult,
  emitModelSwitch
};