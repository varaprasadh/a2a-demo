/**
 * Writer Agent Server
 * A specialist agent for writing and content creation
 */

require('dotenv').config();
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { createAgentCard } = require('./a2a/agent-card');
const { WriterAgent } = require('./agents/writer-agent');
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

const agent = new WriterAgent(process.env.GEMINI_API_KEY);
const tasks = new Map();

const PORT = process.env.WRITER_PORT || 3002;

// Agent Card
app.get('/.well-known/agent.json', (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const agentCard = createAgentCard({
    url: baseUrl,
    name: 'Writer Agent',
    description: 'A specialist agent for writing, documentation, and content creation'
  });

  agentCard.skills = [
    {
      id: 'content-writing',
      name: 'Content Writing',
      description: 'Write articles, blog posts, and engaging content',
      tags: ['writing', 'content', 'articles'],
      examples: [
        'Write a blog post about AI',
        'Create an introduction for my presentation',
        'Draft a product description'
      ]
    },
    {
      id: 'documentation',
      name: 'Documentation',
      description: 'Create README files, technical docs, and guides',
      tags: ['documentation', 'readme', 'technical'],
      examples: [
        'Write a README for my project',
        'Create API documentation',
        'Write a user guide'
      ]
    },
    {
      id: 'summarization',
      name: 'Summarization',
      description: 'Summarize long texts and create concise overviews',
      tags: ['summary', 'condensing', 'overview'],
      examples: [
        'Summarize this article',
        'Give me the key points',
        'Create an executive summary'
      ]
    },
    {
      id: 'email-drafting',
      name: 'Email Drafting',
      description: 'Draft professional emails and communication',
      tags: ['email', 'communication', 'professional'],
      examples: [
        'Write a follow-up email',
        'Draft a meeting request',
        'Compose a thank you note'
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

  console.log(`\n📨 [Writer] Received: ${method}`);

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

    console.log(`✅ [Writer] Task completed: ${result.status.state}`);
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
  res.json({ status: 'ok', agent: 'Writer' });
});

const server = app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║              ✍️  WRITER AGENT (A2A)                         ║
╠════════════════════════════════════════════════════════════╣
║  🚀 Running on http://localhost:${PORT}                      ║
║                                                            ║
║  This specialist agent handles writing & content tasks.    ║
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
