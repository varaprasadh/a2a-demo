/**
 * A2A Protocol Server
 * Implements the Agent-to-Agent protocol endpoints
 */

require('dotenv').config();
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { createAgentCard } = require('./a2a/agent-card');
const { GeminiAgent } = require('./agents/gemini-agent');
const {
  TaskState,
  createTask,
  createMessage,
  createTextPart,
  createJsonRpcResponse,
  createJsonRpcError
} = require('./a2a/types');

const app = express();
app.use(express.json());

// Validate API key
if (!process.env.GEMINI_API_KEY) {
  console.error('Error: GEMINI_API_KEY not found in environment variables');
  console.error('Please create a .env file with your Gemini API key');
  process.exit(1);
}

// Initialize the Gemini agent
const agent = new GeminiAgent(process.env.GEMINI_API_KEY);

// In-memory task storage (use a database in production)
const tasks = new Map();

// Agent Card endpoint - describes this agent's capabilities
app.get('/.well-known/agent.json', (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const agentCard = createAgentCard({
    url: baseUrl,
    name: 'Gemini A2A Demo Agent',
    description: 'A demonstration agent implementing the A2A protocol with Gemini AI'
  });
  res.json(agentCard);
});

// A2A JSON-RPC endpoint
app.post('/a2a', async (req, res) => {
  const { jsonrpc, method, params, id } = req.body;

  // Validate JSON-RPC format
  if (jsonrpc !== '2.0') {
    return res.json(createJsonRpcError(-32600, 'Invalid JSON-RPC version', id));
  }

  console.log(`\n📨 Received A2A request: ${method}`);
  console.log('Params:', JSON.stringify(params, null, 2));

  try {
    let result;

    switch (method) {
      case 'tasks/send':
        result = await handleTaskSend(params);
        break;

      case 'tasks/get':
        result = handleTaskGet(params);
        break;

      case 'tasks/cancel':
        result = handleTaskCancel(params);
        break;

      case 'tasks/sendSubscribe':
        // For simplicity, we handle this like tasks/send
        // In a full implementation, this would return a stream
        result = await handleTaskSend(params);
        break;

      default:
        return res.json(createJsonRpcError(-32601, `Method not found: ${method}`, id));
    }

    console.log(`✅ Response for ${method}:`, JSON.stringify(result, null, 2));
    res.json(createJsonRpcResponse(result, id));

  } catch (error) {
    console.error('Error processing request:', error);
    res.json(createJsonRpcError(-32603, error.message, id));
  }
});

/**
 * Handle tasks/send - Create or continue a task
 */
async function handleTaskSend(params) {
  const { id, sessionId, message } = params;

  // Get existing task or create new one
  let task;
  if (id && tasks.has(id)) {
    task = tasks.get(id);
    // Add the new message to history
    if (message) {
      task.history.push(message);
    }
  } else {
    // Create new task
    const taskId = id || uuidv4();
    const taskSessionId = sessionId || uuidv4();
    task = createTask(taskId, taskSessionId, message);
  }

  // Process the task with Gemini
  const processedTask = await agent.processTask(task);

  // Store the updated task
  tasks.set(processedTask.id, processedTask);

  return processedTask;
}

/**
 * Handle tasks/get - Get task status
 */
function handleTaskGet(params) {
  const { id } = params;

  if (!tasks.has(id)) {
    throw new Error(`Task not found: ${id}`);
  }

  return tasks.get(id);
}

/**
 * Handle tasks/cancel - Cancel a task
 */
function handleTaskCancel(params) {
  const { id } = params;

  if (!tasks.has(id)) {
    throw new Error(`Task not found: ${id}`);
  }

  const task = tasks.get(id);
  task.status = {
    state: TaskState.CANCELED,
    timestamp: new Date().toISOString()
  };

  return task;
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', agent: 'Gemini A2A Demo' });
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║                    A2A Protocol Demo Server                 ║
╠════════════════════════════════════════════════════════════╣
║  🚀 Server running on http://localhost:${PORT}               ║
║                                                            ║
║  Endpoints:                                                ║
║  • GET  /.well-known/agent.json  - Agent Card              ║
║  • POST /a2a                     - A2A JSON-RPC endpoint   ║
║  • GET  /health                  - Health check            ║
║                                                            ║
║  Try it: node src/client.js                                ║
╚════════════════════════════════════════════════════════════╝
  `);
});
