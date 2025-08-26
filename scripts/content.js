// content.js
(() => {
  const SELECTOR = 'div[data-message-author-role="user"][data-message-id]';
  let pageKey = `${location.origin}${location.pathname}`;
  const sidebarId = 'cpb-sidebar';
  const minimapId = 'cpb-minimap';
  const resizeHandleId = 'cpb-resize-handle';
  let sidebarWidth = 360; // Default width
  let minimapWidth = 80; // Default minimap width

  // Function to find a link by href containing specific string
  function findLinkByHref(searchString) {
    const link = document.querySelector(`#history aside a[href*="${searchString}"]`);
    return link;
  }

  function getChatTitle() {
    const link = findLinkByHref(pageKey);
    if (link) {
      const titleSpan = link.querySelector('span[dir="auto"]');
      return titleSpan ? titleSpan.textContent.trim() : 'Untitled Chat';
    }
    return 'Current Chat';
  }

  // Watch for URL changes
  let currentUrl = location.href;
  function detectUrlChange() {
    if (location.href !== currentUrl) {
      currentUrl = location.href;
      pageKey = `${location.origin}${location.pathname}`;
      
      known.clear();
      refreshBookmarksList();
      refreshMinimap();
      
      setTimeout(async () => {
        await collectAndSetAllPrompts();
        refreshBookmarksList();
        refreshMinimap();
      }, 1000);
      
      console.log(`Page changed to: ${pageKey}`);
    }
  }

  setInterval(detectUrlChange, 500);
  window.addEventListener('popstate', () => {
    setTimeout(detectUrlChange, 100);
  });

  // Create and inject bookmarks sidebar (without tabs)
  function injectSidebar() {
    if (document.getElementById(sidebarId)) return;

    const sidebar = document.createElement('div');
    sidebar.id = sidebarId;
    sidebar.style.cssText = `
      position: fixed;
      top: 0;
      right: ${minimapWidth + 10}px;
      width: ${sidebarWidth}px;
      height: 100vh;
      z-index: 2147483647;
      background: #1f2937;
      color: white;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      box-shadow: 0 0 12px rgba(0,0,0,0.3);
      overflow-y: auto;
      border-left: 1px solid #374151;
      min-width: 250px;
      max-width: 600px;
      display: flex;
      flex-direction: column;
    `;

    const chatTitle = getChatTitle();

    // Create resize handle
    const resizeHandle = document.createElement('div');
    resizeHandle.id = resizeHandleId;
    resizeHandle.style.cssText = `
      position: absolute;
      left: 0;
      top: 0;
      width: 5px;
      height: 100%;
      cursor: ew-resize;
      background: transparent;
      z-index: 2147483648;
    `;
    resizeHandle.title = 'Drag to resize';

    // Create sidebar content (bookmarks only)
    sidebar.innerHTML = `
      <div style="padding: 16px; border-bottom: 1px solid #374151; flex-shrink: 0;">
        <h3 style="margin: 0 0 8px 0; font-size: 16px; font-weight: 600;">Prompt Bookmarks</h3>
        <div style="font-size: 11px; color: #9ca3af; margin-bottom: 12px; word-break: break-all;">
          ${chatTitle}
        </div>
      </div>
      
      <!-- Bookmarks Content -->
      <div id="bookmarks-content" style="flex: 1; overflow-y: auto; padding: 8px;"></div>
    `;

    sidebar.appendChild(resizeHandle);
    document.documentElement.appendChild(sidebar);

    // Add resize functionality
    setupResizeHandle(resizeHandle, sidebar);

    // Initial load
    refreshBookmarksList();
  }

  // Create and inject minimap (separate from sidebar)
  function injectMinimap() {
    if (document.getElementById(minimapId)) return;

    const minimap = document.createElement('div');
    minimap.id = minimapId;
    minimap.style.cssText = `
      position: fixed;
      top: 0;
      right: 0;
      width: ${minimapWidth}px;
      height: 100vh;
      z-index: 2147483646;
      background: #1f2937;
      border-left: 1px solid #374151;
      overflow: hidden;
    `;

    // Create minimap content container
    const minimapContent = document.createElement('div');
    minimapContent.id = 'minimap-content';
    minimapContent.style.cssText = `
      position: relative;
      width: 100%;
      height: 100%;
      background: #374151;
    `;

    minimap.appendChild(minimapContent);
    document.documentElement.appendChild(minimap);

    // Initial minimap load
    refreshMinimap();
  }

  // Setup resize handle functionality
  function setupResizeHandle(handle, sidebar) {
    let isResizing = false;
    let startX = 0;
    let startWidth = 0;

    handle.addEventListener('mousedown', (e) => {
      isResizing = true;
      startX = e.clientX;
      startWidth = parseInt(window.getComputedStyle(sidebar).width, 10);
      
      handle.style.background = 'rgba(59, 130, 246, 0.5)';
      document.body.style.cursor = 'ew-resize';
      document.body.style.userSelect = 'none';
      
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!isResizing) return;
      
      const deltaX = startX - e.clientX;
      const newWidth = Math.max(250, Math.min(600, startWidth + deltaX));
      
      sidebar.style.width = `${newWidth}px`;
      sidebarWidth = newWidth;
      
      // Update sidebar position to account for minimap
      sidebar.style.right = `${minimapWidth + 10}px`;
    });

    document.addEventListener('mouseup', () => {
      if (!isResizing) return;
      
      isResizing = false;
      handle.style.background = 'transparent';
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      
      chrome.storage.local.set({ sidebarWidth: sidebarWidth });
    });

    chrome.storage.local.get({ sidebarWidth: 360 }, (result) => {
      sidebarWidth = result.sidebarWidth;
      sidebar.style.width = `${sidebarWidth}px`;
      sidebar.style.right = `${minimapWidth + 10}px`;
    });
  }

  // Add sanitization function
  function sanitizeText(text) {
    if (!text || typeof text !== 'string') {
      return '';
    }
    
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Refresh the bookmarks list
  async function refreshBookmarksList() {
    const container = document.getElementById('bookmarks-content');
    if (!container) return;

    const bookmarks = await getAllBookmarks();
    
    if (bookmarks.length === 0) {
      container.innerHTML = '<div style="text-align: center; color: #9ca3af; padding: 20px;">No bookmarks for this page</div>';
      return;
    }

    container.innerHTML = bookmarks.map((bookmark, index) => `
      <div 
      class="scroll-to-btn"
      style="
        background: #374151;
        margin-bottom: 8px;
        padding: 12px;
        border-radius: 6px;
        border-left: 3px solid #3b82f6;
        cursor: pointer;
        transition: background 0.2s;
      " data-bookmark-id="${bookmark.id}" class="bookmark-item">
        <div style="font-size: 12px; color: #9ca3af; margin-bottom: 4px;">
          ${new Date(bookmark.ts).toLocaleString()}
        </div>
        <div style="line-height: 1.4; margin-bottom: 8px; word-wrap: break-word;">${sanitizeText(bookmark.preview)}</div>
      </div>
    `).join('');

    // Add click handlers
    container.querySelectorAll('.scroll-to-btn').forEach((btn, index) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        scrollToMessage(bookmarks[index].id);
      });
    });

    // Hover effects
    container.querySelectorAll('.bookmark-item').forEach(item => {
      item.addEventListener('mouseenter', () => {
        item.style.background = '#4b5563';
      });
      item.addEventListener('mouseleave', () => {
        item.style.background = '#374151';
      });
    });
  }

  // Enhanced viewport indicator with better visibility and drag functionality
  function addViewportIndicator() {
    const container = document.getElementById('minimap-content');
    if (!container) return;

    // Remove existing indicator
    const existingIndicator = container.querySelector('.viewport-indicator');
    if (existingIndicator) {
      existingIndicator.remove();
    }

    // Calculate total content height
    const body = document.body;
    const html = document.documentElement;
    const totalContentHeight = Math.max(body.scrollHeight, body.offsetHeight, html.clientHeight, html.scrollHeight, html.offsetHeight);
    
    const viewportHeight = window.innerHeight;
    const scrollTop = window.scrollY;
    const minimapHeight = container.offsetHeight;
    
    // Scale to minimap container height
    const indicatorTop = (scrollTop / totalContentHeight) * minimapHeight;
    const indicatorHeight = Math.max((viewportHeight / totalContentHeight) * minimapHeight, 20); // min 20px for visibility

    const indicator = document.createElement('div');
    indicator.className = 'viewport-indicator';
    indicator.style.cssText = `
      position: absolute;
      top: ${indicatorTop}px;
      left: 0;
      width: 100%;
      height: ${indicatorHeight}px;
      background: rgba(255, 235, 59, 0.3);
      border: 2px solid #fbbf24;
      box-shadow: 0 0 10px rgba(255, 235, 59, 0.5);
      cursor: grab;
      z-index: 15;
      transition: all 0.2s ease;
    `;

    // Add drag functionality
    let isDragging = false;
    let startY = 0;
    let startScrollTop = 0;

    indicator.addEventListener('mousedown', (e) => {
      isDragging = true;
      startY = e.clientY;
      startScrollTop = window.scrollY;
      indicator.style.cursor = 'grabbing';
      indicator.style.background = 'rgba(255, 235, 59, 0.5)';
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      
      const deltaY = e.clientY - startY;
      const scrollRatio = deltaY / minimapHeight;
      const newScrollTop = startScrollTop + (scrollRatio * totalContentHeight);
      
      window.scrollTo(0, Math.max(0, Math.min(newScrollTop, totalContentHeight - viewportHeight)));
    });

    document.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        indicator.style.cursor = 'grab';
        indicator.style.background = 'rgba(255, 235, 59, 0.3)';
      }
    });

    // Hover effects
    indicator.addEventListener('mouseenter', () => {
      indicator.style.background = 'rgba(255, 235, 59, 0.4)';
      indicator.style.borderColor = '#f59e0b';
    });

    indicator.addEventListener('mouseleave', () => {
      if (!isDragging) {
        indicator.style.background = 'rgba(255, 235, 59, 0.3)';
        indicator.style.borderColor = '#fbbf24';
      }
    });

    container.appendChild(indicator);
  }

  // Add click-to-scroll functionality to minimap
  function addMinimapClickHandler() {
    const container = document.getElementById('minimap-content');
    if (!container) return;

    container.addEventListener('click', (e) => {
      // Don't trigger if clicking on a message block or viewport indicator
      if (e.target.dataset.messageId || e.target.classList.contains('viewport-indicator')) {
        return;
      }

      const rect = container.getBoundingClientRect();
      const clickY = e.clientY - rect.top;
      const clickRatio = clickY / container.offsetHeight;
      
      const body = document.body;
      const html = document.documentElement;
      const totalContentHeight = Math.max(body.scrollHeight, body.offsetHeight, html.clientHeight, html.scrollHeight, html.offsetHeight);
      
      const targetScrollTop = clickRatio * totalContentHeight;
      window.scrollTo({ top: targetScrollTop, behavior: 'smooth' });
    });
  }

  // Updated refreshMinimap to include click handler
  function refreshMinimap() {
    const container = document.getElementById('minimap-content');
    if (!container) return;

    // Clear existing content
    container.innerHTML = '';

    // Build minimap blocks
    const messages = document.querySelectorAll('[data-message-id]');
    if (messages.length === 0) {
      container.innerHTML = '<div style="text-align: center; color: #9ca3af; padding: 20px 5px; font-size: 10px; line-height: 1.2;">No messages</div>';
      return;
    }

    // Calculate total height of all messages (for proportional scaling)
    let totalMessageHeight = 0;
    messages.forEach(msg => totalMessageHeight += msg.offsetHeight);

    const minimapHeight = container.offsetHeight;

    messages.forEach((msg, index) => {
      const role = msg.getAttribute("data-message-author-role");
      const messageId = msg.getAttribute("data-message-id");
      
      // Proportional height based on message content
      const proportion = msg.offsetHeight / totalMessageHeight;
      const blockHeight = Math.max(proportion * minimapHeight, 4);

      const block = document.createElement('div');
      block.style.cssText = `
        width: 100%;
        height: ${blockHeight}px;
        background: ${role === 'user' ? '#3b82f6' : '#10b981'};
        margin-bottom: 1px;
        cursor: pointer;
        transition: all 0.2s;
        opacity: 0.8;
      `;
      block.dataset.messageId = messageId;
      block.title = `${role === 'user' ? 'User' : 'Assistant'} message - Click to scroll`;

      // Scroll to message on click
      block.addEventListener('click', (e) => {
        e.stopPropagation(); // Prevent minimap click handler
        const messageElem = document.querySelector(`[data-message-id="${messageId}"]`);
        if (messageElem) {
          messageElem.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });

      // Enhanced hover effects
      block.addEventListener('mouseenter', () => {
        block.style.opacity = '1';
        block.style.transform = 'scaleX(1.2)';
        block.style.boxShadow = '0 0 5px rgba(255, 255, 255, 0.3)';
      });
      block.addEventListener('mouseleave', () => {
        block.style.opacity = '0.8';
        block.style.transform = 'scaleX(1)';
        block.style.boxShadow = 'none';
      });

      container.appendChild(block);
    });

    // Add viewport indicator and click handler
    addViewportIndicator();
    addMinimapClickHandler();
  }

  // Add viewport indicator to minimap (fixed scaling)
  function addViewportIndicator() {
    const container = document.getElementById('minimap-content');
    if (!container) return;

    // Remove existing indicator
    const existingIndicator = container.querySelector('.viewport-indicator');
    if (existingIndicator) {
      existingIndicator.remove();
    }

    // Calculate total content height
    const body = document.body;
    const html = document.documentElement;
    const totalContentHeight = Math.max(body.scrollHeight, body.offsetHeight, html.clientHeight, html.scrollHeight, html.offsetHeight);
    
    const viewportHeight = window.innerHeight;
    const scrollTop = window.scrollY;
    const minimapHeight = container.offsetHeight;
    
    // Scale to minimap container height (not viewport height)
    const indicatorTop = (scrollTop / totalContentHeight) * minimapHeight;
    const indicatorHeight = (viewportHeight / totalContentHeight) * minimapHeight;

    const indicator = document.createElement('div');
    indicator.className = 'viewport-indicator';
    indicator.style.cssText = `
      position: absolute;
      top: ${indicatorTop}px;
      left: 0;
      width: 100%;
      height: ${indicatorHeight}px;
      background: rgba(255, 255, 255, 0.2);
      border: 1px solid rgba(255, 255, 255, 0.4);
      pointer-events: none;
      z-index: 10;
    `;

    container.appendChild(indicator);
  }

  // Update minimap on scroll
  function updateMinimapOnScroll() {
    addViewportIndicator();
    
    // Highlight current messages
    const messages = document.querySelectorAll('[data-message-id]');
    const blocks = document.querySelectorAll('#minimap-content [data-message-id]');

    messages.forEach((msg, i) => {
      const rect = msg.getBoundingClientRect();
      if (blocks[i]) {
        if (rect.top < window.innerHeight / 2 && rect.bottom > window.innerHeight / 2) {
          blocks[i].style.border = '1px solid #fbbf24';
          blocks[i].style.opacity = '1';
        } else {
          blocks[i].style.border = 'none';
          blocks[i].style.opacity = '0.8';
        }
      }
    });
  }

  // Add scroll listener for minimap
  window.addEventListener('scroll', updateMinimapOnScroll);
  window.addEventListener('resize', () => {
    setTimeout(refreshMinimap, 100);
  });

  // Utility selectors
  function getUserMessageEls() {
    return Array.from(document.querySelectorAll(SELECTOR));
  }

  function getPreviewFromEl(el) {
    const fullText = (el.textContent || '').replace(/\s+/g, ' ').trim();
    const shortPreview = fullText.slice(0, 30) + (fullText.length > 5 ? '...' : '');
    return {
      short: shortPreview,
      full: fullText
    };
  }

  // Storage helpers (namespaced by pageKey)
  function getAllBookmarks() {
    return new Promise((resolve) => {
      chrome.storage.local.get({ bookmarksByPage: {} }, (res) => {
        resolve(res.bookmarksByPage[pageKey] || []);
      });
    });
  }
  
  function setAllBookmarks(list) {
    return new Promise((resolve) => {
      chrome.storage.local.get({ bookmarksByPage: {} }, (res) => {
        const map = res.bookmarksByPage;
        map[pageKey] = list;
        chrome.storage.local.set({ bookmarksByPage: map }, () => resolve());
      });
    });
  }

  // Fixed function to collect ALL prompts on the page and set them
  async function collectAndSetAllPrompts() {
    const userMessages = getUserMessageEls();
    const allPrompts = [];
    
    for (const el of userMessages) {
      const id = el.getAttribute('data-message-id');
      if (!id) continue;
      
      const textData = getPreviewFromEl(el);
      const item = { 
        id, 
        preview: textData.short, 
        fullText: textData.full,
        ts: Date.now() 
      };
      allPrompts.push(item);
    }
    
    await setAllBookmarks(allPrompts);
    console.log(`Collected ${allPrompts.length} prompts for page: ${pageKey}`);
    
    known.clear();
    userMessages.forEach(el => {
      const id = el.getAttribute('data-message-id');
      if (id) known.set(id, el);
    });
    
    return allPrompts;
  }

  function scrollToMessage(id) {
    try {
      const el = document.querySelector(`${SELECTOR}[data-message-id="${CSS.escape(id)}"]`);
      if (!el) return { ok: false, error: 'Element not found' };
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });

      // Flash highlight
      const originalBoxShadow = el.style.boxShadow;
      el.style.transition = 'box-shadow 0.6s ease';
      el.style.boxShadow = '0 0 0 9999px rgba(255, 235, 59, 0.25), 0 0 0 4px rgba(255, 193, 7, 0.9)';
      setTimeout(() => {
        el.style.boxShadow = originalBoxShadow || '';
      }, 900);

      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  }

  // Keep an index of known message elements
  const known = new Map();

  // Initial scan
  setTimeout(async () => {
    await collectAndSetAllPrompts();
    refreshBookmarksList();
    refreshMinimap();
  }, 200);

  // Watch for DOM changes
  const mo = new MutationObserver(() => {
    clearTimeout(mo.timeout);
    mo.timeout = setTimeout(async () => {
      await collectAndSetAllPrompts();
      refreshBookmarksList();
      refreshMinimap();
    }, 500);
  });
  mo.observe(document.documentElement || document.body, { 
    childList: true, 
    subtree: true 
  });

  // Initialize both components
  injectSidebar();
  injectMinimap();
})();
