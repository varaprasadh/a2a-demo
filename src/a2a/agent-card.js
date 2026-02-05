/**
 * A2A Agent Card
 * Describes the agent's capabilities and how to interact with it
 */

function createAgentCard(config = {}) {
  const {
    name = 'Gemini Assistant Agent',
    description = 'An AI assistant powered by Google Gemini that can help with various tasks',
    url = 'http://localhost:3000',
    version = '1.0.0',
    capabilities = {}
  } = config;

  return {
    name,
    description,
    url,
    version,

    // Protocol version
    protocolVersion: '0.1',

    // Capabilities of this agent
    capabilities: {
      // Can handle streaming responses
      streaming: capabilities.streaming ?? false,

      // Can handle push notifications
      pushNotifications: capabilities.pushNotifications ?? false,

      // Supports state transition history
      stateTransitionHistory: capabilities.stateTransitionHistory ?? true,

      ...capabilities
    },

    // Authentication methods supported (none for this demo)
    authentication: {
      schemes: []
    },

    // Skills this agent can perform
    skills: [
      {
        id: 'general-assistant',
        name: 'General Assistant',
        description: 'Can answer questions, help with analysis, and have conversations',
        tags: ['conversation', 'qa', 'analysis'],
        examples: [
          'What is the capital of France?',
          'Explain quantum computing in simple terms',
          'Help me brainstorm ideas for a project'
        ]
      },
      {
        id: 'code-helper',
        name: 'Code Helper',
        description: 'Can help with coding questions and explanations',
        tags: ['coding', 'programming', 'debugging'],
        examples: [
          'Explain how async/await works in JavaScript',
          'What is the difference between let and const?'
        ]
      }
    ],

    // Default input modes
    defaultInputModes: ['text'],

    // Default output modes
    defaultOutputModes: ['text']
  };
}

module.exports = { createAgentCard };
