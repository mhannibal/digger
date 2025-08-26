// content.js
(() => {
  const SELECTOR = 'div[data-message-author-role="user"][data-message-id]';
  let pageKey = `${location.origin}${location.pathname}`;
  const sidebarId = 'cpb-sidebar';
  const resizeHandleId = 'cpb-resize-handle';
  let sidebarWidth = 360; // Default width

  // Watch for URL changes
  let currentUrl = location.href;
  function detectUrlChange() {
    if (location.href !== currentUrl) {
      currentUrl = location.href;
      pageKey = `${location.origin}${location.pathname}`;
      
      // Clear known messages map for new page
      known.clear();
      
      // Clear sidebar and reload for new page
      refreshBookmarksList();
      
      // Collect prompts for new page after a delay
      setTimeout(async () => {
        await collectAndSetAllPrompts();
        await refreshBookmarksList();
      }, 1000);
      
      console.log(`Page changed to: ${pageKey}`);
    }
  }

  // Check for URL changes every 500ms
  setInterval(detectUrlChange, 500);

  // Also listen for popstate events (back/forward navigation)
  window.addEventListener('popstate', () => {
    setTimeout(detectUrlChange, 100);
  });

  // Create and inject DOM sidebar directly
  function injectSidebar() {
    if (document.getElementById(sidebarId)) return;

    const sidebar = document.createElement('div');
    sidebar.id = sidebarId;
    sidebar.style.cssText = `
      position: fixed;
      top: 0;
      right: 0;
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
    `;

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

    // Create sidebar content
    sidebar.innerHTML = `
      <div style="padding: 16px; border-bottom: 1px solid #374151;">
        <h3 style="margin: 0 0 8px 0; font-size: 16px; font-weight: 600;">ChatGPT Prompts</h3>
        <div style="font-size: 11px; color: #9ca3af; margin-bottom: 12px; word-break: break-all;">
          ${pageKey.split('/').pop() || 'Current Page'}
        </div>
        <div style="display: flex; gap: 8px;">
          <button id="add-bookmark-btn" style="
            background: #3b82f6;
            color: white;
            border: none;
            padding: 6px 12px;
            border-radius: 4px;
            cursor: pointer;
            font-size: 12px;
          ">Add Current</button>
          <button id="clear-bookmarks-btn" style="
            background: #ef4444;
            color: white;
            border: none;
            padding: 6px 12px;
            border-radius: 4px;
            cursor: pointer;
            font-size: 12px;
          ">Clear All</button>
        </div>
      </div>
      <div id="bookmarks-container" style="padding: 8px;"></div>
    `;

    sidebar.appendChild(resizeHandle);
    document.documentElement.appendChild(sidebar);

    // Add resize functionality
    setupResizeHandle(resizeHandle, sidebar);

    // Add event listeners
    document.getElementById('add-bookmark-btn').addEventListener('click', async () => {
      const el = getElClosestToViewportCenter() || getUserMessageEls().slice(-1)[0];
      await addBookmarkForEl(el);
      await refreshBookmarksList();
    });

    document.getElementById('clear-bookmarks-btn').addEventListener('click', async () => {
      await clearBookmarks();
      await refreshBookmarksList();
    });

    // Initial load of bookmarks
    refreshBookmarksList();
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
      
      // Add visual feedback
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
      
      // Update floating button position
      updateFloatingButtonPosition();
    });

    document.addEventListener('mouseup', () => {
      if (!isResizing) return;
      
      isResizing = false;
      handle.style.background = 'transparent';
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      
      // Save width to storage
      chrome.storage.local.set({ sidebarWidth: sidebarWidth });
    });

    // Load saved width
    chrome.storage.local.get({ sidebarWidth: 360 }, (result) => {
      sidebarWidth = result.sidebarWidth;
      sidebar.style.width = `${sidebarWidth}px`;
      updateFloatingButtonPosition();
    });
  }

  // Update floating button position based on sidebar width
  function updateFloatingButtonPosition() {
    const btn = document.getElementById('cpb-floating-add-btn');
    if (btn) {
      btn.style.right = `${sidebarWidth + 20}px`;
    }
  }

  // Refresh the bookmarks list in sidebar
  async function refreshBookmarksList() {
    const container = document.getElementById('bookmarks-container');
    if (!container) return;

    // Update page indicator in header
    const pageIndicator = document.querySelector('#cpb-sidebar h3 + div');
    if (pageIndicator) {
      pageIndicator.textContent = pageKey.split('/').pop() || 'Current Page';
    }

    const bookmarks = await getAllBookmarks();
    
    if (bookmarks.length === 0) {
      container.innerHTML = '<div style="text-align: center; color: #9ca3af; padding: 20px;">No bookmarks for this page</div>';
      return;
    }

    container.innerHTML = bookmarks.map((bookmark, index) => `
      <div style="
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
        <div style="line-height: 1.4; margin-bottom: 8px; word-wrap: break-word;">${bookmark.preview}</div>
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <button class="scroll-to-btn" style="
            background: #10b981;
            color: white;
            border: none;
            padding: 4px 8px;
            border-radius: 4px;
            cursor: pointer;
            font-size: 11px;
          ">Go to</button>
          <button class="remove-btn" style="
            background: #ef4444;
            color: white;
            border: none;
            padding: 4px 8px;
            border-radius: 4px;
            cursor: pointer;
            font-size: 11px;
          ">Remove</button>
        </div>
      </div>
    `).join('');

    // Add click handlers
    container.querySelectorAll('.scroll-to-btn').forEach((btn, index) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        scrollToMessage(bookmarks[index].id);
      });
    });

    container.querySelectorAll('.remove-btn').forEach((btn, index) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await removeBookmark(bookmarks[index].id);
        await refreshBookmarksList();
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

  injectSidebar();

  // Utility selectors
  function getUserMessageEls() {
    return Array.from(document.querySelectorAll(SELECTOR));
  }

  function getPreviewFromEl(el) {
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    return text.slice(0, 120) + (text.length > 120 ? '…' : '');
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
      
      const preview = getPreviewFromEl(el);
      const item = { id, preview, ts: Date.now() };
      allPrompts.push(item);
    }
    
    // Set all prompts for this page (replace existing)
    await setAllBookmarks(allPrompts);
    console.log(`Collected ${allPrompts.length} prompts for page: ${pageKey}`);
    
    // Update the known map
    known.clear();
    userMessages.forEach(el => {
      const id = el.getAttribute('data-message-id');
      if (id) known.set(id, el);
    });
    
    return allPrompts;
  }

  // Modified indexExisting to handle incremental updates
  async function indexExisting() {
    const userMessages = getUserMessageEls();
    const existingBookmarks = await getAllBookmarks();
    const existingIds = new Set(existingBookmarks.map(b => b.id));
    let hasNewMessages = false;
    
    for (const el of userMessages) {
      const id = el.getAttribute('data-message-id');
      if (!id) continue;
      
      // Check if this is a new message
      if (!known.has(id) && !existingIds.has(id)) {
        const preview = getPreviewFromEl(el);
        const item = { id, preview, ts: Date.now() };
        
        // Add to existing bookmarks
        existingBookmarks.unshift(item);
        hasNewMessages = true;
      }
      
      known.set(id, el);
    }
    
    if (hasNewMessages) {
      // Remove duplicates and save
      const uniqueBookmarks = ensureUnique(existingBookmarks);
      await setAllBookmarks(uniqueBookmarks);
      refreshBookmarksList();
    }
  }

  // Initial scan - collect ALL existing prompts
  setTimeout(async () => {
    await collectAndSetAllPrompts();
    await refreshBookmarksList();
  }, 1000);

  // Watch for DOM changes (new messages only)
  const mo = new MutationObserver(() => {
    clearTimeout(mo.timeout);
    mo.timeout = setTimeout(indexExisting, 500);
  });
  mo.observe(document.documentElement || document.body, { 
    childList: true, 
    subtree: true 
  });

  // Periodic check as fallback
  setInterval(async () => {
    const currentCount = getUserMessageEls().length;
    if (currentCount !== indexExisting.lastCount) {
      indexExisting.lastCount = currentCount;
      await indexExisting();
    }
  }, 3000);

  // Manual add button - add specific message
  async function addBookmarkForEl(el) {
    if (!el) return { ok: false, error: 'No element' };
    const id = el.getAttribute('data-message-id');
    if (!id) return { ok: false, error: 'No data-message-id' };

    const preview = getPreviewFromEl(el);
    const item = { id, preview, ts: Date.now() };
    const list = await getAllBookmarks();
    
    // Check if already exists
    if (list.some(b => b.id === id)) {
      return { ok: false, error: 'Already bookmarked' };
    }
    
    const next = [item, ...list];
    await setAllBookmarks(next);
    return { ok: true, item };
  }

  async function removeBookmark(id) {
    const list = await getAllBookmarks();
    const next = list.filter((b) => b.id !== id);
    await setAllBookmarks(next);
    return { ok: true };
  }

  async function clearBookmarks() {
    await setAllBookmarks([]);
    return { ok: true };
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
  
  function indexExisting() {
    const userMessages = getUserMessageEls();
    let newBookmarksAdded = false;
    
    for (const el of userMessages) {
      const id = el.getAttribute('data-message-id');
      if (!id) continue;
      
      // Auto-bookmark new messages (including all existing ones on first load)
      if (!known.has(id)) {
        addBookmarkForEl(el).then(() => {
          // Only refresh once after all new bookmarks are processed
          if (!newBookmarksAdded) {
            newBookmarksAdded = true;
            setTimeout(() => refreshBookmarksList(), 200);
          }
        });
      }
      
      known.set(id, el);
    }
  }

  // Initial scan on page load - with a delay to ensure DOM is fully loaded
  setTimeout(() => {
    indexExisting();
  }, 1000);

  // Watch for DOM changes (new messages)
  const observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType === Node.ELEMENT_NODE) {
          // Check if it's a user message or contains user messages
          if (node.matches && node.matches(SELECTOR)) {
            setTimeout(indexExisting, 100);
          } else if (node.querySelector && node.querySelector(SELECTOR)) {
            setTimeout(indexExisting, 100);
          }
        }
      });
    });
  });

  // Watch the main chat container for new messages
  setTimeout(() => {
    const chatContainer = document.querySelector('main') || document.body;  
    observer.observe(chatContainer, {
      childList: true,
      subtree: true
    });
  }, 500);

  // Periodic check as fallback (every 3 seconds)
  setInterval(() => {
    const currentCount = getUserMessageEls().length;
    if (currentCount !== indexExisting.lastCount) {
      indexExisting.lastCount = currentCount;
      indexExisting();
    }
  }, 3000);

  // Get element closest to viewport center
  function getElClosestToViewportCenter() {
    const centerY = window.scrollY + window.innerHeight / 2;
    const centerX = window.scrollX + window.innerWidth / 2;
    const els = getUserMessageEls();
    if (!els.length) return null;

    let best = null;
    let bestDist = Infinity;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      const cx = r.left + window.scrollX + r.width / 2;
      const cy = r.top + window.scrollY + r.height / 2;
      const dx = cx - centerX;
      const dy = cy - centerY;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        best = el;
      }
    }
    return best;
  }

  // Optional: floating add button
  function createFloatingAddButton() {
    const id = 'cpb-floating-add-btn';
    if (document.getElementById(id)) return;
    const btn = document.createElement('button');
    btn.id = id;
    btn.textContent = '+';
    btn.title = 'Add bookmark (nearest message)';
    btn.style.cssText = `
      position: fixed;
      right: ${sidebarWidth + 20}px;
      bottom: 20px;
      z-index: 2147483647;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      border: none;
      box-shadow: 0 4px 12px rgba(0,0,0,0.12);
      font-size: 24px;
      cursor: pointer;
      background: #1f2937;
      color: #fff;
      transition: right 0.2s ease;
    `;

    btn.addEventListener('click', async () => {
      const el = getElClosestToViewportCenter() || getUserMessageEls().slice(-1)[0];
      await addBookmarkForEl(el);
      await refreshBookmarksList();
      // Visual feedback
      btn.textContent = '✓';
      setTimeout(() => btn.textContent = '+', 900);
    });

    document.documentElement.appendChild(btn);
  }

  createFloatingAddButton();
})();
