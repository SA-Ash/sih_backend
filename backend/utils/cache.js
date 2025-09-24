const { LRUCache } = require('lru-cache');
const crypto = require('crypto');

let cache;

const initializeCache = () => {
  cache = new LRUCache({
    max: 10000, // Maximum number of entries
    ttl: 1000 * 60 * 5, // 5 minutes TTL
  });
  console.log('Cache initialized');
};

const generateRequestHash = (requestData) => {
  const canonical = JSON.stringify({
    method: requestData.method,
    path: requestData.path,
    params: requestData.params || {},
    headers: requestData.headers || {},
    body: requestData.body || ''
  });
  
  return crypto.createHash('sha256').update(canonical).digest('hex');
};

const getCachedVerdict = (requestData) => {
  if (!cache) return null;
  
  const hash = generateRequestHash(requestData);
  return cache.get(hash);
};

const setCachedVerdict = (requestData, verdict, modelResult = null) => {
  if (!cache) return;
  
  const hash = generateRequestHash(requestData);
  cache.set(hash, {
    verdict,
    model_result: modelResult,
    cached_at: new Date().toISOString()
  });
};

module.exports = {
  initializeCache,
  getCachedVerdict,
  setCachedVerdict,
  generateRequestHash
};