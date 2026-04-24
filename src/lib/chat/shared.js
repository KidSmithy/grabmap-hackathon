import { OpenAI } from 'openai';

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export const CHAT_MODEL = process.env.OPENAI_CHAT_MODEL?.trim() || 'gpt-5.4-mini';

const GRAB_TOKEN = process.env.GrabMaps_API_KEY;
const GRAB_BASE_URL = 'https://maps.grab.com/api/v1';

export const chatTools = [
  {
    type: 'function',
    function: {
      name: 'search_places',
      description: 'Search for points of interest in Southeast Asia.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'The name or type of place to search for.',
          },
          country: {
            type: 'string',
            description:
              'ISO country code (THA for Thailand, SGP for Singapore, IDN for Indonesia, VNM for Vietnam, MYS for Malaysia, PHL for Philippines). Use THA if the user mentions Bangkok/Thailand.',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_directions',
      description: 'Get directions and travel time between coordinates.',
      parameters: {
        type: 'object',
        properties: {
          origin: {
            type: 'string',
            description: 'Longitude,Latitude of start point.',
          },
          destination: {
            type: 'string',
            description: 'Longitude,Latitude of end point.',
          },
          profile: {
            type: 'string',
            enum: ['driving', 'walking', 'cycling'],
            default: 'driving',
          },
        },
        required: ['origin', 'destination'],
      },
    },
  },
];

export async function grabRequest(path, params = {}) {
  const url = new URL(`${GRAB_BASE_URL}${path}`);

  Object.keys(params).forEach((key) => {
    const value = params[key];
    if (value === undefined) return;

    if (Array.isArray(value)) {
      value.forEach((entry) => url.searchParams.append(key, entry));
      return;
    }

    url.searchParams.append(key, value);
  });

  console.log(`Calling Grab API: ${url.toString()}`);

  const response = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${GRAB_TOKEN}`,
      'Content-Type': 'application/json',
    },
  });

  const data = await response.json();
  console.log(`Grab API Response (${response.status}):`, JSON.stringify(data, null, 2));

  if (!response.ok) {
    throw new Error(`Grab API error (${response.status}): ${JSON.stringify(data)}`);
  }

  return data;
}

export function buildOpenAiMessages(messages = []) {
  const openAiMessages = messages.map((message) => ({
    role: message.role,
    content: typeof message.content === 'string' ? message.content : message.content || '',
    ...(message.tool_calls ? { tool_calls: message.tool_calls } : {}),
    ...(message.tool_call_id ? { tool_call_id: message.tool_call_id } : {}),
  }));

  const lastMessage = openAiMessages[openAiMessages.length - 1];
  if (lastMessage?.content && !lastMessage.content.toLowerCase().includes('json')) {
    lastMessage.content += ' (Respond in JSON format)';
  }

  return openAiMessages;
}

export async function runToolCalls(toolCalls = []) {
  const toolResults = [];

  for (const toolCall of toolCalls) {
    try {
      const args = JSON.parse(toolCall.function.arguments);

      if (toolCall.function.name === 'search_places') {
        const result = await grabRequest('/maps/poi/v1/search', {
          keyword: args.query,
          country: args.country,
        });

        toolResults.push({
          tool_call_id: toolCall.id,
          role: 'tool',
          name: 'search_places',
          content: JSON.stringify(result),
        });
      } else if (toolCall.function.name === 'get_directions') {
        const result = await grabRequest('/maps/eta/v1/direction', {
          coordinates: [args.origin, args.destination],
          profile: args.profile || 'driving',
          overview: 'full',
        });

        toolResults.push({
          tool_call_id: toolCall.id,
          role: 'tool',
          name: 'get_directions',
          content: JSON.stringify(result),
        });
      }
    } catch (error) {
      console.error(`Error in tool ${toolCall.function.name}:`, error);
      toolResults.push({
        tool_call_id: toolCall.id,
        role: 'tool',
        name: toolCall.function.name,
        content: JSON.stringify({ error: error.message }),
      });
    }
  }

  return toolResults;
}

export function safeJsonResponse(content) {
  try {
    return JSON.parse(content);
  } catch (error) {
    console.error('JSON Parse Error:', content);
    return { content, mapCommands: [], mapSegments: [] };
  }
}
