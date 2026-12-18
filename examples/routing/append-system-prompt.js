// Append text to the end of existing system-role content.
// Compatible with common LLM request formats:
// - OpenAI Chat Completions: body.messages[] with role "system" / "developer"
// - OpenAI Responses: body.input[] with role "system" / "developer", body.instructions
// - Anthropic Messages: body.system as string or content-block array
// - Gemini GenerateContent: body.systemInstruction / body.system_instruction
// - Common compatible fields: body.systemPrompt / body.system_prompt, top-level body.system

// Customize the text appended to the existing system content.
const APPEND_TEXT = "附加提示词：请始终使用中文回答。";

const body = input.body ?? {};
const rewrites = [];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function appendString(existing, suffix) {
  if (typeof existing !== "string" || !existing.trim()) {
    return suffix;
  }
  return `${existing}\n\n${suffix}`;
}

function textPartType(parts) {
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index];
    if (isObject(part) && typeof part.text === "string") {
      return part.type === "input_text" ? "input_text" : "text";
    }
  }
  return "text";
}

function appendRoleMessage(listPath, messages) {
  if (!Array.isArray(messages)) {
    return false;
  }

  let index = -1;
  for (let cursor = messages.length - 1; cursor >= 0; cursor -= 1) {
    if (messages[cursor]?.role === "system") {
      index = cursor;
      break;
    }
  }
  if (index < 0) {
    // OpenAI's newer models use the developer role for system-level instructions.
    for (let cursor = messages.length - 1; cursor >= 0; cursor -= 1) {
      if (messages[cursor]?.role === "developer") {
        index = cursor;
        break;
      }
    }
  }
  if (index < 0) {
    return false;
  }

  const content = messages[index].content;
  const key = `${listPath}.${index}.content`;
  if (typeof content === "string") {
    rewrites.push({
      key,
      operation: "set",
      value: appendString(content, APPEND_TEXT)
    });
    return true;
  }
  if (Array.isArray(content)) {
    rewrites.push({
      key,
      operation: "array-append",
      value: {
        type: textPartType(content),
        text: APPEND_TEXT
      }
    });
    return true;
  }
  if (content === undefined || content === null) {
    rewrites.push({
      key,
      operation: "set",
      value: APPEND_TEXT
    });
    return true;
  }
  return false;
}

function appendTopLevelString(key, value) {
  if (typeof value !== "string") {
    return false;
  }
  rewrites.push({
    key: `request.body.${key}`,
    operation: "set",
    value: appendString(value, APPEND_TEXT)
  });
  return true;
}

function appendTopLevelSystem(key, value) {
  if (typeof value === "string") {
    return appendTopLevelString(key, value);
  }
  if (!Array.isArray(value)) {
    return false;
  }
  if (value.length === 0) {
    rewrites.push({
      key: `request.body.${key}`,
      operation: "set",
      value: [{ type: "text", text: APPEND_TEXT }]
    });
    return true;
  }
  if (value.every((item) => typeof item === "string")) {
    rewrites.push({
      key: `request.body.${key}`,
      operation: "array-append",
      value: APPEND_TEXT
    });
    return true;
  }
  if (value.some((item) => isObject(item) && typeof item.text === "string")) {
    rewrites.push({
      key: `request.body.${key}`,
      operation: "array-append",
      value: {
        type: "text",
        text: APPEND_TEXT
      }
    });
    return true;
  }
  return false;
}

function appendGeminiSystemInstruction(key, value) {
  if (typeof value === "string") {
    return appendTopLevelString(key, value);
  }
  if (!isObject(value)) {
    return false;
  }
  if (Array.isArray(value.parts)) {
    rewrites.push({
      key: `request.body.${key}.parts`,
      operation: "array-append",
      value: {
        text: APPEND_TEXT
      }
    });
    return true;
  }
  if (typeof value.text === "string") {
    rewrites.push({
      key: `request.body.${key}.text`,
      operation: "set",
      value: appendString(value.text, APPEND_TEXT)
    });
    return true;
  }
  if (typeof value.content === "string") {
    rewrites.push({
      key: `request.body.${key}.content`,
      operation: "set",
      value: appendString(value.content, APPEND_TEXT)
    });
    return true;
  }
  return false;
}

let matched = false;

// 1. OpenAI Chat Completions and compatible messages[] formats.
if (appendRoleMessage("request.body.messages", body.messages)) {
  matched = true;
}
// 2. OpenAI Responses input[] messages.
if (!matched && appendRoleMessage("request.body.input", body.input)) {
  matched = true;
}
// 3. OpenAI Responses instructions.
if (!matched && appendTopLevelString("instructions", body.instructions)) {
  matched = true;
}
// 4. Anthropic Messages and compatible top-level system fields.
if (!matched && appendTopLevelSystem("system", body.system)) {
  matched = true;
}
// 5. Gemini GenerateContent systemInstruction / system_instruction.
if (!matched && appendGeminiSystemInstruction("systemInstruction", body.systemInstruction)) {
  matched = true;
}
if (!matched && appendGeminiSystemInstruction("system_instruction", body.system_instruction)) {
  matched = true;
}
// 6. Other common compatible fields.
if (!matched && appendTopLevelString("systemPrompt", body.systemPrompt)) {
  matched = true;
}
if (!matched && appendTopLevelString("system_prompt", body.system_prompt)) {
  matched = true;
}

if (!matched) {
  return null;
}

return {
  match: true,
  rewrites
};
