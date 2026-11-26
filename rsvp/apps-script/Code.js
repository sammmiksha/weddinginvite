// Built by rsvp/server/build.ts from rsvp/server/gas/main.ts. Do not edit by hand; edit the source and rebuild.
"use strict";
var RSVP = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // rsvp/server/gas/main.ts
  var main_exports = {};
  __export(main_exports, {
    createInvitationLinks: () => createInvitationLinks,
    dailyCleanup: () => dailyCleanup,
    doGet: () => doGet,
    doPost: () => doPost,
    installDailyCleanup: () => installDailyCleanup,
    onOpen: () => onOpen,
    setUpSecrets: () => setUpSecrets
  });

  // node_modules/@noble/hashes/utils.js
  function isBytes(a) {
    return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
  }
  var atitle = (title) => title ? `"${title}" ` : "";
  function anumber(n, title = "") {
    if (typeof n !== "number")
      throw new TypeError(atitle(title) + "expected number, got " + typeof n);
    if (!Number.isSafeInteger(n) || n < 0)
      throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
    return n;
  }
  function abytes(value, length, title = "") {
    if (isBytes(value) && (length === void 0 || value.length === length))
      return value;
    if (length !== void 0)
      anumber(length, "length");
    const bytes = isBytes(value);
    const ofLen = length !== void 0 ? ` of length ${length}` : "";
    const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
    const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
    if (!bytes)
      throw new TypeError(message);
    throw new RangeError(message);
  }
  function ahash(h) {
    if (typeof h !== "function" || typeof h.create !== "function")
      throw new TypeError("expected hash wrapped by utils.createHasher");
    anumber(h.outputLen);
    anumber(h.blockLen);
    if (h.outputLen < 1 || h.blockLen < 1)
      throw new Error("hash blockLen / outputLen must be >= 1");
  }
  var aobject = (value, label) => {
    if (value === null || typeof value !== "object" || Array.isArray(value))
      throw new TypeError((label === "object" ? "" : `"${label}" `) + "expected object, got type=" + typeof value);
  };
  var aopts = (value, label) => {
    aobject(value, label);
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null)
      throw new TypeError(`"${label}" expected plain object`);
    if (Object.hasOwn(value, "__proto__"))
      throw new TypeError(`"${label}.__proto__" is not allowed`);
  };
  function aexists(instance, checkFinished = true) {
    if (instance.destroyed)
      throw new Error("hash was destroyed");
    if (checkFinished && instance.finished)
      throw new Error("digest() was already called");
  }
  function aoutput(out, instance) {
    abytes(out, void 0, "output");
    const min = instance.outputLen;
    if (!(out.length >= min)) {
      throw new RangeError('"output" expected length >= ' + min);
    }
  }
  function clean(...arrays) {
    for (let i = 0; i < arrays.length; i++) {
      arrays[i].fill(0);
    }
  }
  function createView(arr) {
    return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
  }
  function rotr(word, shift) {
    return word << 32 - shift | word >>> shift;
  }
  var hasHexBuiltin = /* @__PURE__ */ (() => (
    // @ts-ignore
    typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function"
  ))();
  var hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
  function bytesToHex(bytes) {
    abytes(bytes);
    if (hasHexBuiltin)
      return bytes.toHex();
    let hex = "";
    for (let i = 0; i < bytes.length; i++) {
      hex += hexes[bytes[i]];
    }
    return hex;
  }
  function asciiToBase16(ch) {
    return ch >= 48 && ch <= 57 ? ch - 48 : ch >= 65 && ch <= 70 ? ch - (65 - 10) : ch >= 97 && ch <= 102 ? ch - (97 - 10) : void 0;
  }
  function hexToBytes(hex) {
    if (typeof hex !== "string")
      throw new TypeError("hex string expected, got " + typeof hex);
    if (hasHexBuiltin) {
      try {
        return Uint8Array.fromHex(hex);
      } catch (error) {
        if (error instanceof SyntaxError)
          throw new RangeError(error.message);
        throw error;
      }
    }
    const hl = hex.length;
    const al = hl / 2;
    if (hl % 2)
      throw new RangeError("hex string expected, got unpadded hex of length " + hl);
    const array = new Uint8Array(al);
    for (let ai = 0, hi = 0; ai < al; ai++, hi += 2) {
      const n1 = asciiToBase16(hex.charCodeAt(hi));
      const n2 = asciiToBase16(hex.charCodeAt(hi + 1));
      if (n1 === void 0 || n2 === void 0) {
        const char = hex[hi] + hex[hi + 1];
        throw new RangeError('hex string expected, got non-hex character "' + char + '" at index ' + hi);
      }
      array[ai] = n1 * 16 + n2;
    }
    return array;
  }
  function checkOpts(defaults, opts, title = "opts") {
    aopts(defaults, "defaults");
    if (opts !== void 0)
      aopts(opts, title);
    const merged = Object.assign(/* @__PURE__ */ Object.create(null), defaults, opts);
    return merged;
  }
  function createHasher(hashCons, info = {}) {
    if (typeof hashCons !== "function")
      throw new TypeError('"hashCons" expected function, got type=' + typeof hashCons);
    info = checkOpts({}, info, "info");
    const hashC = (msg, opts) => hashCons(opts).update(msg).digest();
    const tmp = hashCons(void 0);
    hashC.outputLen = tmp.outputLen;
    hashC.blockLen = tmp.blockLen;
    hashC.canXOF = tmp.canXOF;
    hashC.create = (opts) => hashCons(opts);
    Object.assign(hashC, info);
    return Object.freeze(hashC);
  }
  var oidNist = (suffix) => ({
    // Current NIST hashAlgs suffixes used here fit in one DER subidentifier octet.
    // Larger suffix values would need base-128 OID encoding and a different length byte.
    oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
  });

  // node_modules/@noble/hashes/hmac.js
  var _HMAC = class {
    constructor(hash, key) {
      __publicField(this, "oHash");
      __publicField(this, "iHash");
      __publicField(this, "blockLen");
      __publicField(this, "outputLen");
      __publicField(this, "canXOF", false);
      __publicField(this, "finished", false);
      __publicField(this, "destroyed", false);
      ahash(hash);
      abytes(key, void 0, "key");
      this.iHash = hash.create();
      if (typeof this.iHash.update !== "function")
        throw new Error("expected Hash instance");
      this.blockLen = this.iHash.blockLen;
      this.outputLen = this.iHash.outputLen;
      const blockLen = this.blockLen;
      const pad = new Uint8Array(blockLen);
      pad.set(key.length > blockLen ? hash.create().update(key).digest() : key);
      for (let i = 0; i < pad.length; i++)
        pad[i] ^= 54;
      this.iHash.update(pad);
      this.oHash = hash.create();
      for (let i = 0; i < pad.length; i++)
        pad[i] ^= 54 ^ 92;
      this.oHash.update(pad);
      clean(pad);
    }
    update(buf) {
      aexists(this);
      this.iHash.update(buf);
      return this;
    }
    digestInto(out) {
      aexists(this);
      aoutput(out, this);
      this.finished = true;
      const buf = out.subarray(0, this.outputLen);
      this.iHash.digestInto(buf);
      this.oHash.update(buf);
      this.oHash.digestInto(buf);
      this.destroy();
    }
    digest() {
      const out = new Uint8Array(this.oHash.outputLen);
      this.digestInto(out);
      return out;
    }
    _cloneInto(to) {
      to || (to = Object.create(Object.getPrototypeOf(this), {}));
      const { oHash, iHash, finished, destroyed, blockLen, outputLen, canXOF } = this;
      to = to;
      to.finished = finished;
      to.destroyed = destroyed;
      to.blockLen = blockLen;
      to.outputLen = outputLen;
      to.canXOF = canXOF;
      to.oHash = oHash._cloneInto(to.oHash);
      to.iHash = iHash._cloneInto(to.iHash);
      return to;
    }
    clone() {
      return this._cloneInto();
    }
    destroy() {
      this.destroyed = true;
      this.oHash.destroy();
      this.iHash.destroy();
    }
  };
  var hmac = /* @__PURE__ */ (() => {
    const hmac_ = ((hash, key, message) => new _HMAC(hash, key).update(message).digest());
    hmac_.create = (hash, key) => new _HMAC(hash, key);
    return hmac_;
  })();

  // node_modules/@noble/hashes/_u64.js
  var fromNumH = (n) => n / 2 ** 32 | 0;
  var fromNumL = (n) => n >>> 0;
  function setU64FromNum(view, byteOffset, n, isLE2) {
    const h = fromNumH(n);
    const l = fromNumL(n);
    view.setUint32(byteOffset, isLE2 ? l : h, isLE2);
    view.setUint32(byteOffset + 4, isLE2 ? h : l, isLE2);
  }

  // node_modules/@noble/hashes/_md.js
  function Chi(a, b, c) {
    return a & b ^ ~a & c;
  }
  function Maj(a, b, c) {
    return a & b ^ a & c ^ b & c;
  }
  var HashMD = class {
    constructor(blockLen, outputLen, padOffset, isLE2) {
      __publicField(this, "blockLen");
      __publicField(this, "outputLen");
      __publicField(this, "canXOF", false);
      __publicField(this, "padOffset");
      __publicField(this, "isLE");
      // For partial updates less than block size
      __publicField(this, "buffer");
      __publicField(this, "view");
      __publicField(this, "finished", false);
      __publicField(this, "length", 0);
      __publicField(this, "pos", 0);
      __publicField(this, "destroyed", false);
      this.blockLen = blockLen;
      this.outputLen = outputLen;
      this.padOffset = padOffset;
      this.isLE = isLE2;
      this.buffer = new Uint8Array(blockLen);
      this.view = createView(this.buffer);
    }
    update(data) {
      aexists(this);
      abytes(data);
      const { view, buffer, blockLen } = this;
      const len = data.length;
      let processed = false;
      for (let pos = 0; pos < len; ) {
        const take = Math.min(blockLen - this.pos, len - pos);
        if (take === blockLen) {
          const dataView = createView(data);
          for (; blockLen <= len - pos; pos += blockLen)
            this.process(dataView, pos);
          processed = true;
          continue;
        }
        buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
        this.pos += take;
        pos += take;
        if (this.pos === blockLen) {
          this.process(view, 0);
          this.pos = 0;
          processed = true;
        }
      }
      this.length += data.length;
      if (processed)
        this.roundClean();
      return this;
    }
    digestInto(out) {
      aexists(this);
      aoutput(out, this);
      this.finished = true;
      const { buffer, view, blockLen, isLE: isLE2 } = this;
      let { pos } = this;
      buffer[pos++] = 128;
      buffer.fill(0, pos);
      if (this.padOffset > blockLen - pos) {
        this.process(view, 0);
        buffer.fill(0);
      }
      setU64FromNum(view, blockLen - 8, this.length * 8, isLE2);
      this.process(view, 0);
      this.roundClean();
      const oview = out === buffer ? view : createView(out);
      const len = this.outputLen;
      const outLen = len / 4;
      const state = this.get();
      if (len % 4 || outLen > state.length)
        throw new Error("invalid outputLen");
      for (let i = 0; i < outLen; i++)
        oview.setUint32(4 * i, state[i], isLE2);
    }
    digest() {
      const { buffer, outputLen } = this;
      this.digestInto(buffer);
      const res = buffer.slice(0, outputLen);
      this.destroy();
      return res;
    }
    _cloneIntoMeta(to) {
      const { buffer, length, finished, destroyed, pos } = this;
      to.destroyed = destroyed;
      to.finished = finished;
      to.length = length;
      to.pos = pos;
      if (pos)
        to.buffer.set(buffer);
      return to;
    }
    clone() {
      return this._cloneInto();
    }
  };
  var SHA256_IV = /* @__PURE__ */ Uint32Array.from([
    1779033703,
    3144134277,
    1013904242,
    2773480762,
    1359893119,
    2600822924,
    528734635,
    1541459225
  ]);

  // node_modules/@noble/hashes/sha2.js
  var SHA256_K = /* @__PURE__ */ Uint32Array.from([
    1116352408,
    1899447441,
    3049323471,
    3921009573,
    961987163,
    1508970993,
    2453635748,
    2870763221,
    3624381080,
    310598401,
    607225278,
    1426881987,
    1925078388,
    2162078206,
    2614888103,
    3248222580,
    3835390401,
    4022224774,
    264347078,
    604807628,
    770255983,
    1249150122,
    1555081692,
    1996064986,
    2554220882,
    2821834349,
    2952996808,
    3210313671,
    3336571891,
    3584528711,
    113926993,
    338241895,
    666307205,
    773529912,
    1294757372,
    1396182291,
    1695183700,
    1986661051,
    2177026350,
    2456956037,
    2730485921,
    2820302411,
    3259730800,
    3345764771,
    3516065817,
    3600352804,
    4094571909,
    275423344,
    430227734,
    506948616,
    659060556,
    883997877,
    958139571,
    1322822218,
    1537002063,
    1747873779,
    1955562222,
    2024104815,
    2227730452,
    2361852424,
    2428436474,
    2756734187,
    3204031479,
    3329325298
  ]);
  var SHA256_W = /* @__PURE__ */ new Uint32Array(64);
  var SHA2_32B = class extends HashMD {
    constructor(outputLen, IV) {
      super(64, outputLen, 8, false);
      // We cannot use array here since array allows indexing by variable
      // which means optimizer/compiler cannot use registers.
      // Numeric initializers matter: starting the fields as `undefined` changes
      // V8's field representation and makes sha256 3x slower (measured).
      __publicField(this, "A", 0);
      __publicField(this, "B", 0);
      __publicField(this, "C", 0);
      __publicField(this, "D", 0);
      __publicField(this, "E", 0);
      __publicField(this, "F", 0);
      __publicField(this, "G", 0);
      __publicField(this, "H", 0);
      this.A = IV[0] | 0;
      this.B = IV[1] | 0;
      this.C = IV[2] | 0;
      this.D = IV[3] | 0;
      this.E = IV[4] | 0;
      this.F = IV[5] | 0;
      this.G = IV[6] | 0;
      this.H = IV[7] | 0;
    }
    get() {
      const { A, B, C, D, E, F, G, H } = this;
      return [A, B, C, D, E, F, G, H];
    }
    // prettier-ignore
    set(A, B, C, D, E, F, G, H) {
      this.A = A | 0;
      this.B = B | 0;
      this.C = C | 0;
      this.D = D | 0;
      this.E = E | 0;
      this.F = F | 0;
      this.G = G | 0;
      this.H = H | 0;
    }
    _cloneInto(to) {
      (to || (to = new this.constructor())).set(...this.get());
      return this._cloneIntoMeta(to);
    }
    process(view, offset) {
      for (let i = 0; i < 16; i++, offset += 4)
        SHA256_W[i] = view.getUint32(offset, false);
      for (let i = 16; i < 64; i++) {
        const W15 = SHA256_W[i - 15];
        const W2 = SHA256_W[i - 2];
        const s0 = rotr(W15, 7) ^ rotr(W15, 18) ^ W15 >>> 3;
        const s1 = rotr(W2, 17) ^ rotr(W2, 19) ^ W2 >>> 10;
        SHA256_W[i] = s1 + SHA256_W[i - 7] + s0 + SHA256_W[i - 16] | 0;
      }
      let { A, B, C, D, E, F, G, H } = this;
      for (let i = 0; i < 64; i++) {
        const sigma1 = rotr(E, 6) ^ rotr(E, 11) ^ rotr(E, 25);
        const T1 = H + sigma1 + Chi(E, F, G) + SHA256_K[i] + SHA256_W[i] | 0;
        const sigma0 = rotr(A, 2) ^ rotr(A, 13) ^ rotr(A, 22);
        const T2 = sigma0 + Maj(A, B, C) | 0;
        H = G;
        G = F;
        F = E;
        E = D + T1 | 0;
        D = C;
        C = B;
        B = A;
        A = T1 + T2 | 0;
      }
      A = A + this.A | 0;
      B = B + this.B | 0;
      C = C + this.C | 0;
      D = D + this.D | 0;
      E = E + this.E | 0;
      F = F + this.F | 0;
      G = G + this.G | 0;
      H = H + this.H | 0;
      this.set(A, B, C, D, E, F, G, H);
    }
    roundClean() {
      clean(SHA256_W);
    }
    destroy() {
      this.destroyed = true;
      this.set(0, 0, 0, 0, 0, 0, 0, 0);
      clean(this.buffer);
    }
  };
  var _SHA256 = class extends SHA2_32B {
    constructor() {
      super(32, SHA256_IV);
    }
  };
  var sha256 = /* @__PURE__ */ createHasher(
    () => new _SHA256(),
    /* @__PURE__ */ oidNist(1)
  );

  // node_modules/@noble/ciphers/utils.js
  /*! noble-ciphers - MIT License (c) 2023 Paul Miller (paulmillr.com) */
  function isBytes2(a) {
    return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
  }
  var atitle2 = (title) => title ? `"${title}" ` : "";
  function abool(value, title = "") {
    if (typeof value !== "boolean")
      throw new TypeError(atitle2(title) + "expected boolean, got type=" + typeof value);
    return value;
  }
  function anumber2(n, title = "") {
    if (typeof n !== "number")
      throw new TypeError(atitle2(title) + "expected number, got " + typeof n);
    if (!Number.isSafeInteger(n) || n < 0)
      throw new RangeError(atitle2(title) + "expected integer >= 0, got " + n);
    return n;
  }
  function abytes2(value, length, title = "") {
    if (isBytes2(value) && (length === void 0 || value.length === length))
      return value;
    if (length !== void 0)
      anumber2(length, "length");
    const bytes = isBytes2(value);
    const ofLen = length !== void 0 ? ` of length ${length}` : "";
    const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
    const message = atitle2(title) + "expected Uint8Array" + ofLen + ", got " + got;
    if (!bytes)
      throw new TypeError(message);
    throw new RangeError(message);
  }
  function aexists2(instance, checkFinished = true) {
    if (instance.destroyed)
      throw new Error("hash was destroyed");
    if (checkFinished && instance.finished)
      throw new Error("digest() was already called");
  }
  function aoutput2(out, instance) {
    abytes2(out, void 0, "output");
    const min = instance.outputLen;
    if (!(out.length >= min)) {
      throw new RangeError('"output" expected length >= ' + min);
    }
  }
  function aoutput32(out, instance) {
    aoutput2(out, instance);
    if (!isAligned32(out))
      throw new Error("invalid output, must be aligned");
  }
  function u8(arr) {
    return new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  }
  function u32(arr) {
    return new Uint32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4));
  }
  function clean2(...arrays) {
    for (let i = 0; i < arrays.length; i++) {
      arrays[i].fill(0);
    }
  }
  function createView2(arr) {
    return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
  }
  var isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
  function byteSwap(word) {
    return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
  }
  var swap8IfBE = isLE ? (n) => n : (n) => byteSwap(n) >>> 0;
  function byteSwap32(arr) {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = byteSwap(arr[i]);
    }
    return arr;
  }
  var swap32IfBE = isLE ? (u) => u : byteSwap32;
  function equalBytes(a, b) {
    a = abytes2(a);
    b = abytes2(b);
    if (a.length !== b.length)
      return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++)
      diff |= a[i] ^ b[i];
    return diff === 0;
  }
  function wrapMacConstructor(keyLen, macCons, fromMsg) {
    const mac = macCons;
    const getArgs = fromMsg || (() => []);
    const macC = (msg, key) => mac(key, ...getArgs(msg)).update(msg).digest();
    const tmp = mac(new Uint8Array(keyLen), ...getArgs(new Uint8Array(0)));
    macC.outputLen = tmp.outputLen;
    macC.blockLen = tmp.blockLen;
    macC.create = (key, ...args) => mac(key, ...args);
    return macC;
  }
  var wrapCipher = /* @__NO_SIDE_EFFECTS__ */ (params, constructor) => {
    function wrappedCipher(key, ...args) {
      abytes2(key, void 0, "key");
      if (params.nonceLength !== void 0) {
        const nonce = args[0];
        abytes2(nonce, params.varSizeNonce ? void 0 : params.nonceLength, "nonce");
      }
      const tagl = params.tagLength;
      const aadStart = params.nonceLength !== void 0 ? 1 : 0;
      if (!params.withAAD) {
        for (let i = aadStart; i < args.length; i++)
          if (isBytes2(args[i]))
            throw new Error("AAD not supported");
      }
      if (params.withAAD && args[aadStart] !== void 0)
        abytes2(args[aadStart], void 0, "AAD");
      const cipher = constructor(key, ...args);
      const checkOutput = (fnLength, output) => {
        if (output !== void 0) {
          if (fnLength !== 2)
            throw new Error("cipher output not supported");
          abytes2(output, void 0, "output");
        }
      };
      let called = false;
      const wrCipher = {
        encrypt(data, output) {
          if (called)
            throw new Error("cannot encrypt() twice with same key + nonce");
          called = true;
          abytes2(data, void 0, "data");
          checkOutput(cipher.encrypt.length, output);
          return cipher.encrypt(data, output);
        },
        decrypt(data, output) {
          abytes2(data, void 0, "data");
          if (tagl && data.length < tagl)
            throw new Error('"ciphertext" expected length >= tagLength=' + tagl);
          checkOutput(cipher.decrypt.length, output);
          return cipher.decrypt(data, output);
        }
      };
      return wrCipher;
    }
    Object.assign(wrappedCipher, params);
    return wrappedCipher;
  };
  function getOutput(expectedLength, out, onlyAligned = true) {
    if (out === void 0)
      return new Uint8Array(expectedLength);
    abytes2(out, expectedLength, "output");
    if (onlyAligned && !isAligned32(out))
      throw new Error("invalid output, must be aligned");
    return out;
  }
  function u64Lengths(dataLength, aadLength, isLE2) {
    anumber2(dataLength);
    anumber2(aadLength);
    abool(isLE2);
    const num2 = new Uint8Array(16);
    const view = createView2(num2);
    view.setBigUint64(0, BigInt(aadLength), isLE2);
    view.setBigUint64(8, BigInt(dataLength), isLE2);
    return num2;
  }
  function isAligned32(bytes) {
    return bytes.byteOffset % 4 === 0;
  }
  function copyBytes(bytes) {
    return Uint8Array.from(abytes2(bytes));
  }

  // node_modules/@noble/ciphers/_polyval.js
  var BLOCK_SIZE = 16;
  var ZEROS16 = /* @__PURE__ */ new Uint8Array(16);
  var ZEROS32 = /* @__PURE__ */ u32(ZEROS16);
  var POLY = 225;
  var mul2 = (s0, s1, s2, s3) => {
    const hiBit = s3 & 1;
    return {
      s3: s2 << 31 | s3 >>> 1,
      s2: s1 << 31 | s2 >>> 1,
      s1: s0 << 31 | s1 >>> 1,
      // NIST SP 800-38D §6.3 applies `V >> 1` and XORs R on carry. In this
      // 4x32-bit split, R = 0xe1 || 0^120 lives in the top byte of s0.
      s0: s0 >>> 1 ^ POLY << 24 & -(hiBit & 1)
      // reduce % poly
    };
  };
  var swapLE = (n) => (n >>> 0 & 255) << 24 | (n >>> 8 & 255) << 16 | (n >>> 16 & 255) << 8 | n >>> 24 & 255 | 0;
  var estimateWindow = (bytes) => {
    if (bytes > 64 * 1024)
      return 8;
    if (bytes > 1024)
      return 4;
    return 2;
  };
  var GHASH = class {
    // We select bits per window adaptively based on expectedLength
    constructor(key, expectedLength) {
      __publicField(this, "blockLen", BLOCK_SIZE);
      __publicField(this, "outputLen", BLOCK_SIZE);
      __publicField(this, "s0", 0);
      __publicField(this, "s1", 0);
      __publicField(this, "s2", 0);
      __publicField(this, "s3", 0);
      __publicField(this, "finished", false);
      __publicField(this, "destroyed", false);
      __publicField(this, "t");
      __publicField(this, "W");
      __publicField(this, "windowSize");
      abytes2(key, 16, "key");
      key = copyBytes(key);
      const kView = createView2(key);
      let k0 = kView.getUint32(0, false);
      let k1 = kView.getUint32(4, false);
      let k2 = kView.getUint32(8, false);
      let k3 = kView.getUint32(12, false);
      const doubles = [];
      for (let i = 0; i < 128; i++) {
        doubles.push({ s0: swapLE(k0), s1: swapLE(k1), s2: swapLE(k2), s3: swapLE(k3) });
        ({ s0: k0, s1: k1, s2: k2, s3: k3 } = mul2(k0, k1, k2, k3));
      }
      const W = estimateWindow(expectedLength || 1024);
      if (![1, 2, 4, 8].includes(W))
        throw new Error("ghash: invalid window size, expected 2, 4 or 8");
      this.W = W;
      const bits = 128;
      const windows = bits / W;
      const windowSize = this.windowSize = 2 ** W;
      const items = [];
      for (let w = 0; w < windows; w++) {
        for (let byte = 0; byte < windowSize; byte++) {
          let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
          for (let j = 0; j < W; j++) {
            const bit = byte >>> W - j - 1 & 1;
            if (!bit)
              continue;
            const { s0: d0, s1: d1, s2: d2, s3: d3 } = doubles[W * w + j];
            s0 ^= d0, s1 ^= d1, s2 ^= d2, s3 ^= d3;
          }
          items.push({ s0, s1, s2, s3 });
        }
      }
      this.t = items;
    }
    _updateBlock(s0, s1, s2, s3) {
      s0 ^= this.s0, s1 ^= this.s1, s2 ^= this.s2, s3 ^= this.s3;
      const { W, t, windowSize } = this;
      let o0 = 0, o1 = 0, o2 = 0, o3 = 0;
      const mask2 = (1 << W) - 1;
      let w = 0;
      for (const num2 of [s0, s1, s2, s3]) {
        for (let bytePos = 0; bytePos < 4; bytePos++) {
          const byte = num2 >>> 8 * bytePos & 255;
          for (let bitPos = 8 / W - 1; bitPos >= 0; bitPos--) {
            const bit = byte >>> W * bitPos & mask2;
            const { s0: e0, s1: e1, s2: e2, s3: e3 } = t[w * windowSize + bit];
            o0 ^= e0, o1 ^= e1, o2 ^= e2, o3 ^= e3;
            w += 1;
          }
        }
      }
      this.s0 = o0;
      this.s1 = o1;
      this.s2 = o2;
      this.s3 = o3;
    }
    update(data) {
      aexists2(this);
      abytes2(data);
      data = copyBytes(data);
      const b32 = u32(data);
      const blocks = Math.floor(data.length / BLOCK_SIZE);
      const left = data.length % BLOCK_SIZE;
      for (let i = 0; i < blocks; i++) {
        this._updateBlock(swap8IfBE(b32[i * 4 + 0]), swap8IfBE(b32[i * 4 + 1]), swap8IfBE(b32[i * 4 + 2]), swap8IfBE(b32[i * 4 + 3]));
      }
      if (left) {
        ZEROS16.set(data.subarray(blocks * BLOCK_SIZE));
        this._updateBlock(swap8IfBE(ZEROS32[0]), swap8IfBE(ZEROS32[1]), swap8IfBE(ZEROS32[2]), swap8IfBE(ZEROS32[3]));
        clean2(ZEROS32);
      }
      return this;
    }
    destroy() {
      this.destroyed = true;
      const { t } = this;
      for (const elm of t) {
        elm.s0 = 0, elm.s1 = 0, elm.s2 = 0, elm.s3 = 0;
      }
    }
    digestInto(out) {
      aexists2(this);
      aoutput32(out, this);
      this.finished = true;
      const { s0, s1, s2, s3 } = this;
      const o32 = u32(out);
      o32[0] = s0;
      o32[1] = s1;
      o32[2] = s2;
      o32[3] = s3;
      if (!isLE)
        swap32IfBE(o32.subarray(0, BLOCK_SIZE / 4));
    }
    digest() {
      const res = new Uint8Array(BLOCK_SIZE);
      this.digestInto(res);
      this.destroy();
      return res;
    }
  };
  var ghash = /* @__PURE__ */ wrapMacConstructor(16, (key, expectedLength) => new GHASH(key, expectedLength), (msg) => [msg.length]);

  // node_modules/@noble/ciphers/aes.js
  var BLOCK_SIZE2 = 16;
  var BLOCK_SIZE32 = 4;
  var EMPTY_BLOCK = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE2);
  var POLY2 = 283;
  function validateKeyLength(key) {
    if (![16, 24, 32].includes(key.length))
      throw new Error('"aes key" expected Uint8Array of length 16/24/32, got length=' + key.length);
  }
  function mul22(n) {
    return n << 1 ^ POLY2 & -(n >> 7);
  }
  function mul(a, b) {
    let res = 0;
    for (; b > 0; b >>= 1) {
      res ^= a & -(b & 1);
      a = mul22(a);
    }
    return res;
  }
  var sbox = /* @__PURE__ */ (() => {
    const t = new Uint8Array(256);
    for (let i = 0, x = 1; i < 256; i++, x ^= mul22(x))
      t[i] = x;
    const box = new Uint8Array(256);
    box[0] = 99;
    for (let i = 0; i < 255; i++) {
      let x = t[255 - i];
      x |= x << 8;
      box[t[i]] = (x ^ x >> 4 ^ x >> 5 ^ x >> 6 ^ x >> 7 ^ 99) & 255;
    }
    clean2(t);
    return box;
  })();
  var rotr32_8 = (n) => n << 24 | n >>> 8;
  var rotl32_8 = (n) => n << 8 | n >>> 24;
  function genTtable(sbox2, fn) {
    if (sbox2.length !== 256)
      throw new Error("wrong sbox length");
    const T0 = new Uint32Array(256).map((_, j) => fn(sbox2[j]));
    const T1 = T0.map(rotl32_8);
    const T2 = T1.map(rotl32_8);
    const T3 = T2.map(rotl32_8);
    const T01 = new Uint32Array(256 * 256);
    const T23 = new Uint32Array(256 * 256);
    const sbox22 = new Uint16Array(256 * 256);
    for (let i = 0; i < 256; i++) {
      for (let j = 0; j < 256; j++) {
        const idx = i * 256 + j;
        T01[idx] = T0[i] ^ T1[j];
        T23[idx] = T2[i] ^ T3[j];
        sbox22[idx] = sbox2[i] << 8 | sbox2[j];
      }
    }
    return { sbox: sbox2, sbox2: sbox22, T0, T1, T2, T3, T01, T23 };
  }
  var tableEncoding = /* @__PURE__ */ genTtable(sbox, (s) => mul(s, 3) << 24 | s << 16 | s << 8 | mul(s, 2));
  var xPowers = /* @__PURE__ */ (() => {
    const p = new Uint8Array(16);
    for (let i = 0, x = 1; i < 16; i++, x = mul22(x))
      p[i] = x;
    return p;
  })();
  function expandKeyLE(key) {
    abytes2(key);
    const len = key.length;
    validateKeyLength(key);
    const { sbox2 } = tableEncoding;
    const toClean = [];
    if (!isLE || !isAligned32(key))
      toClean.push(key = copyBytes(key));
    const k32 = swap32IfBE(u32(key));
    const Nk = k32.length;
    const subByte = (n) => applySbox(sbox2, n, n, n, n);
    const xk = new Uint32Array(len + 28);
    xk.set(k32);
    for (let i = Nk; i < xk.length; i++) {
      let t = xk[i - 1];
      if (i % Nk === 0)
        t = subByte(rotr32_8(t)) ^ xPowers[i / Nk - 1];
      else if (Nk > 6 && i % Nk === 4)
        t = subByte(t);
      xk[i] = xk[i - Nk] ^ t;
    }
    clean2(...toClean);
    return xk;
  }
  function apply0123(T01, T23, s0, s1, s2, s3) {
    return T01[s0 << 8 & 65280 | s1 >>> 8 & 255] ^ T23[s2 >>> 8 & 65280 | s3 >>> 24 & 255];
  }
  function applySbox(sbox2, s0, s1, s2, s3) {
    return sbox2[s0 & 255 | s1 & 65280] | sbox2[s2 >>> 16 & 255 | s3 >>> 16 & 65280] << 16;
  }
  function encrypt(xk, s0, s1, s2, s3) {
    const { sbox2, T01, T23 } = tableEncoding;
    let k = 0;
    s0 ^= xk[k++], s1 ^= xk[k++], s2 ^= xk[k++], s3 ^= xk[k++];
    const rounds = xk.length / 4 - 2;
    for (let i = 0; i < rounds; i++) {
      const t02 = xk[k++] ^ apply0123(T01, T23, s0, s1, s2, s3);
      const t12 = xk[k++] ^ apply0123(T01, T23, s1, s2, s3, s0);
      const t22 = xk[k++] ^ apply0123(T01, T23, s2, s3, s0, s1);
      const t32 = xk[k++] ^ apply0123(T01, T23, s3, s0, s1, s2);
      s0 = t02, s1 = t12, s2 = t22, s3 = t32;
    }
    const t0 = xk[k++] ^ applySbox(sbox2, s0, s1, s2, s3);
    const t1 = xk[k++] ^ applySbox(sbox2, s1, s2, s3, s0);
    const t2 = xk[k++] ^ applySbox(sbox2, s2, s3, s0, s1);
    const t3 = xk[k++] ^ applySbox(sbox2, s3, s0, s1, s2);
    return { s0: t0, s1: t1, s2: t2, s3: t3 };
  }
  function ctr32(xk, isLE2, nonce, src, dst) {
    abytes2(nonce, BLOCK_SIZE2, "nonce");
    abytes2(src);
    dst = getOutput(src.length, dst);
    const ctr = nonce;
    const c32 = u32(ctr);
    const view = createView2(ctr);
    const src32 = u32(src);
    const dst32 = u32(dst);
    const ctrPos = isLE2 ? 0 : 12;
    const srcLen = src.length;
    let ctrNum = view.getUint32(ctrPos, isLE2);
    for (let i = 0; i + 4 <= src32.length; i += 4) {
      const { s0, s1, s2, s3 } = encrypt(xk, swap8IfBE(c32[0]), swap8IfBE(c32[1]), swap8IfBE(c32[2]), swap8IfBE(c32[3]));
      dst32[i + 0] = src32[i + 0] ^ swap8IfBE(s0);
      dst32[i + 1] = src32[i + 1] ^ swap8IfBE(s1);
      dst32[i + 2] = src32[i + 2] ^ swap8IfBE(s2);
      dst32[i + 3] = src32[i + 3] ^ swap8IfBE(s3);
      ctrNum = ctrNum + 1 >>> 0;
      view.setUint32(ctrPos, ctrNum, isLE2);
    }
    const start = BLOCK_SIZE2 * Math.floor(src32.length / BLOCK_SIZE32);
    if (start < srcLen) {
      const { s0, s1, s2, s3 } = encrypt(xk, swap8IfBE(c32[0]), swap8IfBE(c32[1]), swap8IfBE(c32[2]), swap8IfBE(c32[3]));
      const b32 = new Uint32Array([s0, s1, s2, s3]);
      swap32IfBE(b32);
      const buf = u8(b32);
      for (let i = start, pos = 0; i < srcLen; i++, pos++)
        dst[i] = src[i] ^ buf[pos];
      clean2(b32);
    }
    return dst;
  }
  function computeTag(fn, isLE2, key, data, AAD) {
    const aadLength = AAD ? AAD.length : 0;
    const h = fn.create(key, data.length + aadLength);
    if (AAD)
      h.update(AAD);
    const num2 = u64Lengths(8 * data.length, 8 * aadLength, isLE2);
    h.update(data);
    h.update(num2);
    const res = h.digest();
    clean2(num2);
    return res;
  }
  var gcm = /* @__PURE__ */ wrapCipher({ blockSize: 16, nonceLength: 12, tagLength: 16, withAAD: true, varSizeNonce: true }, function aesgcm(key, nonce, AAD) {
    if (nonce.length < 8)
      throw new Error("aes/gcm: invalid nonce length");
    const tagLength = 16;
    function _computeTag(authKey, tagMask, data) {
      const tag = computeTag(ghash, false, authKey, data, AAD);
      for (let i = 0; i < tagMask.length; i++)
        tag[i] ^= tagMask[i];
      return tag;
    }
    function deriveKeys() {
      const xk = expandKeyLE(key);
      const authKey = EMPTY_BLOCK.slice();
      const counter2 = EMPTY_BLOCK.slice();
      ctr32(xk, false, counter2, counter2, authKey);
      if (nonce.length === 12) {
        counter2.set(nonce);
      } else {
        const nonceLen = EMPTY_BLOCK.slice();
        const view = createView2(nonceLen);
        view.setBigUint64(8, BigInt(nonce.length * 8), false);
        const g = ghash.create(authKey).update(nonce).update(nonceLen);
        g.digestInto(counter2);
        g.destroy();
      }
      const tagMask = ctr32(xk, false, counter2, EMPTY_BLOCK);
      return { xk, authKey, counter: counter2, tagMask };
    }
    return {
      encrypt(plaintext) {
        const { xk, authKey, counter: counter2, tagMask } = deriveKeys();
        const out = new Uint8Array(plaintext.length + tagLength);
        const toClean = [xk, authKey, counter2, tagMask];
        if (!isAligned32(plaintext))
          toClean.push(plaintext = copyBytes(plaintext));
        ctr32(xk, false, counter2, plaintext, out.subarray(0, plaintext.length));
        const tag = _computeTag(authKey, tagMask, out.subarray(0, out.length - tagLength));
        toClean.push(tag);
        out.set(tag, plaintext.length);
        clean2(...toClean);
        return out;
      },
      decrypt(ciphertext) {
        const { xk, authKey, counter: counter2, tagMask } = deriveKeys();
        const toClean = [xk, authKey, tagMask, counter2];
        if (!isAligned32(ciphertext))
          toClean.push(ciphertext = copyBytes(ciphertext));
        const data = ciphertext.subarray(0, -tagLength);
        const passedTag = ciphertext.subarray(-tagLength);
        const tag = _computeTag(authKey, tagMask, data);
        toClean.push(tag);
        if (!equalBytes(tag, passedTag)) {
          clean2(...toClean);
          throw new Error("aes-gcm: invalid tag");
        }
        const out = ctr32(xk, false, counter2, data);
        clean2(...toClean);
        return out;
      }
    };
  });

  // rsvp/server/src/crypto.ts
  function utf8ToBytes(text) {
    const binary = unescape(encodeURIComponent(text));
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  }
  function bytesToUtf8(bytes) {
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    return decodeURIComponent(escape(binary));
  }
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  function toBase64Url(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const n = bytes[i] << 16 | (bytes[i + 1] ?? 0) << 8 | (bytes[i + 2] ?? 0);
      out += B64[n >> 18 & 63] + B64[n >> 12 & 63];
      if (i + 1 < bytes.length) out += B64[n >> 6 & 63];
      if (i + 2 < bytes.length) out += B64[n & 63];
    }
    return out;
  }
  function fromBase64Url(text) {
    if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) throw new Error("bad base64url");
    const out = new Uint8Array(Math.floor(text.length * 3 / 4));
    let bits = 0;
    let acc = 0;
    let j = 0;
    for (const ch of text) {
      acc = acc << 6 | B64.indexOf(ch);
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        out[j++] = acc >> bits & 255;
      }
    }
    return out;
  }
  var hmacHex = (key, message) => bytesToHex(hmac(sha256, key, utf8ToBytes(message)));
  var subKey = (secret, purpose) => hmac(sha256, secret, utf8ToBytes(`rsvp-key:${purpose}`));
  function constantTimeEqual(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }
  function otpCode(random) {
    for (; ; ) {
      const b = random.bytes(4);
      const n = (b[0] << 24 | b[1] << 16 | b[2] << 8 | b[3]) >>> 0;
      if (n < 4294e6) return String(n % 1e6).padStart(6, "0");
    }
  }
  var randomToken = (random, bytes = 32) => toBase64Url(random.bytes(bytes));
  function sealField(key, random, plaintext, invitationId, field) {
    const nonce = random.bytes(12);
    const aad = utf8ToBytes(`${invitationId}|${field}`);
    const ct = gcm(key, nonce, aad).encrypt(utf8ToBytes(plaintext));
    return `v1.${toBase64Url(nonce)}.${toBase64Url(ct)}`;
  }
  function openField(key, sealed, invitationId, field) {
    const [version, nonce, ct] = sealed.split(".");
    if (version !== "v1" || !nonce || !ct) throw new Error("bad sealed field");
    const aad = utf8ToBytes(`${invitationId}|${field}`);
    return bytesToUtf8(gcm(key, fromBase64Url(nonce), aad).decrypt(fromBase64Url(ct)));
  }
  function parseFieldKey(hex) {
    if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error("FIELD_ENCRYPTION_KEY must be 64 hex characters");
    return hexToBytes(hex.toLowerCase());
  }

  // rsvp/server/src/ports.ts
  var SmsError = class extends Error {
    constructor(reason) {
      super(`sms ${reason}`);
      __publicField(this, "reason");
      this.reason = reason;
      this.name = "SmsError";
    }
  };

  // src/rsvp-schema.ts
  var MEALS = ["Veg", "Jain", "No onion-garlic"];
  var TRAVEL_MODES = ["Flight", "Train", "Car", "Bus"];
  var RSVP_FIELDS = [
    { name: "guests", label: "Number of guests", type: "count", sensitive: false, required: true },
    { name: "meal", label: "Meal choice", type: "choice", sensitive: false, required: true, options: MEALS },
    { name: "people", label: "Who's coming with you", type: "people", sensitive: false, maxLength: 60 },
    { name: "travelMode", label: "Travelling by", type: "choice", sensitive: false, options: TRAVEL_MODES },
    { name: "travelFrom", label: "Travelling from", type: "text", sensitive: false, maxLength: 60, placeholder: "City" },
    { name: "arrivalDate", label: "Arriving on", type: "date", sensitive: false },
    { name: "arrivalTime", label: "Arrival time", type: "time", sensitive: false },
    { name: "departureDate", label: "Leaving on", type: "date", sensitive: false },
    { name: "departureTime", label: "Departure time", type: "time", sensitive: false },
    {
      name: "ticket",
      label: "Flight / train number or PNR",
      type: "text",
      sensitive: true,
      maxLength: 20,
      when: { field: "travelMode", in: ["Flight", "Train"] }
    },
    { name: "pickup", label: "Need a pickup from the airport or station?", type: "yesno", sensitive: false, when: { field: "travelMode", in: ["Flight", "Train", "Bus"] } }
  ];
  var DATE_RANGE = { min: "2027-02-08", max: "2027-02-22" };
  function mask(value) {
    if (!value) return "";
    return value.length <= 4 ? "\u2022\u2022\u2022\u2022" : `${"\u2022".repeat(Math.min(8, value.length - 2))}${value.slice(-2)}`;
  }

  // rsvp/server/src/sms.ts
  var otpText = (code) => `Your RSVP verification code is ${code}. Valid for 5 minutes. Do not share it with anyone.`;
  var CONFIRM_TEXT = "Your RSVP has been received. Thank you.";
  var MSG91_URL = "https://api.msg91.com/api/v2/sendsms";
  var TIMEOUT_MS = 1e4;
  var Msg91Sender = class {
    constructor(config, http2) {
      __publicField(this, "kind", "msg91");
      __publicField(this, "config");
      __publicField(this, "http");
      if (!config.authKey || !/^[A-Z]{6}$/.test(config.senderId) || !config.otpTemplateId) throw new SmsError("config");
      this.config = config;
      this.http = http2;
    }
    send(to, text, kind) {
      const template = kind === "otp" ? this.config.otpTemplateId : this.config.confirmTemplateId;
      if (!template) throw new SmsError("config");
      const body = JSON.stringify({
        sender: this.config.senderId,
        route: "4",
        country: "91",
        DLT_TE_ID: template,
        sms: [{ message: text, to: [to] }]
      });
      let res;
      try {
        res = this.http.post(MSG91_URL, { authkey: this.config.authKey, "content-type": "application/json" }, body, TIMEOUT_MS);
      } catch (e) {
        throw new SmsError(e instanceof SmsError ? e.reason : "timeout");
      }
      let reply = {};
      try {
        reply = JSON.parse(res.body);
      } catch {
      }
      if (res.status !== 200 || reply.type !== "success") throw new SmsError("provider");
    }
  };

  // rsvp/server/src/service.ts
  var OTP_TTL_MS = 5 * 6e4;
  var MAX_ATTEMPTS = 5;
  var LOCK_MS = 15 * 6e4;
  var RESEND_MS = 3e4;
  var CODES_PER_DAY = 5;
  var SESSION_MS = 20 * 6e4;
  var HOUR_MS = 36e5;
  var DAY_MS = 864e5;
  var fail = (error, retryAfterMs) => retryAfterMs === void 0 ? { ok: false, error } : { ok: false, error, retryAfter: Math.ceil(retryAfterMs / 1e3) };
  function normalisePhone(value) {
    let d = String(value ?? "").replace(/\D/g, "");
    if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
    if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
    return /^[6-9]\d{9}$/.test(d) ? d : "";
  }
  var indiaDay = (ms) => new Date(ms + 198e5).toISOString().slice(0, 10);
  var blankOtp = () => ({ codeHash: "", expiresAt: 0, used: false, attempts: 0, lockedUntil: 0, lastSentAt: 0, day: "", dayCount: 0 });
  var asked = (f, fields) => !f.when || f.when.in.includes(fields[f.when.field] ?? "");
  var newInvitationToken = (random) => randomToken(random, 32);
  function createRsvpService({ store, clock, random, sender, logger: logger2, secrets, settings }) {
    const kOtp = subKey(secrets.hmacSecret, "otp");
    const kPhone = subKey(secrets.hmacSecret, "phone");
    const kSession = subKey(secrets.hmacSecret, "session");
    const phoneKey = (phone) => hmacHex(kPhone, phone);
    const findInvitation = (token) => typeof token === "string" && /^[A-Za-z0-9_-]{22,64}$/.test(token) ? store.invitations.get(token) : void 0;
    function requestCode(scope, bindId, phone, listed, quotaKey) {
      const now = clock.now();
      const key = `${scope}:${phoneKey(phone)}`;
      const rec = store.otps.get(key) ?? blankOtp();
      if (rec.lockedUntil > now) return fail("locked", rec.lockedUntil - now);
      if (now - rec.lastSentAt < RESEND_MS) return fail("too_soon", RESEND_MS - (now - rec.lastSentAt));
      const day = indiaDay(now);
      if (rec.day !== day) {
        rec.day = day;
        rec.dayCount = 0;
      }
      if (rec.dayCount >= CODES_PER_DAY) return fail("daily_limit");
      const hourKey = `otp-hour:${Math.floor(now / HOUR_MS)}`;
      const sentThisHour = store.counters.get(hourKey) ?? 0;
      if (sentThisHour >= settings.otpPerHour) return fail("busy");
      if (quotaKey) {
        const used = store.counters.get(quotaKey) ?? 0;
        if (used >= settings.otpPerInvitationPerDay) return fail("daily_limit");
        store.counters.put(quotaKey, used + 1);
      }
      rec.lastSentAt = now;
      rec.dayCount += 1;
      if (!listed) {
        rec.codeHash = "";
        rec.expiresAt = 0;
        store.otps.put(key, rec);
        logger2.info("otp_requested", { scope });
        return { ok: true, resendIn: RESEND_MS / 1e3 };
      }
      const code = otpCode(random);
      rec.codeHash = hmacHex(kOtp, `${scope}|${bindId}|${phone}|${code}`);
      rec.expiresAt = now + OTP_TTL_MS;
      rec.used = false;
      store.otps.put(key, rec);
      store.counters.put(hourKey, sentThisHour + 1);
      try {
        sender.send(phone, otpText(code), "otp");
      } catch (e) {
        logger2.error("otp_send_failed", { scope, reason: e instanceof SmsError ? e.reason : "unknown" });
        return fail("sms_failed");
      }
      logger2.info("otp_requested", { scope });
      return { ok: true, resendIn: RESEND_MS / 1e3 };
    }
    function verifyCode(scope, bindId, phone, code) {
      const now = clock.now();
      const key = `${scope}:${phoneKey(phone)}`;
      const rec = store.otps.get(key) ?? blankOtp();
      if (rec.lockedUntil > now) return fail("locked", rec.lockedUntil - now);
      const typed = typeof code === "string" && /^\d{6}$/.test(code) ? code : "";
      const candidate = hmacHex(kOtp, `${scope}|${bindId}|${phone}|${typed}`);
      const live = rec.codeHash !== "" && !rec.used && now < rec.expiresAt;
      const same = constantTimeEqual(live ? rec.codeHash : "0".repeat(64), candidate);
      if (!(same && live && typed)) {
        rec.attempts += 1;
        const locked2 = rec.attempts >= MAX_ATTEMPTS;
        if (locked2) {
          rec.lockedUntil = now + LOCK_MS;
          rec.attempts = 0;
          rec.codeHash = "";
        }
        store.otps.put(key, rec);
        logger2.info("otp_rejected", { scope, locked: locked2 });
        return locked2 ? fail("locked", LOCK_MS) : fail("invalid_code");
      }
      rec.used = true;
      rec.codeHash = "";
      rec.attempts = 0;
      store.otps.put(key, rec);
      logger2.info("otp_verified", { scope });
      return { ok: true };
    }
    function openSession(kind, subject) {
      const token = randomToken(random, 32);
      const expiresAt = clock.now() + SESSION_MS;
      store.sessions.put(hmacHex(kSession, token), { kind, subject, expiresAt });
      return { session: token, expiresIn: SESSION_MS / 1e3 };
    }
    function readSession(token, kind) {
      if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,64}$/.test(token)) return void 0;
      const rec = store.sessions.get(hmacHex(kSession, token));
      return rec && rec.kind === kind && rec.expiresAt > clock.now() ? rec : void 0;
    }
    function guestSession(req) {
      const inv = findInvitation(req.invite);
      if (!inv) return fail("invalid_link");
      const session = readSession(req.session, "guest");
      if (!session || session.subject !== inv.id) return fail("session_expired");
      return inv;
    }
    function hostSession(req) {
      const session = readSession(req.session, "host");
      const host = session && store.hosts.entries().find(([, h]) => phoneKey(h.phone) === session.subject)?.[1];
      return host ?? fail("session_expired");
    }
    function guestView(inv, r) {
      if (!r) return null;
      const masked = {};
      for (const [name, sealed] of Object.entries(r.sealed)) masked[name] = mask(openField(secrets.fieldKey, sealed, inv.id, name));
      return { attending: r.attending, fields: r.fields, masked, updatedAt: r.updatedAt };
    }
    function cleanAnswer(raw, maxGuests) {
      if (!raw || typeof raw !== "object") return null;
      const a = raw;
      if (typeof a.attending !== "boolean") return null;
      const keep = Array.isArray(a.keep) ? a.keep.filter((k) => typeof k === "string") : [];
      if (!a.attending) return { attending: false, fields: {}, keep: [] };
      const input = a.fields && typeof a.fields === "object" ? a.fields : {};
      const out = {};
      for (const f of RSVP_FIELDS) {
        const v = input[f.name];
        if (typeof v !== "string" || !v.trim() || !asked(f, out)) continue;
        let s = v.trim();
        if (f.type === "count") {
          const n = Number(s);
          if (!Number.isInteger(n) || n < 1 || n > maxGuests) return null;
          s = String(n);
        } else if (f.type === "choice") {
          if (!f.options?.includes(s)) return null;
        } else if (f.type === "yesno") {
          if (s !== "Yes" && s !== "No") return null;
        } else if (f.type === "date") {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s < DATE_RANGE.min || s > DATE_RANGE.max) return null;
        } else if (f.type === "time") {
          if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return null;
        } else if (f.type === "people") {
          s = s.split("\n").map((line) => line.replace(/\s+/g, " ").trim().slice(0, f.maxLength ?? 60)).filter(Boolean).slice(0, maxGuests).join("\n");
        } else {
          s = s.replace(/\s+/g, " ").slice(0, f.maxLength ?? 200);
        }
        if (s) out[f.name] = s;
      }
      if (RSVP_FIELDS.some((f) => f.required && !out[f.name])) return null;
      return { attending: true, fields: out, keep };
    }
    const actions = {
      // the landing page: is this a real invitation link? No guest data either way.
      "invite.check": (req) => findInvitation(req.invite) ? { ok: true } : fail("invalid_link"),
      "otp.request": (req) => {
        const inv = findInvitation(req.invite);
        if (!inv) return fail("invalid_link");
        const phone = normalisePhone(req.phone);
        if (!phone) return fail("invalid_phone");
        return requestCode("guest", inv.id, phone, phone === inv.phone, `invite-day:${inv.id}:${indiaDay(clock.now())}`);
      },
      "otp.verify": (req) => {
        const inv = findInvitation(req.invite);
        if (!inv) return fail("invalid_link");
        const phone = normalisePhone(req.phone);
        if (!phone) return fail("invalid_code");
        const checked = verifyCode("guest", inv.id, phone, req.code);
        return checked.ok ? { ok: true, ...openSession("guest", inv.id) } : checked;
      },
      "rsvp.get": (req) => {
        const inv = guestSession(req);
        if ("ok" in inv) return inv;
        return {
          ok: true,
          guest: { name: inv.name, maxGuests: inv.maxGuests, room: inv.room },
          response: guestView(inv, store.responses.get(inv.id))
        };
      },
      "rsvp.submit": (req) => {
        const inv = guestSession(req);
        if ("ok" in inv) return inv;
        const clean3 = cleanAnswer(req.answer, inv.maxGuests);
        if (!clean3) return fail("invalid_answer");
        const existing = store.responses.get(inv.id);
        const fields = {};
        const sealed = {};
        for (const f of RSVP_FIELDS) {
          const value = clean3.fields[f.name];
          if (!f.sensitive) {
            if (value) fields[f.name] = value;
          } else if (value) {
            sealed[f.name] = sealField(secrets.fieldKey, random, value, inv.id, f.name);
          } else if (clean3.attending && clean3.keep.includes(f.name) && existing?.sealed[f.name] && asked(f, clean3.fields)) {
            sealed[f.name] = existing.sealed[f.name];
          }
        }
        const saved = { invitationId: inv.id, name: inv.name, attending: clean3.attending, updatedAt: clock.now(), fields, sealed, purgedAt: 0 };
        store.responses.put(inv.id, saved);
        logger2.info("rsvp_saved", { invitation: inv.id, attending: clean3.attending, edit: Boolean(existing) });
        let smsSent = false;
        if (settings.confirmSms) {
          try {
            sender.send(inv.phone, CONFIRM_TEXT, "confirm");
            smsSent = true;
          } catch (e) {
            logger2.error("confirm_send_failed", { reason: e instanceof SmsError ? e.reason : "unknown" });
          }
        }
        return { ok: true, response: guestView(inv, saved), smsSent };
      },
      "host.otp.request": (req) => {
        const phone = normalisePhone(req.phone);
        if (!phone) return fail("invalid_phone");
        return requestCode("host", "host", phone, Boolean(store.hosts.get(phone)));
      },
      "host.otp.verify": (req) => {
        const phone = normalisePhone(req.phone);
        if (!phone) return fail("invalid_code");
        const checked = verifyCode("host", "host", phone, req.code);
        if (!checked.ok) return checked;
        const host = store.hosts.get(phone);
        return host ? { ok: true, ...openSession("host", phoneKey(phone)), canViewSensitive: host.canViewSensitive } : fail("invalid_code");
      },
      "host.list": (req) => {
        const host = hostSession(req);
        if ("ok" in host) return host;
        store.audit.append({ at: clock.now(), host: host.name, action: "view_list", invitationId: "" });
        const rows = store.invitations.entries().map(([, inv]) => {
          const r = store.responses.get(inv.id);
          return {
            id: inv.id,
            name: inv.name,
            side: inv.side,
            status: r ? r.attending ? "attending" : "declined" : "pending",
            guests: r?.attending ? Number(r.fields.guests ?? 0) : 0,
            meal: r?.attending ? r.fields.meal ?? "" : ""
          };
        });
        const meals = {};
        for (const row of rows) if (row.meal) meals[row.meal] = (meals[row.meal] ?? 0) + row.guests;
        return {
          ok: true,
          canViewSensitive: host.canViewSensitive,
          rows,
          totals: {
            invitations: rows.length,
            attending: rows.filter((r) => r.status === "attending").length,
            declined: rows.filter((r) => r.status === "declined").length,
            pending: rows.filter((r) => r.status === "pending").length,
            guests: rows.reduce((n, r) => n + r.guests, 0),
            meals
          }
        };
      },
      "host.details": (req) => {
        const host = hostSession(req);
        if ("ok" in host) return host;
        const inv = store.invitations.entries().find(([, i]) => i.id === req.id)?.[1];
        if (!inv) return fail("not_found");
        store.audit.append({ at: clock.now(), host: host.name, action: "view_details", invitationId: inv.id });
        const r = store.responses.get(inv.id);
        return {
          ok: true,
          name: inv.name,
          room: inv.room,
          response: r ? { attending: r.attending, fields: r.fields, sensitive: Object.keys(r.sealed), updatedAt: r.updatedAt } : null
        };
      },
      // the one place sensitive fields leave the server in plain text: hosts with the permission, every view audited
      "host.sensitive": (req) => {
        const host = hostSession(req);
        if ("ok" in host) return host;
        if (!host.canViewSensitive) return fail("forbidden");
        const inv = store.invitations.entries().find(([, i]) => i.id === req.id)?.[1];
        if (!inv) return fail("not_found");
        store.audit.append({ at: clock.now(), host: host.name, action: "view_sensitive", invitationId: inv.id });
        const r = store.responses.get(inv.id);
        const values = {};
        for (const [name, sealed] of Object.entries(r?.sealed ?? {})) values[name] = openField(secrets.fieldKey, sealed, inv.id, name);
        return { ok: true, values };
      }
    };
    return {
      handle(req) {
        if (!req || typeof req !== "object") return fail("bad_request");
        const r = req;
        const action = typeof r.action === "string" ? actions[r.action] : void 0;
        if (!action) return fail("bad_request");
        try {
          return action(r);
        } catch (e) {
          logger2.error("unhandled", { action: String(r.action), name: e instanceof Error ? e.name : "unknown" });
          return fail("server");
        }
      },
      /**
       * The daily job: deletes sensitive fields once RETENTION_DAYS have passed since the event, and clears out
       * expired sessions, old codes and old counters.
       */
      cleanup() {
        const now = clock.now();
        let purged = 0;
        if (now >= settings.eventEnd + settings.retentionDays * DAY_MS) {
          for (const [key, r] of store.responses.entries()) {
            if (Object.keys(r.sealed).length === 0) continue;
            store.responses.put(key, { ...r, sealed: {}, purgedAt: now });
            purged++;
          }
        }
        let sessions = 0;
        for (const [key, s] of store.sessions.entries()) {
          if (s.expiresAt <= now) {
            store.sessions.delete(key);
            sessions++;
          }
        }
        for (const [key, o] of store.otps.entries()) {
          if (o.lockedUntil <= now && now - o.lastSentAt > 2 * DAY_MS) store.otps.delete(key);
        }
        const today = indiaDay(now);
        for (const [key] of store.counters.entries()) {
          const hour = /^otp-hour:(\d+)$/.exec(key);
          if (hour && Number(hour[1]) < Math.floor(now / HOUR_MS) - 48 || key.startsWith("invite-day:") && !key.endsWith(today)) store.counters.delete(key);
        }
        logger2.info("cleanup", { purged, sessions });
        return { purged, sessions };
      }
    };
  }

  // rsvp/server/gas/sheet-store.ts
  var str = (v) => v === void 0 || v === null ? "" : v instanceof Date ? String(v.getTime()) : String(v);
  var num = (v) => v instanceof Date ? v.getTime() : Number(v) || 0;
  var yes = (v) => v === true || /^(true|yes|y|1)$/i.test(str(v).trim());
  var digits = (v) => {
    const d = str(v).replace(/\D/g, "");
    return d.length > 10 ? d.slice(-10) : d;
  };
  var safe = (v) => typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : v;
  var SheetTable = class {
    constructor(book, m) {
      __publicField(this, "book", book);
      __publicField(this, "m", m);
      __publicField(this, "rows", null);
      __publicField(this, "columns", []);
    }
    sheet() {
      let s = this.book.getSheetByName(this.m.name);
      if (!s) {
        s = this.book.insertSheet(this.m.name);
        s.getRange(1, 1, 1, this.m.headers.length).setValues([this.m.headers]).setFontWeight("bold");
        s.setFrozenRows(1);
        if (this.m.hidden) s.hideSheet();
      }
      return s;
    }
    load() {
      if (this.rows) return this.rows;
      const s = this.sheet();
      const values = s.getDataRange().getValues();
      this.columns = (values[0] ?? []).map((h) => str(h).trim());
      const missing = this.m.headers.filter((h) => !this.columns.includes(h));
      if (missing.length) {
        s.getRange(1, this.columns.length + 1, 1, missing.length).setValues([missing]).setFontWeight("bold");
        this.columns.push(...missing);
      }
      this.rows = [];
      for (let i = 1; i < values.length; i++) {
        const rec = {};
        this.columns.forEach((h, c) => rec[h] = values[i][c] ?? "");
        const value = this.m.read(rec);
        if (value !== void 0) this.rows.push({ key: this.m.keyOf(rec), value, line: i + 1, rec });
      }
      return this.rows;
    }
    get(key) {
      return this.load().find((r) => r.key === key)?.value;
    }
    put(key, value) {
      const rows = this.load();
      const s = this.sheet();
      const hit = rows.find((r) => r.key === key);
      const rec = { ...hit?.rec ?? {}, ...this.m.write(key, value) };
      const line = this.columns.map((h) => safe(rec[h] ?? ""));
      if (hit) {
        s.getRange(hit.line, 1, 1, line.length).setValues([line]);
        Object.assign(hit, { value, rec });
      } else {
        s.appendRow(line);
        rows.push({ key, value, line: s.getLastRow(), rec });
      }
    }
    delete(key) {
      const hit = this.load().find((r) => r.key === key);
      if (!hit) return;
      this.sheet().deleteRow(hit.line);
      this.rows = null;
    }
    entries() {
      return this.load().map((r) => [r.key, r.value]);
    }
  };
  var INVITATION_HEADERS = ["Id", "Name", "Phone", "Side", "Max guests", "Room", "Link", "Token"];
  function sheetStore(book) {
    const invitations = new SheetTable(book, {
      name: "Invitations",
      headers: INVITATION_HEADERS,
      keyOf: (r) => str(r.Token).trim(),
      read: (r) => str(r.Token).trim() && str(r.Id).trim() ? { id: str(r.Id).trim(), token: str(r.Token).trim(), name: str(r.Name).trim(), phone: digits(r.Phone), side: str(r.Side), maxGuests: Math.max(1, num(r["Max guests"]) || 1), room: str(r.Room) } : void 0,
      write: (_k, v) => ({ Id: v.id, Name: v.name, Phone: v.phone, Side: v.side, "Max guests": v.maxGuests, Room: v.room, Token: v.token })
    });
    const fieldHeaders = RSVP_FIELDS.map((f) => f.sensitive ? `${f.label} (encrypted)` : f.label);
    const responses = new SheetTable(book, {
      name: "Responses",
      headers: ["Id", "Name", "Updated", "Attending", ...fieldHeaders, "Sensitive deleted"],
      keyOf: (r) => str(r.Id).trim(),
      read: (r) => {
        if (!str(r.Id).trim()) return void 0;
        const fields = {};
        const sealed = {};
        RSVP_FIELDS.forEach((f, i) => {
          const v = str(r[fieldHeaders[i]]).replace(/^'/, "");
          if (v) (f.sensitive ? sealed : fields)[f.name] = v;
        });
        return { invitationId: str(r.Id).trim(), name: str(r.Name), attending: str(r.Attending) === "Yes", updatedAt: num(r.Updated), fields, sealed, purgedAt: num(r["Sensitive deleted"]) };
      },
      write: (_k, v) => {
        const rec = { Id: v.invitationId, Name: v.name, Updated: new Date(v.updatedAt), Attending: v.attending ? "Yes" : "No", "Sensitive deleted": v.purgedAt ? new Date(v.purgedAt) : "" };
        RSVP_FIELDS.forEach((f, i) => rec[fieldHeaders[i]] = (f.sensitive ? v.sealed : v.fields)[f.name] ?? "");
        return rec;
      }
    });
    const otps = new SheetTable(book, {
      name: "_codes",
      hidden: true,
      headers: ["Key", "Code hash", "Expires", "Used", "Attempts", "Locked until", "Last sent", "Day", "Day count"],
      keyOf: (r) => str(r.Key),
      read: (r) => str(r.Key) ? { codeHash: str(r["Code hash"]), expiresAt: num(r.Expires), used: yes(r.Used), attempts: num(r.Attempts), lockedUntil: num(r["Locked until"]), lastSentAt: num(r["Last sent"]), day: str(r.Day), dayCount: num(r["Day count"]) } : void 0,
      write: (k, v) => ({ Key: k, "Code hash": v.codeHash, Expires: v.expiresAt, Used: v.used, Attempts: v.attempts, "Locked until": v.lockedUntil, "Last sent": v.lastSentAt, Day: v.day, "Day count": v.dayCount })
    });
    const sessions = new SheetTable(book, {
      name: "_sessions",
      hidden: true,
      headers: ["Key", "Kind", "Subject", "Expires"],
      keyOf: (r) => str(r.Key),
      read: (r) => str(r.Key) ? { kind: str(r.Kind) === "host" ? "host" : "guest", subject: str(r.Subject), expiresAt: num(r.Expires) } : void 0,
      write: (k, v) => ({ Key: k, Kind: v.kind, Subject: v.subject, Expires: v.expiresAt })
    });
    const hosts = new SheetTable(book, {
      name: "Hosts",
      headers: ["Name", "Phone", "Can view sensitive"],
      keyOf: (r) => digits(r.Phone),
      read: (r) => digits(r.Phone).length === 10 ? { name: str(r.Name).trim(), phone: digits(r.Phone), canViewSensitive: yes(r["Can view sensitive"]) } : void 0,
      write: (_k, v) => ({ Name: v.name, Phone: v.phone, "Can view sensitive": v.canViewSensitive })
    });
    const counters = new SheetTable(book, {
      name: "_counters",
      hidden: true,
      headers: ["Key", "Value"],
      keyOf: (r) => str(r.Key),
      read: (r) => str(r.Key) ? num(r.Value) : void 0,
      write: (k, v) => ({ Key: k, Value: v })
    });
    const auditSheet = () => {
      let s = book.getSheetByName("Audit log");
      if (!s) {
        s = book.insertSheet("Audit log");
        s.getRange(1, 1, 1, 4).setValues([["Time", "Host", "Action", "Invitation"]]).setFontWeight("bold");
        s.setFrozenRows(1);
      }
      return s;
    };
    return {
      invitations,
      responses,
      otps,
      sessions,
      hosts,
      counters,
      audit: {
        append: (e) => void auditSheet().appendRow([new Date(e.at), e.host, e.action, e.invitationId]),
        all: () => auditSheet().getDataRange().getValues().slice(1).map((r) => ({ at: num(r[0]), host: str(r[1]), action: str(r[2]), invitationId: str(r[3]) }))
      }
    };
  }

  // rsvp/server/gas/main.ts
  var props = () => PropertiesService.getScriptProperties();
  var counter = 0;
  function secureRandom(key) {
    return {
      bytes(n) {
        const out = new Uint8Array(n);
        for (let off = 0; off < n; off += 32) {
          const block = hmac(sha256, key, utf8ToBytes(`${Utilities.getUuid()}|${Utilities.getUuid()}|${Date.now()}|${counter++}`));
          out.set(block.subarray(0, Math.min(32, n - off)), off);
        }
        return out;
      }
    };
  }
  function bootstrapHex(bytes) {
    let seed = "";
    for (let i = 0; i < 16; i++) seed += Utilities.getUuid();
    return bytesToHex(sha256(utf8ToBytes(seed))).slice(0, bytes * 2);
  }
  var http = {
    // UrlFetchApp has no per-call timeout setting; Apps Script stops a fetch after its own limit (see SETUP.md)
    post(url, headers, body) {
      const res = UrlFetchApp.fetch(url, { method: "post", headers, payload: body, contentType: "application/json", muteHttpExceptions: true });
      return { status: res.getResponseCode(), body: res.getContentText() };
    }
  };
  var logger = {
    info: (event, data) => console.log(JSON.stringify({ event, ...data })),
    error: (event, data) => console.error(JSON.stringify({ event, ...data }))
  };
  function service() {
    const p = props().getProperties();
    if (p.ENV !== "production") throw new Error("Set the script property ENV to production");
    if (!p.OTP_HMAC_SECRET || p.OTP_HMAC_SECRET.length < 32) throw new Error("OTP_HMAC_SECRET is missing or shorter than 32 characters");
    const hmacSecret = utf8ToBytes(p.OTP_HMAC_SECRET);
    return createRsvpService({
      store: sheetStore(SpreadsheetApp.getActiveSpreadsheet()),
      clock: { now: () => Date.now() },
      random: secureRandom(subKey(hmacSecret, "random")),
      sender: new Msg91Sender(
        { authKey: p.MSG91_AUTH_KEY ?? "", senderId: p.MSG91_SENDER_ID ?? "", otpTemplateId: p.MSG91_OTP_TEMPLATE_ID ?? "", confirmTemplateId: p.MSG91_CONFIRM_TEMPLATE_ID ?? "" },
        http
      ),
      logger,
      secrets: { hmacSecret, fieldKey: parseFieldKey(p.FIELD_ENCRYPTION_KEY ?? "") },
      settings: {
        eventEnd: Date.parse(p.EVENT_END ?? "2027-02-16T23:59:00+05:30"),
        retentionDays: Number(p.RETENTION_DAYS ?? 30),
        otpPerHour: Number(p.OTP_PER_HOUR ?? 200),
        otpPerInvitationPerDay: Number(p.OTP_PER_INVITATION_PER_DAY ?? 10),
        confirmSms: Boolean(p.MSG91_CONFIRM_TEMPLATE_ID)
      }
    });
  }
  var json = (reply) => ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);
  function locked(run) {
    const lock = LockService.getScriptLock();
    lock.waitLock(2e4);
    try {
      return run();
    } finally {
      lock.releaseLock();
    }
  }
  function doPost(e) {
    let req;
    try {
      req = JSON.parse(e.postData.contents);
    } catch {
      return json({ ok: false, error: "bad_request" });
    }
    try {
      return json(locked(() => service().handle(req)));
    } catch (err) {
      logger.error("startup", { reason: err instanceof SmsError ? `sms_${err.reason}` : err instanceof Error ? err.message.slice(0, 80) : "unknown" });
      return json({ ok: false, error: "server" });
    }
  }
  function doGet() {
    return json({ ok: true });
  }
  function onOpen() {
    SpreadsheetApp.getUi().createMenu("RSVP").addItem("1. Create the secret keys", "setUpSecrets").addItem("2. Create invitation links", "createInvitationLinks").addItem("3. Turn on the daily clean-up", "installDailyCleanup").addToUi();
  }
  function setUpSecrets() {
    const p = props();
    const made = [];
    if (!p.getProperty("OTP_HMAC_SECRET")) {
      p.setProperty("OTP_HMAC_SECRET", bootstrapHex(32));
      made.push("OTP_HMAC_SECRET");
    }
    if (!p.getProperty("FIELD_ENCRYPTION_KEY")) {
      p.setProperty("FIELD_ENCRYPTION_KEY", bootstrapHex(32));
      made.push("FIELD_ENCRYPTION_KEY");
    }
    SpreadsheetApp.getUi().alert(made.length ? `Created ${made.join(" and ")}.` : "The secret keys already exist; nothing was changed.");
  }
  function createInvitationLinks() {
    const p = props().getProperties();
    if (!p.SITE_URL) throw new Error("Set the script property SITE_URL first");
    const book = SpreadsheetApp.getActiveSpreadsheet();
    sheetStore(book).invitations.entries();
    const sheet = book.getSheetByName("Invitations");
    const values = sheet.getDataRange().getValues();
    const col = (h) => values[0].indexOf(h);
    const [cId, cToken, cLink, cName] = ["Id", "Token", "Link", "Name"].map(col);
    const random = secureRandom(subKey(utf8ToBytes(p.OTP_HMAC_SECRET ?? bootstrapHex(32)), "random"));
    let made = 0;
    let next = values.slice(1).reduce((n, r) => Math.max(n, Number(String(r[cId]).replace(/\D/g, "")) || 0), 0);
    for (let i = 1; i < values.length; i++) {
      if (!String(values[i][cName]).trim() || String(values[i][cToken]).trim()) continue;
      const token = newInvitationToken(random);
      if (!String(values[i][cId]).trim()) sheet.getRange(i + 1, cId + 1).setValue(`INV-${++next}`);
      sheet.getRange(i + 1, cToken + 1).setValue(token);
      sheet.getRange(i + 1, cLink + 1).setValue(`${p.SITE_URL.replace(/\/$/, "")}/#invite=${token}`);
      made++;
    }
    SpreadsheetApp.getUi().alert(`Created ${made} invitation link${made === 1 ? "" : "s"}. Columns: ${INVITATION_HEADERS.join(", ")}.`);
  }
  function installDailyCleanup() {
    for (const t of ScriptApp.getProjectTriggers()) if (t.getHandlerFunction() === "dailyCleanup") ScriptApp.deleteTrigger(t);
    ScriptApp.newTrigger("dailyCleanup").timeBased().everyDays(1).atHour(3).create();
    SpreadsheetApp.getUi().alert("The daily clean-up will run every night around 3 am.");
  }
  function dailyCleanup() {
    locked(() => service().cleanup());
  }
  return __toCommonJS(main_exports);
})();
function doGet(e) { return RSVP.doGet(e); }
function doPost(e) { return RSVP.doPost(e); }
function onOpen(e) { return RSVP.onOpen(e); }
function setUpSecrets(e) { return RSVP.setUpSecrets(e); }
function createInvitationLinks(e) { return RSVP.createInvitationLinks(e); }
function installDailyCleanup(e) { return RSVP.installDailyCleanup(e); }
function dailyCleanup(e) { return RSVP.dailyCleanup(e); }
