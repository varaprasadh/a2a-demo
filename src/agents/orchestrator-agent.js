/**
 * Orchestrator Agent
 * A smart agent that can delegate tasks to other specialized agents using A2A protocol
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');
const { TaskState, createMessage, createTextPart, createJsonRpcRequest } = require('../a2a/types');

class OrchestratorAgent {
  constructor(apiKey) {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = this.genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
    this.conversations = new Map();
    this.knownAgents = new Map(); // url -> agentCard
  }

  /**
   * Register a known agent by discovering its capabilities
   */
  async discoverAgent(agentUrl) {
    try {
      const response = await fetch(`${agentUrl}/.well-known/agent.json`);
      if (!response.ok) throw new Error(`Failed to fetch agent card`);

      const agentCard = await response.json();
      this.knownAgents.set(agentUrl, agentCard);
      console.log(`🔗 Discovered agent: ${agentCard.name} at ${agentUrl}`);
      return agentCard;
    } catch (error) {
      console.error(`Failed to discover agent at ${agentUrl}:`, error.message);
      return null;
    }
  }

  /**
   * Send a task to another agent using A2A protocol
   */
  async delegateToAgent(agentUrl, message) {
    const request = createJsonRpcRequest('tasks/send', {
      message: createMessage('user', [createTextPart(message)])
    });

    console.log(`\n📤 Delegating to ${agentUrl}:`);
    console.log(`   Message: "${message.substring(0, 100)}..."`);

    const response = await fetch(`${agentUrl}/a2a`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request)
    });

    const result = await response.json();

    if (result.error) {
      throw new Error(result.error.message);
    }

    console.log(`📥 Response from ${agentUrl}: ${result.result.status.state}`);
    return result.result;
  }

  /**
   * Analyze if a task should be delegated to a specialist
   */
  async analyzeTask(userText) {
    const agentList = Array.from(this.knownAgents.entries())
      .map(([url, card]) => `- ${card.name} (${url}): ${card.skills.map(s => s.name).join(', ')}`)
      .join('\n');

    const analysisPrompt = `You are an orchestrator agent. Analyze this user request and decide if you should handle it yourself or delegate to a specialist agent.

Available specialist agents:
${agentList || 'None registered'}

User request: "${userText}"

Respond in JSON format:
{
  "shouldDelegate": true/false,
  "delegateTo": "agent_url or null",
  "reason": "brief explanation",
  "delegatePrompt": "if delegating, the prompt to send to the specialist"
}

Only delegate if the task clearly matches a specialist's expertise. For general questions, handle it yourself.`;

    const result = await this.model.generateContent(analysisPrompt);
    const responseText = result.response.text();

    // Extract JSON from response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[0]);
      } catch (e) {
        return { shouldDelegate: false, reason: 'Failed to parse analysis' };
      }
    }
    return { shouldDelegate: false, reason: 'No analysis result' };
  }

  /**
   * Process a task - may delegate to other agents
   */
  async processTask(task) {
    const sessionId = task.sessionId;

    if (!this.conversations.has(sessionId)) {
      this.conversations.set(sessionId, []);
    }
    const history = this.conversations.get(sessionId);

    const lastMessage = task.history[task.history.length - 1];
    if (!lastMessage || lastMessage.role !== 'user') {
      return {
        ...task,
        status: { state: TaskState.FAILED, timestamp: new Date().toISOString(), message: 'No user message found' }
      };
    }

    const userText = lastMessage.parts.filter(p => p.type === 'text').map(p => p.text).join('\n');

    try {
      task.status = { state: TaskState.WORKING, timestamp: new Date().toISOString() };

      let responseText;
      let delegationInfo = null;

      // Check if we should delegate to a specialist
      if (this.knownAgents.size > 0) {
        const analysis = await this.analyzeTask(userText);
        console.log(`\n🧠 Task analysis:`, analysis);

        if (analysis.shouldDelegate && analysis.delegateTo && this.knownAgents.has(analysis.delegateTo)) {
          delegationInfo = {
            agent: this.knownAgents.get(analysis.delegateTo).name,
            reason: analysis.reason
          };

          // Delegate to the specialist agent
          const specialistTask = await this.delegateToAgent(analysis.delegateTo, analysis.delegatePrompt || userText);

          // Extract specialist's response
          const specialistMessages = specialistTask.history.filter(m => m.role === 'agent');
          const specialistResponse = specialistMessages.length > 0
            ? specialistMessages[specialistMessages.length - 1].parts.filter(p => p.type === 'text').map(p => p.text).join('\n')
            : 'No response from specialist';

          // Orchestrator adds context to the response
          responseText = `🤖 [Delegated to: ${delegationInfo.agent}]\n📝 Reason: ${delegationInfo.reason}\n\n${specialistResponse}`;
        }
      }

      // If not delegated, handle directly
      if (!responseText) {
        const chat = this.model.startChat({
          history: history.map(msg => ({
            role: msg.role === 'user' ? 'user' : 'model',
            parts: [{ text: msg.text }]
          }))
        });

        const result = await chat.sendMessage(userText);
        responseText = `🤖 [Handled directly by Orchestrator]\n\n${result.response.text()}`;
      }

      history.push({ role: 'user', text: userText });
      history.push({ role: 'agent', text: responseText });

      const agentMessage = createMessage('agent', [createTextPart(responseText)]);

      return {
        ...task,
        status: { state: TaskState.COMPLETED, timestamp: new Date().toISOString() },
        history: [...task.history, agentMessage],
        artifacts: []
      };

    } catch (error) {
      console.error('Orchestrator error:', error);
      return {
        ...task,
        status: { state: TaskState.FAILED, timestamp: new Date().toISOString(), message: error.message }
      };
    }
  }

  clearSession(sessionId) {
    this.conversations.delete(sessionId);
  }
}

module.exports = { OrchestratorAgent };
