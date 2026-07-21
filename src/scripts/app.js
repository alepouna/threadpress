import { toPng } from 'html-to-image';
import DOMPurify from 'dompurify';
import { ArrowUpRight, ChevronDown, CodeXml, createIcons, FileText, Globe2, Image as ImageIcon, Moon, Printer, Rabbit, Sun } from 'lucide';
import { marked } from 'marked';
import { conversationToMarkdown, parseConversation } from './conversation.js';

createIcons({
  icons: { ArrowUpRight, ChevronDown, CodeXml, FileText, Globe2, Image: ImageIcon, Moon, Printer, Rabbit, Sun },
});

const input = document.querySelector('#file-input');
const dropzone = document.querySelector('#dropzone');
const uploadView = document.querySelector('#upload-view');
const homeShowcase = document.querySelector('#home-showcase');
const homeFooter = document.querySelector('#home-footer');
const workspace = document.querySelector('#workspace');
const select = document.querySelector('#conversation-select');
const conversationPicker = document.querySelector('.conversation-picker');
const conversationTrigger = document.querySelector('#conversation-trigger');
const conversationValue = document.querySelector('#conversation-value');
const conversationMenu = document.querySelector('#conversation-menu');
const titleInput = document.querySelector('#title-input');
const userLabelInput = document.querySelector('#user-label');
const assistantLabelInput = document.querySelector('#assistant-label');
const modelNameInput = document.querySelector('#model-name');
const messagesElement = document.querySelector('#messages');
const threadPage = document.querySelector('#thread-page');
const threadDate = document.querySelector('#thread-date');
const threadModel = document.querySelector('#thread-model');
const toast = document.querySelector('#toast');
const themeToggle = document.querySelector('#theme-toggle');
const toolModePickerElement = document.querySelector('#tool-mode-picker');
const dateToggle = document.querySelector('#date-toggle');
const dateState = document.querySelector('#date-state');
const modelToggle = document.querySelector('#model-toggle');
const modelState = document.querySelector('#model-state');
const tokenToggle = document.querySelector('#token-toggle');
const tokenState = document.querySelector('#token-state');
const timestampToggle = document.querySelector('#timestamp-toggle');
const timestampState = document.querySelector('#timestamp-state');
const fontPickerElement = document.querySelector('#font-picker');
const overallSize = document.querySelector('#overall-size');
const overallSizeValue = document.querySelector('#overall-size-value');
const messageSize = document.querySelector('#message-size');
const messageSizeValue = document.querySelector('#message-size-value');
const exportThemeOptions = [...document.querySelectorAll('[data-export-theme]')];
const TOOL_MODES = ['hide', 'remark', 'show'];
const DOCUMENT_FONTS = ['serif', 'classic', 'sans', 'humanist', 'geometric', 'mono', 'typewriter'];
let conversations = [];
let sourceName = 'conversation';
let toastTimer;
const savedToolMode = localStorage.getItem('threadpress-tool-mode');
const previouslyShowedTools = localStorage.getItem('threadpress-show-tools');
let toolMode = TOOL_MODES.includes(savedToolMode) ? savedToolMode : (previouslyShowedTools === 'false' || localStorage.getItem('threadpress-hide-tools') === 'true' ? 'remark' : 'show');
let showDate = localStorage.getItem('threadpress-show-date') !== 'false';
let userLabel = localStorage.getItem('threadpress-user-label') || 'User';
let assistantLabel = localStorage.getItem('threadpress-assistant-label') || 'Assistant';
let showModel = localStorage.getItem('threadpress-show-model') !== 'false';
let showTokens = localStorage.getItem('threadpress-show-tokens') === 'true';
let showTimestamps = localStorage.getItem('threadpress-show-timestamps') === 'true';
let documentFont = DOCUMENT_FONTS.includes(localStorage.getItem('threadpress-document-font')) ? localStorage.getItem('threadpress-document-font') : 'serif';
let documentScale = Math.min(1.45, Math.max(0.65, Number(localStorage.getItem('threadpress-document-scale')) || 1));
let messageScale = Math.min(1.45, Math.max(0.65, Number(localStorage.getItem('threadpress-message-scale') || localStorage.getItem('threadpress-font-size')) || 1));
const savedExportTheme = localStorage.getItem('threadpress-export-theme');
let exportTheme = ['light', 'dark'].includes(savedExportTheme) ? savedExportTheme : document.documentElement.dataset.theme || 'light';

marked.use({ gfm: true, breaks: true });

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === 'dark';
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
  themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
  themeToggle.setAttribute('aria-label', label);
  themeToggle.title = label;
}

function updateToolControl() {
  toolModePicker.setValue(toolMode);
}

function updateDateToggle() {
  dateState.textContent = showDate ? 'Shown' : 'Hidden';
  dateToggle.setAttribute('aria-pressed', String(showDate));
  dateToggle.setAttribute('aria-label', showDate ? 'Hide date' : 'Show date');
  threadDate.hidden = !showDate;
}

function updateMetadataControls() {
  userLabelInput.value = userLabel;
  assistantLabelInput.value = assistantLabel;
  modelState.textContent = showModel ? 'Shown' : 'Hidden';
  tokenState.textContent = showTokens ? 'Shown' : 'Hidden';
  timestampState.textContent = showTimestamps ? 'Shown' : 'Hidden';
  modelToggle.setAttribute('aria-pressed', String(showModel));
  tokenToggle.setAttribute('aria-pressed', String(showTokens));
  timestampToggle.setAttribute('aria-pressed', String(showTimestamps));
  modelToggle.setAttribute('aria-label', showModel ? 'Hide model name' : 'Show model name');
  tokenToggle.setAttribute('aria-label', showTokens ? 'Hide token estimates' : 'Show token estimates');
  timestampToggle.setAttribute('aria-label', showTimestamps ? 'Hide timestamps' : 'Show timestamps');
}

function estimateTokens(content) {
  return Math.max(1, Math.ceil(content.replace(/\s+/g, ' ').trim().length / 4));
}

function timestampToMilliseconds(value) {
  if (value == null) return null;
  const numeric = typeof value === 'number' ? value : Number(value);
  if (Number.isFinite(numeric)) {
    const milliseconds = numeric < 1e12 ? numeric * 1000 : numeric;
    return Number.isNaN(new Date(milliseconds).getTime()) ? null : milliseconds;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function formatElapsed(totalSeconds) {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [hours, minutes, seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');
}

function processConversation(conversation) {
  const sourceMessages = conversation.messages.filter((message) => toolMode === 'show' || !message.isTool);
  const hiddenToolCount = toolMode === 'remark' ? conversation.messages.length - sourceMessages.length : 0;
  const firstTimestamp = sourceMessages.map((message) => timestampToMilliseconds(message.timestamp)).find((timestamp) => timestamp != null);
  const model = conversation.displayModel || conversation.model || sourceMessages.find((message) => message.model)?.model;
  let syntheticElapsed = 0;

  return {
    title: conversation.title,
    metadata: showModel && model ? [model] : [],
    hiddenToolCount,
    messages: sourceMessages.map((message) => {
      const tokens = estimateTokens(message.content);
      const timestamp = timestampToMilliseconds(message.timestamp);
      const details = [];
      if (showTokens) details.push(`≈ ${tokens.toLocaleString()} tokens`);
      if (showTimestamps) {
        if (showDate && timestamp != null) {
          details.push(new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(timestamp)));
        } else if (!showDate) {
          const elapsed = timestamp != null && firstTimestamp != null ? Math.max(0, (timestamp - firstTimestamp) / 1000) : syntheticElapsed;
          details.push(formatElapsed(elapsed));
          syntheticElapsed = Math.max(syntheticElapsed, elapsed);
        }
      }
      syntheticElapsed += Math.max(4, Math.ceil(tokens / 4));

      return {
        role: message.role === 'user' ? userLabel : message.role === 'assistant' ? assistantLabel : message.role,
        sourceRole: message.role,
        content: message.content,
        details,
        isTool: message.isTool,
      };
    }),
  };
}

function applyDocumentAppearance() {
  threadPage.dataset.font = documentFont;
  threadPage.dataset.exportTheme = exportTheme;
  threadPage.style.fontSize = `${documentScale}rem`;
  threadPage.style.setProperty('--message-size', `${1.06 * messageScale}em`);
  threadPage.style.setProperty('--assistant-message-size', `${1.18 / 1.06}em`);
  fontPicker.setValue(documentFont);
  overallSize.value = String(documentScale);
  messageSize.value = String(messageScale);
  overallSizeValue.value = `${Math.round(documentScale * 100)}%`;
  messageSizeValue.value = `${Math.round(messageScale * 100)}%`;
  exportThemeOptions.forEach((option) => {
    option.setAttribute('aria-pressed', String(option.dataset.exportTheme === exportTheme));
  });
}

function closeConversationPicker() {
  conversationMenu.hidden = true;
  conversationTrigger.setAttribute('aria-expanded', 'false');
}

function openConversationPicker() {
  conversationMenu.hidden = false;
  conversationTrigger.setAttribute('aria-expanded', 'true');
}

function updateConversationPicker(index) {
  conversationValue.textContent = conversations[index].title;
  [...conversationMenu.children].forEach((option, optionIndex) => {
    option.setAttribute('aria-selected', String(optionIndex === index));
  });
}

function setupOptionPicker(root, onChange) {
  const trigger = root.querySelector('[data-picker-trigger]');
  const value = root.querySelector('[data-picker-value]');
  const menu = root.querySelector('[data-picker-menu]');
  const options = [...root.querySelectorAll('[data-picker-option]')];

  function close() {
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  }

  function open() {
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
  }

  function setValue(selectedValue) {
    const selected = options.find((option) => option.dataset.value === selectedValue);
    if (!selected) return;
    value.textContent = selected.textContent.trim();
    options.forEach((option) => option.setAttribute('aria-selected', String(option === selected)));
  }

  trigger.addEventListener('click', () => menu.hidden ? open() : close());
  trigger.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    open();
    const selectedIndex = options.findIndex((option) => option.getAttribute('aria-selected') === 'true');
    options[Math.max(0, event.key === 'ArrowDown' ? selectedIndex : selectedIndex - 1)]?.focus();
  });
  menu.addEventListener('keydown', (event) => {
    const index = options.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = event.key === 'ArrowDown' ? Math.min(options.length - 1, index + 1) : Math.max(0, index - 1);
      options[next]?.focus();
    } else if (event.key === 'Escape') {
      close();
      trigger.focus();
    }
  });
  options.forEach((option) => option.addEventListener('click', () => {
    setValue(option.dataset.value);
    onChange(option.dataset.value);
    close();
    trigger.focus();
  }));
  document.addEventListener('click', (event) => {
    if (!root.contains(event.target)) close();
  });

  return { setValue };
}

function showToast(message, isError = false) {
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  toast.setAttribute('role', isError ? 'alert' : 'status');
  toast.classList.add('visible');
  toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 3600);
}

function safeName(value, extension) {
  const base = value.replace(/\.(jsonl|json)$/i, '').replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '');
  return `${base || 'conversation'}.${extension}`;
}

function download(data, name, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type }));
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

function createHtmlExport() {
  const styles = [...document.styleSheets].map((sheet) => {
    try {
      return [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
    } catch {
      return '';
    }
  }).join('\n');
  const page = document.querySelector('.page-wrap').cloneNode(true);
  const title = conversations[Number(select.value)].title;
  const theme = exportTheme;

  return `<!doctype html>
<html lang="en" data-theme="${theme}">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
    <style>${styles}</style>
  </head>
  <body>
    <main>${page.outerHTML}</main>
  </body>
</html>`;
}

function renderConversation(index) {
  const conversation = conversations[index];
  const processedConversation = processConversation(conversation);
  select.value = String(index);
  updateConversationPicker(index);
  titleInput.value = conversation.title;
  modelNameInput.value = conversation.displayModel || '';
  modelNameInput.placeholder = conversation.model ? `Detected: ${conversation.model}` : 'Auto-detect or enter a name';
  const visibleCount = processedConversation.messages.length;
  document.querySelector('#thread-title').textContent = conversation.title;
  const toolRemark = processedConversation.hiddenToolCount
    ? ` · ${processedConversation.hiddenToolCount} ${processedConversation.hiddenToolCount === 1 ? 'tool call' : 'tool calls'} hidden`
    : '';
  document.querySelector('#thread-count').textContent = `${visibleCount} ${visibleCount === 1 ? 'message' : 'messages'}${toolRemark}`;
  threadModel.textContent = processedConversation.metadata[0] || '';
  threadModel.hidden = !processedConversation.metadata.length;
  const firstTimestamp = conversation.messages.map((message) => timestampToMilliseconds(message.timestamp)).find((timestamp) => timestamp != null);
  threadDate.textContent = new Intl.DateTimeFormat('en', { dateStyle: 'long' }).format(new Date(firstTimestamp ?? Date.now()));
  updateDateToggle();

  messagesElement.replaceChildren(...processedConversation.messages.map((message, messageIndex) => {
    const section = document.createElement('section');
    const roleClass = ['user', 'assistant', 'system', 'tool'].includes(message.sourceRole) ? message.sourceRole : 'assistant';
    section.className = `message ${roleClass}${message.isTool ? ' tool-call' : ''}`;

    const label = document.createElement('div');
    label.className = 'message-label';
    const number = document.createElement('span');
    number.textContent = String(messageIndex + 1).padStart(2, '0');
    const role = document.createElement('strong');
    role.textContent = message.role;
    label.append(number, role);
    if (message.details.length) {
      const details = document.createElement('div');
      details.className = 'message-details';
      message.details.forEach((detail) => {
        const item = document.createElement('small');
        item.textContent = detail;
        details.append(item);
      });
      label.append(details);
    }

    const content = document.createElement('div');
    content.className = 'message-content';
    content.innerHTML = DOMPurify.sanitize(marked.parse(message.content));
    section.append(label, content);
    return section;
  }));
}

async function openFile(file) {
  if (!file) return;
  if (!/\.(jsonl|json)$/i.test(file.name)) {
    showToast('Please choose a .jsonl or .json file.', true);
    return;
  }

  try {
    conversations = parseConversation(await file.text());
    conversations.forEach((conversation) => { conversation.displayModel = conversation.model || ''; });
    sourceName = file.name;
    const fileTitle = file.name.replace(/\.(jsonl|json)$/i, '').replace(/[-_]+/g, ' ');
    if (conversations.length === 1 && conversations[0].title === 'Conversation 1') {
      conversations[0].title = fileTitle;
    }
    select.replaceChildren(...conversations.map((conversation, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = `${String(index + 1).padStart(2, '0')} — ${conversation.title}`;
      return option;
    }));
    conversationMenu.replaceChildren(...conversations.map((conversation, index) => {
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'picker-option';
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(index === 0));

      const number = document.createElement('span');
      number.textContent = String(index + 1).padStart(2, '0');
      const title = document.createElement('strong');
      title.textContent = conversation.title;
      option.append(number, title);
      option.addEventListener('click', () => {
        renderConversation(index);
        closeConversationPicker();
        conversationTrigger.focus();
      });
      return option;
    }));

    const messageCount = conversations.reduce((total, item) => total + item.messages.length, 0);
    document.querySelector('#file-name').textContent = file.name;
    document.querySelector('#file-summary').textContent = `${conversations.length} ${conversations.length === 1 ? 'thread' : 'threads'} · ${messageCount} messages`;
    renderConversation(0);
    uploadView.hidden = true;
    homeShowcase.hidden = true;
    homeFooter.hidden = true;
    workspace.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) {
    showToast(error instanceof Error ? error.message : 'Could not read this file.', true);
  }
}

input.addEventListener('change', () => openFile(input.files?.[0]));
select.addEventListener('change', () => renderConversation(Number(select.value)));

conversationTrigger.addEventListener('click', () => {
  if (conversationMenu.hidden) openConversationPicker();
  else closeConversationPicker();
});
conversationTrigger.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    openConversationPicker();
    const options = [...conversationMenu.querySelectorAll('.picker-option')];
    const selected = options.findIndex((option) => option.getAttribute('aria-selected') === 'true');
    options[event.key === 'ArrowDown' ? Math.max(0, selected) : Math.max(0, selected - 1)]?.focus();
  }
});
conversationMenu.addEventListener('keydown', (event) => {
  const options = [...conversationMenu.querySelectorAll('.picker-option')];
  const index = options.indexOf(document.activeElement);
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const next = event.key === 'ArrowDown' ? Math.min(options.length - 1, index + 1) : Math.max(0, index - 1);
    options[next]?.focus();
  } else if (event.key === 'Escape') {
    closeConversationPicker();
    conversationTrigger.focus();
  }
});
document.addEventListener('click', (event) => {
  if (!conversationPicker.contains(event.target)) closeConversationPicker();
});

const toolModePicker = setupOptionPicker(toolModePickerElement, (value) => {
  toolMode = value;
  localStorage.setItem('threadpress-tool-mode', toolMode);
  if (conversations.length) renderConversation(Number(select.value));
});
const fontPicker = setupOptionPicker(fontPickerElement, (value) => {
  documentFont = value;
  localStorage.setItem('threadpress-document-font', documentFont);
  applyDocumentAppearance();
});

applyTheme(document.documentElement.dataset.theme || 'light');
updateToolControl();
updateDateToggle();
updateMetadataControls();
applyDocumentAppearance();

themeToggle.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('threadpress-theme', theme);
  applyTheme(theme);
});

dateToggle.addEventListener('click', () => {
  showDate = !showDate;
  localStorage.setItem('threadpress-show-date', String(showDate));
  updateDateToggle();
  if (conversations.length) renderConversation(Number(select.value));
});

titleInput.addEventListener('input', () => {
  if (!conversations.length) return;
  const index = Number(select.value);
  const title = titleInput.value.trim() || 'Untitled conversation';
  conversations[index].title = title;
  conversationValue.textContent = title;
  document.querySelector('#thread-title').textContent = title;
  select.options[index].textContent = `${String(index + 1).padStart(2, '0')} — ${title}`;
  conversationMenu.children[index].querySelector('strong').textContent = title;
});

userLabelInput.addEventListener('input', () => {
  userLabel = userLabelInput.value.trim() || 'User';
  localStorage.setItem('threadpress-user-label', userLabel);
  if (conversations.length) renderConversation(Number(select.value));
});

assistantLabelInput.addEventListener('input', () => {
  assistantLabel = assistantLabelInput.value.trim() || 'Assistant';
  localStorage.setItem('threadpress-assistant-label', assistantLabel);
  if (conversations.length) renderConversation(Number(select.value));
});

modelNameInput.addEventListener('input', () => {
  if (!conversations.length) return;
  conversations[Number(select.value)].displayModel = modelNameInput.value.trim();
  renderConversation(Number(select.value));
});

modelToggle.addEventListener('click', () => {
  showModel = !showModel;
  localStorage.setItem('threadpress-show-model', String(showModel));
  updateMetadataControls();
  if (conversations.length) renderConversation(Number(select.value));
});

tokenToggle.addEventListener('click', () => {
  showTokens = !showTokens;
  localStorage.setItem('threadpress-show-tokens', String(showTokens));
  updateMetadataControls();
  if (conversations.length) renderConversation(Number(select.value));
});

timestampToggle.addEventListener('click', () => {
  showTimestamps = !showTimestamps;
  localStorage.setItem('threadpress-show-timestamps', String(showTimestamps));
  updateMetadataControls();
  if (conversations.length) renderConversation(Number(select.value));
});

overallSize.addEventListener('input', () => {
  documentScale = Number(overallSize.value);
  localStorage.setItem('threadpress-document-scale', String(documentScale));
  applyDocumentAppearance();
});

messageSize.addEventListener('input', () => {
  messageScale = Number(messageSize.value);
  localStorage.setItem('threadpress-message-scale', String(messageScale));
  applyDocumentAppearance();
});

exportThemeOptions.forEach((option) => {
  option.addEventListener('click', () => {
    exportTheme = option.dataset.exportTheme;
    localStorage.setItem('threadpress-export-theme', exportTheme);
    applyDocumentAppearance();
  });
});

for (const eventName of ['dragenter', 'dragover']) {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add('dragging');
  });
}
for (const eventName of ['dragleave', 'drop']) {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove('dragging');
  });
}
dropzone.addEventListener('drop', (event) => openFile(event.dataTransfer?.files[0]));

document.querySelector('#new-file').addEventListener('click', () => {
  workspace.hidden = true;
  uploadView.hidden = false;
  homeShowcase.hidden = false;
  homeFooter.hidden = false;
  input.value = '';
});

document.querySelector('#export-pdf').addEventListener('click', () => window.print());
document.querySelector('#export-md').addEventListener('click', () => {
  download(conversationToMarkdown(processConversation(conversations[Number(select.value)])), safeName(sourceName, 'md'), 'text/markdown');
  showToast('Markdown saved.');
});
document.querySelector('#export-html').addEventListener('click', () => {
  download(createHtmlExport(), safeName(sourceName, 'html'), 'text/html');
  showToast('Web page saved.');
});
document.querySelector('#export-png').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const label = button.querySelector('.action-text');
  button.disabled = true;
  label.textContent = 'Rendering…';
  try {
    const dataUrl = await toPng(threadPage, { pixelRatio: 2, backgroundColor: getComputedStyle(threadPage).backgroundColor });
    const link = document.createElement('a');
    link.download = safeName(sourceName, 'png');
    link.href = dataUrl;
    link.click();
    showToast('PNG saved.');
  } catch {
    showToast('Could not render the PNG. Try Print / PDF instead.', true);
  } finally {
    button.disabled = false;
    label.textContent = 'Export PNG';
  }
});
