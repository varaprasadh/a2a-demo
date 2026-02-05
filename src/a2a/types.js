/**
 * A2A Protocol Type Definitions
 * Based on Google's Agent-to-Agent (A2A) Protocol specification
 */

// Task states as defined by A2A protocol
const TaskState = {
  SUBMITTED: 'submitted',
  WORKING: 'working',
  INPUT_REQUIRED: 'input-required',
  COMPLETED: 'completed',
  CANCELED: 'canceled',
  FAILED: 'failed',
  UNKNOWN: 'unknown'
};

// Create a new task object
function createTask(id, sessionId, message) {
  return {
    id,
    sessionId,
    status: {
      state: TaskState.SUBMITTED,
      timestamp: new Date().toISOString()
    },
    history: message ? [message] : [],
    artifacts: []
  };
}

// Create a message object
function createMessage(role, parts) {
  return {
    role, // 'user' or 'agent'
    parts: Array.isArray(parts) ? parts : [{ type: 'text', text: parts }],
    timestamp: new Date().toISOString()
  };
}

// Create a text part
function createTextPart(text) {
  return {
    type: 'text',
    text
  };
}

// Create a file part
function createFilePart(name, mimeType, data) {
  return {
    type: 'file',
    file: {
      name,
      mimeType,
      data // base64 encoded
    }
  };
}

// Create an artifact
function createArtifact(name, parts, index = 0) {
  return {
    name,
    index,
    parts: Array.isArray(parts) ? parts : [parts]
  };
}

// JSON-RPC request wrapper
function createJsonRpcRequest(method, params, id = null) {
  return {
    jsonrpc: '2.0',
    method,
    params,
    id: id || `req_${Date.now()}`
  };
}

// JSON-RPC response wrapper
function createJsonRpcResponse(result, id) {
  return {
    jsonrpc: '2.0',
    result,
    id
  };
}

// JSON-RPC error response
function createJsonRpcError(code, message, id) {
  return {
    jsonrpc: '2.0',
    error: { code, message },
    id
  };
}

module.exports = {
  TaskState,
  createTask,
  createMessage,
  createTextPart,
  createFilePart,
  createArtifact,
  createJsonRpcRequest,
  createJsonRpcResponse,
  createJsonRpcError
};
