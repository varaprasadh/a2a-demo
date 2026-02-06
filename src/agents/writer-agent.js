/**
 * Writer Agent
 * A specialized agent for writing, documentation, and content creation
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');
const { TaskState, createMessage, createTextPart } = require('../a2a/types');

class WriterAgent {
  constructor(apiKey) {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = this.genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
    this.conversations = new Map();

    this.systemPrompt = `You are a Writer Agent, a specialized AI assistant focused on writing and content creation.

Your expertise includes:
- Writing clear, engaging content (articles, blog posts, documentation)
- Summarizing long texts concisely
- Drafting emails and professional communication
- Creating README files and technical documentation
- Editing and improving existing text
- Crafting creative stories and narratives

When responding:
- Write in a clear, engaging style
- Adapt tone to the context (formal, casual, technical)
- Structure content with proper headings and formatting
- Be concise but comprehensive

You are being called by another AI agent (the Orchestrator) to help with writing-related tasks.`;
  }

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

      const chatHistory = [
        { role: 'user', parts: [{ text: this.systemPrompt }] },
        { role: 'model', parts: [{ text: 'I understand. I am the Writer Agent, ready to help with writing and content creation tasks.' }] },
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
      console.error('Writer Agent error:', error);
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

module.exports = { WriterAgent };
