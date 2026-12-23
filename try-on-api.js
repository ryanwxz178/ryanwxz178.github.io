// Only the two online fitting rooms load this adapter. No credentials, dynamic hosts or redirects.
(() => {
  'use strict';
  const api = 'https://fashn-ai-fashn-vton-1-5.hf.space/gradio_api/';
  const filePath = /^\/tmp\/gradio\/[a-f0-9]{64}\/[\w-]{1,80}\.(?:webp|png|jpe?g)$/i;
  const fail = reason => { throw new Error(reason); };
  const problem = value => {
    if (/exceed|quota|rate limit|too many|daily limit/i.test(value)) fail('quota');
    if (/queue|overload|capacity|busy|unavailable/i.test(value)) fail('busy');
    if (/person|pose|detect/i.test(value)) fail('pose');
    fail('inference');
  };

  async function request(path, signal, options = {}) {
    const response = await fetch(api + path, {
      signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
      redirect: 'error', ...options
    });
    if (response.status === 429) fail('quota');
    if (response.status === 413) fail('size');
    if (response.status >= 500) fail('busy');
    if (!response.ok) fail('service');
    return response;
  }

  // Reject oversized responses even when no Content-Length is available.
  async function read(response, max) {
    const reader = response.body.getReader();
    let size = 0;
    const chunks = [];
    try {
      for (;;) {
        const {done, value} = await reader.read();
        if (done) break;
        if ((size += value.length) > max) fail('invalid');
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    return new Blob(chunks, {type: response.headers.get('content-type') || ''});
  }

  async function json(response) {
    const data = await (await read(response, 32768)).text();
    try { return JSON.parse(data); } catch { fail('invalid'); }
  }

  // One non-streaming image result. Heartbeats can arrive before the final SSE event.
  async function resultPath(response) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '', received = 0;
    try {
      for (;;) {
        const {done, value} = await reader.read();
        if (done) fail('interrupted');
        if ((received += value.length) > 256000) fail('invalid');
        buffer += decoder.decode(value, {stream:true});
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop();
        for (const event of events) {
          const name = /^event:\s*(\w+)/m.exec(event)?.[1];
          const line = /^data: *(.*)$/m.exec(event)?.[1];
          if (name === 'error') problem(line);
          if (name !== 'complete') continue;
          let data;
          try { data = JSON.parse(line); } catch { fail('invalid'); }
          const path = data?.[0]?.path;
          if (typeof path !== 'string' || !filePath.test(path)) fail('invalid');
          return path; // Never dereference a URL supplied by the remote app.
        }
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  // Submit one photo once. The short-lived file handles never leave this closure.
  // Every job starts from that same photo, including jobs for different categories.
  window.TryOnService = async ({person, garments, steps, guidance, seed, free}, signal, stage) => {
    if (!Array.isArray(garments) || !garments.length || garments.length > 4 ||
        garments.some(g => !['tops','bottoms','one-pieces'].includes(g.category) ||
          !['flat-lay','model'].includes(g.type)) ||
        ![20,30,50].includes(steps) || !Number.isFinite(guidance) || guidance < 1 || guidance > 3 ||
        !Number.isInteger(seed) || seed < 0 || seed > 2147483647 || typeof free !== 'boolean') fail('settings');
    const body = new FormData();
    const images = [person, ...garments.map(g => g.image)];
    for (const [i, image] of images.entries()) {
      const name = !i ? 'person' : garments.length === 1 ? 'garment' : 'garment-' + i;
      if (!(image instanceof Blob) || !['image/jpeg','image/webp'].includes(image.type) ||
          !image.size || image.size > 5000000) fail('size');
      body.append('files', image, name + (image.type === 'image/jpeg' ? '.jpg' : '.webp'));
    }
    stage('upload');
    const paths = await json(await request('upload', signal, {method:'POST', body}));
    if (!Array.isArray(paths) || paths.length !== images.length ||
        paths.some(path => typeof path !== 'string' || !filePath.test(path))) fail('invalid');
    const files = paths.map(path => ({path, meta:{_type:'gradio.FileData'}}));
    return async index => {
      if (!Number.isInteger(index) || index < 0 || index >= garments.length) fail('settings');
      const {category,type} = garments[index];
      return generate([files[0],files[index+1],category,type,steps,guidance,seed,free],signal,stage);
    };
  };

  async function generate(data,signal,stage) {
    stage('queue');
    const ticket = await json(await request('call/try_on', signal, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({data})
    }));
    if (ticket?.error) problem(ticket.error);
    const id = ticket?.event_id;
    if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id)) fail('invalid');
    stage('wait');
    const path = await resultPath(await request('call/try_on/' + id, signal));
    stage('receive');
    const response = await request('file=' + path, signal);
    if (!/^image\/(webp|png|jpeg)\b/i.test(response.headers.get('content-type'))) fail('invalid');
    return read(response, 8000000);
  }
})();
