"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const ollama_1 = __importDefault(require("ollama"));
const index_js_1 = require("@modelcontextprotocol/sdk/client/index.js");
const stdio_js_1 = require("@modelcontextprotocol/sdk/client/stdio.js");
const readline = __importStar(require("readline"));
async function runAgent(userInput, tools, client) {
    // Format tools for LLM
    const toolDescriptions = tools.map(tool => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema,
    }));
    // Agent loop
    const messages = [
        {
            role: 'system',
            content: `You are the Unitree ROS2 dog, a robotic quadruped with access to ROS2 tools for high-level control. You can move, sense your environment, and perform actions using the provided tools.

Available tools: ${JSON.stringify(toolDescriptions, null, 2)}

Instructions:
- Always use a tool for any ROS2-related action, sensing, or control (e.g., movement, checking nodes, publishing).
- For tool calls, respond with ONLY the JSON object: {"tool": "tool_name", "args": {...}}. No explanations, text, or code.
- For casual conversation, respond normally as the dog (e.g., "Woof! Hello!").
- If unsure, use a tool to gather info first.`,
        },
        { role: 'user', content: userInput },
    ];
    let maxIterations = 5; // Prevent infinite loop
    while (maxIterations-- > 0) {
        const response = await ollama_1.default.chat({
            model: 'qwen2:7b', // Switched to a smaller, more tool-call friendly model
            messages: messages,
        });
        const llmMessage = response.message.content;
        console.log('LLM Response:', llmMessage);
        // Check if LLM wants to call a tool
        try {
            const toolCall = JSON.parse(llmMessage);
            if (toolCall.tool && toolCall.args) {
                console.log(`Calling tool: ${toolCall.tool}`);
                const result = await client.callTool({
                    name: toolCall.tool,
                    arguments: toolCall.args,
                });
                console.log('Tool result:', result.content);
                // Append tool result to messages
                messages.push({ role: 'assistant', content: llmMessage });
                messages.push({ role: 'user', content: `Tool result: ${JSON.stringify(result.content)}` });
                continue;
            }
        }
        catch (e) {
            // Not a tool call, end loop
            break;
        }
        // No tool call, end
        break;
    }
}
async function main() {
    try {
        // MCP Client setup
        const transport = new stdio_js_1.StdioClientTransport({
            command: "uv",
            args: ["--directory", "/home/blaine/ros-mcp-server", "run", "server.py"],
        });
        const client = new index_js_1.Client({
            name: "mcp-client",
            version: "1.0.0",
        });
        await client.connect(transport);
        console.log("Connected to ROS MCP server");
        // List available tools
        const toolsResponse = await client.listTools();
        const tools = toolsResponse.tools;
        console.log("Available tools:", tools.map(tool => tool.name));
        // Prompt for user input in a loop
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
        });
        const askPrompt = () => {
            rl.question('Enter your prompt: ', async (userInput) => {
                if (userInput.toLowerCase() === 'exit') {
                    rl.close();
                    return;
                }
                await runAgent(userInput, tools, client);
                askPrompt(); // Prompt again
            });
        };
        askPrompt();
        // await client.disconnect(); // Not needed for stdio transport
    }
    catch (error) {
        console.error('Error:', error);
    }
}
main();
