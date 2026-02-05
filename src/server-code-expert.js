/**
 * Code Expert Agent Server
 * A specialist agent for coding tasks
 */

require('dotenv').config();
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { createAgentCard } = require('./a2a/agent-card');
const { CodeExpertAgent } = require('./agents/code-expert-agent');
const {
  TaskState,
  createTask,
  createJsonRpcResponse,
  createJsonRpcError
} = require('./a2a/types');

const app = express();
app.use(express.json());

if (!process.env.GEMINI_API_KEY) {
  console.error('Error: GEMINI_API_KEY not found. Create a .env file.');
  process.exit(1);
}

const agent = new CodeExpertAgent(process.env.GEMINI_API_KEY);
const tasks = new Map();

const PORT = process.env.CODE_EXPERT_PORT || 3001;

// Agent Card - describes this specialist's capabilities
app.get('/.well-known/agent.json', (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const agentCard = createAgentCard({
    url: baseUrl,
    name: 'Code Expert Agent',
    description: 'A specialist agent for programming, code review, and software development tasks'
  });

  // Override with code-specific skills
  agentCard.skills = [
    {
      id: 'code-writing',
      name: 'Code Writing',
      description: 'Write clean, efficient code in multiple programming languages',
      tags: ['coding', 'programming', 'development'],
      examples: [
        'Write a function to sort an array',
        'Create a REST API endpoint',
        'Implement a binary search algorithm'
      ]
    },
    {
      id: 'code-review',
      name: 'Code Review',
      description: 'Review code for bugs, best practices, and improvements',
      tags: ['review', 'debugging', 'optimization'],
      examples: [
        'Review this function for bugs',
        'How can I optimize this code?',
        'What are the issues with this implementation?'
      ]
    },
    {
      id: 'code-explanation',
      name: 'Code Explanation',
      description: 'Explain code, concepts, and programming patterns',
      tags: ['explanation', 'learning', 'concepts'],
      examples: [
        'Explain how async/await works',
        'What is the difference between let and const?',
        'How does this algorithm work?'
      ]
    }
  ];

  res.json(agentCard);
});

// A2A endpoint
app.post('/a2a', async (req, res) => {
  const { jsonrpc, method, params, id } = req.body;

  if (jsonrpc !== '2.0') {
    return res.json(createJsonRpcError(-32600, 'Invalid JSON-RPC version', id));
  }

  console.log(`\n📨 [Code Expert] Received: ${method}`);

  // Log the message content for debugging
  if (params?.message) {
    const text = params.message.parts?.filter(p => p.type === 'text').map(p => p.text).join(' ');
    console.log(`   Message: "${text?.substring(0, 80)}..."`);
  }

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
      default:
        return res.json(createJsonRpcError(-32601, `Method not found: ${method}`, id));
    }

    console.log(`✅ [Code Expert] Task completed: ${result.status.state}`);
    res.json(createJsonRpcResponse(result, id));
  } catch (error) {
    console.error('Error:', error);
    res.json(createJsonRpcError(-32603, error.message, id));
  }
});

async function handleTaskSend(params) {
  const { id, sessionId, message } = params;

  let task;
  if (id && tasks.has(id)) {
    task = tasks.get(id);
    if (message) task.history.push(message);
  } else {
    task = createTask(id || uuidv4(), sessionId || uuidv4(), message);
  }

  const processedTask = await agent.processTask(task);
  tasks.set(processedTask.id, processedTask);
  return processedTask;
}

function handleTaskGet(params) {
  if (!tasks.has(params.id)) throw new Error(`Task not found: ${params.id}`);
  return tasks.get(params.id);
}

function handleTaskCancel(params) {
  if (!tasks.has(params.id)) throw new Error(`Task not found: ${params.id}`);
  const task = tasks.get(params.id);
  task.status = { state: TaskState.CANCELED, timestamp: new Date().toISOString() };
  return task;
}

app.get('/health', (req, res) => {
  res.json({ status: 'ok', agent: 'Code Expert' });
});

const server = app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║              💻 CODE EXPERT AGENT (A2A)                    ║
╠════════════════════════════════════════════════════════════╣
║  🚀 Running on http://localhost:${PORT}                      ║
║                                                            ║
║  This specialist agent handles coding-related tasks.       ║
║  It can be called by other agents via A2A protocol.        ║
╚════════════════════════════════════════════════════════════╝
  `);
});

server.on('error', (err) => {
  console.error('Server error:', err);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
});

process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
});
