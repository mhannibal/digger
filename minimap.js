// 1. Create the minimap container
const minimapContainer = document.createElement("div");
minimapContainer.id = "minimap-container";
document.body.appendChild(minimapContainer);

// 2. Helper to create minimap blocks with proportional height
function createBlock(role, messageId, height) {
  const block = document.createElement("div");
  block.className = `minimap-block minimap-${role}`;
  block.dataset.messageId = messageId;
  block.style.height = `${height}px`;

  // Scroll to the message on click
  block.addEventListener("click", () => {
    const messageElem = document.querySelector(`[data-message-id="${messageId}"]`);
    if (messageElem) {
      messageElem.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });

  return block;
}

// 3. Function to rebuild minimap
function rebuildMinimap() {
  const messages = document.querySelectorAll('[data-message-id]');
  minimapContainer.innerHTML = "";

  // Total height of all messages (for scaling)
  let totalMessageHeight = 0;
  messages.forEach(msg => totalMessageHeight += msg.offsetHeight);

  const minimapHeight = minimapContainer.offsetHeight;

  messages.forEach((msg) => {
    const role = msg.getAttribute("data-message-author-role");
    const messageId = msg.getAttribute("data-message-id");
    
    // proportional height
    const proportion = msg.offsetHeight / totalMessageHeight;
    const blockHeight = Math.max(proportion * minimapHeight, 4); // min 4px for visibility

    const block = createBlock(role, messageId, blockHeight);
    minimapContainer.appendChild(block);
  });
}

// 4. Observe new messages
const chatContainer = document.querySelector("main");
if (chatContainer) {
  const observer = new MutationObserver(rebuildMinimap);
  observer.observe(chatContainer, { childList: true, subtree: true });
}

// 5. Scroll sync
window.addEventListener("scroll", () => {
  const messages = document.querySelectorAll('[data-message-id]');
  const blocks = minimapContainer.children;

  messages.forEach((msg, i) => {
    const rect = msg.getBoundingClientRect();
    if (blocks[i]) {
      if (rect.top < window.innerHeight / 2 && rect.bottom > window.innerHeight / 2) {
        blocks[i].classList.add("active");
      } else {
        blocks[i].classList.remove("active");
      }
    }
  });
});

// Initial build
rebuildMinimap();
