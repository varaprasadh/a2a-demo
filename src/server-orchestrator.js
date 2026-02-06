/**
 * Orchestrator Agent Server
 * The main entry point that can delegate to specialist agents
 */

require('dotenv').config();
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { createAgentCard } = require('./a2a/agent-card');
const { OrchestratorAgent } = require('./agents/orchestrator-agent');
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

const agent = new OrchestratorAgent(process.env.GEMINI_API_KEY);
const tasks = new Map();

const PORT = process.env.ORCHESTRATOR_PORT || 3000;
const CODE_EXPERT_URL = process.env.CODE_EXPERT_URL || 'http://localhost:3001';
const WRITER_URL = process.env.WRITER_URL || 'http://localhost:3002';

// Discover specialist agents on startup
async function discoverSpecialists() {
  console.log('\n🔍 Discovering specialist agents...');
  await Promise.all([
    agent.discoverAgent(CODE_EXPERT_URL),
    agent.discoverAgent(WRITER_URL)
  ]);
}

// Agent Card
app.get('/.well-known/agent.json', (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const agentCard = createAgentCard({
    url: baseUrl,
    name: 'Orchestrator Agent',
    description: 'A smart orchestrator that delegates tasks to specialist agents using A2A protocol',
    capabilities: {
      delegation: true,
      multiAgent: true
    }
  });

  // Add orchestrator-specific skills
  agentCard.skills = [
    {
      id: 'orchestration',
      name: 'Task Orchestration',
      description: 'Analyzes requests and routes them to appropriate specialist agents',
      tags: ['orchestration', 'routing', 'delegation'],
      examples: ['Help me with a coding task', 'I need assistance with my project']
    },
    {
      id: 'general',
      name: 'General Assistance',
      description: 'Handles general queries directly',
      tags: ['general', 'qa'],
      examples: ['What is the weather like?', 'Tell me a joke']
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

  console.log(`\n📨 [Orchestrator] Received: ${method}`);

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
  res.json({
    status: 'ok',
    agent: 'Orchestrator',
    knownAgents: Array.from(agent.knownAgents.keys())
  });
});

// Start server and discover specialists
app.listen(PORT, async () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║              🎯 ORCHESTRATOR AGENT (A2A)                   ║
╠════════════════════════════════════════════════════════════╣
║  🚀 Running on http://localhost:${PORT}                      ║
║                                                            ║
║  This agent can delegate tasks to specialist agents        ║
║  using the A2A protocol for agent-to-agent communication.  ║
╚════════════════════════════════════════════════════════════╝
  `);

  // Wait a moment then discover specialists
  setTimeout(discoverSpecialists, 1000);
});
