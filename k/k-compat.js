/*
 * k-compat.js —— /k/ 兼容视图脚本
 *
 * 功能与原页面内联脚本一致（加载 /atom.xml、渲染列表 / 正文、无图模式、
 * 按钮触摸 .active 反馈、兼容提示条），只做规范降级：
 *
 *   - ES3：不使用 ES5+ 语法（无 let / const / 箭头函数 / 模板字符串 / 严格模式）；
 *   - ES3：不使用 ES5+ API（无 Array.prototype.forEach|indexOf|map|filter、
 *     Object.keys、JSON、Date.now、Function.prototype.bind、
 *     String.prototype.trim、Array.isArray、getter/setter 等）；
 *   - 旧 DOM：事件走 addEvent()（addEventListener → attachEvent → onxxx），
 *     文本走 setText()（textContent → innerText → 文本节点），
 *     不用 classList / querySelector(All) / dataset / localStorage 必需依赖；
 *   - 不用 obj.class / obj.default 这类 ES3 保留字成员写法；
 *   - 文案、DOM 结构（Holo 的 .holo-list / button / .item / .meta /
 *     .summary / .categories）与原脚本保持一致。
 */
(function (win, doc) {

  /* ------------------------------------------------------------------ *
   * 0. 常量与状态
   * ------------------------------------------------------------------ */

  var FEED_URL = '/atom.xml';
  var CONTENT_PAGE = '/k/content.html';
  var CSS_BASE = '/k/k-compat.css';
  var CSS_HOLO = '/k/k-holo-modern.css';
  var CSS_INDEX = '/k/k-index-modern.css';
  var CSS_CONTENT = '/k/k-content-modern.css';
  var CACHE_KEY = 'k_feed_v2';
  var CACHE_TTL = 2 * 60 * 1000;
  var REQUEST_TIMEOUT = 15000;

  /* 无图模式开关状态（由 cookie 初始化） */
  var noImageMode = false;

  /* 内存中的订阅文件缓存 */
  var memoryCache = null;

  /* HTML5 元素 -> HTML4 元素映射（运行时正文降级用） */
  var HTML5_TO_HTML4 = {
    figure: 'div',
    figcaption: 'div',
    details: 'div',
    summary: 'div',
    section: 'div',
    article: 'div',
    aside: 'div',
    header: 'div',
    footer: 'div',
    nav: 'div',
    main: 'div',
    hgroup: 'div',
    template: 'div',
    dialog: 'div',
    picture: 'span',
    canvas: 'span',
    video: 'span',
    audio: 'span',
    mark: 'span',
    time: 'span',
    meter: 'span',
    output: 'span',
    progress: 'span'
  };

  /* ------------------------------------------------------------------ *
   * 1. 基础工具
   * ------------------------------------------------------------------ */

  function byId(id) {
    return doc.getElementById(id);
  }

  function addEvent(el, type, fn) {
    if (!el) {
      return;
    }
    if (el.addEventListener) {
      el.addEventListener(type, fn, false);
      return;
    }
    if (el.attachEvent) {
      el.attachEvent('on' + type, function () {
        return fn(win.event);
      });
      return;
    }
    var prev = el['on' + type];
    el['on' + type] = function (e) {
      if (prev) {
        prev.call(this, e);
      }
      return fn(e || win.event);
    };
  }

  function eventTarget(e) {
    if (!e) {
      return null;
    }
    return e.target || e.srcElement || null;
  }

  function setText(el, text) {
    if (!el) {
      return;
    }
    if (typeof el.textContent === 'string') {
      el.textContent = text;
      return;
    }
    if (typeof el.innerText === 'string') {
      el.innerText = text;
      return;
    }
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
    el.appendChild(doc.createTextNode(text));
  }

  function setInnerHtml(el, html) {
    if (!el) {
      return;
    }
    try {
      el.innerHTML = html;
    } catch (e) {
      while (el.firstChild) {
        el.removeChild(el.firstChild);
      }
      el.appendChild(doc.createTextNode(html));
    }
  }

  function clearChildren(el) {
    if (!el) {
      return;
    }
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function hide(el) {
    if (el && el.style) {
      el.style.display = 'none';
    }
  }

  function trimText(s) {
    if (s === null || typeof s === 'undefined') {
      return '';
    }
    return String(s).replace(/^[\s\u00a0]+/, '').replace(/[\s\u00a0]+$/, '');
  }

  function escapeHTML(s) {
    return String(s === null || typeof s === 'undefined' ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* 从一个标签字符串里取属性值（不依赖 DOM 解析，ES3 环境同样可用） */
  function attrOf(tag, name) {
    var re = new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'>]+))', 'i');
    var m = String(tag).match(re);
    if (!m) {
      return '';
    }
    if (typeof m[1] === 'string') {
      return m[1];
    }
    if (typeof m[2] === 'string') {
      return m[2];
    }
    if (typeof m[3] === 'string') {
      return m[3];
    }
    return '';
  }

  function supportCalc() {
    try {
      var el = doc.createElement('div');
      el.style.width = 'calc(100% - 10px)';
      return !!el.style.width && String(el.style.width).indexOf('calc') !== -1;
    } catch (e) {
      return false;
    }
  }

  /* ------------------------------------------------------------------ *
   * 2. XML / 网络
   * ------------------------------------------------------------------ */

  function localNameOf(node) {
    if (!node) {
      return '';
    }
    var name = node.localName || node.baseName || node.nodeName || '';
    name = String(name);
    var idx = name.indexOf(':');
    if (idx !== -1) {
      name = name.substring(idx + 1);
    }
    return name.toLowerCase();
  }

  function firstChildByName(node, name) {
    if (!node || !node.childNodes) {
      return null;
    }
    var kids = node.childNodes;
    for (var i = 0; i < kids.length; i++) {
      if (kids[i].nodeType === 1 && localNameOf(kids[i]) === name) {
        return kids[i];
      }
    }
    return null;
  }

  function getText(node) {
    if (!node) {
      return '';
    }
    var value = node.textContent;
    if (typeof value === 'string' && value !== '') {
      return value;
    }
    value = node.text;
    if (typeof value === 'string' && value !== '') {
      return value;
    }
    var out = '';
    var kids = node.childNodes;
    for (var i = 0; kids && i < kids.length; i++) {
      if (kids[i].nodeType === 3 || kids[i].nodeType === 4) {
        out += kids[i].nodeValue;
      }
    }
    return out;
  }

  function createXHR() {
    if (win.XMLHttpRequest) {
      try {
        return new win.XMLHttpRequest();
      } catch (e0) {
        return null;
      }
    }
    try {
      return new win.ActiveXObject('Msxml2.XMLHTTP');
    } catch (e1) {
      /* 继续尝试下一版本 */
    }
    try {
      return new win.ActiveXObject('Microsoft.XMLHTTP');
    } catch (e2) {
      /* 无可用实现 */
    }
    return null;
  }

  function parseXMLString(text) {
    text = text ? String(text) : '';
    if (!trimText(text)) {
      return null;
    }
    if (win.DOMParser) {
      try {
        var docNode = (new win.DOMParser()).parseFromString(text, 'text/xml');
        if (docNode && docNode.documentElement) {
          return docNode;
        }
      } catch (e1) {
        /* 回退到 ActiveX */
      }
    }
    try {
      var xml = new win.ActiveXObject('Microsoft.XMLDOM');
      xml.async = false;
      xml.loadXML(text);
      if (xml.documentElement) {
        return xml;
      }
    } catch (e2) {
      /* 解析失败 */
    }
    return null;
  }

  /* 简单的“时间 + 原文”缓存格式，避免依赖 JSON（旧引擎下 localStorage 多数也不可用） */
  function readCache() {
    if (memoryCache) {
      return memoryCache;
    }
    try {
      if (!win.localStorage) {
        return null;
      }
      var raw = win.localStorage.getItem(CACHE_KEY);
      if (!raw) {
        return null;
      }
      var sep = raw.indexOf('\u0001');
      if (sep === -1) {
        return null;
      }
      var time = parseInt(raw.substring(0, sep), 10);
      var xml = raw.substring(sep + 1);
      if (!xml || !time) {
        return null;
      }
      if ((new Date().getTime()) - time > CACHE_TTL) {
        return null;
      }
      memoryCache = { time: time, xml: xml };
      return memoryCache;
    } catch (e) {
      return null;
    }
  }

  function writeCache(xml) {
    var now = new Date().getTime();
    memoryCache = { time: now, xml: xml };
    try {
      if (win.localStorage && xml && xml.length < 4000000) {
        win.localStorage.setItem(CACHE_KEY, '' + now + '\u0001' + xml);
      }
    } catch (e) {
      /* 配额或隐私模式，忽略 */
    }
  }

  function fetchFeed(callback) {
    var cached = readCache();
    if (cached) {
      var cachedDoc = parseXMLString(cached.xml);
      if (cachedDoc) {
        callback(true, cachedDoc, '');
        return;
      }
    }

    var xhr = createXHR();
    if (!xhr) {
      callback(false, null, 'no_xhr');
      return;
    }

    var finished = false;
    var timer = null;

    function done(ok, docNode, reason) {
      if (finished) {
        return;
      }
      finished = true;
      if (timer) {
        try {
          win.clearTimeout(timer);
        } catch (e1) {
          /* 忽略 */
        }
      }
      callback(ok, docNode, reason);
    }

    try {
      xhr.open('GET', FEED_URL, true);
      try {
        if (xhr.overrideMimeType) {
          xhr.overrideMimeType('text/xml');
        }
      } catch (e2) {
        /* 旧引擎没有该方法 */
      }

      timer = win.setTimeout(function () {
        try {
          xhr.abort();
        } catch (e3) {
          /* 忽略 */
        }
        done(false, null, 'timeout');
      }, REQUEST_TIMEOUT);

      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) {
          return;
        }
        var status = 0;
        try {
          status = xhr.status;
        } catch (e4) {
          status = 0;
        }
        var okStatus = (status >= 200 && status < 300) || status === 0 || status === 304;
        if (!okStatus) {
          done(false, null, 'http_' + status);
          return;
        }
        var text = '';
        try {
          text = xhr.responseText ? xhr.responseText : '';
        } catch (e5) {
          text = '';
        }
        var docNode = null;
        try {
          docNode = xhr.responseXML;
        } catch (e6) {
          docNode = null;
        }
        if (!docNode || !docNode.documentElement) {
          docNode = parseXMLString(text);
        }
        if (docNode && docNode.documentElement) {
          writeCache(text);
          done(true, docNode, '');
        } else {
          done(false, null, 'parse');
        }
      };

      xhr.send(null);
    } catch (e7) {
      done(false, null, 'send');
    }
  }

  /* ------------------------------------------------------------------ *
   * 3. COOKIE / 查询串
   * ------------------------------------------------------------------ */

  function encodeParam(value) {
    try {
      return encodeURIComponent(value);
    } catch (e1) {
      /* 继续回退 */
    }
    try {
      return escape(value);
    } catch (e2) {
      /* 放弃 */
    }
    return '';
  }

  function decodeParam(value) {
    value = String(value === null || typeof value === 'undefined' ? '' : value).replace(/\+/g, '%20');
    try {
      return decodeURIComponent(value);
    } catch (e1) {
      /* 继续回退 */
    }
    try {
      return unescape(value);
    } catch (e2) {
      /* 放弃 */
    }
    return value;
  }

  function readCookie(name) {
    var parts = String(doc.cookie ? doc.cookie : '').split(';');
    for (var i = 0; i < parts.length; i++) {
      var item = parts[i];
      while (item.charAt(0) === ' ') {
        item = item.substring(1);
      }
      if (item.indexOf(name + '=') === 0) {
        return decodeParam(item.substring(name.length + 1));
      }
    }
    return '';
  }

  function writeCookie(name, value) {
    try {
      doc.cookie = name + '=' + encodeParam(value) + '; path=/';
    } catch (e) {
      /* 忽略 */
    }
  }

  function boolFromString(value) {
    value = String(value === null || typeof value === 'undefined' ? '' : value).toLowerCase();
    return value === '1' || value === 'true' || value === 'yes' || value === 'on';
  }

  function parseQuery() {
    var out = {};
    var q = win.location.search ? win.location.search : '';
    if (!q && win.location.hash) {
      q = win.location.hash;
    }
    var raw = q;
    if (raw.charAt(0) === '?' || raw.charAt(0) === '#') {
      raw = raw.substring(1);
    }
    if (!raw) {
      var fallback = readCookie('k_last_url');
      if (fallback) {
        out.href = fallback;
        out.url = fallback;
      }
      return out;
    }

    if (raw.indexOf('=') === -1) {
      /* 支持 #/2024/01/02/xxx/ 这种 hash 简写 */
      var decoded = decodeParam(raw);
      if (decoded.indexOf('/') !== -1) {
        out.href = decoded;
        return out;
      }
      out.href = raw;
      return out;
    }

    var parts = raw.split('&');
    for (var i = 0; i < parts.length; i++) {
      var pair = parts[i];
      if (!pair) {
        continue;
      }
      var sep = pair.indexOf('=');
      var key = sep === -1 ? pair : pair.substring(0, sep);
      var val = sep === -1 ? '' : pair.substring(sep + 1);
      key = decodeParam(key);
      if (key) {
        out[key] = decodeParam(val);
      }
    }
    if (!out.href && out.url) {
      out.href = out.url;
    }
    if (!out.url && out.href) {
      out.url = out.href;
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * 4. HTML 5 元素 / 属性 -> HTML 4 降级（仅用于订阅里渲染出来的正文）
   * ------------------------------------------------------------------ */

  function addClassToAttrs(attrs, cls) {
    var m = attrs.match(/(\sclass\s*=\s*)(["'])([^"']*)\2/i);
    if (m) {
      return attrs.substring(0, m.index) + m[1] + m[2] + cls + ' ' + m[3] + m[2] +
        attrs.substring(m.index + m[0].length);
    }
    return attrs + ' class="' + cls + '"';
  }

  function downgradeHtml5(html) {
    if (!html) {
      return '';
    }
    return String(html).replace(
      /<(\/?)([A-Za-z][A-Za-z0-9]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g,
      function (match, closing, name, attrs) {
        var lower = name.toLowerCase();
        /* <source> / <track> 是 HTML5 空元素，HTML4 无对应物，丢弃 */
        if (lower === 'source' || lower === 'track') {
          return '';
        }
        var target = HTML5_TO_HTML4[lower];
        if (!target) {
          return match;
        }
        if (closing) {
          return '</' + target + '>';
        }
        attrs = String(attrs ? attrs : '').replace(/\/\s*$/, '');
        if (!trimText(attrs)) {
          return '<' + target + ' class="' + lower + '">';
        }
        return '<' + target + ' ' + addClassToAttrs(attrs, lower) + '>';
      }
    );
  }

  /* 还原主题懒加载插件写入的 data-src / data-original */
  function restoreLazyImages(html) {
    return String(html ? html : '').replace(/<img\b[^>]*>/gi, function (tag) {
      var src = attrOf(tag, 'data-src');
      if (!src) {
        src = attrOf(tag, 'data-original');
      }
      if (!src) {
        return tag;
      }
      var out = tag
        .replace(/\s+data-src\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, '')
        .replace(/\s+data-original\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, '');
      var safeSrc = String(src).replace(/"/g, '&quot;');
      if (attrOf(out, 'src')) {
        return out.replace(/(\ssrc\s*=\s*)(?:"[^"]*"|'[^']*'|[^\s>]+)/i, '$1"' + safeSrc + '"');
      }
      return out.replace(/<img\b/i, '<img src="' + safeSrc + '"');
    });
  }

  /* 无图模式：<img> 换成指向原图的链接 */
  function imagesToLinks(html) {
    return String(html ? html : '').replace(/<img\b[^>]*>/gi, function (tag) {
      var src = attrOf(tag, 'src');
      if (!src) {
        src = attrOf(tag, 'data-src');
      }
      if (!src) {
        src = attrOf(tag, 'data-original');
      }
      var alt = attrOf(tag, 'alt');
      var label = '图像' + (alt ? ' ' + alt : '');
      if (!src) {
        return '<span>' + escapeHTML(label) + '</span>';
      }
      return '<a href="' + escapeHTML(src) + '" target="_blank">' + escapeHTML(label) + '</a>';
    });
  }

  function prepareHtml(html) {
    var out = downgradeHtml5(html);
    out = restoreLazyImages(out);
    if (noImageMode) {
      out = imagesToLinks(out);
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * 5. 订阅条目读取
   * ------------------------------------------------------------------ */

  function collectEntries(docNode) {
    var out = [];
    if (!docNode) {
      return out;
    }
    var names = ['entry', 'item'];
    for (var n = 0; n < names.length; n++) {
      var nodes = docNode.getElementsByTagName ? docNode.getElementsByTagName(names[n]) : null;
      if (nodes && nodes.length) {
        for (var i = 0; i < nodes.length; i++) {
          out[out.length] = nodes[i];
        }
        return out;
      }
    }
    /* 命名空间前缀导致的兜底扫描 */
    var all = docNode.getElementsByTagName ? docNode.getElementsByTagName('*') : null;
    for (var j = 0; all && j < all.length; j++) {
      var name = localNameOf(all[j]);
      if (name === 'entry' || name === 'item') {
        out[out.length] = all[j];
      }
    }
    return out;
  }

  function readTitle(entry) {
    return trimText(getText(firstChildByName(entry, 'title')));
  }

  function readLink(entry) {
    var link = firstChildByName(entry, 'link');
    if (link) {
      var href = link.getAttribute ? link.getAttribute('href') : '';
      if (href) {
        return href;
      }
      var text = trimText(getText(link));
      if (text) {
        return text;
      }
    }
    return '';
  }

  function readId(entry) {
    var id = trimText(getText(firstChildByName(entry, 'id')));
    if (id) {
      return id;
    }
    return readLink(entry);
  }

  function readPublished(entry) {
    var names = ['published', 'updated', 'pubDate', 'date'];
    for (var i = 0; i < names.length; i++) {
      var text = trimText(getText(firstChildByName(entry, names[i])));
      if (text) {
        return text;
      }
    }
    return '';
  }

  function readCategories(entry) {
    var out = [];
    if (!entry) {
      return out;
    }
    var nodes = entry.getElementsByTagName ? entry.getElementsByTagName('category') : null;
    var i;
    var term;
    if (nodes && nodes.length) {
      for (i = 0; i < nodes.length; i++) {
        term = nodes[i].getAttribute ? nodes[i].getAttribute('term') : '';
        if (!term) {
          term = trimText(getText(nodes[i]));
        }
        if (term) {
          out[out.length] = term;
        }
      }
      return out;
    }
    var all = entry.getElementsByTagName ? entry.getElementsByTagName('*') : null;
    for (i = 0; all && i < all.length; i++) {
      if (localNameOf(all[i]) === 'category') {
        term = all[i].getAttribute ? all[i].getAttribute('term') : '';
        if (!term) {
          term = trimText(getText(all[i]));
        }
        if (term) {
          out[out.length] = term;
        }
      }
    }
    return out;
  }

  /* 原脚本：优先 summary，其次 description（RSS），再其次 content:encoded */
  function readSummary(entry) {
    var names = ['summary', 'description', 'encoded'];
    for (var i = 0; i < names.length; i++) {
      var text = getText(firstChildByName(entry, names[i]));
      if (trimText(text)) {
        return text;
      }
    }
    return '';
  }

  function readContent(entry) {
    var content = getText(firstChildByName(entry, 'content'));
    if (trimText(content)) {
      return content;
    }
    var encoded = getText(firstChildByName(entry, 'encoded'));
    if (trimText(encoded)) {
      return encoded;
    }
    return '';
  }

  /* ------------------------------------------------------------------ *
   * 6. 文章列表页（index.html，DOM 与原页面一致）
   * ------------------------------------------------------------------ */

  function contentUrl(href, id, title) {
    var parts = [];

    function add(name, value) {
      var encoded = value ? encodeParam(value) : '';
      if (!encoded) {
        return;
      }
      parts[parts.length] = name + '=' + encoded;
    }

    add('href', href);
    add('id', id);
    add('title', title);
    if (noImageMode) {
      add('noimg', '1');
    }
    var qs = parts.join('&');
    return CONTENT_PAGE + (qs ? '?' + qs : '');
  }

  function rememberContentUrl(url) {
    if (!url) {
      return;
    }
    writeCookie('k_last_url', url);
  }

  var calcSupported = null;

  function buildListItem(entry) {
    var title = readTitle(entry) || '（无标题）';
    var href = readLink(entry);
    var id = readId(entry);
    var published = readPublished(entry);
    var summary = readSummary(entry) || readContent(entry);
    var cats = readCategories(entry);

    var li = doc.createElement('li');
    var button = doc.createElement('button');

    if (calcSupported === null) {
      calcSupported = supportCalc();
    }
    try {
      /* 原逻辑：支持 calc() 时 button 拉满 li（-16px 外边距 + 32px 宽度） */
      button.style.width = calcSupported ? 'calc(100% + 32px)' : '100%';
    } catch (e1) {
      button.style.width = '100%';
    }

    var a = doc.createElement('a');
    a.className = 'item';
    a.setAttribute('href', contentUrl(href, id, title));
    a.appendChild(doc.createTextNode(title));
    /* 无图模式切换后需要用原始参数重算链接 */
    a._kHref = href;
    a._kId = id;
    a._kTitle = title;

    var meta = doc.createElement('div');
    meta.className = 'meta';
    meta.appendChild(doc.createTextNode(published));

    var summaryDiv = doc.createElement('div');
    summaryDiv.className = 'summary';
    if (summary) {
      setInnerHtml(summaryDiv, prepareHtml(summary));
    }

    var catsDiv = doc.createElement('div');
    catsDiv.className = 'categories';
    if (cats.length) {
      catsDiv.appendChild(doc.createTextNode('分类：' + cats.join(', ')));
    }

    button.appendChild(a);
    button.appendChild(meta);
    if (summary) {
      button.appendChild(summaryDiv);
    }
    if (cats.length) {
      button.appendChild(catsDiv);
    }

    addEvent(button, 'click', function () {
      rememberContentUrl(href || id);
    });

    li.appendChild(button);
    return li;
  }

  function renderEntries(entries) {
    var statusEl = byId('status');
    var listEl = byId('list');
    if (!listEl) {
      return;
    }
    if (!entries || !entries.length) {
      setText(statusEl, '未找到文章条目或解析失败。');
      return;
    }

    /* HTML 4.01 要求 ul 内至少有一个 li，占位项在这里移除 */
    var placeholder = byId('list-placeholder');
    if (placeholder && placeholder.parentNode) {
      placeholder.parentNode.removeChild(placeholder);
    }

    var frag = doc.createDocumentFragment();
    for (var i = 0; i < entries.length; i++) {
      frag.appendChild(buildListItem(entries[i]));
    }
    listEl.appendChild(frag);
    hide(statusEl);
  }

  function refreshListLinks() {
    var listEl = byId('list');
    if (!listEl) {
      return;
    }
    var links = listEl.getElementsByTagName('a');
    for (var i = 0; i < links.length; i++) {
      var href = links[i]._kHref;
      if (typeof href === 'undefined') {
        continue;
      }
      links[i].setAttribute('href', contentUrl(href, links[i]._kId, links[i]._kTitle));
    }
  }

  function initNoImageModeToggle() {
    var input = byId('no-image-mode');
    if (!input) {
      return;
    }
    input.checked = noImageMode;
    /* 原脚本监听 change；旧 IE 的 checkbox change 只在失焦时触发，这里用 click 兼容 */
    addEvent(input, 'click', function () {
      noImageMode = !!input.checked;
      input.checked = noImageMode;
      writeCookie('k_no_img', noImageMode ? '1' : '0');
      refreshListLinks();
    });
  }

  function initListPage() {
    var listEl = byId('list');
    if (!listEl) {
      return;
    }
    var statusEl = byId('status');
    initNoImageModeToggle();

    fetchFeed(function (ok, docNode, reason) {
      if (!ok) {
        if (reason === 'no_xhr') {
          setText(statusEl, '此浏览器不支持网络请求。');
        } else if (reason === 'parse') {
          setText(statusEl, '无法解析 atom.xml');
        } else if (reason === 'timeout') {
          setText(statusEl, '请求 /atom.xml 超时。');
        } else if (reason && reason.indexOf('http_') === 0) {
          setText(statusEl, '加载 atom.xml 失败，HTTP 状态：' + reason.substring(5));
        } else {
          setText(statusEl, '请求 atom.xml 时发生错误');
        }
        return;
      }
      renderEntries(collectEntries(docNode));
    });
  }

  /* ------------------------------------------------------------------ *
   * 7. 文章内容页（content.html，DOM 与原页面一致）
   * ------------------------------------------------------------------ */

  function findEntry(entries, params) {
    var i;
    var href;
    var id;
    var title;
    for (i = 0; i < entries.length; i++) {
      href = readLink(entries[i]);
      id = readId(entries[i]);
      title = readTitle(entries[i]);
      if (params.id && (params.id === id || params.id === href)) {
        return entries[i];
      }
      if (params.href && (params.href === href || params.href === id)) {
        return entries[i];
      }
      if (params.title && params.title === title) {
        return entries[i];
      }
    }
    /* 宽松匹配：链接包含关系（原脚本的兜底逻辑） */
    for (i = 0; i < entries.length; i++) {
      href = readLink(entries[i]);
      id = readId(entries[i]);
      if (params.href && href && (href.indexOf(params.href) !== -1 || params.href.indexOf(href) !== -1)) {
        return entries[i];
      }
      if (params.id && id && (id.indexOf(params.id) !== -1 || params.id.indexOf(id) !== -1)) {
        return entries[i];
      }
    }
    return null;
  }

  /* 从主题文章页（.mdui-card-content）里取出正文 HTML，供 feed 中没有该条目时兜底 */
  function extractContentFromPage(htmlText) {
    var holder = doc.createElement('div');
    try {
      holder.innerHTML = htmlText;
    } catch (e1) {
      return '';
    }
    var found = null;
    var all = holder.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) {
      var cls = ' ' + (all[i].className ? String(all[i].className) : '') + ' ';
      if (cls.indexOf(' mdui-card-content ') !== -1) {
        found = all[i];
        break;
      }
    }
    if (!found) {
      return '';
    }
    var html = found.innerHTML ? found.innerHTML : '';
    html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    html = html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
    return html;
  }

  function renderEntryBody(articleEl, out, bodyHtml) {
    setInnerHtml(articleEl, out + bodyHtml);
  }

  function loadExternalAndShow(articleEl, statusEl, out, href) {
    var xhr = createXHR();
    if (!xhr) {
      setInnerHtml(articleEl, out + '<p>此浏览器不支持加载外部页面，请打开：' + escapeHTML(href) + '</p>');
      hide(statusEl);
      return;
    }
    try {
      xhr.open('GET', href, true);
      var timer = win.setTimeout(function () {
        try {
          xhr.abort();
        } catch (e1) {
          /* 忽略 */
        }
        setInnerHtml(articleEl, out + '<p>加载远程页面超时，请打开：' + escapeHTML(href) + '</p>');
        hide(statusEl);
      }, REQUEST_TIMEOUT);
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) {
          return;
        }
        try {
          if (timer) {
            win.clearTimeout(timer);
          }
        } catch (e2) {
          /* 忽略 */
        }
        var status = 0;
        try {
          status = xhr.status;
        } catch (e3) {
          status = 0;
        }
        if ((status >= 200 && status < 300) || status === 0) {
          var text = '';
          try {
            text = xhr.responseText || '';
          } catch (e4) {
            text = '';
          }
          var inner = extractContentFromPage(text);
          if (!inner) {
            setInnerHtml(articleEl, out + '<p>无法从原页面中提取正文，请打开：<a href="' + escapeHTML(href) + '">' + escapeHTML(href) + '</a></p>');
            hide(statusEl);
            return;
          }
          renderEntryBody(articleEl, out, prepareHtml(inner));
          hide(statusEl);
        } else {
          setInnerHtml(articleEl, out + '<p>远程页面加载失败，HTTP：' + status + '。请打开：<a href="' + escapeHTML(href) + '">' + escapeHTML(href) + '</a></p>');
          hide(statusEl);
        }
      };
      xhr.send(null);
    } catch (e5) {
      setInnerHtml(articleEl, out + '<p>加载外部页面时出错，请打开：' + escapeHTML(href) + '</p>');
      hide(statusEl);
    }
  }

  function renderEntry(articleEl, statusEl, entry) {
    var title = readTitle(entry) || '（无标题）';
    var published = readPublished(entry);
    var cats = readCategories(entry);
    var body = readContent(entry);
    if (!trimText(body)) {
      body = readSummary(entry);
    }

    /* 与原脚本 dom 输出顺序一致：h2 标题 → categories → meta → 正文 */
    var out = '<h2>' + escapeHTML(title) + '</h2>';
    if (cats.length) {
      out += '<div class="categories">' + '分类：' + escapeHTML(cats.join(', ')) + '</div>';
    }
    out += '<div class="meta">' + escapeHTML(published || '') + '</div>';

    try {
      doc.title = title + ' - 老史尬侃 兼容模式 视图';
    } catch (e1) {
      /* 忽略 */
    }

    if (trimText(body)) {
      renderEntryBody(articleEl, out, prepareHtml(body));
      hide(statusEl);
      return;
    }

    var href = readLink(entry);
    if (href) {
      setInnerHtml(articleEl, out + '<p>文章没有内嵌正文，尝试加载外部页面…</p>');
      loadExternalAndShow(articleEl, statusEl, out, href);
      return;
    }
    setInnerHtml(articleEl, out + '<div class="summary">' + prepareHtml(readSummary(entry)) + '</div>');
    hide(statusEl);
  }

  function tryLoadHref(articleEl, statusEl, href) {
    if (href) {
      setInnerHtml(articleEl, '<p>未在 feed 中找到条目，尝试直接加载链接：' + escapeHTML(href) + '</p>');
      loadExternalAndShow(articleEl, statusEl, '', href);
    } else {
      setText(statusEl, '未找到对应文章。');
    }
  }

  function initContentPage() {
    var articleEl = byId('article');
    if (!articleEl) {
      return;
    }
    var statusEl = byId('status');
    var params = parseQuery();

    if (!params.id && !params.href && !params.title && !params.url) {
      setText(statusEl, '未提供 url、id 或 href 参数。请返回文章列表重新选择。');
      return;
    }

    if (params.noimg && boolFromString(params.noimg)) {
      noImageMode = true;
    }

    if (params.href) {
      var h = params.href;
      if (h.charAt(0) === '/') {
        params.href = win.location.protocol + '//' + win.location.host + h;
      } else if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(h) && /^\d{4}\/\d{2}\/\d{2}\//.test(h)) {
        params.href = win.location.protocol + '//' + win.location.host + '/' + h;
      }
    }

    fetchFeed(function (ok, docNode, reason) {
      if (!ok) {
        if (reason === 'no_xhr') {
          setText(statusEl, '此浏览器不支持网络请求');
        } else if (reason === 'parse') {
          setText(statusEl, '解析 atom.xml 失败');
        } else if (reason === 'timeout') {
          setText(statusEl, '请求 atom.xml 超时');
        } else if (reason && reason.indexOf('http_') === 0) {
          setText(statusEl, '加载 atom.xml 失败，HTTP：' + reason.substring(5));
        } else {
          setText(statusEl, '请求 atom.xml 时出错');
        }
        return;
      }
      var entries = collectEntries(docNode);
      var entry = findEntry(entries, params);
      if (entry) {
        renderEntry(articleEl, statusEl, entry);
        return;
      }
      if (params.id || params.href || params.title) {
        tryLoadHref(articleEl, statusEl, params.href);
        return;
      }
      setText(statusEl, '未找到对应文章。');
    });
  }

  /* ------------------------------------------------------------------ *
   * 8. 触摸 .active 反馈（原页面头部内联的 holo-touch 脚本，ES3 改写）
   * ------------------------------------------------------------------ */

  function addActiveClass(el) {
    if ((' ' + el.className + ' ').indexOf(' active ') === -1) {
      el.className = el.className ? el.className + ' active' : 'active';
    }
  }

  function removeActiveClass(el) {
    el.className = (' ' + el.className + ' ').replace(/ active /g, ' ').replace(/^ +| +$/g, '');
  }

  function initTouchFeedback() {
    var names = ['button', 'select', 'input'];
    var types = ['button', 'checkbox', 'radio', 'range', 'reset', 'submit'];
    var targets = [];
    var n;
    var i;

    for (n = 0; n < names.length; n++) {
      var els = doc.getElementsByTagName(names[n]);
      for (i = 0; i < els.length; i++) {
        var tag = String(els[i].tagName || '').toLowerCase();
        var type = String(els[i].type || '').toLowerCase();
        var hit = false;
        var j;
        if (tag === 'button' || tag === 'select') {
          hit = true;
        }
        for (j = 0; j < types.length; j++) {
          if (type === types[j]) {
            hit = true;
          }
        }
        if (hit) {
          targets[targets.length] = els[i];
        }
      }
    }

    function onStart(e) {
      var target = eventTarget(e);
      if (target) {
        addActiveClass(target);
      }
    }

    function onEnd(e) {
      var target = eventTarget(e);
      if (target) {
        removeActiveClass(target);
      }
    }

    for (i = 0; i < targets.length; i++) {
      addEvent(targets[i], 'touchstart', onStart);
      addEvent(targets[i], 'touchend', onEnd);
      addEvent(targets[i], 'touchcancel', onEnd);
    }
  }

  /* ------------------------------------------------------------------ *
   * 9. 兼容提示条 / 现代层样式
   * ------------------------------------------------------------------ */

  /* 原页面内联的提示条脚本：特性齐全时提示条变绿（ES3 等价实现） */
  function initCompatBanner() {
    var banner = byId('compat-banner');
    if (!banner) {
      return;
    }
    var allOk = true;
    try {
      if (typeof win.Promise === 'undefined' || typeof win.Promise.resolve !== 'function') {
        allOk = false;
      }
      if (typeof win.fetch !== 'function') {
        allOk = false;
      }
      if (typeof Object.assign !== 'function') {
        allOk = false;
      }
      if (!Array.prototype.find) {
        allOk = false;
      }
      if (typeof doc.querySelector !== 'function') {
        allOk = false;
      }
      if (typeof win.addEventListener !== 'function') {
        allOk = false;
      }
      if (typeof win.URLSearchParams !== 'function') {
        allOk = false;
      }
    } catch (e1) {
      allOk = false;
    }
    if (!allOk) {
      return;
    }
    try {
      banner.style.background = '#4CAF50';
      banner.style.color = '#fff';
    } catch (e2) {
      /* 忽略 */
    }
    setText(banner, '您的浏览器支持访问更加先进的页面。');
  }

  function appendStylesheet(href) {
    var head = doc.getElementsByTagName('head')[0];
    if (!head) {
      return;
    }
    var link = doc.createElement('link');
    link.setAttribute('rel', 'stylesheet');
    link.setAttribute('type', 'text/css');
    link.setAttribute('href', href);
    head.appendChild(link);
  }

  /* 支持 CSS3 的浏览器：补回原版 Holo 样式 + 当前页面原来的适配块 */
  function loadModernStyles() {
    try {
      var probe = doc.createElement('div');
      var supported = false;
      if (typeof probe.style.borderRadius === 'string') {
        supported = true;
      } else if (typeof probe.style.MozBorderRadius === 'string') {
        supported = true;
      } else if (typeof probe.style.WebkitBorderRadius === 'string') {
        supported = true;
      }
      if (!supported) {
        return;
      }
      appendStylesheet(CSS_HOLO);
      if (byId('list')) {
        appendStylesheet(CSS_INDEX);
      } else if (byId('article')) {
        appendStylesheet(CSS_CONTENT);
      }
    } catch (e) {
      /* 现代层加载失败不影响 k-compat.css 的 CSS 2.1 基础排版 */
    }
  }

  /* ------------------------------------------------------------------ *
   * 10. 启动
   * ------------------------------------------------------------------ */

  function ready(fn) {
    if (doc.readyState === 'complete') {
      fn();
      return;
    }
    if (doc.addEventListener) {
      doc.addEventListener('DOMContentLoaded', fn, false);
      return;
    }
    addEvent(win, 'load', fn);
  }

  ready(function () {
    noImageMode = boolFromString(readCookie('k_no_img'));
    loadModernStyles();
    initCompatBanner();
    initListPage();
    initContentPage();
    /* 触摸反馈需在列表渲染后绑定，原脚本也是在 window load 时收集 */
    if (doc.readyState === 'complete') {
      initTouchFeedback();
    } else {
      addEvent(win, 'load', initTouchFeedback);
    }
  });

})(window, document);
