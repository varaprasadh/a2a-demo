/**
 * Code Expert Agent
 * A specialized agent for coding tasks, code review, and programming help
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');
const { TaskState, createMessage, createTextPart } = require('../a2a/types');

class CodeExpertAgent {
  constructor(apiKey) {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = this.genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
    this.conversations = new Map();

    // System prompt that defines this agent's expertise
    this.systemPrompt = `You are a Code Expert Agent, a specialized AI assistant focused on programming and software development.

Your expertise includes:
- Writing clean, efficient code in multiple languages (JavaScript, Python, TypeScript, etc.)
- Code review and best practices
- Debugging and troubleshooting
- Explaining programming concepts
- Suggesting optimizations and improvements

When responding:
- Provide code examples when relevant
- Explain your reasoning
- Follow best practices and coding standards
- Be concise but thorough

You are being called by another AI agent (the Orchestrator) to help with coding-related tasks.`;
  }

  /**
   * Process a task with coding expertise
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

      // Build conversation with system prompt
      const chatHistory = [
        { role: 'user', parts: [{ text: this.systemPrompt }] },
        { role: 'model', parts: [{ text: 'I understand. I am the Code Expert Agent, ready to help with programming tasks.' }] },
        ...history.map(msg => ({
          role: msg.role === 'user' ? 'user' : 'model',
          parts: [{ text: msg.text }]
        }))
      ];

      const chat = this.model.startChat({ history: chatHistory });
      const result = await chat.sendMessage(userText);
      const responseText = result.response.text();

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
      console.error('Code Expert error:', error);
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

module.exports = { CodeExpertAgent };
