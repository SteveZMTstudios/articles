<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:atom="http://www.w3.org/2005/Atom"
  xmlns:content="http://purl.org/rss/1.0/modules/content/"
  xmlns:notice="http://www.stevezmt.top/ns/notice"
  xmlns:browser="https://blog.stevezmt.top/ns/feed-browser"
  exclude-result-prefixes="atom content notice browser">

  <xsl:output method="html" encoding="UTF-8" indent="no"/>
  <xsl:template match="notice:noscript" />
  <xsl:template match="/">
    <html lang="zh-CN">
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/>
        <meta http-equiv="X-UA-Compatible" content="IE=Edge,chrome=1"/>
        <meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no"/>
        <title><xsl:value-of select="/*[local-name()='feed']/*[local-name()='title'] | /*[local-name()='rss']/*[local-name()='channel']/*[local-name()='title']"/></title>
        <link rel="stylesheet" type="text/css" href="/feed.css"/>
      </head>
      <body>
        <header class="holo-actionBar">
          <button class="holo-title holo-up" onclick="location.href='/'">
            <img src="/k/rss.png" alt="RSS"/>
            <xsl:choose>
              <xsl:when test="/*[local-name()='rss']">RSS 预览</xsl:when>
              <xsl:otherwise>源 预览</xsl:otherwise>
            </xsl:choose>
          </button>
          <button style="float:right;" onclick="location.href='/atom.xml'">RSS XML</button>
          <button style="float:right;" onclick="location.href='/'">首页</button>
          <button style="float:right;" onclick="location.href='/k/'">兼容模式</button>
        </header>

        <div class="k-container">
          <h1 class="feed-header-title">
            <xsl:value-of select="/*[local-name()='feed']/*[local-name()='title'] | /*[local-name()='rss']/*[local-name()='channel']/*[local-name()='title']"/>
          </h1>

          <p class="subtitle" style="margin: 4px 0 8px;">
            <xsl:value-of select="/*[local-name()='feed']/*[local-name()='subtitle'] | /*[local-name()='rss']/*[local-name()='channel']/*[local-name()='description']"/>
          </p>

          <p class="meta" style="margin: 4px 0 12px;">
            最后更新:
            <xsl:call-template name="display-date">
              <xsl:with-param name="value" select="/*[local-name()='feed']/*[local-name()='updated'] | /*[local-name()='rss']/*[local-name()='channel']/*[local-name()='lastBuildDate']"/>
            </xsl:call-template>
            <xsl:text> | 条目: </xsl:text>
            <xsl:value-of select="count(/*[local-name()='feed']/*[local-name()='entry'] | /*[local-name()='rss']/*[local-name()='channel']/*[local-name()='item'])"/>
            <xsl:if test="/*[local-name()='feed']/*[local-name()='author']/*[local-name()='name'] | /*[local-name()='rss']/*[local-name()='channel']/*[local-name()='managingEditor']">
              <xsl:text> | 发布者: </xsl:text>
              <xsl:value-of select="/*[local-name()='feed']/*[local-name()='author']/*[local-name()='name'] | /*[local-name()='rss']/*[local-name()='channel']/*[local-name()='managingEditor']"/>
            </xsl:if>
          </p>

          <p class="meta" style="margin: 4px 0 12px;">
            <span>您正在查看的源包含频繁更新的内容。订阅源后，该源会添加到您的阅读器源列表中。该源的更新信息会自动下载到计算机，通过阅读器及其他程序可以查看这些信息。</span>
            <a href="https://support.microsoft.com/zh-CN/Outlook/what-are-rss-feeds" target="_blank" rel="noopener">进一步了解源。</a>
          </p>

          <p style="margin: 10px 0 16px;">
            <button onclick="location.href='/atom.xml'">订阅源 XML</button>
            <button id="copy-url-btn" style="display:none">复制链接</button>
            <button onclick="location.href='/'">返回站点首页</button>
            <button onclick="location.href='/k/'">进入兼容模式</button>
          </p>

          <ul class="holo-list" role="list">
            <xsl:choose>
              <xsl:when test="/*[local-name()='feed']">
                <xsl:for-each select="/*[local-name()='feed']/*[local-name()='entry']">
                  <xsl:call-template name="entry"/>
                </xsl:for-each>
              </xsl:when>
              <xsl:otherwise>
                <xsl:for-each select="/*[local-name()='rss']/*[local-name()='channel']/*[local-name()='item']">
                  <xsl:call-template name="entry"/>
                </xsl:for-each>
              </xsl:otherwise>
            </xsl:choose>
          </ul>

          <footer>
            <p>您正在以可视化的方式直接查看源。<a href="#">返回顶部</a><br/>© 框架设计和元素 由 <a href="https://stevezmt.top">Steve ZMT</a> 基于 Holo Design 设计。</p>
            <p class="feed-badge">
              <a href="http://validator.w3.org/feed/check.cgi?url=https%3A//blog.stevezmt.top/atom.xml"><img src="valid-atom.png" alt="[Valid Atom 1.0]" title="Validate my Atom 1.0 feed" /></a>
            </p>
          </footer>
        </div>

        <!-- Android 4.x 风格的新 Activity：干净布局的文章阅读页（由脚本填充并打开） -->
        <div class="entry-activity" id="entry-activity" role="dialog" aria-hidden="true">
          <header class="holo-actionBar">
            <button type="button" class="holo-title holo-up" id="entry-activity-up">
              <img src="/k/rss.png" alt=""/>
              <span id="entry-activity-title">阅读</span>
            </button>
            <button type="button" style="float:right;" id="entry-activity-original">阅读原文</button>
          </header>
          <div class="k-container">
            <div class="entry-body" id="entry-activity-body"></div>
          </div>
        </div>

        <script>
        <![CDATA[
        (function(){
          /* Touch active event helper for high compatibility */
          function addTouchListeners() {
            var inputElems = Array.prototype.slice.call(document.getElementsByTagName("button")).concat(
              Array.prototype.slice.call(document.getElementsByTagName("select"))).concat(
              Array.prototype.slice.call(document.getElementsByTagName("input")));
            if(document.querySelectorAll) {
              inputElems = inputElems.concat(
                Array.prototype.slice.call(document.querySelectorAll("*[role=\"button\"]")));
            }
            var elemTypes = ["button", "select"];
            var inputTypes = ["button", "checkbox", "radio", "range", "reset", "submit"];
            for(var i = 0; i < inputElems.length; i++) {
              if(elemTypes.indexOf(inputElems[i].tagName.toLowerCase()) !== -1 ||
                inputTypes.indexOf(String(inputElems[i].type || "").toLowerCase()) !== -1 ||
                (inputElems[i].getAttribute("role") && inputElems[i].getAttribute("role").toLowerCase() === "button")) {
                inputElems[i].addEventListener("touchstart", function(e){
                  if(this.classList) this.classList.add("active"); else this.className += " active";
                }, false);
                inputElems[i].addEventListener("touchend", function(e){
                  if(this.classList) this.classList.remove("active"); else this.className = this.className.replace(/\s*active/g, "");
                }, false);
                inputElems[i].addEventListener("touchcancel", function(e){
                  if(this.classList) this.classList.remove("active"); else this.className = this.className.replace(/\s*active/g, "");
                }, false);
              }
            }
          }

          if (window.addEventListener) {
            window.addEventListener("load", addTouchListeners, false);
          } else if (window.attachEvent) {
            window.attachEvent("onload", addTouchListeners);
          }

          /* Keyboard: Enter / Space acts like a click on role="button" items
             (entry rows, links, tabs). Clicking an entry row opens the reading Activity. */
          if (document.addEventListener) {
            document.addEventListener('keydown', function(e) {
              if ((e.key === 'Enter' || e.key === ' ' || e.keyCode === 13 || e.keyCode === 32) && e.target && e.target.getAttribute && e.target.getAttribute('role') === 'button') {
                if (e.preventDefault) e.preventDefault();
                else e.returnValue = false;
                if (e.target.click) e.target.click();
              }
            }, false);
          }

          /* Copy URL Button */
          var copyBtn = document.getElementById('copy-url-btn');
          if (copyBtn) {
            copyBtn.style.display = 'inline-block';
            var origText = copyBtn.textContent || copyBtn.innerText;
            copyBtn.onclick = function(e){
              if (e && e.preventDefault) e.preventDefault();
              var url = window.location.href;
              var done = function(){
                if (copyBtn.textContent) copyBtn.textContent = '复制成功';
                else copyBtn.innerText = '复制成功';
                setTimeout(function(){
                  if (copyBtn.textContent) copyBtn.textContent = origText;
                  else copyBtn.innerText = origText;
                }, 3000);
              };
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(url).then(done).catch(function(){
                  fallbackCopy(url, done);
                });
              } else {
                fallbackCopy(url, done);
              }
            };
          }

          function fallbackCopy(text, cb) {
            var t = document.createElement('textarea');
            t.value = text;
            t.style.cssText = 'position:fixed;left:-9999px';
            document.body.appendChild(t);
            t.select();
            try { document.execCommand('copy'); } catch(err){}
            document.body.removeChild(t);
            if (cb) cb();
          }

          /* ============================================================
             Article Activity：把文章预览清理后放进「新 Activity」式阅读页
             ============================================================ */
          var activityEl = document.getElementById('entry-activity');
          var activityBody = document.getElementById('entry-activity-body');
          var activityTitle = document.getElementById('entry-activity-title');
          var activityUpBtn = document.getElementById('entry-activity-up');
          var activityOriginalBtn = document.getElementById('entry-activity-original');
          var activityIsOpen = false;
          var activityHistoryPushed = false;
          var activityReturnFocus = null;
          var activityOriginalUrl = '';

          function addEvt(el, type, fn) {
            if (!el) return;
            if (el.addEventListener) el.addEventListener(type, fn, false);
            else if (el.attachEvent) el.attachEvent('on' + type, function () { fn(window.event); });
          }

          function closestTag(el, tagName) {
            tagName = tagName.toLowerCase();
            while (el && el.nodeType === 1) {
              if ((el.tagName || '').toLowerCase() === tagName) return el;
              el = el.parentNode;
            }
            return null;
          }

          function trimTextNode(el) {
            if (!el) return '';
            return String(el.textContent || el.innerText || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
          }

          /* Hexo 高亮块（figure.highlight + 双列表格）→ 干净的 pre > code */
          function flattenHighlight(fig) {
            var pre = fig.querySelector('td.code pre') || fig.querySelector('pre');
            var text = '';
            if (pre) {
              var lines = pre.querySelectorAll ? pre.querySelectorAll('.line') : [];
              if (lines && lines.length) {
                var arr = [];
                for (var i = 0; i < lines.length; i++) arr.push(lines[i].textContent || '');
                text = arr.join('\n');
              } else {
                text = pre.textContent || '';
              }
            } else {
              text = fig.textContent || '';
            }
            var newPre = document.createElement('pre');
            var code = document.createElement('code');
            code.textContent = text;
            newPre.appendChild(code);
            return newPre;
          }

          /* 清理文章 HTML 中会破坏阅读布局的部分，只保留正文 */
          function cleanArticleContent(source) {
            var root = source.cloneNode(true);
            var i, j, el, attrName;
            var drop = root.querySelectorAll('script, style, link, meta, base, noscript, iframe, object, embed, form, input, button, select, textarea, canvas, video, audio');
            for (i = drop.length - 1; i >= 0; i--) {
              if (drop[i].parentNode) drop[i].parentNode.removeChild(drop[i]);
            }
            var figs = root.querySelectorAll('figure.highlight');
            for (i = figs.length - 1; i >= 0; i--) {
              if (figs[i].parentNode) figs[i].parentNode.replaceChild(flattenHighlight(figs[i]), figs[i]);
            }
            var headerlinks = root.querySelectorAll('a.headerlink');
            for (i = headerlinks.length - 1; i >= 0; i--) {
              if (headerlinks[i].parentNode) headerlinks[i].parentNode.removeChild(headerlinks[i]);
            }
            var elements = root.querySelectorAll('*');
            for (i = 0; i < elements.length; i++) {
              el = elements[i];
              if (!el.attributes) continue;
              for (j = el.attributes.length - 1; j >= 0; j--) {
                attrName = el.attributes[j] ? el.attributes[j].name : '';
                if (!attrName) continue;
                var lower = attrName.toLowerCase();
                if (lower === 'id' || lower === 'style' || lower.indexOf('on') === 0 || lower.indexOf('data-') === 0) {
                  el.removeAttribute(attrName);
                }
              }
            }
            var tables = root.querySelectorAll('table');
            for (i = 0; i < tables.length; i++) {
              var table = tables[i];
              if (!table.parentNode) continue;
              var wrap = document.createElement('div');
              wrap.className = 'entry-body-tablewrap';
              table.parentNode.insertBefore(wrap, table);
              wrap.appendChild(table);
            }
            return root;
          }

          function openArticleActivity(trigger) {
            if (!activityEl || !activityBody || !trigger) return;
            var li = closestTag(trigger, 'li');
            if (!li) return;
            var bodyEl = li.querySelector('.entry-body');
            if (!bodyEl) return;

            /* 取出正文节点（排除展开态里的「阅读原文」操作行；原 XSLT 的 browser:html 分支没有 .entry-body-html 包装） */
            var contentSource = document.createElement('div');
            for (var k = 0; k < bodyEl.childNodes.length; k++) {
              var node = bodyEl.childNodes[k];
              if (node.nodeType === 1) {
                var nodeCls = ' ' + (node.className || '') + ' ';
                if (nodeCls.indexOf(' entry-read-original ') !== -1) continue;
                if (nodeCls.indexOf(' entry-body-html ') !== -1) {
                  for (var m = 0; m < node.childNodes.length; m++) contentSource.appendChild(node.childNodes[m].cloneNode(true));
                  continue;
                }
              }
              contentSource.appendChild(node.cloneNode(true));
            }

            while (activityBody.firstChild) activityBody.removeChild(activityBody.firstChild);

            var titleEl = li.querySelector('.entry-button .item');
            var titleText = trimTextNode(titleEl) || '阅读';

            /* 阅读页正文顶部的文章标题（位于 meta 之上） */
            var heading = document.createElement('h1');
            heading.textContent = titleText;
            activityBody.appendChild(heading);

            var metaEl = li.querySelector('.entry-button .meta');
            var catsEl = li.querySelector('.entry-button .categories');
            var infoParts = [];
            if (trimTextNode(metaEl)) infoParts.push(trimTextNode(metaEl));
            if (trimTextNode(catsEl)) infoParts.push(trimTextNode(catsEl));
            if (infoParts.length) {
              var info = document.createElement('div');
              info.className = 'meta';
              info.textContent = infoParts.join('  ·  ');
              activityBody.appendChild(info);
            }

            activityBody.appendChild(cleanArticleContent(contentSource));

            if (activityTitle) activityTitle.textContent = titleText;

            var originalLink = li.querySelector('.entry-read-original');
            activityOriginalUrl = originalLink ? (originalLink.getAttribute('href') || '') : '';
            if (activityOriginalBtn) activityOriginalBtn.style.display = activityOriginalUrl ? '' : 'none';

            activityReturnFocus = trigger;
            activityEl.className = 'entry-activity is-open';
            activityEl.setAttribute('aria-hidden', 'false');
            activityEl.scrollTop = 0;
            try { document.body.style.overflow = 'hidden'; } catch (e1) {}
            activityIsOpen = true;

            try {
              if (window.history && window.history.pushState) {
                window.history.pushState({ entryActivity: 1 }, '');
                activityHistoryPushed = true;
              }
            } catch (e2) {
              activityHistoryPushed = false;
            }

            if (activityUpBtn && activityUpBtn.focus) activityUpBtn.focus();
          }

          function closeArticleActivity(fromHistory) {
            if (!activityEl || !activityIsOpen) return;
            activityIsOpen = false;
            activityEl.className = 'entry-activity';
            activityEl.setAttribute('aria-hidden', 'true');
            try { document.body.style.overflow = ''; } catch (e1) {}
            if (activityReturnFocus && activityReturnFocus.focus) activityReturnFocus.focus();
            activityReturnFocus = null;
            if (!fromHistory && activityHistoryPushed) {
              activityHistoryPushed = false;
              try { window.history.back(); } catch (e2) {}
            }
          }

          function initArticleActivity() {
            if (!activityEl) return;
            /* 点击列表项（label.entry-button）直接进入阅读页，不再在列表里展开正文 */
            var openers = document.querySelectorAll('.holo-list li .entry-button');
            for (var i = 0; i < openers.length; i++) {
              addEvt(openers[i], 'click', function (e) {
                if (e && e.preventDefault) e.preventDefault();
                openArticleActivity(this);
              });
            }
            addEvt(activityUpBtn, 'click', function (e) {
              if (e && e.preventDefault) e.preventDefault();
              closeArticleActivity(false);
            });
            addEvt(activityOriginalBtn, 'click', function (e) {
              if (e && e.preventDefault) e.preventDefault();
              if (activityOriginalUrl) window.open(activityOriginalUrl, '_blank');
            });
            addEvt(document, 'keydown', function (e) {
              if (!activityIsOpen) return;
              var code = e.keyCode || e.which;
              if (code === 27 || e.key === 'Escape') {
                if (e.preventDefault) e.preventDefault();
                closeArticleActivity(false);
              }
            });
            addEvt(window, 'popstate', function () {
              if (activityIsOpen) closeArticleActivity(true);
            });
          }

          initArticleActivity();
        })();
        ]]>
        </script>
      </body>
    </html>
  </xsl:template>

  <xsl:template name="entry">
    <xsl:variable name="entry-url">
      <xsl:choose>
        <xsl:when test="*[local-name()='link']/@href">
          <xsl:value-of select="*[local-name()='link'][not(@rel) or @rel='alternate'][1]/@href"/>
        </xsl:when>
        <xsl:when test="*[local-name()='link']">
          <xsl:value-of select="*[local-name()='link'][1]"/>
        </xsl:when>
        <xsl:otherwise>
          <xsl:value-of select="*[local-name()='id'] | *[local-name()='guid']"/>
        </xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    <xsl:variable name="toggle-id" select="concat('entry-', generate-id())"/>

    <li>
      <input class="entry-toggle" type="checkbox" id="{$toggle-id}"/>
      <label class="entry-button has-indicator" for="{$toggle-id}" role="button" tabindex="0">
        <div class="item">
          <xsl:value-of select="*[local-name()='title']"/>
        </div>
        <div class="meta">
          <xsl:call-template name="display-date">
            <xsl:with-param name="value" select="*[local-name()='published'] | *[local-name()='pubDate']"/>
          </xsl:call-template>
          <xsl:if test="*[local-name()='updated']">
            <xsl:text> | 更新: </xsl:text>
            <xsl:call-template name="display-date">
              <xsl:with-param name="value" select="*[local-name()='updated']"/>
            </xsl:call-template>
          </xsl:if>
        </div>
        <xsl:if test="*[local-name()='category']">
          <div class="categories">
            <xsl:text>分类：</xsl:text>
            <xsl:for-each select="*[local-name()='category']">
              <xsl:choose>
                <xsl:when test="@term"><xsl:value-of select="@term"/></xsl:when>
                <xsl:otherwise><xsl:value-of select="."/></xsl:otherwise>
              </xsl:choose>
              <xsl:if test="position() != last()">, </xsl:if>
            </xsl:for-each>
          </div>
        </xsl:if>
        <xsl:if test="*[local-name()='summary'] or *[local-name()='description']">
          <div class="summary">
            <xsl:call-template name="clean-text">
              <xsl:with-param name="text">
                <xsl:call-template name="strip-html">
                  <xsl:with-param name="text" select="*[local-name()='summary'] | *[local-name()='description']"/>
                </xsl:call-template>
              </xsl:with-param>
            </xsl:call-template>
          </div>
        </xsl:if>
      </label>
      <div class="entry-body">
        <a class="entry-read-original" role="button" href="{normalize-space($entry-url)}">
          阅读原文
        </a>
        <xsl:choose>
          <xsl:when test="*[local-name()='html' and namespace-uri()='https://blog.stevezmt.top/ns/feed-browser']/*">
            <xsl:apply-templates select="*[local-name()='html' and namespace-uri()='https://blog.stevezmt.top/ns/feed-browser']/*/*" mode="html"/>
          </xsl:when>
          <xsl:when test="*[local-name()='content']">
            <xsl:call-template name="emit-html-text">
              <xsl:with-param name="text" select="*[local-name()='content']"/>
            </xsl:call-template>
          </xsl:when>
          <xsl:when test="*[local-name()='encoded']">
            <xsl:call-template name="emit-html-text">
              <xsl:with-param name="text" select="*[local-name()='encoded']"/>
            </xsl:call-template>
          </xsl:when>
          <xsl:when test="*[local-name()='summary']">
            <xsl:call-template name="emit-html-text">
              <xsl:with-param name="text" select="*[local-name()='summary']"/>
            </xsl:call-template>
          </xsl:when>
          <xsl:otherwise>
            <xsl:call-template name="emit-html-text">
              <xsl:with-param name="text" select="*[local-name()='description']"/>
            </xsl:call-template>
          </xsl:otherwise>
        </xsl:choose>
      </div>
    </li>
  </xsl:template>

  <xsl:template name="emit-html-text">
    <xsl:param name="text"/>
    <div class="entry-body-html">
      <xsl:value-of select="$text" disable-output-escaping="yes"/>
    </div>
  </xsl:template>

  <!-- ISO-8601 → 2026-05-28 18:18；RSS 的 pubDate 原样输出 -->
  <xsl:template name="display-date">
    <xsl:param name="value"/>
    <xsl:variable name="trimmed" select="normalize-space($value)"/>
    <xsl:choose>
      <xsl:when test="string-length($trimmed) &gt;= 16 and contains($trimmed, 'T')">
        <xsl:value-of select="concat(substring($trimmed, 1, 10), ' ', substring($trimmed, 12, 5))"/>
      </xsl:when>
      <xsl:when test="string-length($trimmed) &gt; 0">
        <xsl:value-of select="$trimmed"/>
      </xsl:when>
      <xsl:otherwise>—</xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <xsl:template name="strip-html">
    <xsl:param name="text"/>
    <xsl:choose>
      <xsl:when test="contains($text, '&lt;')">
        <xsl:value-of select="substring-before($text, '&lt;')"/>
        <xsl:variable name="after-open" select="substring-after($text, '&lt;')"/>
        <xsl:choose>
          <xsl:when test="contains($after-open, '&gt;')">
            <xsl:text> </xsl:text>
            <xsl:call-template name="strip-html">
              <xsl:with-param name="text" select="substring-after($after-open, '&gt;')"/>
            </xsl:call-template>
          </xsl:when>
          <xsl:otherwise>
            <xsl:text> </xsl:text>
          </xsl:otherwise>
        </xsl:choose>
      </xsl:when>
      <xsl:otherwise>
        <xsl:value-of select="$text"/>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <xsl:template match="*" mode="html">
    <xsl:element name="{local-name()}">
      <xsl:for-each select="@*">
        <xsl:attribute name="{local-name()}">
          <xsl:value-of select="."/>
        </xsl:attribute>
      </xsl:for-each>
      <xsl:apply-templates select="node()" mode="html"/>
    </xsl:element>
  </xsl:template>

  <xsl:template match="text()" mode="html">
    <xsl:value-of select="."/>
  </xsl:template>

  <xsl:template match="comment()|processing-instruction()" mode="html"/>

  <xsl:template name="clean-text">
    <xsl:param name="text"/>
    <xsl:variable name="nbsp">
      <xsl:call-template name="replace-string">
        <xsl:with-param name="text" select="$text"/>
        <xsl:with-param name="search" select="'&amp;nbsp;'"/>
        <xsl:with-param name="replace" select="' '"/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:variable name="amp">
      <xsl:call-template name="replace-string">
        <xsl:with-param name="text" select="$nbsp"/>
        <xsl:with-param name="search" select="'&amp;amp;'"/>
        <xsl:with-param name="replace" select="'&amp;'"/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:variable name="lt">
      <xsl:call-template name="replace-string">
        <xsl:with-param name="text" select="$amp"/>
        <xsl:with-param name="search" select="'&amp;lt;'"/>
        <xsl:with-param name="replace" select="'&lt;'"/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:variable name="gt">
      <xsl:call-template name="replace-string">
        <xsl:with-param name="text" select="$lt"/>
        <xsl:with-param name="search" select="'&amp;gt;'"/>
        <xsl:with-param name="replace" select="'&gt;'"/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:variable name="quot">
      <xsl:call-template name="replace-string">
        <xsl:with-param name="text" select="$gt"/>
        <xsl:with-param name="search" select="'&amp;quot;'"/>
        <xsl:with-param name="replace" select="'&quot;'"/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:variable name="apos">
      <xsl:call-template name="replace-string">
        <xsl:with-param name="text" select="$quot"/>
        <xsl:with-param name="search" select='"&amp;#39;"'/>
        <xsl:with-param name="replace" select='"&apos;"'/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:variable name="slash">
      <xsl:call-template name="replace-string">
        <xsl:with-param name="text" select="$apos"/>
        <xsl:with-param name="search" select="'&amp;#x2F;'"/>
        <xsl:with-param name="replace" select="'/'"/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:value-of select="normalize-space($slash)"/>
  </xsl:template>

  <xsl:template name="replace-string">
    <xsl:param name="text"/>
    <xsl:param name="search"/>
    <xsl:param name="replace"/>
    <xsl:choose>
      <xsl:when test="$search != '' and contains($text, $search)">
        <xsl:value-of select="substring-before($text, $search)"/>
        <xsl:value-of select="$replace"/>
        <xsl:call-template name="replace-string">
          <xsl:with-param name="text" select="substring-after($text, $search)"/>
          <xsl:with-param name="search" select="$search"/>
          <xsl:with-param name="replace" select="$replace"/>
        </xsl:call-template>
      </xsl:when>
      <xsl:otherwise>
        <xsl:value-of select="$text"/>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>
</xsl:stylesheet>
