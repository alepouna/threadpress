const ROLE_ALIASES = {
  human: 'user',
  user: 'user',
  assistant: 'assistant',
  gpt: 'assistant',
  bot: 'assistant',
  ai: 'assistant',
  system: 'system',
  tool: 'tool',
};

function textFromContent(content) {
  if (typeof content === 'string') return content;
  if (content == null) return '';

  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (/^tool_(?:use|call|result|response)$/.test(part?.type ?? '')) {
          return `\`\`\`json\n${JSON.stringify(part, null, 2)}\n\`\`\``;
        }
        return part?.text ?? part?.content ?? part?.value ?? '';
      })
      .filter(Boolean)
      .join('\n');
  }

  return content.text ?? content.content ?? content.value ?? JSON.stringify(content, null, 2);
}

function normalizeMessage(message, index) {
  if (typeof message === 'string') {
    return { role: index % 2 === 0 ? 'user' : 'assistant', content: message, isTool: false };
  }

  const rawRole = String(message?.role ?? message?.from ?? message?.speaker ?? 'assistant').toLowerCase();
  const role = ROLE_ALIASES[rawRole] ?? rawRole;
  const model = message?.model ?? message?.metadata?.model ?? message?.meta?.model;
  const timestamp = message?.timestamp ?? message?.created_at ?? message?.createdAt ?? message?.time ?? message?.metadata?.timestamp ?? message?.meta?.timestamp;
  const rawContent = message?.content ?? message?.value ?? message?.text;
  const toolData = message?.tool_calls ?? message?.function_call;
  const hasToolPart = Array.isArray(rawContent) && rawContent.some((part) => /^tool_(?:use|call|result|response)$/.test(part?.type ?? ''));
  let content = textFromContent(rawContent);
  if (toolData != null) content = [content, `\`\`\`json\n${JSON.stringify(toolData, null, 2)}\n\`\`\``].filter(Boolean).join('\n\n');
  let hasSerializedToolCall = false;
  try {
    const parsedContent = JSON.parse(content);
    const entries = Array.isArray(parsedContent) ? parsedContent : [parsedContent];
    hasSerializedToolCall = entries.some((entry) => entry?.type === 'function' || entry?.function || entry?.tool_call_id);
  } catch {
    // Regular message content is not expected to be JSON.
  }
  const isTool = role === 'tool' || toolData != null || hasToolPart || hasSerializedToolCall || /<\/?(?:tool_call|tool_response)>|<\|tool_(?:call|response)\|>/i.test(content);

  return {
    role,
    content,
    isTool,
    ...(model != null && { model: String(model) }),
    ...(timestamp != null && { timestamp }),
  };
}

function messagesFromChatTemplate(text) {
  const messages = [];
  const pattern = /<\|im_start\|>(system|user|assistant|tool)\s*\n?([\s\S]*?)<\|im_end\|>/g;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    messages.push({ role: match[1], content: match[2].trim() });
  }

  return messages;
}

function messagesFromRecord(record) {
  if (Array.isArray(record)) return record.map(normalizeMessage);
  if (!record || typeof record !== 'object') return [];

  const collection = record.messages ?? record.conversations ?? record.conversation ?? record.chat;
  if (Array.isArray(collection)) return collection.map(normalizeMessage);

  if (typeof record.text === 'string') {
    const templated = messagesFromChatTemplate(record.text);
    if (templated.length) return templated;
  }

  if ('role' in record || 'from' in record || 'speaker' in record) {
    return [normalizeMessage(record, 0)];
  }

  const prompt = record.prompt ?? record.instruction ?? record.question ?? record.input;
  const response = record.response ?? record.output ?? record.answer ?? record.completion;
  if (prompt != null || response != null) {
    return [
      prompt != null && { role: 'user', content: textFromContent(prompt) },
      response != null && { role: 'assistant', content: textFromContent(response) },
    ].filter(Boolean);
  }

  return [];
}

export function parseConversation(source) {
  const text = source.trim();
  if (!text) throw new Error('This file is empty.');

  let records;
  try {
    const parsed = JSON.parse(text);
    records = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    records = text.split(/\r?\n/).flatMap((line, index) => {
      if (!line.trim()) return [];

      try {
        return [JSON.parse(line)];
      } catch {
        throw new Error(`Line ${index + 1} is not valid JSON.`);
      }
    });
  }

  if (records.length > 1 && records.every((record) => record && typeof record === 'object' && ('role' in record || 'from' in record || 'speaker' in record))) {
    records = [records];
  }

  const conversations = records
    .map((record, index) => {
      const messages = messagesFromRecord(record)
        .map((message) => ({ ...message, isTool: message.isTool ?? message.role === 'tool' }))
        .filter((message) => message.content.trim());
      const model = record?.model ?? record?.metadata?.model ?? record?.meta?.model ?? messages.find((message) => message.model)?.model;

      return {
        title: record?.title ?? record?.name ?? `Conversation ${index + 1}`,
        messages,
        ...(model != null && { model: String(model) }),
      };
    })
    .filter((conversation) => conversation.messages.length);

  if (!conversations.length) {
    throw new Error('No chat messages were found. Expected messages, conversations, prompt/response, or chat-template text.');
  }

  return conversations;
}

export function conversationToMarkdown(conversation) {
  const metadata = [...(conversation.metadata ?? [])];
  if (conversation.hiddenToolCount) {
    metadata.push(`${conversation.hiddenToolCount} ${conversation.hiddenToolCount === 1 ? 'tool call' : 'tool calls'} hidden`);
  }
  const metadataLine = metadata.length ? `\n\n*${metadata.join(' · ')}*` : '';
  const messages = conversation.messages
    .map(({ role, content, details }) => {
      const detailLine = details?.length ? `\n\n*${details.join(' · ')}*` : '';
      return `## ${role.charAt(0).toUpperCase() + role.slice(1)}${detailLine}\n\n${content}`;
    })
    .join('\n\n---\n\n');

  return `# ${conversation.title}${metadataLine}\n\n${messages}\n\n---\n\nThreadpress - Export your AI chats elegantly - [GitHub](https://github.com/alepouna/threadpress)\n`;
}
