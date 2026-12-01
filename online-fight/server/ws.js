// 依存なしの小さな WebSocket サーバー（RFC 6455。テキスト・バイナリ・ping/pong・close）
'use strict';
const crypto = require('crypto');
const { EventEmitter } = require('events');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

class WSConn extends EventEmitter {
  constructor(socket, maxMsg) {
    super();
    this.socket = socket;
    this.maxMsg = maxMsg || 65536;
    this.buf = Buffer.alloc(0);
    this.frags = null; this.fragOp = 0;
    this.open = true;
    this.lastSeen = Date.now();
    this.bytesIn = 0; this.bytesOut = 0;
    socket.setNoDelay(true);
    socket.on('data', (d) => this._onData(d));
    socket.on('close', () => this._closed());
    socket.on('error', () => this._closed());
  }
  _closed() { if (!this.open) return; this.open = false; this.emit('close'); }
  _onData(d) {
    this.lastSeen = Date.now();
    this.bytesIn += d.length;
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.open) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = b[0] & 0x80, op = b[0] & 0x0f, masked = b[1] & 0x80;
      let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; const hi = b.readUInt32BE(2); if (hi) return this.close(1009); len = b.readUInt32BE(6); off = 10; }
      if (len > this.maxMsg) return this.close(1009);
      if (!masked) return this.close(1002); // ブラウザからは必ずマスクされる
      if (b.length < off + 4 + len) return;
      const mask = b.subarray(off, off + 4);
      const payload = Buffer.allocUnsafe(len);
      for (let i = 0; i < len; i++) payload[i] = b[off + 4 + i] ^ mask[i & 3];
      this.buf = b.subarray(off + 4 + len);
      this._frame(fin, op, payload);
    }
  }
  _frame(fin, op, payload) {
    if (op === 0x8) { this._send(0x8, payload.subarray(0, 2)); this.socket.end(); return this._closed(); }
    if (op === 0x9) return this._send(0xA, payload);
    if (op === 0xA) return;
    if (op === 0x0) {
      if (!this.frags) return this.close(1002);
      this.frags.push(payload);
      if (this.frags.reduce((a, c) => a + c.length, 0) > this.maxMsg) return this.close(1009);
      if (fin) { const all = Buffer.concat(this.frags); const o = this.fragOp; this.frags = null; this._msg(o, all); }
      return;
    }
    if (op === 0x1 || op === 0x2) {
      if (!fin) { this.frags = [payload]; this.fragOp = op; return; }
      return this._msg(op, payload);
    }
    this.close(1002);
  }
  _msg(op, payload) {
    if (op === 0x1) this.emit('text', payload.toString('utf8'));
    else this.emit('binary', payload);
  }
  _send(op, data) {
    if (!this.open) return;
    const len = data.length;
    let head;
    if (len < 126) { head = Buffer.from([0x80 | op, len]); }
    else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeUInt32BE(0, 2); head.writeUInt32BE(len, 6); }
    this.bytesOut += head.length + len;
    try { this.socket.write(Buffer.concat([head, data])); } catch (e) { this._closed(); }
  }
  sendText(s) { this._send(0x1, Buffer.from(s, 'utf8')); }
  sendJSON(o) { this.sendText(JSON.stringify(o)); }
  sendBinary(b) { this._send(0x2, Buffer.isBuffer(b) ? b : Buffer.from(b)); }
  ping() { this._send(0x9, Buffer.alloc(0)); }
  close(code) {
    if (!this.open) return;
    const b = Buffer.alloc(2); b.writeUInt16BE(code || 1000, 0);
    this._send(0x8, b);
    try { this.socket.end(); } catch (e) {}
    this._closed();
  }
}

// http サーバーの 'upgrade' から呼ぶ。成功したら WSConn を返す
function accept(req, socket, maxMsg) {
  const key = req.headers['sec-websocket-key'];
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return null;
  }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  return new WSConn(socket, maxMsg);
}

module.exports = { accept, WSConn };
