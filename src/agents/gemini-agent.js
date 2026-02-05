/**
 * Gemini-powered Agent
 * Handles task processing using Google's Gemini API
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');
const { TaskState, createMessage, createTextPart, createArtifact } = require('../a2a/types');

class GeminiAgent {
  constructor(apiKey) {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = this.genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
    this.conversations = new Map(); // sessionId -> chat history
  }

  /**
   * Process a task and generate a response
   */
  async processTask(task) {
    const sessionId = task.sessionId;

    // Get or create conversation history for this session
    if (!this.conversations.has(sessionId)) {
      this.conversations.set(sessionId, []);
    }
    const history = this.conversations.get(sessionId);

    // Extract the latest user message
    const lastMessage = task.history[task.history.length - 1];
    if (!lastMessage || lastMessage.role !== 'user') {
      return {
        ...task,
        status: {
          state: TaskState.FAILED,
          timestamp: new Date().toISOString(),
          message: 'No user message found'
        }
      };
    }

    // Get text from message parts
    const userText = lastMessage.parts
      .filter(p => p.type === 'text')
      .map(p => p.text)
      .join('\n');

    try {
      // Update task to working state
      task.status = {
        state: TaskState.WORKING,
        timestamp: new Date().toISOString()
      };

      // Start or continue chat
      const chat = this.model.startChat({
        history: history.map(msg => ({
          role: msg.role === 'user' ? 'user' : 'model',
          parts: [{ text: msg.text }]
        }))
      });

      // Send message and get response
      const result = await chat.sendMessage(userText);
      const responseText = result.response.text();

      // Store in conversation history
      history.push({ role: 'user', text: userText });
      history.push({ role: 'agent', text: responseText });

      // Create agent response message
      const agentMessage = createMessage('agent', [createTextPart(responseText)]);

      // Update task with response
      return {
        ...task,
        status: {
          state: TaskState.COMPLETED,
          timestamp: new Date().toISOString()
        },
        history: [...task.history, agentMessage],
        artifacts: [
          createArtifact('response', [createTextPart(responseText)])
        ]
      };

    } catch (error) {
      console.error('Gemini API error:', error);
      return {
        ...task,
        status: {
          state: TaskState.FAILED,
          timestamp: new Date().toISOString(),
          message: error.message
        }
      };
    }
  }

  /**
   * Clear conversation history for a session
   */
  clearSession(sessionId) {
    this.conversations.delete(sessionId);
  }
}

module.exports = { GeminiAgent };
