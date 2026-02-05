/**
 * A2A Protocol Client
 * Demonstrates how to interact with an A2A-compatible agent
 */

const readline = require('readline');
const { v4: uuidv4 } = require('uuid');
const { createJsonRpcRequest, createMessage, createTextPart } = require('./a2a/types');

const AGENT_URL = process.env.AGENT_URL || 'http://localhost:3000';

/**
 * A2A Client class for interacting with A2A agents
 */
class A2AClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.sessionId = uuidv4();
    this.currentTaskId = null;
  }

  /**
   * Discover agent capabilities by fetching the Agent Card
   */
  async discoverAgent() {
    const response = await fetch(`${this.baseUrl}/.well-known/agent.json`);
    if (!response.ok) {
      throw new Error(`Failed to fetch agent card: ${response.status}`);
    }
    return response.json();
  }

  /**
   * Send a JSON-RPC request to the agent
   */
  async sendRequest(method, params) {
    const request = createJsonRpcRequest(method, params);

    const response = await fetch(`${this.baseUrl}/a2a`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request)
    });

    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status}`);
    }

    const result = await response.json();

    if (result.error) {
      throw new Error(`A2A error: ${result.error.message}`);
    }

    return result.result;
  }

  /**
   * Send a message to the agent (tasks/send)
   */
  async sendMessage(text) {
    const message = createMessage('user', [createTextPart(text)]);

    const params = {
      sessionId: this.sessionId,
      message
    };

    // Include task ID if continuing a conversation
    if (this.currentTaskId) {
      params.id = this.currentTaskId;
    }

    const task = await this.sendRequest('tasks/send', params);
    this.currentTaskId = task.id;

    return task;
  }

  /**
   * Get the status of a task
   */
  async getTask(taskId) {
    return this.sendRequest('tasks/get', { id: taskId });
  }

  /**
   * Cancel a task
   */
  async cancelTask(taskId) {
    return this.sendRequest('tasks/cancel', { id: taskId });
  }

  /**
   * Extract the agent's response text from a task
   */
  getResponseText(task) {
    // Get the last agent message
    const agentMessages = task.history.filter(m => m.role === 'agent');
    if (agentMessages.length === 0) return null;

    const lastMessage = agentMessages[agentMessages.length - 1];
    return lastMessage.parts
      .filter(p => p.type === 'text')
      .map(p => p.text)
      .join('\n');
  }
}

/**
 * Interactive CLI for testing the A2A client
 */
async function runInteractiveCLI() {
  const client = new A2AClient(AGENT_URL);

  console.log(`
╔════════════════════════════════════════════════════════════╗
║                    A2A Protocol Client                      ║
╠════════════════════════════════════════════════════════════╣
║  Connecting to: ${AGENT_URL.padEnd(40)}║
╚════════════════════════════════════════════════════════════╝
  `);

  // Discover agent capabilities
  try {
    console.log('🔍 Discovering agent...\n');
    const agentCard = await client.discoverAgent();

    console.log('📋 Agent Card:');
    console.log(`   Name: ${agentCard.name}`);
    console.log(`   Description: ${agentCard.description}`);
    console.log(`   Version: ${agentCard.version}`);
    console.log(`   Protocol: ${agentCard.protocolVersion}`);
    console.log('\n   Skills:');
    agentCard.skills.forEach(skill => {
      console.log(`   • ${skill.name}: ${skill.description}`);
    });
    console.log('\n');
  } catch (error) {
    console.error('❌ Failed to discover agent:', error.message);
    console.error('   Make sure the server is running: node src/server.js\n');
    process.exit(1);
  }

  // Create readline interface
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  console.log('💬 Start chatting with the agent (type "exit" to quit, "new" for new session)\n');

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

      if (text.toLowerCase() === 'new') {
        client.sessionId = uuidv4();
        client.currentTaskId = null;
        console.log('🔄 Started new session\n');
        prompt();
        return;
      }

      try {
        console.log('⏳ Sending to agent...\n');
        const task = await client.sendMessage(text);

        // Display task info
        console.log(`📝 Task ID: ${task.id}`);
        console.log(`📊 Status: ${task.status.state}`);

        // Display response
        const response = client.getResponseText(task);
        if (response) {
          console.log(`\n🤖 Agent: ${response}\n`);
        } else {
          console.log(`\n⚠️  No response from agent\n`);
        }
      } catch (error) {
        console.error(`\n❌ Error: ${error.message}\n`);
      }

      prompt();
    });
  };

  prompt();
}

/**
 * Programmatic example showing A2A interaction
 */
async function runExample() {
  console.log('=== A2A Protocol Example ===\n');

  const client = new A2AClient(AGENT_URL);

  // Step 1: Discover the agent
  console.log('1. Discovering agent capabilities...');
  const agentCard = await client.discoverAgent();
  console.log(`   Found: ${agentCard.name}\n`);

  // Step 2: Send a message
  console.log('2. Sending first message...');
  let task = await client.sendMessage('Hello! What can you help me with?');
  console.log(`   Task ID: ${task.id}`);
  console.log(`   Status: ${task.status.state}`);
  console.log(`   Response: ${client.getResponseText(task)}\n`);

  // Step 3: Continue conversation (same session)
  console.log('3. Continuing conversation...');
  task = await client.sendMessage('Can you explain the A2A protocol briefly?');
  console.log(`   Task ID: ${task.id}`);
  console.log(`   Status: ${task.status.state}`);
  console.log(`   Response: ${client.getResponseText(task)}\n`);

  // Step 4: Get task status
  console.log('4. Getting task status...');
  const taskStatus = await client.getTask(task.id);
  console.log(`   State: ${taskStatus.status.state}`);
  console.log(`   Messages in history: ${taskStatus.history.length}\n`);

  console.log('=== Example Complete ===');
}

// Main entry point
const args = process.argv.slice(2);
if (args.includes('--example')) {
  runExample().catch(console.error);
} else {
  runInteractiveCLI().catch(console.error);
}
