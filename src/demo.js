/**
 * A2A Multi-Agent Demo
 * Shows how the Orchestrator agent delegates to the Code Expert agent
 */

const readline = require('readline');
const { v4: uuidv4 } = require('uuid');
const { createJsonRpcRequest, createMessage, createTextPart } = require('./a2a/types');

const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://localhost:3000';

class A2AClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.sessionId = uuidv4();
  }

  async discoverAgent() {
    const response = await fetch(`${this.baseUrl}/.well-known/agent.json`);
    return response.json();
  }

  async sendMessage(text) {
    const request = createJsonRpcRequest('tasks/send', {
      sessionId: this.sessionId,
      message: createMessage('user', [createTextPart(text)])
    });

    const response = await fetch(`${this.baseUrl}/a2a`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request)
    });

    const result = await response.json();
    return result.result;
  }

  getResponseText(task) {
    const agentMessages = task.history.filter(m => m.role === 'agent');
    if (agentMessages.length === 0) return null;
    return agentMessages[agentMessages.length - 1].parts
      .filter(p => p.type === 'text')
      .map(p => p.text)
      .join('\n');
  }
}

async function runDemo() {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║           🌐 A2A MULTI-AGENT DEMO                          ║
╠════════════════════════════════════════════════════════════╣
║  This demo shows agent-to-agent communication:             ║
║                                                            ║
║                    ┌──► [Code Expert:3001] 💻              ║
║  [You] ──► [Orchestrator:3000]                             ║
║                    └──► [Writer:3002] ✍️                    ║
║                                                            ║
║  The Orchestrator analyzes your request and delegates      ║
║  to the appropriate specialist using A2A protocol.         ║
╚════════════════════════════════════════════════════════════╝
  `);

  const client = new A2AClient(ORCHESTRATOR_URL);

  // Discover orchestrator
  try {
    console.log('🔍 Connecting to Orchestrator...\n');
    const agentCard = await client.discoverAgent();
    console.log(`✅ Connected to: ${agentCard.name}`);
    console.log(`   ${agentCard.description}\n`);
  } catch (error) {
    console.error('❌ Failed to connect to Orchestrator');
    console.error('   Make sure both agents are running:');
    console.error('   Terminal 1: npm run agent:code-expert');
    console.error('   Terminal 2: npm run agent:orchestrator\n');
    process.exit(1);
  }

  // Example queries
  const examples = [
    { type: 'coding', query: 'Write a JavaScript function to reverse a string' },
    { type: 'writing', query: 'Write a README for a todo app project' },
    { type: 'writing', query: 'Summarize what the A2A protocol is in 3 sentences' },
    { type: 'general', query: 'What is the capital of France?' },
  ];

  console.log('📋 Example queries to try:');
  examples.forEach((ex, i) => {
    console.log(`   ${i + 1}. [${ex.type}] "${ex.query}"`);
  });
  console.log('\n');

  // Interactive mode
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  console.log('💬 Chat with the multi-agent system (type "exit" to quit)\n');
  console.log('   Try coding or writing questions to see A2A delegation!\n');

  const prompt = () => {
    rl.question('You: ', async (input) => {
      const text = input.trim();

      if (!text) {
        prompt();
        return;
      }

      if (text.toLowerCase() === 'exit') {
        console.log('\nGoodbye! 👋');
        rl.close();
        process.exit(0);
      }

      try {
        console.log('\n⏳ Processing (watch the agent terminals for A2A communication)...\n');
        const task = await client.sendMessage(text);
        const response = client.getResponseText(task);

        console.log('─'.repeat(60));
        if (response) {
          console.log(response);
        } else {
          console.log('⚠️  No response');
        }
        console.log('─'.repeat(60));
        console.log(`📊 Task Status: ${task.status.state}\n`);
      } catch (error) {
        console.error(`\n❌ Error: ${error.message}\n`);
      }

      prompt();
    });
  };

  prompt();
}

runDemo().catch(console.error);
